export interface RetentionPaymentRow {
  reference: string;
  clientName: string;
  clientEmail: string;
  planName: string;
  amountFCFA: number;
  method: string;
  status: string;
  dateLabel: string;
}

export interface RetentionReportPayload {
  periodLabel: string;
  retentionDays: number;
  totalRevenueFCFA: number;
  verifiedCount: number;
  rejectedCount: number;
  auditLogsCount: number;
  surveysCount: number;
  payments: RetentionPaymentRow[];
}

const STATUS_FR: Record<string, string> = {
  verified: 'Encaissé',
  rejected: 'Rejeté',
  failed: 'Échoué',
  pending: 'En attente',
};

export function getRetentionReportHtml(data: RetentionReportPayload): string {
  const rowsHtml =
    data.payments.length > 0
      ? data.payments
          .map(
            (p) => `
          <tr>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-size:12px;">${p.reference}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;"><strong>${p.clientName}</strong><br/><span style="color:#64748b;">${p.clientEmail}</span></td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;">${p.planName}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:bold;text-align:right;">${p.amountFCFA.toLocaleString('fr-FR')} FCFA</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;">${p.method.toUpperCase()}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;">${STATUS_FR[p.status] || p.status}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#475569;">${p.dateLabel}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="7" style="padding:16px;text-align:center;color:#64748b;font-size:13px;">Aucun reçu de paiement à archiver sur cette période.</td></tr>`;

  return `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:760px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
      <div style="background:#0f172a;color:#ffffff;padding:22px 28px;">
        <h1 style="margin:0;font-size:20px;">GayaBTP — Récapitulatif d’archivage (${data.retentionDays} jours)</h1>
        <p style="margin:6px 0 0;font-size:13px;color:#cbd5e1;">Période couverte : ${data.periodLabel}</p>
      </div>
      <div style="padding:24px 28px;">
        <p style="margin:0 0 18px;font-size:13px;color:#334155;line-height:1.5;">
          Voici le récapitulatif complet des données anciennes sur le point d’être purgées automatiquement de MongoDB afin d’optimiser l’espace de stockage. <strong>Aucune suppression n’est effectuée sans l’envoi réussi de ce courriel.</strong>
        </p>

        <table style="width:100%;border-collapse:collapse;margin-bottom:22px;">
          <tr>
            <td style="padding:12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;width:25%;text-align:center;">
              <div style="font-size:11px;color:#047857;font-weight:bold;">CA ARCHIVÉ</div>
              <div style="font-size:18px;font-weight:bold;color:#065f46;margin-top:4px;">${data.totalRevenueFCFA.toLocaleString('fr-FR')} FCFA</div>
            </td>
            <td style="width:8px;"></td>
            <td style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;width:25%;text-align:center;">
              <div style="font-size:11px;color:#475569;font-weight:bold;">REÇUS TRAITÉS</div>
              <div style="font-size:18px;font-weight:bold;color:#0f172a;margin-top:4px;">${data.verifiedCount} ok / ${data.rejectedCount} rej.</div>
            </td>
            <td style="width:8px;"></td>
            <td style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;width:25%;text-align:center;">
              <div style="font-size:11px;color:#475569;font-weight:bold;">LOGS D’AUDIT</div>
              <div style="font-size:18px;font-weight:bold;color:#0f172a;margin-top:4px;">${data.auditLogsCount}</div>
            </td>
            <td style="width:8px;"></td>
            <td style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;width:25%;text-align:center;">
              <div style="font-size:11px;color:#475569;font-weight:bold;">SONDAGES (90j+)</div>
              <div style="font-size:18px;font-weight:bold;color:#0f172a;margin-top:4px;">${data.surveysCount}</div>
            </td>
          </tr>
        </table>

        <h2 style="font-size:14px;margin:0 0 10px;color:#0f172a;">Détail des paiements / reçus archivés</h2>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;">
            <thead>
              <tr style="background:#f1f5f9;color:#475569;font-size:11px;text-transform:uppercase;text-align:left;">
                <th style="padding:8px 10px;">Référence</th>
                <th style="padding:8px 10px;">Client</th>
                <th style="padding:8px 10px;">Formule</th>
                <th style="padding:8px 10px;text-align:right;">Montant</th>
                <th style="padding:8px 10px;">Méthode</th>
                <th style="padding:8px 10px;">Statut</th>
                <th style="padding:8px 10px;">Date</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
      <div style="padding:14px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;text-align:center;">
        GayaBTP — Archivage automatique sécurisé • Conservez cet e-mail comme justificatif comptable.
      </div>
    </div>
  </div>`;
}
