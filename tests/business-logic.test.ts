import './setupEnv';
import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { isAlertMatch } from '../src/services/alertMatching.service';
import { promoService } from '../src/services/promo.service';
import { PromoCode } from '../src/models/promoCode.model';
import { AppError } from '../src/utils/appError';

describe('Moteur de correspondance des Alertes Budgétaires', () => {
  const sampleListing = {
    propertyType: 'terrain_nu',
    city: 'Bingerville',
    district: 'Abatta',
    priceFCFA: 20000000,
    surfaceM2: 500,
    titleType: 'ACD',
  };

  it('déclenche un match quand tous les critères correspondent (insensible à la casse)', () => {
    const matched = isAlertMatch(
      {
        propertyType: 'terrain_nu',
        city: 'bingerville',
        district: 'abatta',
        minPrice: 15000000,
        maxPrice: 25000000,
        minSurface: 400,
        titleType: 'ACD',
      },
      sampleListing
    );
    assert.equal(matched, true);
  });

  it('rejette une annonce hors budget maximum', () => {
    const matched = isAlertMatch({ city: 'Bingerville', maxPrice: 18000000 }, sampleListing);
    assert.equal(matched, false);
  });

  it('rejette une annonce sans commune quand l alerte exige une commune', () => {
    const matched = isAlertMatch(
      { city: 'Bingerville', district: 'Abatta' },
      { ...sampleListing, district: undefined }
    );
    assert.equal(matched, false);
  });
});

describe('Logique Codes Promotionnels & Remises', () => {
  it('calcule correctement une remise en pourcentage sur un plan Pro', async () => {
    const restore = mock.method(PromoCode, 'findOne', () => ({
      lean: async () => ({
        code: 'GAYA20',
        discountType: 'percentage',
        discountValue: 20,
        startsAt: new Date(Date.now() - 86400000),
        endsAt: new Date(Date.now() + 86400000),
        maxUses: 50,
        usedCount: 5,
        status: 'active',
      }),
    }));

    try {
      const preview = await promoService.validatePromoForAmount('gaya20', 34900);
      assert.equal(preview.code, 'GAYA20');
      assert.equal(preview.discountFCFA, 6980);
      assert.equal(preview.finalAmountFCFA, 27920);
    } finally {
      restore.mock.restore();
    }
  });

  it('rejette un code promo expiré avec AppError 400', async () => {
    const restore = mock.method(PromoCode, 'findOne', () => ({
      lean: async () => ({
        code: 'OLD2025',
        discountType: 'fixed',
        discountValue: 5000,
        startsAt: new Date('2025-01-01T00:00:00.000Z'),
        endsAt: new Date('2025-02-01T00:00:00.000Z'),
        maxUses: 0,
        usedCount: 0,
        status: 'active',
      }),
    }));

    try {
      await assert.rejects(
        () => promoService.validatePromoForAmount('OLD2025', 34900),
        (err: unknown) => err instanceof AppError && err.statusCode === 400
      );
    } finally {
      restore.mock.restore();
    }
  });
});
