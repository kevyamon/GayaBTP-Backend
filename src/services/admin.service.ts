import { Types, FilterQuery } from 'mongoose';
import { User, IUser, UserRole, UserStatus } from '../models/user.model';
import { ProProfile } from '../models/proProfile.model';
import { Listing, IListing, ListingStatus } from '../models/listing.model';
import { Payment, IPayment, PaymentStatus } from '../models/payment.model';
import { VerificationRequest, IVerificationRequest, VerificationStatus } from '../models/verificationRequest.model';
import { Subscription } from '../models/subscription.model';
import { Alert } from '../models/alert.model';
import { JobOffer } from '../models/jobOffer.model';
import { AuditLog, IAuditLog } from '../models/auditLog.model';
import { AppError } from '../utils/appError';
import { env } from '../config/env.config';
import { adminUserService } from './adminUser.service';
import { socketService } from './socket.service';

export interface DashboardStats {
  totalUsers: number;
  totalPros: number;
  totalListings: number;
  pendingVerifications: number;
  pendingPayments: number;
  activeSubscriptions: number;
  totalRevenueFCFA: number;
  activeAlerts: number;
  totalJobs: number;
}

class AdminService {
  async getDashboardStats(): Promise<DashboardStats> {
    const superAdminEmail = (env.ADMIN_EMAIL || '').toLowerCase().trim();
    const firstAdmin = await User.findOne({ role: 'admin' })
      .sort({ createdAt: 1 })
      .select('_id')
      .lean();

    const userFilterConditions: FilterQuery<IUser>[] = [];
    if (superAdminEmail) userFilterConditions.push({ email: { $ne: superAdminEmail } });
    if (firstAdmin) userFilterConditions.push({ _id: { $ne: firstAdmin._id } });
    const visibleUsersQuery: FilterQuery<IUser> =
      userFilterConditions.length > 0 ? { $and: userFilterConditions } : {};

    const [
      totalUsers,
      totalPros,
      totalListings,
      pendingVerifications,
      pendingPayments,
      activeSubscriptions,
      activeAlerts,
      totalJobs,
      verifiedPayments,
    ] = await Promise.all([
      User.countDocuments(visibleUsersQuery),
      ProProfile.countDocuments(),
      Listing.countDocuments({ status: { $ne: 'archived' } }),
      VerificationRequest.countDocuments({ status: 'pending' }),
      Payment.countDocuments({ status: 'pending' }),
      Subscription.countDocuments({ status: 'active', endDate: { $gte: new Date() } }),
      Alert.countDocuments({ isActive: true }),
      JobOffer.countDocuments({ status: 'published' }),
      Payment.aggregate([
        { $match: { status: 'verified' } },
        { $group: { _id: null, total: { $sum: '$amountFCFA' } } },
      ]),
    ]);

    const totalRevenueFCFA = verifiedPayments.length > 0 ? verifiedPayments[0].total : 0;

    return {
      totalUsers,
      totalPros,
      totalListings,
      pendingVerifications,
      pendingPayments,
      activeSubscriptions,
      totalRevenueFCFA,
      activeAlerts,
      totalJobs,
    };
  }

  async getUsers(page: number = 1, limit: number = 20, search?: string, role?: UserRole, status?: UserStatus) {
    return adminUserService.getUsers(page, limit, search, role, status);
  }

  async updateUserStatus(userId: string, status: UserStatus, adminUserId: string, adminEmail: string) {
    return adminUserService.updateUserStatus(userId, status, undefined, adminUserId, adminEmail);
  }

  async updateUserRole(userId: string, role: UserRole, adminUserId: string, adminEmail: string) {
    return adminUserService.updateUserRole(userId, role, undefined, adminUserId, adminEmail);
  }

  async getListings(page: number = 1, limit: number = 20, status?: ListingStatus) {
    const query: FilterQuery<IListing> = status ? { status } : {};
    const skip = (page - 1) * limit;
    const [listings, total] = await Promise.all([
      Listing.find(query).populate('ownerId', 'name email phone').sort({ createdAt: -1 }).skip(skip).limit(limit).lean() as unknown as IListing[],
      Listing.countDocuments(query),
    ]);
    return { listings, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } };
  }

  async moderateListing(listingId: string, status: ListingStatus, adminUserId: string, adminEmail: string) {
    if (!Types.ObjectId.isValid(listingId)) throw AppError.badRequest('Identifiant d annonce invalide.');
    const listing = await Listing.findByIdAndUpdate(listingId, { $set: { status } }, { new: true });
    if (!listing) throw AppError.notFound('Annonce introuvable.');

    await AuditLog.create({
      actor: { userId: new Types.ObjectId(adminUserId), email: adminEmail, role: 'admin' },
      action: `admin_moderated_listing_to_${status}`,
      resource: 'listing',
      resourceId: listingId,
    });
    socketService.emitListingsUpdated('moderated', listingId, status);
    return listing;
  }

  async deleteListing(listingId: string, adminUserId: string, adminEmail: string) {
    if (!Types.ObjectId.isValid(listingId)) throw AppError.badRequest('Identifiant d annonce invalide.');
    const listing = await Listing.findByIdAndDelete(listingId);
    if (!listing) throw AppError.notFound('Annonce introuvable.');

    await AuditLog.create({
      actor: { userId: new Types.ObjectId(adminUserId), email: adminEmail, role: 'admin' },
      action: 'admin_deleted_listing',
      resource: 'listing',
      resourceId: listingId,
      metadata: { title: listing.title },
    });
    socketService.emitListingsUpdated('deleted', listingId);
    return listing;
  }

  async getPayments(page: number = 1, limit: number = 20, status?: PaymentStatus) {
    const query: FilterQuery<IPayment> = status ? { status } : {};
    const skip = (page - 1) * limit;
    const [payments, total] = await Promise.all([
      Payment.find(query)
        .populate('userId', 'name email phone')
        .populate('planId', 'name slug priceFCFA durationDays')
        .populate('adminValidatorId', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean() as unknown as IPayment[],
      Payment.countDocuments(query),
    ]);
    return { payments, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } };
  }

  async getVerifications(page: number = 1, limit: number = 20, status?: VerificationStatus) {
    const query: FilterQuery<IVerificationRequest> = status ? { status } : {};
    const skip = (page - 1) * limit;
    const [verifications, total] = await Promise.all([
      VerificationRequest.find(query)
        .populate('userId', 'name email phone')
        .populate('proProfileId', 'companyName accountType specialties')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean() as unknown as IVerificationRequest[],
      VerificationRequest.countDocuments(query),
    ]);
    return { verifications, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } };
  }

  async getAuditLogs(page: number = 1, limit: number = 30) {
    const skip = (page - 1) * limit;
    const [logs, total] = await Promise.all([
      AuditLog.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean() as unknown as IAuditLog[],
      AuditLog.countDocuments(),
    ]);
    return { logs, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } };
  }
}

export const adminService = new AdminService();
