import { z } from 'zod';

const BLOG_CATEGORIES = [
  'BTP',
  'immobilier',
  'foncier',
  'construction',
  'procedures_administratives',
  'ACD',
  'topographie',
  'conseils_pratiques',
  'metiers',
  'formation',
  'emploi',
] as const;

const BLOG_STATUSES = ['draft', 'published', 'archived'] as const;

export const createBlogSchema = z.object({
  title: z.string().trim().min(3, 'Le titre est obligatoire').max(150),
  excerpt: z.string().trim().min(10, 'Le résumé est obligatoire').max(400),
  content: z.string().trim().min(20, 'Le contenu est obligatoire'),
  category: z.enum(BLOG_CATEGORIES),
  coverImage: z.string().trim().url('URL de couverture invalide').optional().or(z.literal('')),
  status: z.enum(BLOG_STATUSES).optional(),
  seoTitle: z.string().trim().max(70).optional(),
  seoDescription: z.string().trim().max(160).optional(),
  tags: z.array(z.string().trim().max(40)).max(15).optional(),
});

export const updateBlogSchema = createBlogSchema.partial();

const FAQ_CATEGORIES = [
  'general',
  'professionnels',
  'immobilier',
  'foncier',
  'paiements',
  'certification',
] as const;

const FAQ_STATUSES = ['published', 'draft', 'archived'] as const;

export const createFaqSchema = z.object({
  question: z.string().trim().min(5, 'La question est obligatoire').max(250),
  answer: z.string().trim().min(5, 'La réponse est obligatoire').max(3000),
  category: z.enum(FAQ_CATEGORIES).optional(),
  order: z.number().int().min(0).max(9999).optional(),
  status: z.enum(FAQ_STATUSES).optional(),
});

export const updateFaqSchema = createFaqSchema.partial();

const SCHOOL_STATUSES = ['pending', 'published', 'archived'] as const;

export const createSchoolSchema = z.object({
  name: z.string().trim().min(2, 'Le nom est obligatoire').max(150),
  city: z.string().trim().min(2, 'La ville est obligatoire').max(100),
  district: z.string().trim().max(100).optional(),
  address: z.string().trim().max(250).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email('Adresse e-mail invalide').optional().or(z.literal('')),
  website: z.string().trim().url('URL du site web invalide').optional().or(z.literal('')),
  specialties: z.array(z.string().trim().max(80)).max(20).optional(),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(SCHOOL_STATUSES).optional(),
});

export const updateSchoolSchema = createSchoolSchema.partial();

export const submitSchoolSchema = createSchoolSchema.omit({ status: true });

export const createPortalSchema = z.object({
  name: z.string().trim().min(2, 'Le nom du portail est obligatoire').max(120),
  officialEntity: z.string().trim().min(2, "L'entité officielle est obligatoire").max(150),
  url: z.string().trim().url('URL officielle invalide'),
  description: z.string().trim().min(10, 'La description est obligatoire').max(1500),
  order: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});

export const updatePortalSchema = createPortalSchema.partial();
