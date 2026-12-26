import * as XLSX from 'xlsx';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type {
  Client,
  DateFormatMode,
  DueItem,
  Language,
  Payment,
  Policy,
  Settings,
} from '../types';
import { formatDisplayDate, getTodayAD } from './dueDates';
import { formatCurrency } from './i18n';

/**
 * Exports Due List, Policies, and Payments to an Excel (.xlsx) workbook using SheetJS.
 */
export async function exportDueListExcel(
  dueItems: DueItem[],
  policies: Policy[],
  payments: Payment[],
  clients: Client[],
  settings: Settings
): Promise<string> {
  const clientMap = new Map(clients.map((c) => [c.id, c]));
  const policyMap = new Map(policies.map((p) => [p.id, p]));

  const dueRows = dueItems.map((i) => ({
    'Client Name': i.client.fullName,
    Phone: i.client.phone,
    'Policy Number': i.policy.policyNumber,
    Company: i.policy.companyName,
    Plan: i.policy.planName,
    Period: i.billingPeriodLabel,
    'Installment #': i.installmentNumber,
    'Due Date (AD)': i.dueDate,
    'Due Date (Display)': formatDisplayDate(i.dueDate, settings.dateFormat, settings.language),
    Amount: i.amount,
    'Late Fee': i.lateFee ?? 'Rate not set',
    Status: i.status,
    'Days Until Due': i.daysUntilDue,
  }));

  const policyRows = policies
    .filter((p) => !p.deletedAt)
    .map((p) => ({
      'Policy Number': p.policyNumber,
      Client: clientMap.get(p.clientId)?.fullName ?? '',
      Phone: clientMap.get(p.clientId)?.phone ?? '',
      Company: p.companyName,
      Plan: p.planName,
      'Sum Assured': p.sumAssured,
      Premium: p.premiumAmount,
      Frequency: p.frequency,
      'Term (Yrs)': p.termYears,
      'Start Date (AD)': p.startDate,
      'Next Due (AD)': p.nextDueDate,
      'Installments Paid': p.installmentsPaid,
      Status: p.status,
    }));

  const paymentRows = payments
    .filter((pay) => !pay.deletedAt)
    .map((pay) => ({
      'Receipt #': pay.receiptNumber,
      'Paid Date (AD)': pay.paidDate,
      Client: clientMap.get(pay.clientId)?.fullName ?? '',
      'Policy Number': policyMap.get(pay.policyId)?.policyNumber ?? '',
      Period: pay.billingPeriodLabel,
      'Installment #': pay.installmentNumber,
      Amount: pay.amount,
      'Late Fee': pay.lateFee,
      'Total Paid': pay.totalPaid,
      Method: pay.method ?? '',
      Reference: pay.referenceNo ?? '',
    }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dueRows), 'Due List');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(policyRows), 'Policies');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paymentRows), 'Payments');

  const filename = `bimasaathi-report-${getTodayAD()}.xlsx`;

  if (Capacitor.isNativePlatform()) {
    const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
    const res = await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: 'BimaSaathi Excel Report',
      url: res.uri,
      dialogTitle: 'Share Excel Report',
    });
  } else {
    XLSX.writeFile(wb, filename);
  }

  return filename;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Opens a clean print/PDF-ready window with embedded Nepali font styling.
 * Browser "Save as PDF" and Android Print Service render Devanagari text accurately.
 */
function openPrintableDocument(title: string, bodyHtml: string): void {
  const win = window.open('', '_blank', 'width=820,height=920');
  if (!win) {
    window.alert('Please allow pop-ups to print or save as PDF.');
    return;
  }

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', 'Noto Sans Devanagari', system-ui, sans-serif;
      color: #0b1930;
      margin: 0;
      padding: 28px;
      background: #ffffff;
    }
    .sheet {
      max-width: 720px;
      margin: 0 auto;
      border: 1px solid #d0d9e8;
      border-radius: 14px;
      padding: 28px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 3px solid #002f87;
      padding-bottom: 14px;
      margin-bottom: 20px;
    }
    .brand {
      font-size: 22px;
      font-weight: 800;
      color: #002f87;
    }
    .sub {
      font-size: 12px;
      color: #5b6d8a;
    }
    .badge {
      display: inline-block;
      background: #fff4e0;
      color: #8a5200;
      border: 1px solid #ffd699;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 11px;
      font-weight: 700;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 12px;
      font-size: 13px;
    }
    th, td {
      text-align: left;
      padding: 9px 10px;
      border-bottom: 1px solid #e3eaf4;
    }
    th {
      background: #f4f7fc;
      color: #425470;
      font-size: 11px;
      text-transform: uppercase;
    }
    .total-row {
      font-weight: 800;
      font-size: 15px;
      color: #002f87;
    }
    .disclaimer {
      margin-top: 22px;
      padding: 12px 14px;
      border-radius: 10px;
      background: #fef3f2;
      border: 1px solid #fecdca;
      color: #b42318;
      font-size: 12px;
      font-weight: 600;
    }
    .no-print {
      text-align: center;
      margin-top: 20px;
    }
    .print-btn {
      background: #002f87;
      color: #ffffff;
      border: 0;
      border-radius: 10px;
      padding: 10px 22px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    @media print {
      body { padding: 0; }
      .sheet { border: 0; padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">${bodyHtml}</div>
  <div class="no-print">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function printPaymentAcknowledgement(
  payment: Payment,
  client: Client,
  policy: Policy,
  settings: Settings
): void {
  const isNe = settings.language === 'ne';
  const clientName = isNe && client.fullNameNe ? client.fullNameNe : client.fullName;
  const paidDateLabel = formatDisplayDate(payment.paidDate, settings.dateFormat, settings.language);
  const dueDateLabel = formatDisplayDate(
    payment.dueDateForPeriod,
    settings.dateFormat,
    settings.language
  );

  const disclaimer = isNe
    ? 'सूचना: यो बीमा अभिकर्ताको व्यक्तिगत प्राप्ति-पत्र (Acknowledgement) मात्र हो। यो आधिकारिक बीमा कम्पनीको रसिद होइन।'
    : "Note: This is the agent's personal payment acknowledgement only. It is NOT an official receipt issued by the insurance company.";

  openPrintableDocument(
    `Acknowledgement ${payment.receiptNumber}`,
    `
    <div class="header">
      <div>
        <div class="brand">BimaSaathi · ${isNe ? 'भुक्तानी प्राप्ति-पत्र' : 'Payment Acknowledgement'}</div>
        <div class="sub">${escapeHtml(settings.agentName || 'Insurance Agent')} ${settings.agentPhone ? '· ' + escapeHtml(settings.agentPhone) : ''}</div>
      </div>
      <span class="badge">${escapeHtml(payment.receiptNumber)}</span>
    </div>
    <table>
      <tr><th>${isNe ? 'ग्राहकको नाम' : 'Client Name'}</th><td>${escapeHtml(clientName)}</td></tr>
      <tr><th>${isNe ? 'फोन' : 'Phone'}</th><td>${escapeHtml(client.phone)}</td></tr>
      <tr><th>${isNe ? 'पोलिसी नं.' : 'Policy Number'}</th><td>${escapeHtml(policy.policyNumber)}</td></tr>
      <tr><th>${isNe ? 'कम्पनी / योजना' : 'Company / Plan'}</th><td>${escapeHtml(policy.companyName)} · ${escapeHtml(policy.planName)}</td></tr>
      <tr><th>${isNe ? 'अवधि / किस्ता नं.' : 'Period / Installment'}</th><td>${escapeHtml(payment.billingPeriodLabel)} (#${payment.installmentNumber})</td></tr>
      <tr><th>${isNe ? 'देय मिति' : 'Due Date'}</th><td>${escapeHtml(dueDateLabel)}</td></tr>
      <tr><th>${isNe ? 'भुक्तानी मिति' : 'Paid Date'}</th><td>${escapeHtml(paidDateLabel)}</td></tr>
      <tr><th>${isNe ? 'भुक्तानी माध्यम' : 'Method'}</th><td>${escapeHtml(payment.method || 'cash')} ${payment.referenceNo ? '(' + escapeHtml(payment.referenceNo) + ')' : ''}</td></tr>
      <tr><th>${isNe ? 'किस्ता रकम' : 'Premium Amount'}</th><td>${formatCurrency(payment.amount, settings.currencySymbol)}</td></tr>
      <tr><th>${isNe ? 'विलम्ब शुल्क' : 'Late Fee'}</th><td>${formatCurrency(payment.lateFee, settings.currencySymbol)}</td></tr>
      <tr class="total-row"><th>${isNe ? 'जम्मा रकम' : 'Total Received'}</th><td>${formatCurrency(payment.totalPaid, settings.currencySymbol)}</td></tr>
    </table>
    <div class="disclaimer">${disclaimer}</div>
  `
  );
}

export function printDueList(
  items: DueItem[],
  settings: Settings,
  titleLabel = 'Due List'
): void {
  const rows = items
    .map((i) => {
      const name = settings.language === 'ne' && i.client.fullNameNe ? i.client.fullNameNe : i.client.fullName;
      return `<tr>
        <td>${escapeHtml(name)}<div class="sub">${escapeHtml(i.client.phone)}</div></td>
        <td>${escapeHtml(i.policy.policyNumber)}<div class="sub">${escapeHtml(i.policy.planName)}</div></td>
        <td>${escapeHtml(i.billingPeriodLabel)} (#${i.installmentNumber})</td>
        <td>${escapeHtml(formatDisplayDate(i.dueDate, settings.dateFormat, settings.language))}</td>
        <td>${formatCurrency(i.amount, settings.currencySymbol)}</td>
        <td>${escapeHtml(i.status)}</td>
      </tr>`;
    })
    .join('');

  const total = items.reduce((s, i) => s + i.amount, 0);

  openPrintableDocument(
    `BimaSaathi - ${titleLabel}`,
    `
    <div class="header">
      <div>
        <div class="brand">BimaSaathi · ${escapeHtml(titleLabel)}</div>
        <div class="sub">${escapeHtml(settings.agentName || 'Insurance Agent')} · ${escapeHtml(formatDisplayDate(getTodayAD(), settings.dateFormat, settings.language))}</div>
      </div>
      <span class="badge">${items.length} Policies</span>
    </div>
    <table>
      <thead>
        <tr>
          <th>Client</th>
          <th>Policy</th>
          <th>Period</th>
          <th>Due Date</th>
          <th>Amount</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="total-row" style="text-align:right;margin-top:16px;">Total: ${formatCurrency(total, settings.currencySymbol)}</p>
  `
  );
}

export function printQuote(
  quote: {
    planName: string;
    companyName?: string;
    age: number;
    termYears: number;
    sumAssured: number;
    monthly: number | null;
    quarterly: number | null;
    halfYearly: number | null;
    yearly: number;
    maturityTotal: number | null;
    surrenderEstimate: number | null;
    loanEstimate: number | null;
    lateFeeEstimate: number | null;
  },
  currencySymbol: string,
  language: Language,
  dateFormat: DateFormatMode,
  agentName?: string
): void {
  const notSet = language === 'ne' ? 'दर तोकिएको छैन' : 'Rate not set';
  const fmt = (v: number | null) => (v === null ? notSet : formatCurrency(v, currencySymbol));

  openPrintableDocument(
    `Insurance Estimate - ${quote.planName}`,
    `
    <div class="header">
      <div>
        <div class="brand">BimaSaathi · ${language === 'ne' ? 'बीमा अनुमान' : 'Insurance Estimate'}</div>
        <div class="sub">${escapeHtml(agentName || 'Insurance Agent')} · ${escapeHtml(formatDisplayDate(getTodayAD(), dateFormat, language))}</div>
      </div>
      <span class="badge">${language === 'ne' ? 'अनुमानित' : 'ESTIMATE ONLY'}</span>
    </div>
    <table>
      <tr><th>Plan</th><td>${escapeHtml(quote.planName)} ${quote.companyName ? '· ' + escapeHtml(quote.companyName) : ''}</td></tr>
      <tr><th>Age / Term</th><td>${quote.age} yrs / ${quote.termYears} yrs</td></tr>
      <tr><th>Sum Assured</th><td>${formatCurrency(quote.sumAssured, currencySymbol)}</td></tr>
      <tr><th>Monthly Premium</th><td>${fmt(quote.monthly)}</td></tr>
      <tr><th>Quarterly Premium</th><td>${fmt(quote.quarterly)}</td></tr>
      <tr><th>Half-Yearly Premium</th><td>${fmt(quote.halfYearly)}</td></tr>
      <tr class="total-row"><th>Yearly Premium</th><td>${fmt(quote.yearly)}</td></tr>
      <tr><th>Estimated Maturity</th><td>${fmt(quote.maturityTotal)}</td></tr>
      <tr><th>Estimated Surrender</th><td>${fmt(quote.surrenderEstimate)}</td></tr>
      <tr><th>Estimated Loan</th><td>${fmt(quote.loanEstimate)}</td></tr>
      <tr><th>Estimated Late Fee</th><td>${fmt(quote.lateFeeEstimate)}</td></tr>
    </table>
    <div class="disclaimer">
      ${language === 'ne'
        ? 'अस्वीकरण: यी सबै रकमहरू अभिकर्ताले प्रविष्ट गरेको दरमा आधारित अनुमान मात्र हुन्। वास्तविक रकम बीमा कम्पनीको आधिकारिक कोटेसन अनुसार हुनेछ।'
        : 'Disclaimer: All figures are estimates based on rates entered by the agent. Official premiums, bonuses, loans, and surrender values are determined solely by the insurance company.'}
    </div>
  `
  );
}
