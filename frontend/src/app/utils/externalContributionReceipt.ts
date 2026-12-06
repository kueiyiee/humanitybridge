import humanityBridgeLogo from '../../assets/images/HumanityBridge Global Unity Logo.png';

export interface ExternalContributionReceipt {
  receiptNumber: string;
  receiptIssuedAt: string | Date | null;
  verifiedAt: string | Date | null;
  verificationNotes: string | null;
  donationReference: string;
  donorName: string;
  amount: number | string;
  currency: string;
  isAnonymous: boolean;
  campaignTitle: string | null;
  bankName: string;
  bankReference: string;
  transferDate: string | Date;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] || character);
}

function formatDate(value: string | Date | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

export function writeExternalContributionReceipt(target: Window, receipt: ExternalContributionReceipt): void {
  const amount = Number(receipt.amount);
  const formattedAmount = Number.isFinite(amount)
    ? new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)
    : escapeHtml(receipt.amount);
  const rows: Array<[string, string]> = [
    ['Receipt number', receipt.receiptNumber],
    ['Contribution reference', receipt.donationReference],
    ['Contributor', receipt.isAnonymous ? 'Anonymous contributor (identity retained privately)' : receipt.donorName],
    ['Campaign', receipt.campaignTitle || 'General fund'],
    ['Bank', receipt.bankName],
    ['Bank transaction reference', receipt.bankReference],
    ['Transfer date', formatDate(receipt.transferDate)],
    ['Amount received', `${formattedAmount} ${escapeHtml(receipt.currency)}`],
    ['Verification completed', formatDate(receipt.verifiedAt)],
    ['Verified by organisation', receipt.verificationNotes || '—'],
  ];
  const tableRows = rows.map(([label, value]) =>
    `<tr><th>${escapeHtml(label)}</th><td>${label === 'Amount received' ? value : escapeHtml(value)}</td></tr>`,
  ).join('');

  target.document.open();
  target.document.write(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HumanityBridge SS Contribution Receipt ${escapeHtml(receipt.receiptNumber)}</title>
<style>
*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#1f3025;margin:0;background:#f5f8f4;padding:32px}
.sheet{max-width:820px;margin:0 auto;background:#fff;border:1px solid #d7e1d8;border-radius:16px;padding:42px}
.brand-logo{display:block;width:216px;height:72px;object-fit:contain}h1{font-size:26px;margin:12px 0 6px}
.sub{font-size:12px;color:#596b5f;margin:0 0 24px}.status{display:inline-block;border-radius:999px;padding:7px 12px;background:#dcfce7;color:#166534;font-size:11px;font-weight:800;letter-spacing:.08em}
table{width:100%;border-collapse:collapse;margin-top:24px}th,td{padding:13px 10px;border-bottom:1px solid #d7e1d8;text-align:left;vertical-align:top;font-size:12px;line-height:1.5}
th{width:34%;color:#596b5f;font-weight:600}td{font-weight:600;white-space:pre-wrap;overflow-wrap:anywhere}
.notice{margin-top:28px;padding:15px;border:1px solid #ddc991;background:#fbf8ef;color:#584a2d;font-size:11px;line-height:1.7}
.footer{margin-top:30px;border-top:1px solid #d7e1d8;padding-top:15px;color:#596b5f;font-size:10px;line-height:1.6}
.actions{max-width:820px;margin:16px auto;display:flex;justify-content:flex-end}button{border:0;border-radius:8px;background:#20583a;color:#fff;padding:11px 18px;font-weight:700;cursor:pointer}
@media print{body{padding:0;background:#fff}.sheet{max-width:none;border:0;padding:24px}.actions{display:none}}
</style></head><body><main class="sheet">
<img class="brand-logo" src="${escapeHtml(humanityBridgeLogo)}" alt="HumanityBridge SS official logo">
<h1>External Contribution Acknowledgement</h1>
<p class="sub">Issued ${escapeHtml(formatDate(receipt.receiptIssuedAt))}</p>
<span class="status">CONTRIBUTION VERIFIED</span>
<table><tbody>${tableRows}</tbody></table>
<div class="notice"><strong>Important clarification:</strong> This receipt confirms that HumanityBridge SS independently reviewed the submitted external bank-transfer evidence. It is an organisational acknowledgement, not a bank-issued receipt, and does not replace the bank's official transaction record.</div>
<div class="footer">Keep this acknowledgement with the original bank confirmation. Quote receipt reference ${escapeHtml(receipt.receiptNumber)} for questions or corrections.</div>
</main><div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div></body></html>`);
  target.document.close();
  target.focus();
}

export async function openExternalContributionReceipt(
  fetchReceipt: () => Promise<ExternalContributionReceipt>,
): Promise<void> {
  const popup = window.open('', '_blank');
  if (!popup) throw new Error('Please allow pop-ups to open the receipt.');
  try {
    writeExternalContributionReceipt(popup, await fetchReceipt());
  } catch (error) {
    popup.close();
    throw error;
  }
}
