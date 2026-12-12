import { z } from 'zod';

export const createPromoSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, 'Le code doit contenir au moins 3 caractères')
      .max(32)
      .regex(/^[A-Za-z0-9_-]+$/, 'Caractères autorisés : lettres, chiffres, - et _'),
    discountType: z.enum(['percentage', 'fixed']),
    discountValue: z.number().int().min(1, 'La valeur doit être positive'),
    startsAt: z.string().datetime({ message: 'Date de début invalide' }).or(z.string().min(8)),
    endsAt: z.string().datetime({ message: 'Date de fin invalide' }).or(z.string().min(8)),
    maxUses: z.number().int().min(0).max(100000).optional(),
    status: z.enum(['active', 'inactive']).optional(),
  })
  .refine(
    (data) => !(data.discountType === 'percentage' && data.discountValue > 90),
    { message: 'La remise en pourcentage ne peut dépasser 90 %.', path: ['discountValue'] }
  );

export const updatePromoSchema = z.object({
  discountType: z.enum(['percentage', 'fixed']).optional(),
  discountValue: z.number().int().min(1).optional(),
  startsAt: z.string().min(8).optional(),
  endsAt: z.string().min(8).optional(),
  maxUses: z.number().int().min(0).max(100000).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const validatePromoSchema = z.object({
  code: z.string().trim().min(2).max(32),
  planSlug: z.enum(['starter', 'pro', 'premium']),
});

export const submitTestimonialSchema = z.object({
  authorName: z.string().trim().min(2, 'Votre nom est obligatoire').max(100),
  authorRole: z.string().trim().min(2, 'Votre rôle ou ville est obligatoire').max(100),
  content: z.string().trim().min(15, 'Votre témoignage doit contenir au moins 15 caractères').max(600),
  rating: z.number().int().min(1).max(5).default(5),
});

export const moderateTestimonialSchema = z.object({
  status: z.enum(['submitted', 'pending_review', 'approved', 'rejected']),
  displayMode: z.enum(['normal', 'featured']).optional(),
});

export const submitSurveySchema = z.object({
  rating: z.number().int().min(1, 'Note entre 1 et 5 requise').max(5),
  suggestion: z.string().trim().max(300).optional(),
  comment: z.string().trim().max(1000).optional(),
  pageContext: z.string().trim().max(120).optional(),
});
