import { IPayment } from '../models/payment.model';
import { Subscription } from '../models/subscription.model';
import { SubscriptionPlan } from '../models/subscriptionPlan.model';
import { applySubscriptionTier, sendSubscriptionReceipt } from './paymentTier.helper';
import { promoService } from './promo.service';
import { notificationService } from './notification.service';
import { socketService } from './socket.service';

export const activatePaymentSubscription = async (
  payment: IPayment,
  notifyAdmins = true
): Promise<{ endDate: Date; planName: string } | null> => {
  const plan = await SubscriptionPlan.findById(payment.planId);
  if (!plan) return null;

  payment.status = 'verified';
  payment.verifiedAt = payment.verifiedAt || new Date();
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
    message: `Votre abonnement ${plan.name} est actif jusqu’au ${endDate.toLocaleDateString('fr-FR')}.`,
    data: { paymentId: payment._id.toString(), planSlug: plan.slug },
  });

  sendSubscriptionReceipt(payment.userId, plan.name, payment.amountFCFA, payment.reference, endDate);

  if (notifyAdmins) {
    socketService.sendToAdmins('admin:new_payment', {
      reference: payment.reference,
      amount: payment.amountFCFA,
      planName: plan.name,
    });
  }

  return { endDate, planName: plan.name };
};
