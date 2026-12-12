import { Types } from 'mongoose';
import { Payment, IPayment, PaymentMethod } from '../models/payment.model';
import { Subscription } from '../models/subscription.model';
import { SubscriptionPlan } from '../models/subscriptionPlan.model';
import { User } from '../models/user.model';
import { AuditLog } from '../models/auditLog.model';
import { geniusPayService, GeniusPayWebhookPayload } from './geniusPay.service';
import { promoService } from './promo.service';
import { applySubscriptionTier, sendSubscriptionReceipt } from './paymentTier.helper';
import { notificationService } from './notification.service';
import { socketService } from './socket.service';
import { AppError } from '../utils/appError';
import { logger } from '../utils/logger';

export interface InitiatePaymentInput {
  planSlug: 'starter' | 'pro' | 'premium';
  paymentMethod: PaymentMethod;
  promoCode?: string;
}

class PaymentService {
  async initiateSubscriptionPayment(
    userId: string,
    input: InitiatePaymentInput
  ): Promise<{ checkoutUrl: string; reference: string; amountFCFA: number; discountFCFA: number }> {
    const user = await User.findById(userId);
    if (!user) throw AppError.unauthorized('Utilisateur introuvable.');

    let plan = await SubscriptionPlan.findOne({ slug: input.planSlug, isActive: true });
    if (!plan) {
      const defaults: Record<string, { name: string; priceFCFA: number; maxServices: number; visibility: 'standard' | 'prioritaire' | 'maximale' }> = {
        starter: { name: 'Starter', priceFCFA: 14900, maxServices: 1, visibility: 'standard' },
        pro: { name: 'Pro', priceFCFA: 34900, maxServices: 5, visibility: 'prioritaire' },
        premium: { name: 'Premium', priceFCFA: 64900, maxServices: 20, visibility: 'maximale' },
      };
      const def = defaults[input.planSlug];
      if (!def) throw AppError.notFound('Plan d abonnement introuvable.');
      plan = await SubscriptionPlan.create({
        name: def.name,
        slug: input.planSlug,
        priceFCFA: def.priceFCFA,
        durationDays: 30,
        maxServices: def.maxServices,
        visibility: def.visibility,
        hasProBadge: true,
        isActive: true,
      });
    }

    let amountFCFA = plan.priceFCFA;
    let discountFCFA = 0;
    let appliedPromoCode: string | undefined;

    if (input.promoCode && input.promoCode.trim()) {
      const preview = await promoService.validatePromoForAmount(input.promoCode, plan.priceFCFA);
      amountFCFA = preview.finalAmountFCFA;
      discountFCFA = preview.discountFCFA;
      appliedPromoCode = preview.code;
    }

    const reference = `GAYA-PAY-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const payment = await Payment.create({
      reference,
      userId: user._id,
      planId: plan._id,
      amountFCFA,
      promoCode: appliedPromoCode,
      discountFCFA,
      paymentMethod: input.paymentMethod || 'wave',
      status: 'pending',
    });

    const session = await geniusPayService.createPaymentSession({
      reference,
      amountFCFA,
      customerName: user.name,
      customerEmail: user.email,
      customerPhone: user.phone,
      description: `Abonnement GayaBTP Formule ${plan.name} (1 mois)`,
      customData: {
        userId: user._id.toString(),
        planId: plan._id.toString(),
        paymentId: payment._id.toString(),
      },
    });

    logger.info('PAYMENT', `Session paiement initiée pour ${reference} (${amountFCFA} FCFA)`);
    return { checkoutUrl: session.checkoutUrl, reference, amountFCFA, discountFCFA };
  }

  async processGeniusPayWebhook(payload: GeniusPayWebhookPayload): Promise<boolean> {
    const orderRef = payload.data.metadata?.order_id || payload.data.reference;
    const payment = await Payment.findOne({
      $or: [{ reference: orderRef }, { reference: payload.data.reference }],
    });

    if (!payment) {
      logger.warn('PAYMENT', `Webhook reçu pour référence inconnue : ${orderRef}`);
      return false;
    }

    if (payment.status === 'verified') return true;

    const isSuccess =
      payload.event === 'payment.success' &&
      (payload.data.status === 'completed' || (payload.data.status as string) === 'successful');

    if (isSuccess) {
      if (payload.data.amount < payment.amountFCFA) {
        payment.status = 'rejected';
        payment.adminNotes = `Fraude bloquée: montant payé (${payload.data.amount}) < montant requis (${payment.amountFCFA})`;
        await payment.save();
        return false;
      }

      const plan = await SubscriptionPlan.findById(payment.planId);
      if (!plan) return false;

      payment.status = 'verified';
      payment.verifiedAt = new Date();
      await payment.save();
      await promoService.incrementPromoUsage(payment.promoCode);

      const startDate = new Date();
      const endDate = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);

      const subscription = await Subscription.create({
        userId: payment.userId,
        planId: plan._id,
        status: 'active',
        startDate,
        endDate,
        paymentId: payment._id,
      });

      await applySubscriptionTier(payment.userId, subscription._id, plan.slug, endDate);

      await notificationService.createNotification({
        userId: payment.userId,
        type: 'PAYMENT_VERIFIED',
        title: 'Abonnement activé avec succès',
        message: `Votre abonnement ${plan.name} est actif jusqu au ${endDate.toLocaleDateString('fr-FR')}.`,
        data: { paymentId: payment._id.toString(), planSlug: plan.slug },
      });

      sendSubscriptionReceipt(payment.userId, plan.name, payment.amountFCFA, payment.reference, endDate);
      socketService.sendToAdmins('admin:new_payment', {
        reference: payment.reference,
        amount: payment.amountFCFA,
        planName: plan.name,
      });

      return true;
    } else {
      payment.status = 'rejected';
      payment.adminNotes = `Paiement non complété. Événement : ${payload.event}, Statut : ${payload.data.status}`;
      await payment.save();
      return true;
    }
  }

  async adminVerifyPayment(
    adminUserId: string,
    adminEmail: string,
    paymentId: string,
    action: 'approve' | 'reject',
    notes?: string
  ): Promise<IPayment> {
    if (!Types.ObjectId.isValid(paymentId)) throw AppError.badRequest('Identifiant invalide.');
    const payment = await Payment.findById(paymentId);
    if (!payment) throw AppError.notFound('Paiement introuvable.');

    const plan = await SubscriptionPlan.findById(payment.planId);
    if (!plan) throw AppError.notFound('Plan introuvable.');

    if (action === 'approve') {
      payment.status = 'verified';
      payment.adminValidatorId = new Types.ObjectId(adminUserId);
      payment.adminNotes = notes || 'Paiement approuve par l administration';
      payment.verifiedAt = new Date();
      await payment.save();
      await promoService.incrementPromoUsage(payment.promoCode);

      const startDate = new Date();
      const endDate = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);

      const subscription = await Subscription.create({
        userId: payment.userId,
        planId: plan._id,
        status: 'active',
        startDate,
        endDate,
        paymentId: payment._id,
      });

      await applySubscriptionTier(payment.userId, subscription._id, plan.slug, endDate);

      await notificationService.createNotification({
        userId: payment.userId,
        type: 'PAYMENT_VERIFIED',
        title: 'Paiement validé — Formule activée',
        message: `Votre abonnement ${plan.name} est validé jusqu au ${endDate.toLocaleDateString('fr-FR')}.`,
        data: { paymentId: payment._id.toString(), planSlug: plan.slug },
      });

      sendSubscriptionReceipt(payment.userId, plan.name, payment.amountFCFA, payment.reference, endDate);

      await AuditLog.create({
        actor: { userId: new Types.ObjectId(adminUserId), email: adminEmail, role: 'admin' },
        action: 'admin_approved_payment',
        resource: 'payment',
        resourceId: payment._id.toString(),
        metadata: { amount: payment.amountFCFA, plan: plan.name },
      });
    } else {
      payment.status = 'rejected';
      payment.adminValidatorId = new Types.ObjectId(adminUserId);
      payment.adminNotes = notes || 'Rejeté par l administration.';
      await payment.save();
    }

    return payment;
  }

  async getUserPayments(userId: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;
    const [payments, total] = await Promise.all([
      Payment.find({ userId })
        .populate('planId', 'name priceFCFA durationDays')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Payment.countDocuments({ userId }),
    ]);

    return {
      payments,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async submitPayment(userId: string, input: { planId: string; paymentMethod: PaymentMethod; amountFCFA: number; proofUrl: string }): Promise<IPayment> {
    const plan = await SubscriptionPlan.findById(input.planId);
    if (!plan) throw AppError.notFound('Plan introuvable.');
    const reference = `GAYA-PAY-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    return Payment.create({
      reference,
      userId,
      planId: plan._id,
      amountFCFA: plan.priceFCFA,
      paymentMethod: input.paymentMethod,
      proofUrl: input.proofUrl,
      status: 'pending',
    });
  }
}

export const paymentService = new PaymentService();
