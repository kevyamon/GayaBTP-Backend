import { Types } from 'mongoose';
import { PromoCode, IPromoCode, PromoDiscountType, PromoStatus } from '../models/promoCode.model';
import { SubscriptionPlan } from '../models/subscriptionPlan.model';
import { AuditLog } from '../models/auditLog.model';
import { socketService } from './socket.service';
import { AppError } from '../utils/appError';

const DEFAULT_PLAN_PRICES: Record<'starter' | 'pro' | 'premium', number> = {
  starter: 14900,
  pro: 34900,
  premium: 64900,
};

export interface PromoDiscountPreview {
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  baseAmountFCFA: number;
  discountFCFA: number;
  finalAmountFCFA: number;
}

class PromoService {
  async validatePromoForAmount(codeRaw: string, baseAmountFCFA: number): Promise<PromoDiscountPreview> {
    const code = codeRaw.trim().toUpperCase();
    const promo = await PromoCode.findOne({ code }).lean();

    if (!promo || promo.status !== 'active') {
      throw AppError.badRequest('Ce code promotionnel est invalide ou désactivé.');
    }

    const now = new Date();
    if (now < new Date(promo.startsAt) || now > new Date(promo.endsAt)) {
      throw AppError.badRequest('Ce code promotionnel est expiré ou pas encore actif.');
    }

    if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) {
      throw AppError.badRequest('Ce code promotionnel a atteint son nombre maximal d’utilisations.');
    }

    const rawDiscount =
      promo.discountType === 'percentage'
        ? Math.round((baseAmountFCFA * promo.discountValue) / 100)
        : promo.discountValue;

    const discountFCFA = Math.min(rawDiscount, Math.max(0, baseAmountFCFA - 500));
    const finalAmountFCFA = Math.max(500, baseAmountFCFA - discountFCFA);

    return {
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      baseAmountFCFA,
      discountFCFA,
      finalAmountFCFA,
    };
  }

  async previewForPlan(codeRaw: string, planSlug: 'starter' | 'pro' | 'premium'): Promise<PromoDiscountPreview> {
    const plan = await SubscriptionPlan.findOne({ slug: planSlug, isActive: true }).lean();
    const baseAmountFCFA = plan?.priceFCFA || DEFAULT_PLAN_PRICES[planSlug];
    return this.validatePromoForAmount(codeRaw, baseAmountFCFA);
  }

  async incrementPromoUsage(code?: string): Promise<void> {
    if (!code) return;
    await PromoCode.findOneAndUpdate(
      { code: code.trim().toUpperCase() },
      { $inc: { usedCount: 1 } }
    );
  }

  async getAdminPromos(): Promise<IPromoCode[]> {
    return PromoCode.find().sort({ createdAt: -1 }).lean() as unknown as IPromoCode[];
  }

  async createPromo(
    adminId: string,
    input: {
      code: string;
      discountType: PromoDiscountType;
      discountValue: number;
      startsAt: string;
      endsAt: string;
      maxUses?: number;
      status?: PromoStatus;
    }
  ): Promise<IPromoCode> {
    const cleanCode = input.code.trim().toUpperCase();
    const existing = await PromoCode.exists({ code: cleanCode });
    if (existing) {
      throw AppError.conflict('Un code promotionnel avec cet identifiant existe déjà.');
    }

    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (endsAt <= startsAt) {
      throw AppError.badRequest('La date de fin doit être postérieure à la date de début.');
    }

    const promo = await PromoCode.create({
      code: cleanCode,
      discountType: input.discountType,
      discountValue: input.discountValue,
      startsAt,
      endsAt,
      maxUses: input.maxUses ?? 0,
      status: input.status || 'active',
      createdBy: new Types.ObjectId(adminId),
    });

    await AuditLog.create({
      actor: { userId: new Types.ObjectId(adminId) },
      action: 'CREATE_PROMO_CODE',
      resource: 'PromoCode',
      resourceId: promo._id.toString(),
      metadata: { code: promo.code, discountType: promo.discountType, discountValue: promo.discountValue },
    });
    socketService.emitContentUpdated('promos', 'created', promo._id.toString());

    return promo;
  }

  async updatePromo(
    id: string,
    input: Partial<{
      discountType: PromoDiscountType;
      discountValue: number;
      startsAt: string;
      endsAt: string;
      maxUses: number;
      status: PromoStatus;
    }>
  ): Promise<IPromoCode> {
    if (!Types.ObjectId.isValid(id)) throw AppError.badRequest('Identifiant invalide.');
    const existing = await PromoCode.findById(id).lean();
    if (!existing) throw AppError.notFound('Code promotionnel introuvable.');

    const updateData: Record<string, unknown> = { ...input };
    const nextStartsAt = input.startsAt ? new Date(input.startsAt) : new Date(existing.startsAt);
    const nextEndsAt = input.endsAt ? new Date(input.endsAt) : new Date(existing.endsAt);

    if (nextEndsAt <= nextStartsAt) {
      throw AppError.badRequest('La date de fin doit être postérieure à la date de début.');
    }

    if (input.startsAt) updateData.startsAt = nextStartsAt;
    if (input.endsAt) updateData.endsAt = nextEndsAt;

    const promo = await PromoCode.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    );
    if (!promo) throw AppError.notFound('Code promotionnel introuvable.');
    socketService.emitContentUpdated('promos', 'updated', id);
    return promo;
  }

  async deletePromo(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) throw AppError.badRequest('Identifiant invalide.');
    const deleted = await PromoCode.findByIdAndDelete(id);
    if (!deleted) throw AppError.notFound('Code promotionnel introuvable.');
    socketService.emitContentUpdated('promos', 'deleted', id);
  }
}

export const promoService = new PromoService();
