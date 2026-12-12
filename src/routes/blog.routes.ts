import { Router } from 'express';
import { blogController } from '../controllers/blog.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createBlogSchema, updateBlogSchema } from '../schemas/content.schema';

const router = Router();

// Consultation publique des articles de blog (paginee et filtree)
router.get('/', blogController.getArticles);

// Consultation complète pour l'administration (brouillons, publiés, archivés)
router.get('/admin/all', authenticate, authorize('admin'), blogController.getAdminArticles);

// Articles similaires d'une categorie
router.get('/similar/:slug', blogController.getSimilarArticles);

// Consultation d'un article par son slug SEO
router.get('/:slug', blogController.getArticleBySlug);

// Administration du blog (reservee aux administrateurs)
router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate({ body: createBlogSchema }),
  blogController.createArticle
);
router.patch(
  '/:id',
  authenticate,
  authorize('admin'),
  validate({ body: updateBlogSchema }),
  blogController.updateArticle
);
router.delete('/:id', authenticate, authorize('admin'), blogController.deleteArticle);

export default router;
