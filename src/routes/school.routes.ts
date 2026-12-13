import { Router } from 'express';
import { schoolController } from '../controllers/school.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createSchoolSchema, updateSchoolSchema, submitSchoolSchema } from '../schemas/content.schema';

const router = Router();

// Consultation publique de l'annuaire des etablissements techniques
router.get('/', schoolController.getSchools);

// Soumission publique d'un établissement (en attente de validation admin)
router.post('/submit', validate({ body: submitSchoolSchema }), schoolController.submitSchool);

// Consultation complète pour l'administration (publiés, en attente et archivés)
router.get('/admin/all', authenticate, authorize('admin'), schoolController.getAdminSchools);

// Consultation d'un etablissement par ID
router.get('/:id', schoolController.getSchoolById);

// Gestion administrative (reservee aux administrateurs)
router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate({ body: createSchoolSchema }),
  schoolController.createSchool
);
router.patch(
  '/:id',
  authenticate,
  authorize('admin'),
  validate({ body: updateSchoolSchema }),
  schoolController.updateSchool
);
router.delete('/:id', authenticate, authorize('admin'), schoolController.deleteSchool);

export default router;
