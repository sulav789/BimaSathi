import NepaliDate from 'nepali-date-converter';
import type {
  Client,
  DashboardSummary,
  DateFormatMode,
  DueItem,
  DueStatus,
  ISODateString,
  Language,
  Payment,
  PaymentFrequency,
  Policy,
  PolicyStatus,
} from '../types';

const MS_PER_DAY = 86_400_000;

/** Parse YYYY-MM-DD safely into UTC calendar components to avoid timezone drift. */
export function parseISODate(dateStr: ISODateString): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid ISO date string: "${dateStr}"`);
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    throw new Error(`Out-of-range calendar date: "${dateStr}"`);
  }
  return { y, m, d };
}

export function formatISODateParts(y: number, m: number, d: number): ISODateString {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function getTodayAD(now: Date = new Date()): ISODateString {
  return formatISODateParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function daysInMonthAD(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function toUTCEpochDays(dateStr: ISODateString): number {
  const { y, m, d } = parseISODate(dateStr);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/** Returns b - a in whole calendar days. Positive if b is after a. */
export function diffDaysAD(fromDate: ISODateString, toDate: ISODateString): number {
  return toUTCEpochDays(toDate) - toUTCEpochDays(fromDate);
}

export function addDaysAD(dateStr: ISODateString, days: number): ISODateString {
  const { y, m, d } = parseISODate(dateStr);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return formatISODateParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Adds months while preserving anchor day-of-month when possible, clamping to month-end.
 * Example: start 2025-01-31 + 1 month -> 2025-02-28.
 * Anchor 31 + 2 months -> 2025-03-31 (not 2025-03-28!).
 */
export function addMonthsWithAnchor(
  anchorDate: ISODateString,
  monthsToAdd: number
): ISODateString {
  const { y, m, d } = parseISODate(anchorDate);
  const totalMonths = (y * 12 + (m - 1)) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = daysInMonthAD(targetYear, targetMonth);
  return formatISODateParts(targetYear, targetMonth, Math.min(d, maxDay));
}

export function frequencyToMonths(frequency: PaymentFrequency): number {
  switch (frequency) {
    case 'monthly':
      return 1;
    case 'quarterly':
      return 3;
    case 'half-yearly':
      return 6;
    case 'yearly':
      return 12;
  }
}

/**
 * Computes the due date for a given 0-based installment offset from policy startDate.
 * Uses the policy startDate as anchor so month-end dates (e.g. Jan 31) recover on Mar 31.
 */
export function computeDueDateForOffset(
  startDate: ISODateString,
  frequency: PaymentFrequency,
  installmentsPaid: number
): ISODateString {
  const step = frequencyToMonths(frequency);
  return addMonthsWithAnchor(startDate, installmentsPaid * step);
}

/** Advances a policy's next due date by exactly one period using startDate as month-end anchor. */
export function computeNextDueDate(
  startDate: ISODateString,
  frequency: PaymentFrequency,
  currentInstallmentsPaid: number
): ISODateString {
  return computeDueDateForOffset(startDate, frequency, currentInstallmentsPaid + 1);
}

/** Offline AD -> Nepali BS conversion string (YYYY-MM-DD). */
export function adToBS(dateStr: ISODateString): string {
  try {
    const { y, m, d } = parseISODate(dateStr);
    const jsDate = new Date(y, m - 1, d);
    const bs = new NepaliDate(jsDate);
    return bs.format('YYYY-MM-DD');
  } catch {
    return dateStr;
  }
}

/** Offline Nepali BS -> AD conversion string (YYYY-MM-DD). */
export function bsToAD(bsDateStr: string): ISODateString {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(bsDateStr.trim());
  if (!match) {
    throw new Error(`Invalid BS date string: "${bsDateStr}"`);
  }
  const np = new NepaliDate(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const jsDate = np.toJsDate();
  return formatISODateParts(jsDate.getFullYear(), jsDate.getMonth() + 1, jsDate.getDate());
}

const BS_MONTHS_EN = [
  'Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Aswin',
  'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra',
];

const BS_MONTHS_NE = [
  'वैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज',
  'कात्तिक', 'मंसिर', 'पुस', 'माघ', 'फागुन', 'चैत',
];

const AD_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatDisplayDate(
  dateAD: ISODateString,
  mode: DateFormatMode = 'AD',
  language: Language = 'en'
): string {
  if (!dateAD) return '-';
  try {
    const { y, m, d } = parseISODate(dateAD);
    const adLabel = `${AD_MONTHS_SHORT[m - 1]} ${d}, ${y}`;

    if (mode === 'AD') return adLabel;

    const jsDate = new Date(y, m - 1, d);
    const bs = new NepaliDate(jsDate);
    const bsMonthName = language === 'ne' ? BS_MONTHS_NE[bs.getMonth()] : BS_MONTHS_EN[bs.getMonth()];
    const bsLabel = `${bsMonthName} ${bs.getDate()}, ${bs.getYear()}`;

    if (mode === 'BS') return `${bsLabel} BS`;
    return `${bsLabel} BS (${adLabel})`;
  } catch {
    return dateAD;
  }
}

export function formatBillingPeriod(
  dueDateAD: ISODateString,
  frequency: PaymentFrequency,
  dateFormat: DateFormatMode = 'AD',
  language: Language = 'en'
): string {
  try {
    const { y, m, d } = parseISODate(dueDateAD);
    if (dateFormat === 'BS' || dateFormat === 'BOTH') {
      const bs = new NepaliDate(new Date(y, m - 1, d));
      const bsMonth = language === 'ne' ? BS_MONTHS_NE[bs.getMonth()] : BS_MONTHS_EN[bs.getMonth()];
      const bsYear = bs.getYear();
      if (frequency === 'monthly') return `${bsMonth} ${bsYear}`;
      if (frequency === 'yearly') return `${bsYear} BS`;
      if (frequency === 'half-yearly') {
        const half = bs.getMonth() < 6 ? (language === 'ne' ? 'अर्धवार्षिक १' : 'H1') : (language === 'ne' ? 'अर्धवार्षिक २' : 'H2');
        return `${half} ${bsYear}`;
      }
      const q = Math.floor(bs.getMonth() / 3) + 1;
      return `Q${q} ${bsYear}`;
    }

    if (frequency === 'monthly') return `${AD_MONTHS_SHORT[m - 1]} ${y}`;
    if (frequency === 'yearly') return `${y}`;
    if (frequency === 'half-yearly') return `${m <= 6 ? 'H1' : 'H2'} ${y}`;
    const q = Math.floor((m - 1) / 3) + 1;
    return `Q${q} ${y}`;
  } catch {
    return dueDateAD;
  }
}

/**
 * Estimates late fee ONLY when agent has configured an annual interest percentage.
 * Returns null if no rate is set (never invent rates).
 */
export function estimateLateFee(
  amount: number,
  daysOverdue: number,
  annualRatePercent?: number | null
): number | null {
  if (annualRatePercent == null || Number.isNaN(annualRatePercent) || annualRatePercent < 0) {
    return null;
  }
  if (daysOverdue <= 0 || amount <= 0) return 0;
  return Math.round((amount * (annualRatePercent / 100) * (daysOverdue / 365)) * 100) / 100;
}

export function classifyDueStatus(
  policy: Policy,
  daysUntilDue: number,
  gracePeriodDays: number,
  dueSoonDays: number
): DueStatus {
  if (policy.status === 'matured' || policy.status === 'surrendered') {
    return 'paid';
  }
  if (policy.status === 'lapsed') {
    return 'lapsed';
  }
  if (daysUntilDue < -gracePeriodDays) {
    return 'lapsed';
  }
  if (daysUntilDue < 0) {
    return 'overdue';
  }
  if (daysUntilDue === 0) {
    return 'due_today';
  }
  if (daysUntilDue <= dueSoonDays) {
    return 'due_soon';
  }
  return 'upcoming';
}

export function computeDueItem(
  policy: Policy,
  client: Client,
  options: {
    today?: ISODateString;
    defaultGracePeriodDays?: number;
    dueSoonDays?: number;
    dateFormat?: DateFormatMode;
    language?: Language;
    lateFeeAnnualPercent?: number | null;
  } = {}
): DueItem {
  const today = options.today ?? getTodayAD();
  const rawGrace = policy.gracePeriodDays ?? options.defaultGracePeriodDays ?? 30;
  const graceDays = Number.isFinite(rawGrace) && rawGrace >= 0 ? Math.floor(rawGrace) : 30;
  const rawDueSoon = options.dueSoonDays ?? 7;
  const dueSoonDays = Number.isFinite(rawDueSoon) && rawDueSoon >= 0 ? Math.floor(rawDueSoon) : 7;
  const dateFormat = options.dateFormat ?? 'AD';
  const language = options.language ?? 'en';

  const dueDate =
    typeof policy.nextDueDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(policy.nextDueDate)
      ? policy.nextDueDate.slice(0, 10)
      : today;

  let graceEndDate = dueDate;
  let daysUntilDue = 0;
  try {
    graceEndDate = addDaysAD(dueDate, graceDays);
    daysUntilDue = diffDaysAD(today, dueDate);
  } catch {
    graceEndDate = dueDate;
    daysUntilDue = 0;
  }

  const daysOverdue = daysUntilDue < 0 ? Math.abs(daysUntilDue) : 0;
  const daysPastGrace = daysOverdue > graceDays ? daysOverdue - graceDays : 0;
  const status = classifyDueStatus(policy, daysUntilDue, graceDays, dueSoonDays);
  const installmentNumber = (Number.isFinite(policy.installmentsPaid) ? policy.installmentsPaid : 0) + 1;
  const amount = Number.isFinite(policy.premiumAmount) ? policy.premiumAmount : 0;
  const billingPeriodLabel = formatBillingPeriod(dueDate, policy.frequency, dateFormat, language);
  const lateFee = daysOverdue > 0
    ? estimateLateFee(amount, daysOverdue, options.lateFeeAnnualPercent)
    : 0;

  return {
    policy,
    client,
    dueDate,
    graceEndDate,
    daysUntilDue,
    daysPastGrace,
    installmentNumber,
    billingPeriodLabel,
    amount,
    lateFee,
    status,
  };
}

export function computeDashboardSummary(
  dueItems: DueItem[],
  payments: Payment[],
  activePoliciesCount: number,
  activeClientsCount: number,
  today: ISODateString = getTodayAD()
): DashboardSummary {
  const currentMonthPrefix = today.slice(0, 7); // YYYY-MM

  let overdueGraceCount = 0;
  let overdueGraceTotal = 0;
  let dueTodayCount = 0;
  let dueTodayTotal = 0;
  let dueIn7DaysCount = 0;
  let dueIn7DaysTotal = 0;
  let lapsedCount = 0;
  let lapsedTotal = 0;

  for (const item of dueItems) {
    if (item.status === 'overdue' || item.status === 'grace') {
      overdueGraceCount++;
      overdueGraceTotal += item.amount;
    } else if (item.status === 'due_today') {
      dueTodayCount++;
      dueTodayTotal += item.amount;
    } else if (item.status === 'due_soon') {
      dueIn7DaysCount++;
      dueIn7DaysTotal += item.amount;
    } else if (item.status === 'lapsed') {
      lapsedCount++;
      lapsedTotal += item.amount;
    }
  }

  let collectedThisMonth = 0;
  for (const payment of payments) {
    if (payment.deletedAt) continue;
    if (payment.paidDate.startsWith(currentMonthPrefix)) {
      collectedThisMonth += payment.totalPaid;
    }
  }

  return {
    overdueGraceCount,
    overdueGraceTotal,
    dueTodayCount,
    dueTodayTotal,
    dueIn7DaysCount,
    dueIn7DaysTotal,
    lapsedCount,
    lapsedTotal,
    collectedThisMonth,
    activePoliciesCount,
    activeClientsCount,
  };
}

export function generateReceiptNumber(dateAD: ISODateString, sequence = 1): string {
  const compact = dateAD.replace(/-/g, '');
  return `ACK-${compact}-${String(sequence).padStart(3, '0')}`;
}

export interface MarkPaidResult {
  updatedPolicy: Policy;
  payment: Payment;
}

/**
 * Pure transition: records a payment and advances policy.nextDueDate by one period.
 * Stores previous state on the Payment record so Undo is exact and lossless.
 */
export function markPaidTransition(
  policy: Policy,
  params: {
    paymentId: string;
    paidDate?: ISODateString;
    lateFee?: number;
    method?: Payment['method'];
    referenceNo?: string;
    notes?: string;
    receiptNumber?: string;
    dateFormat?: DateFormatMode;
    language?: Language;
    now?: string;
  }
): MarkPaidResult {
  const now = params.now ?? new Date().toISOString();
  const paidDate = params.paidDate ?? getTodayAD(new Date(now));
  const lateFee = Math.max(0, params.lateFee ?? 0);
  const installmentNumber = policy.installmentsPaid + 1;
  const nextDueDate = computeNextDueDate(
    policy.startDate,
    policy.frequency,
    policy.installmentsPaid
  );
  const billingPeriodLabel = formatBillingPeriod(
    policy.nextDueDate,
    policy.frequency,
    params.dateFormat ?? 'AD',
    params.language ?? 'en'
  );

  const payment: Payment = {
    id: params.paymentId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    policyId: policy.id,
    clientId: policy.clientId,
    amount: policy.premiumAmount,
    lateFee,
    totalPaid: policy.premiumAmount + lateFee,
    paidDate,
    dueDateForPeriod: policy.nextDueDate,
    billingPeriodLabel,
    installmentNumber,
    previousNextDueDate: policy.nextDueDate,
    previousInstallmentsPaid: policy.installmentsPaid,
    previousPolicyStatus: policy.status,
    method: params.method ?? 'cash',
    referenceNo: params.referenceNo,
    receiptNumber: params.receiptNumber ?? generateReceiptNumber(paidDate, installmentNumber),
    notes: params.notes,
  };

  const nextStatus: PolicyStatus =
    policy.status === 'grace' || policy.status === 'lapsed' ? 'active' : policy.status;

  const updatedPolicy: Policy = {
    ...policy,
    nextDueDate,
    installmentsPaid: installmentNumber,
    status: nextStatus,
    updatedAt: now,
  };

  return { updatedPolicy, payment };
}

/**
 * Pure transition: soft-deletes the payment and restores the policy's exact prior state.
 */
export function undoPaymentTransition(
  policy: Policy,
  payment: Payment,
  now: string = new Date().toISOString()
): { updatedPolicy: Policy; deletedPayment: Payment } {
  const updatedPolicy: Policy = {
    ...policy,
    nextDueDate: payment.previousNextDueDate,
    installmentsPaid: payment.previousInstallmentsPaid,
    status: payment.previousPolicyStatus,
    updatedAt: now,
  };

  const deletedPayment: Payment = {
    ...payment,
    deletedAt: now,
    updatedAt: now,
  };

  return { updatedPolicy, deletedPayment };
}
