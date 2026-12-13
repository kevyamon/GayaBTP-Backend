import { Types } from 'mongoose';
import { Payment } from '../models/payment.model';
import { AuditLog } from '../models/auditLog.model';
import { SurveyResponse } from '../models/surveyResponse.model';
import { env } from '../config/env.config';
import { emailService } from './email.service';
import { logger } from '../utils/logger';
import { getRetentionReportHtml, RetentionPaymentRow } from '../utils/retentionEmailTemplate';

export interface RetentionCleanupSummary {
  emailSent: boolean;
  recipient: string;
  deletedPayments: number;
  deletedAuditLogs: number;
  deletedSurveys: number;
  totalRevenueFCFA: number;
  skippedReason?: string;
}

const RETENTION_DAYS = 30;
const SURVEY_RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

interface PopulatedUserRef {
  name?: string;
  email?: string;
}

interface PopulatedPlanRef {
  name?: string;
}

class RetentionCleanupService {
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;

  startScheduler(): void {
    if (this.timer) return;

    // Exécution initiale différée (60 s après démarrage pour ne pas ralentir le boot)
    setTimeout(() => {
      this.runArchiveAndCleanup().catch((err) => {
        logger.error('SYSTEM', 'Erreur lors de la purge initiale de rétention', err);
      });
    }, 60 * 1000);

    // Exécution automatique toutes les 24 heures
    this.timer = setInterval(() => {
      this.runArchiveAndCleanup().catch((err) => {
        logger.error('SYSTEM', 'Erreur lors de la purge quotidienne de rétention', err);
      });
    }, DAY_MS);

    logger.info(
      'SYSTEM',
      `Planificateur d’archivage automatique actif (paiements/logs : ${RETENTION_DAYS}j, sondages : ${SURVEY_RETENTION_DAYS}j).`
    );
  }

  stopScheduler(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async runArchiveAndCleanup(): Promise<RetentionCleanupSummary> {
    const recipient = (env.ADMIN_EMAIL || '').trim();
    if (!recipient) {
      logger.warn(
        'SYSTEM',
        'ADMIN_EMAIL non configurée : purge automatique annulée pour éviter toute perte de données.'
      );
      return {
        emailSent: false,
        recipient: '',
        deletedPayments: 0,
        deletedAuditLogs: 0,
        deletedSurveys: 0,
        totalRevenueFCFA: 0,
        skippedReason: 'ADMIN_EMAIL non configurée',
      };
    }

    if (this.isRunning) {
      return {
        emailSent: false,
        recipient,
        deletedPayments: 0,
        deletedAuditLogs: 0,
        deletedSurveys: 0,
        totalRevenueFCFA: 0,
        skippedReason: 'Purge déjà en cours',
      };
    }

    this.isRunning = true;
    try {
      const paymentCutoff = new Date(Date.now() - RETENTION_DAYS * DAY_MS);
      const auditCutoff = new Date(Date.now() - RETENTION_DAYS * DAY_MS);
      const surveyCutoff = new Date(Date.now() - SURVEY_RETENTION_DAYS * DAY_MS);

      // Ne purge jamais les paiements 'pending' (toujours en attente d'action/webhook)
      const [oldPayments, oldAuditLogs, oldSurveys] = await Promise.all([
        Payment.find({
          status: { $in: ['verified', 'rejected', 'failed'] },
          createdAt: { $lte: paymentCutoff },
        })
          .populate('userId', 'name email')
          .populate('planId', 'name')
          .sort({ createdAt: 1 })
          .lean(),
        AuditLog.find({ createdAt: { $lte: auditCutoff } }).select('_id').lean(),
        SurveyResponse.find({ createdAt: { $lte: surveyCutoff } }).select('_id').lean(),
      ]);

      if (oldPayments.length === 0 && oldAuditLogs.length === 0 && oldSurveys.length === 0) {
        return {
          emailSent: false,
          recipient,
          deletedPayments: 0,
          deletedAuditLogs: 0,
          deletedSurveys: 0,
          totalRevenueFCFA: 0,
          skippedReason: 'Aucune donnée expirée à archiver',
        };
      }

      let totalRevenueFCFA = 0;
      let verifiedCount = 0;
      let rejectedCount = 0;

      const paymentRows: RetentionPaymentRow[] = oldPayments.map((p) => {
        const u = (p.userId && typeof p.userId === 'object' ? p.userId : {}) as PopulatedUserRef;
        const pl = (p.planId && typeof p.planId === 'object' ? p.planId : {}) as PopulatedPlanRef;
        if (p.status === 'verified') {
          verifiedCount += 1;
          totalRevenueFCFA += p.amountFCFA || 0;
        } else {
          rejectedCount += 1;
        }
        return {
          reference: p.reference || p._id.toString(),
          clientName: u.name || 'Client',
          clientEmail: u.email || '—',
          planName: pl.name || 'Abonnement',
          amountFCFA: p.amountFCFA || 0,
          method: p.paymentMethod || '—',
          status: p.status,
          dateLabel: new Date(p.createdAt).toLocaleDateString('fr-FR'),
        };
      });

      const periodLabel = `Données antérieures au ${paymentCutoff.toLocaleDateString('fr-FR')}`;
      const htmlContent = getRetentionReportHtml({
        periodLabel,
        retentionDays: RETENTION_DAYS,
        totalRevenueFCFA,
        verifiedCount,
        rejectedCount,
        auditLogsCount: oldAuditLogs.length,
        surveysCount: oldSurveys.length,
        payments: paymentRows,
      });

      // ÉTAPE 1 OBLIGATOIRE : envoi réussi du récapitulatif au Super Admin AVANT toute suppression
      await emailService.sendEmail({
        to: recipient,
        subject: `GayaBTP — Récapitulatif mensuel avant archivage (${oldPayments.length} paiement(s), ${totalRevenueFCFA.toLocaleString('fr-FR')} FCFA)`,
        htmlContent,
      });

      // ÉTAPE 2 : suppression exacte des seuls IDs inclus dans l'e-mail envoyé
      const paymentIds = oldPayments.map((d) => new Types.ObjectId(d._id.toString()));
      const auditIds = oldAuditLogs.map((d) => new Types.ObjectId(d._id.toString()));
      const surveyIds = oldSurveys.map((d) => new Types.ObjectId(d._id.toString()));

      const [delPay, delAudit, delSurvey] = await Promise.all([
        paymentIds.length ? Payment.deleteMany({ _id: { $in: paymentIds } }) : { deletedCount: 0 },
        auditIds.length ? AuditLog.deleteMany({ _id: { $in: auditIds } }) : { deletedCount: 0 },
        surveyIds.length ? SurveyResponse.deleteMany({ _id: { $in: surveyIds } }) : { deletedCount: 0 },
      ]);

      logger.info('SYSTEM', 'Archivage automatique exécuté avec succès après envoi e-mail', {
        deletedPayments: delPay.deletedCount,
        deletedAuditLogs: delAudit.deletedCount,
        deletedSurveys: delSurvey.deletedCount,
        totalRevenueFCFA,
      });

      return {
        emailSent: true,
        recipient,
        deletedPayments: delPay.deletedCount || 0,
        deletedAuditLogs: delAudit.deletedCount || 0,
        deletedSurveys: delSurvey.deletedCount || 0,
        totalRevenueFCFA,
      };
    } finally {
      this.isRunning = false;
    }
  }
}

export const retentionCleanupService = new RetentionCleanupService();
