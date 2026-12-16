import { Types, FilterQuery } from 'mongoose';
import { User, IUser, UserRole, UserStatus } from '../models/user.model';
import { ProProfile } from '../models/proProfile.model';
import { Listing } from '../models/listing.model';
import { Payment } from '../models/payment.model';
import { Subscription } from '../models/subscription.model';
import { VerificationRequest } from '../models/verificationRequest.model';
import { AuditLog } from '../models/auditLog.model';
import { AppError } from '../utils/appError';
import { logger } from '../utils/logger';
import { env } from '../config/env.config';
import { socketService } from './socket.service';

export interface User360Details {
  user: IUser;
  proProfile?: unknown;
  listings: unknown[];
  payments: unknown[];
  activeSubscription?: unknown;
  verificationRequests: unknown[];
  auditHistory: unknown[];
}

class AdminUserService {
  /**
   * Identifie le Super Administrateur principal (e-mail env ADMIN_EMAIL et/ou premier admin créé)
   */
  private async getProtectedSuperAdminCriteria(): Promise<{
    superAdminEmail: string;
    firstAdminId: Types.ObjectId | null;
  }> {
    const superAdminEmail = (env.ADMIN_EMAIL || '').toLowerCase().trim();
    const firstAdmin = await User.findOne({ role: 'admin' })
      .sort({ createdAt: 1 })
      .select('_id email')
      .lean();

    return {
      superAdminEmail,
      firstAdminId: firstAdmin ? firstAdmin._id : null,
    };
  }

  private async isProtectedSuperAdmin(user: {
    _id: Types.ObjectId | string;
    email?: string;
    role?: string;
  }): Promise<boolean> {
    const { superAdminEmail, firstAdminId } = await this.getProtectedSuperAdminCriteria();
    const email = (user.email || '').toLowerCase().trim();
    if (superAdminEmail && email === superAdminEmail) return true;
    if (firstAdminId && user._id.toString() === firstAdminId.toString()) return true;
    return false;
  }

  /**
   * 1. Liste paginée et filtrée des utilisateurs — le Super Admin principal est totalement invisible
   */
  async getUsers(
    page: number = 1,
    limit: number = 20,
    search?: string,
    role?: UserRole,
    status?: UserStatus
  ) {
    const { superAdminEmail, firstAdminId } = await this.getProtectedSuperAdminCriteria();

    const andConditions: FilterQuery<IUser>[] = [];

    // Exclusion absolue et permanente du compte Super Admin pour tout le monde
    if (superAdminEmail) {
      andConditions.push({ email: { $ne: superAdminEmail } });
    }
    if (firstAdminId) {
      andConditions.push({ _id: { $ne: firstAdminId } });
    }

    if (role) andConditions.push({ role });
    if (status) andConditions.push({ status });
    if (search) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      andConditions.push({ $or: [{ name: regex }, { email: regex }, { phone: regex }] });
    }

    const query: FilterQuery<IUser> = andConditions.length > 0 ? { $and: andConditions } : {};

    const skip = (page - 1) * limit;
    const [users, total] = await Promise.all([
      User.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean() as unknown as IUser[],
      User.countDocuments(query),
    ]);

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * 2. Vue 360° approfondie d'un utilisateur (Super Admin invisible)
   */
  async getUserDetails(userId: string): Promise<User360Details> {
    if (!Types.ObjectId.isValid(userId)) {
      throw AppError.badRequest('Identifiant utilisateur invalide.');
    }

    const user = await User.findById(userId).lean();
    if (!user || (await this.isProtectedSuperAdmin(user))) {
      throw AppError.notFound('Utilisateur introuvable.');
    }

    const [
      proProfile,
      listings,
      payments,
      activeSubscription,
      verificationRequests,
      auditHistory,
    ] = await Promise.all([
      user.role === 'professionnel'
        ? ProProfile.findOne({ userId }).lean()
        : Promise.resolve(null),
      Listing.find({ ownerId: userId }).sort({ createdAt: -1 }).limit(10).lean(),
      Payment.find({ userId }).populate('planId', 'name priceFCFA').sort({ createdAt: -1 }).limit(10).lean(),
      Subscription.findOne({ userId, status: 'active', endDate: { $gte: new Date() } })
        .populate('planId')
        .lean(),
      VerificationRequest.find({ userId }).sort({ createdAt: -1 }).lean(),
      AuditLog.find({ resourceId: userId }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    return {
      user: user as unknown as IUser,
      proProfile,
      listings,
      payments,
      activeSubscription,
      verificationRequests,
      auditHistory,
    };
  }

  /**
   * 3. Modification du statut (verrouillée contre toute action sur le Super Admin ou soi-même)
   */
  async updateUserStatus(
    userId: string,
    status: UserStatus,
    reason: string | undefined,
    adminUserId: string,
    adminEmail: string
  ): Promise<IUser> {
    if (!Types.ObjectId.isValid(userId)) {
      throw AppError.badRequest('Identifiant utilisateur invalide.');
    }

    if (userId === adminUserId && status !== 'active') {
      throw AppError.forbidden('Vous ne pouvez pas suspendre ou bannir votre propre compte administrateur.');
    }

    const target = await User.findById(userId).lean();
    if (!target) throw AppError.notFound('Utilisateur introuvable.');

    if (await this.isProtectedSuperAdmin(target)) {
      logger.warn('SECURITY', `Tentative bloquée de modification statut Super Admin par ${adminEmail}`);
      throw AppError.forbidden('Le compte Super Administrateur principal est protégé et ne peut pas être modifié.');
    }

    const updateData: Record<string, unknown> = { status };
    if (status === 'suspended') {
      updateData.$inc = { tokenVersion: 1 };
    }

    const user = await User.findByIdAndUpdate(userId, updateData, { new: true });
    if (!user) throw AppError.notFound('Utilisateur introuvable.');

    await AuditLog.create({
      actor: { userId: new Types.ObjectId(adminUserId), email: adminEmail, role: 'admin' },
      action: `admin_updated_user_status_to_${status}`,
      resource: 'user',
      resourceId: userId,
      metadata: { previousStatus: target.status, newStatus: status, reason: reason || 'Non spécifié' },
    });

    logger.info('SECURITY', `Statut utilisateur mis à jour (${userId} -> ${status}) par ${adminEmail}`);

    if (status === 'suspended') {
      socketService.sendToUser(userId, 'user:force-logout', {
        status,
        reason: reason || 'Votre compte a été suspendu par un administrateur.',
        at: Date.now(),
      });
      socketService.disconnectUser(userId);
    }
    socketService.sendToAdmins('admin:refresh', { resource: 'users', at: Date.now() });

    return user;
  }

  /**
   * 4. Modification du rôle utilisateur (verrouillée contre toute action sur le Super Admin ou soi-même)
   */
  async updateUserRole(
    userId: string,
    role: UserRole,
    reason: string | undefined,
    adminUserId: string,
    adminEmail: string
  ): Promise<IUser> {
    if (!Types.ObjectId.isValid(userId)) {
      throw AppError.badRequest('Identifiant utilisateur invalide.');
    }

    if (userId === adminUserId && role !== 'admin') {
      throw AppError.forbidden('Vous ne pouvez pas modifier votre propre rôle administrateur.');
    }

    const target = await User.findById(userId).lean();
    if (!target) throw AppError.notFound('Utilisateur introuvable.');

    if (await this.isProtectedSuperAdmin(target)) {
      logger.warn('SECURITY', `Tentative bloquée de modification rôle Super Admin par ${adminEmail}`);
      throw AppError.forbidden('Le rôle du Super Administrateur principal ne peut pas être modifié.');
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: { role }, $inc: { tokenVersion: 1 } },
      { new: true }
    );
    if (!user) throw AppError.notFound('Utilisateur introuvable.');

    if (role === 'professionnel') {
      const existingPro = await ProProfile.findOne({ userId: user._id }).lean();
      if (!existingPro) {
        await ProProfile.create({
          userId: user._id,
          category: 'btp_ingenierie',
          accountType: 'entreprise',
          companyName: user.name || 'Entreprise BTP',
          specialties: ['Bâtiment & Travaux Publics'],
          city: user.city || 'Abidjan',
          phoneWhatsApp: user.phone || '+22500000000',
          email: user.email,
        });
      }
    }

    await AuditLog.create({
      actor: { userId: new Types.ObjectId(adminUserId), email: adminEmail, role: 'admin' },
      action: `admin_updated_user_role_to_${role}`,
      resource: 'user',
      resourceId: userId,
      metadata: { newRole: role, reason: reason || 'Non spécifié' },
    });

    logger.info('SECURITY', `Rôle utilisateur modifié (${userId} -> ${role}) par ${adminEmail}`);

    socketService.sendToUser(userId, 'user:role-updated', {
      role,
      reason: reason || undefined,
      at: Date.now(),
    });
    socketService.sendToAdmins('admin:refresh', { resource: 'users', at: Date.now() });

    return user;
  }

  /**
   * 5. Bannissement officiel avec motif immuable consigné
   */
  async banUser(
    userId: string,
    reason: string,
    adminUserId: string,
    adminEmail: string
  ): Promise<IUser> {
    return this.updateUserStatus(userId, 'suspended', reason, adminUserId, adminEmail);
  }
}

export const adminUserService = new AdminUserService();
