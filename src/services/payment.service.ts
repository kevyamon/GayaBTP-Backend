import { Types } from 'mongoose';
import { Payment, IPayment, PaymentMethod } from '../models/payment.model';
import { SubscriptionPlan } from '../models/subscriptionPlan.model';
import { User } from '../models/user.model';
import { AuditLog } from '../models/auditLog.model';
import { geniusPayService, GeniusPayWebhookPayload } from './geniusPay.service';
import { promoService } from './promo.service';
import { activatePaymentSubscription } from './paymentActivation.helper';
import { AppError } from '../utils/appError';
import { logger } from '../utils/logger';

export interface InitiatePaymentInput {
  planSlug: 'starter' | 'pro' | 'premium';
  paymentMethod: PaymentMethod;
  promoCode?: string;
}

const SUCCESS_STATUSES = new Set(['completed', 'successful', 'paid', 'succeeded']);
const FAILURE_EVENTS = new Set(['payment.failed', 'payment.cancelled', 'payment.expired']);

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

    if (session.providerReference) {
      payment.gatewayReference = session.providerReference;
      await payment.save();
    }

    logger.info(
      'PAYMENT',
      `Session paiement initiée : ref=${reference}, gatewayRef=${session.providerReference || 'N/A'} (${amountFCFA} FCFA)`
    );
    return { checkoutUrl: session.checkoutUrl, reference, amountFCFA, discountFCFA };
  }

  async processGeniusPayWebhook(payload: GeniusPayWebhookPayload): Promise<boolean> {
    const eventName = String(payload.event || '').toLowerCase();
    if (eventName === 'payment.initiated' || eventName === 'webhook.test') {
      logger.info('PAYMENT', `Événement Genius Pay ignoré sans rejet : ${eventName}`);
      return true;
    }

    const orderRef = payload.data?.metadata?.order_id;
    const providerRef = payload.data?.reference;
    const paymentId = payload.data?.metadata?.paymentId || payload.data?.metadata?.payment_id;

    const searchClauses: Array<Record<string, unknown>> = [];
    if (orderRef) searchClauses.push({ reference: orderRef });
    if (providerRef) {
      searchClauses.push({ reference: providerRef });
      searchClauses.push({ gatewayReference: providerRef });
    }
    if (paymentId && Types.ObjectId.isValid(String(paymentId))) {
      searchClauses.push({ _id: new Types.ObjectId(String(paymentId)) });
    }

    const payment = searchClauses.length ? await Payment.findOne({ $or: searchClauses }) : null;
    if (!payment) {
      logger.warn('PAYMENT', `Webhook reçu pour référence inconnue : ${orderRef || providerRef || 'N/A'}`);
      return false;
    }

    if (payment.status === 'verified') return true;

    const statusLower = String(payload.data?.status || '').toLowerCase();
    const isSuccess =
      eventName === 'payment.success' ||
      eventName === 'payment.completed' ||
      SUCCESS_STATUSES.has(statusLower);

    if (isSuccess) {
      const paidAmount = Number(payload.data?.amount || 0);
      if (paidAmount > 0 && paidAmount < payment.amountFCFA) {
        payment.status = 'rejected';
        payment.adminNotes = `Fraude bloquée: montant payé (${paidAmount}) < montant requis (${payment.amountFCFA})`;
        await payment.save();
        return false;
      }

      if (providerRef && !payment.gatewayReference) {
        payment.gatewayReference = providerRef;
      }

      await activatePaymentSubscription(payment, true);
      return true;
    }

    if (FAILURE_EVENTS.has(eventName) || ['failed', 'cancelled', 'expired'].includes(statusLower)) {
      payment.status = 'rejected';
      payment.adminNotes = `Paiement non complété. Événement : ${payload.event}, Statut : ${payload.data?.status}`;
      await payment.save();
    }

    return true;
  }

  async verifyAndReconcilePayment(
    userId: string,
    reference: string
  ): Promise<{ payment: IPayment; activated: boolean }> {
    const payment = await Payment.findOne({
      userId: new Types.ObjectId(userId),
      $or: [{ reference }, { gatewayReference: reference }],
    }).populate('planId', 'name slug priceFCFA durationDays');

    if (!payment) {
      throw AppError.notFound('Transaction introuvable pour ce compte.');
    }

    if (payment.status === 'verified') {
      return { payment, activated: true };
    }

    const candidates = [payment.gatewayReference, payment.reference].filter(
      (v): v is string => Boolean(v)
    );

    for (const candidate of candidates) {
      const remote = await geniusPayService.checkPaymentStatus(candidate);
      if (!remote) continue;

      if (SUCCESS_STATUSES.has(remote.status)) {
        if (remote.amount > 0 && remote.amount < payment.amountFCFA) {
          logger.warn('PAYMENT', `Montant insuffisant à la réconciliation : ${payment.reference}`);
          return { payment, activated: false };
        }
        await activatePaymentSubscription(payment, true);
        return { payment, activated: true };
      }

      if (['failed', 'cancelled', 'expired'].includes(remote.status)) {
        payment.status = 'rejected';
        payment.adminNotes = `Statut vérifié auprès de Genius Pay : ${remote.status}`;
        await payment.save();
        return { payment, activated: false };
      }
    }

    return { payment, activated: false };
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

    if (action === 'approve') {
      payment.adminValidatorId = new Types.ObjectId(adminUserId);
      payment.adminNotes = notes || 'Paiement approuve par l administration';
      const activated = await activatePaymentSubscription(payment, false);
      if (!activated) throw AppError.notFound('Plan introuvable.');

      await AuditLog.create({
        actor: { userId: new Types.ObjectId(adminUserId), email: adminEmail, role: 'admin' },
        action: 'admin_approved_payment',
        resource: 'payment',
        resourceId: payment._id.toString(),
        metadata: { amount: payment.amountFCFA, plan: activated.planName },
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
        .populate('planId', 'name slug priceFCFA durationDays')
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
