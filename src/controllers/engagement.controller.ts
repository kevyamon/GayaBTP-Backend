import { Request, Response, NextFunction } from 'express';
import { promoService } from '../services/promo.service';
import { engagementService } from '../services/engagement.service';
import { TestimonialStatus } from '../models/testimonial.model';
import { AppError } from '../utils/appError';
import { getParam } from '../utils/params.util';

class EngagementController {
  async validatePromo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const preview = await promoService.previewForPlan(req.body.code, req.body.planSlug);
      res.status(200).json({ success: true, data: preview });
    } catch (error) {
      next(error);
    }
  }

  async getAdminPromos(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const promos = await promoService.getAdminPromos();
      res.status(200).json({ success: true, data: promos });
    } catch (error) {
      next(error);
    }
  }

  async createPromo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const promo = await promoService.createPromo(req.user.userId, req.body);
      res.status(201).json({ success: true, data: promo });
    } catch (error) {
      next(error);
    }
  }

  async updatePromo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await promoService.updatePromo(getParam(req.params.id), req.body);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async deletePromo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await promoService.deletePromo(getParam(req.params.id));
      res.status(200).json({ success: true, data: { message: 'Code promotionnel supprimé.' } });
    } catch (error) {
      next(error);
    }
  }

  async getPublicTestimonials(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const limit = Math.min(parseInt(req.query.limit as string, 10) || 6, 20);
      const testimonials = await engagementService.getPublicTestimonials(limit);
      res.status(200).json({ success: true, data: testimonials });
    } catch (error) {
      next(error);
    }
  }

  async submitTestimonial(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const created = await engagementService.submitTestimonial(req.user?.userId, req.body);
      res.status(201).json({
        success: true,
        data: created,
        message: 'Merci ! Votre témoignage a été transmis pour validation.',
      });
    } catch (error) {
      next(error);
    }
  }

  async getAdminTestimonials(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 20;
      const status = req.query.status as TestimonialStatus | undefined;
      const result = await engagementService.getAdminTestimonials(page, limit, status);
      res.status(200).json({
        success: true,
        data: result.testimonials,
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  async moderateTestimonial(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const updated = await engagementService.moderateTestimonial(
        getParam(req.params.id),
        req.user.userId,
        req.body.status,
        req.body.displayMode
      );
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async deleteTestimonial(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await engagementService.deleteTestimonial(getParam(req.params.id));
      res.status(200).json({ success: true, data: { message: 'Témoignage supprimé.' } });
    } catch (error) {
      next(error);
    }
  }

  async submitSurvey(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const created = await engagementService.submitSurvey(req.user?.userId, req.body);
      res.status(201).json({
        success: true,
        data: created,
        message: 'Merci pour votre avis !',
      });
    } catch (error) {
      next(error);
    }
  }

  async getAdminSurveys(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 20;
      const result = await engagementService.getAdminSurveys(page, limit);
      res.status(200).json({
        success: true,
        data: { surveys: result.surveys, summary: result.summary },
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const engagementController = new EngagementController();
