import { Router } from 'express';
import { z } from 'zod';
import { configController } from '../controllers/config.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';

const router = Router();

const updateFreeModeSchema = z.object({
  isFreeModeEnabled: z.boolean({
    required_error: 'Le statut du mode gratuit est obligatoire.',
  }),
  freeModeBannerMessage: z
    .string()
    .max(300, 'Le message de bannière ne peut dépasser 300 caractères.')
    .optional(),
});

const updateContactInfoSchema = z.object({
  contactAddress: z.string().max(200, 'Adresse trop longue (max 200 caractères).').optional(),
  contactPhone: z.string().max(40, 'Numéro de téléphone trop long.').optional(),
  contactEmail: z
    .string()
    .max(120, 'Adresse e-mail trop longue.')
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()), {
      message: 'Adresse e-mail invalide.',
    })
    .optional(),
  contactWebsite: z
    .string()
    .max(160, 'URL du site web trop longue.')
    .refine((v) => !v || /^https?:\/\//i.test(v.trim()), {
      message: 'Le site web doit commencer par http:// ou https://.',
    })
    .optional(),
  contactWhatsapp: z.string().max(40, 'Numéro WhatsApp trop long.').optional(),
});

// Route publique : accessible sans token (pour le frontend)
router.get('/public', configController.getPublicConfig);

// Routes d'administration sécurisées
router.get(
  '/admin',
  authenticate,
  authorize('admin'),
  configController.getAdminSettings
);

router.patch(
  '/admin/free-mode',
  authenticate,
  authorize('admin'),
  validate({ body: updateFreeModeSchema }),
  configController.updateFreeMode
);

router.patch(
  '/admin/contact',
  authenticate,
  authorize('admin'),
  validate({ body: updateContactInfoSchema }),
  configController.updateContactInfo
);

export default router;
