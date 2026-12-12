import { Types } from 'mongoose';
import { ProProfile, BadgeTier, PlanTierSlug } from '../models/proProfile.model';
import { User } from '../models/user.model';
import { emailService } from './email.service';
import { logger } from '../utils/logger';

export const applySubscriptionTier = async (
  userId: Types.ObjectId,
  subscriptionId: Types.ObjectId,
  planSlug: string,
  endDate: Date
): Promise<void> => {
  const isPro = planSlug === 'pro';
  const isPremium = planSlug === 'premium';

  const badgeTier: BadgeTier = isPremium ? 'gold' : isPro ? 'silver' : 'bronze';
  const priorityRank = isPremium ? 3 : isPro ? 2 : 1;
  const maxServicesAllowed = isPremium ? 20 : isPro ? 5 : 1;
  const isFeaturedHome = isPro || isPremium;
  const unlimitedQuotes = isPro || isPremium;
  const tierSlug: PlanTierSlug = (planSlug as PlanTierSlug) || 'starter';

  await ProProfile.findOneAndUpdate(
    { userId },
    {
      $set: {
        subscriptionId,
        planSlug: tierSlug,
        badgeTier,
        priorityRank,
        maxServicesAllowed,
        isFeaturedHome,
        unlimitedQuotes,
        subscriptionExpiresAt: endDate,
        isVerified: true,
      },
    }
  );

  logger.info(
    'PAYMENT',
    `Avantages activés pour ${userId} : Formule=${planSlug}, Badge=${badgeTier}, Priorité=${priorityRank}, MaxServices=${maxServicesAllowed}`
  );
};

export const sendSubscriptionReceipt = async (
  userId: Types.ObjectId,
  planName: string,
  amountFCFA: number,
  reference: string,
  endDate: Date
): Promise<void> => {
  try {
    const user = await User.findById(userId).lean();
    if (!user) return;
    const endDateStr = endDate.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    await emailService.sendSubscriptionConfirmationEmail(user.email, {
      userName: user.name,
      planName,
      amountFCFA,
      reference,
      endDateStr,
    });
  } catch (err) {
    logger.error('NOTIFICATION', `Échec d envoi du reçu pour ${reference}`, err);
  }
};
