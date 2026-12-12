import './setupEnv';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBlogSchema,
  createFaqSchema,
  createPortalSchema,
} from '../src/schemas/content.schema';
import {
  createPromoSchema,
  submitTestimonialSchema,
  submitSurveySchema,
} from '../src/schemas/engagement.schema';

describe('Validation Zod & Contrats API (Anti Mass Assignment)', () => {
  it('valide un article de blog et supprime les champs non autorisés', () => {
    const parsed = createBlogSchema.parse({
      title: 'Comprendre l ACD en Côte d Ivoire',
      excerpt: 'Guide complet pour sécuriser votre terrain à Abidjan.',
      content: 'Voici les étapes officielles de demande d ACD auprès du ministère.',
      category: 'ACD',
      role: 'admin',
      isVerified: true,
    });
    assert.equal(parsed.title, 'Comprendre l ACD en Côte d Ivoire');
    assert.equal('role' in parsed, false);
    assert.equal('isVerified' in parsed, false);
  });

  it('rejette une FAQ dont la question est trop courte', () => {
    const res = createFaqSchema.safeParse({
      question: '?',
      answer: 'Réponse valide de plus de 5 caractères.',
    });
    assert.equal(res.success, false);
  });

  it('rejette un portail officiel avec URL invalide', () => {
    const res = createPortalSchema.safeParse({
      name: 'IDUFCI',
      officialEntity: 'Ministère de la Construction',
      url: 'not-a-valid-url',
      description: 'Portail officiel de vérification foncière.',
    });
    assert.equal(res.success, false);
  });

  it('rejette un code promo pourcentage supérieur à 90 %', () => {
    const res = createPromoSchema.safeParse({
      code: 'SUPER100',
      discountType: 'percentage',
      discountValue: 100,
      startsAt: '2026-01-01T00:00:00.000Z',
      endsAt: '2026-12-31T23:59:59.000Z',
    });
    assert.equal(res.success, false);
  });

  it('accepte un témoignage et un sondage conformes', () => {
    const testi = submitTestimonialSchema.parse({
      authorName: 'Kouadio Jean',
      authorRole: 'Architecte • Abidjan',
      content: 'Très bonne plateforme pour trouver des terrains vérifiés.',
      rating: 5,
    });
    assert.equal(testi.rating, 5);

    const survey = submitSurveySchema.parse({
      rating: 4,
      suggestion: 'Ajouter plus de filtres sur Bouaké',
    });
    assert.equal(survey.rating, 4);
  });
});
