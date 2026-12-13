import { Types, FilterQuery } from 'mongoose';
import {
  Testimonial,
  ITestimonial,
  TestimonialStatus,
  TestimonialDisplayMode,
} from '../models/testimonial.model';
import { SurveyResponse, ISurveyResponse } from '../models/surveyResponse.model';
import { AuditLog } from '../models/auditLog.model';
import { socketService } from './socket.service';
import { AppError } from '../utils/appError';

class EngagementService {
  async getPublicTestimonials(limit = 6): Promise<ITestimonial[]> {
    return Testimonial.find({ status: 'approved' })
      .sort({ displayMode: 1, createdAt: -1 })
      .limit(limit)
      .lean() as unknown as ITestimonial[];
  }

  async submitTestimonial(
    userId: string | undefined,
    input: { authorName: string; authorRole: string; content: string; rating: number }
  ): Promise<ITestimonial> {
    return Testimonial.create({
      userId: userId && Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : undefined,
      authorName: input.authorName,
      authorRole: input.authorRole,
      content: input.content,
      rating: input.rating,
      status: 'pending_review',
      displayMode: 'normal',
    });
  }

  async getAdminTestimonials(page = 1, limit = 20, status?: TestimonialStatus) {
    const query: FilterQuery<ITestimonial> = {};
    if (status) query.status = status;

    const skip = (page - 1) * limit;
    const [testimonials, total] = await Promise.all([
      Testimonial.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean() as unknown as ITestimonial[],
      Testimonial.countDocuments(query),
    ]);

    return {
      testimonials,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async moderateTestimonial(
    id: string,
    adminId: string,
    status: TestimonialStatus,
    displayMode?: TestimonialDisplayMode
  ): Promise<ITestimonial> {
    if (!Types.ObjectId.isValid(id)) throw AppError.badRequest('Identifiant invalide.');

    const updateFields: Record<string, unknown> = {
      status,
      reviewedBy: new Types.ObjectId(adminId),
    };
    if (displayMode) updateFields.displayMode = displayMode;

    const updated = await Testimonial.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true, runValidators: true }
    );
    if (!updated) throw AppError.notFound('Témoignage introuvable.');

    await AuditLog.create({
      actor: { userId: new Types.ObjectId(adminId), role: 'admin' },
      action: 'MODERATE_TESTIMONIAL',
      resource: 'Testimonial',
      resourceId: id,
      metadata: { status, displayMode: updated.displayMode },
    });
    socketService.emitContentUpdated('testimonials', 'moderated', id);

    return updated;
  }

  async deleteTestimonial(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) throw AppError.badRequest('Identifiant invalide.');
    const deleted = await Testimonial.findByIdAndDelete(id);
    if (!deleted) throw AppError.notFound('Témoignage introuvable.');
    socketService.emitContentUpdated('testimonials', 'deleted', id);
  }

  async submitSurvey(
    userId: string | undefined,
    input: { rating: number; suggestion?: string; comment?: string; pageContext?: string }
  ): Promise<ISurveyResponse> {
    return SurveyResponse.create({
      userId: userId && Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : undefined,
      rating: input.rating,
      suggestion: input.suggestion,
      comment: input.comment,
      pageContext: input.pageContext,
    });
  }

  async getAdminSurveys(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [surveys, total, statsAgg] = await Promise.all([
      SurveyResponse.find()
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean() as unknown as ISurveyResponse[],
      SurveyResponse.countDocuments(),
      SurveyResponse.aggregate([
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
            count5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
            count4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
            count3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
            count2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
            count1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const agg = statsAgg[0] || {
      averageRating: 0,
      count5: 0,
      count4: 0,
      count3: 0,
      count2: 0,
      count1: 0,
    };

    return {
      surveys,
      summary: {
        totalResponses: total,
        averageRating: Number((agg.averageRating || 0).toFixed(2)),
        distribution: {
          5: agg.count5,
          4: agg.count4,
          3: agg.count3,
          2: agg.count2,
          1: agg.count1,
        },
      },
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }
}

export const engagementService = new EngagementService();
