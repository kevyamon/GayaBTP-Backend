import { Router } from 'express';
import { engagementController } from '../controllers/engagement.controller';
import { authenticate, authorize, optionalAuthenticate } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { authRateLimiter } from '../middlewares/security.middleware';
import {
  createPromoSchema,
  updatePromoSchema,
  validatePromoSchema,
  submitTestimonialSchema,
  moderateTestimonialSchema,
  submitSurveySchema,
} from '../schemas/engagement.schema';

const router = Router();

// Routes publiques / utilisateur
router.post(
  '/promos/validate',
  validate({ body: validatePromoSchema }),
  engagementController.validatePromo
);

router.get('/testimonials', engagementController.getPublicTestimonials);
router.post(
  '/testimonials',
  authRateLimiter,
  optionalAuthenticate,
  validate({ body: submitTestimonialSchema }),
  engagementController.submitTestimonial
);

router.post(
  '/surveys',
  authRateLimiter,
  optionalAuthenticate,
  validate({ body: submitSurveySchema }),
  engagementController.submitSurvey
);

// Routes Administration (RBAC strict)
router.use('/admin', authenticate, authorize('admin'));

router.get('/admin/promos', engagementController.getAdminPromos);
router.post('/admin/promos', validate({ body: createPromoSchema }), engagementController.createPromo);
router.patch('/admin/promos/:id', validate({ body: updatePromoSchema }), engagementController.updatePromo);
router.delete('/admin/promos/:id', engagementController.deletePromo);

router.get('/admin/testimonials', engagementController.getAdminTestimonials);
router.patch(
  '/admin/testimonials/:id',
  validate({ body: moderateTestimonialSchema }),
  engagementController.moderateTestimonial
);
router.delete('/admin/testimonials/:id', engagementController.deleteTestimonial);

router.get('/admin/surveys', engagementController.getAdminSurveys);

export default router;
