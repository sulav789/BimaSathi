/**
 * Core data model for BimaSaathi (Nepal Life Insurance Agent App).
 *
 * Rules:
 * - Every persisted record includes id, createdAt, updatedAt, deletedAt.
 * - deletedAt is null for active records and an ISO timestamp string for
 *   soft-deleted records (tombstones prevent old backups from resurrecting items).
 * - All dates are stored in AD (YYYY-MM-DD for calendar dates, ISO 8601 UTC for timestamps).
 * - Display layer converts AD <-> Nepali BS offline.
 */

export const SCHEMA_VERSION = 1;

export type ISODateString = string; // YYYY-MM-DD
export type ISOTimestamp = string;  // Full ISO 8601 timestamp

export interface BaseRecord {
  id: string;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
  deletedAt: ISOTimestamp | null;
}

export type PaymentFrequency = 'monthly' | 'quarterly' | 'half-yearly' | 'yearly';

export type PolicyStatus = 'active' | 'grace' | 'lapsed' | 'matured' | 'surrendered';

export type DueStatus = 'overdue' | 'grace' | 'due_today' | 'due_soon' | 'upcoming' | 'lapsed' | 'paid';

export type Language = 'en' | 'ne';
export type DateFormatMode = 'AD' | 'BS' | 'BOTH';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface Client extends BaseRecord {
  fullName: string;
  fullNameNe?: string;
  phone: string;
  secondaryPhone?: string;
  email?: string;
  address?: string;
  dateOfBirth?: ISODateString; // AD
  occupation?: string;
  nomineeName?: string;
  nomineeRelation?: string;
  notes?: string;
}

export interface PolicyRider {
  id: string;
  name: string;
  sumAssured: number;
  annualPremium: number;
}

export interface Policy extends BaseRecord {
  clientId: string;
  policyNumber: string;
  companyName: string;
  planName: string;
  planCode?: string;
  sumAssured: number;
  premiumAmount: number; // Per installment
  frequency: PaymentFrequency;
  termYears: number;
  premiumPayingTermYears?: number;
  startDate: ISODateString;   // AD
  nextDueDate: ISODateString; // AD (computed & updated on Mark Paid)
  maturityDate?: ISODateString; // AD
  gracePeriodDays?: number; // Override global setting if set
  status: PolicyStatus;
  installmentsPaid: number;
  riders: PolicyRider[];
  notes?: string;
}

export interface Payment extends BaseRecord {
  policyId: string;
  clientId: string;
  amount: number;
  lateFee: number;
  totalPaid: number;
  paidDate: ISODateString;        // AD
  dueDateForPeriod: ISODateString; // AD
  billingPeriodLabel: string;     // e.g. "2026-12" or "2026 Q4"
  installmentNumber: number;
  previousNextDueDate: ISODateString; // For reliable Undo
  previousInstallmentsPaid: number;   // For reliable Undo
  previousPolicyStatus: PolicyStatus; // For reliable Undo
  method?: 'cash' | 'bank' | 'esewa' | 'khalti' | 'connectips' | 'cheque' | 'other';
  referenceNo?: string;
  receiptNumber: string;
  notes?: string;
}

export interface Target extends BaseRecord {
  title: string;
  periodType: 'single_month' | 'range';
  startMonth: string; // YYYY-MM (AD)
  endMonth: string;   // YYYY-MM (AD)
  policyCountTarget: number;
  premiumTarget: number;
  commissionTarget?: number;
  renewalPremiumTarget?: number;
  notes?: string;
}

export interface PinConfig {
  enabled: boolean;
  salt: string;         // Hex-encoded random salt
  hash: string;         // Hex-encoded SHA-256 salted hash
  autoLockMinutes: number; // 0 = immediate/on background, 1, 5, 15, 30
  length?: number;      // 4 to 6 digits (undefined for legacy PINs)
}

export interface MessageTemplates {
  en: string;
  ne: string;
}

export interface Settings extends BaseRecord {
  // Singleton record uses id = 'app-settings'
  agentName: string;
  agentPhone: string;
  agencyCode?: string;
  companyName?: string;
  currency: string;         // e.g. 'NPR'
  currencySymbol: string;   // e.g. 'Rs.'
  dateFormat: DateFormatMode;
  language: Language;
  theme: ThemeMode;
  defaultGracePeriodDays: number;
  dueSoonDays: number;      // e.g. 7
  reminderTime: string;     // HH:mm e.g. "09:00"
  notificationsEnabled: boolean;
  pin: PinConfig;
  messageTemplates: MessageTemplates;
  lastExternalExportAt: ISOTimestamp | null;
  lastAutoBackupAt: ISOTimestamp | null;
}

/**
 * Calculator rate entry supplied strictly by the agent.
 * No insurance rates are ever invented or hardcoded.
 */
export interface CalculatorRate extends BaseRecord {
  planName: string;
  planCode?: string;
  companyName?: string;
  minAge: number;
  maxAge: number;
  minTerm: number;
  maxTerm: number;
  /** Rate per 1,000 sum assured, keyed by `${age}-${term}` or `${term}` */
  tabularRatesPer1000: Record<string, number>;
  /** Frequency modal factors (multipliers on annual premium) */
  modalFactors: {
    monthly?: number;
    quarterly?: number;
    halfYearly?: number;
    yearly?: number;
  };
  /** Reversionary bonus rate per 1,000 sum assured per year (optional) */
  bonusRatePer1000?: number;
  /** Loan percentage of surrender value (0-100, optional) */
  loanPercentOfSurrender?: number;
  /** Surrender value percentage by completed years (optional) */
  surrenderFactorByYear?: Record<string, number>;
  /** Late fee annual interest percentage (optional) */
  lateFeeAnnualPercent?: number;
  notes?: string;
}

export interface AppDatabaseRecords {
  clients: Client[];
  policies: Policy[];
  payments: Payment[];
  targets: Target[];
  settings: Settings[];
  calculatorRates: CalculatorRate[];
}

export type CollectionName = keyof AppDatabaseRecords;

export const COLLECTION_NAMES: CollectionName[] = [
  'clients',
  'policies',
  'payments',
  'targets',
  'settings',
  'calculatorRates',
];

export interface BackupPayload {
  schemaVersion: number;
  appName: string;
  exportedAt: ISOTimestamp;
  records: AppDatabaseRecords;
}

export interface BackupSnapshot {
  id: string;
  createdAt: ISOTimestamp;
  reason: 'auto' | 'manual' | 'pre-import' | 'daily';
  dayKey: string; // YYYY-MM-DD (AD)
  sizeBytes: number;
  payload: BackupPayload;
}

export type BackupStatusState = 'idle' | 'saving' | 'backed_up' | 'failed';

export interface BackupStatus {
  state: BackupStatusState;
  lastSavedAt: ISOTimestamp | null;
  error: string | null;
  externalExportOverdue: boolean;
  daysSinceExternalExport: number | null;
}

export interface MergeSummary {
  collection: CollectionName;
  added: number;
  updated: number;
  keptLocal: number;
  tombstonesApplied: number;
  unchanged: number;
}

export interface MergeResult {
  merged: AppDatabaseRecords;
  summaries: MergeSummary[];
  totalAdded: number;
  totalUpdated: number;
  totalTombstonesApplied: number;
}

export interface DueItem {
  policy: Policy;
  client: Client;
  dueDate: ISODateString;
  graceEndDate: ISODateString;
  daysUntilDue: number;     // Negative if overdue
  daysPastGrace: number;    // > 0 if lapsed past grace period
  installmentNumber: number;
  billingPeriodLabel: string;
  amount: number;
  lateFee: number | null;   // null when rate not set
  status: DueStatus;
}

export interface DashboardSummary {
  overdueGraceCount: number;
  overdueGraceTotal: number;
  dueTodayCount: number;
  dueTodayTotal: number;
  dueIn7DaysCount: number;
  dueIn7DaysTotal: number;
  lapsedCount: number;
  lapsedTotal: number;
  collectedThisMonth: number;
  activePoliciesCount: number;
  activeClientsCount: number;
}

export const DEFAULT_MESSAGE_TEMPLATES: MessageTemplates = {
  en: 'Namaste {{name}}, your life insurance premium for policy {{policyNumber}} ({{period}}) is due on {{dueDate}}. Amount: {{amount}}. Please let me know once paid or if you need any help. - {{agentName}}',
  ne: 'नमस्ते {{name}}, तपाईंको जीवन बीमा पोलिसी {{policyNumber}} ({{period}}) को किस्ता मिति {{dueDate}} मा भुक्तानी गर्नुपर्नेछ। रकम: {{amount}}। भुक्तानी भएपछि वा कुनै सहयोग चाहिएमा जानकारी गराउनुहोला। - {{agentName}}',
};

export const SETTINGS_ID = 'app-settings';

export function createDefaultSettings(now = new Date().toISOString()): Settings {
  return {
    id: SETTINGS_ID,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    agentName: '',
    agentPhone: '',
    agencyCode: '',
    companyName: '',
    currency: 'NPR',
    currencySymbol: 'Rs.',
    dateFormat: 'BS',
    language: 'en',
    theme: 'light',
    defaultGracePeriodDays: 30,
    dueSoonDays: 7,
    reminderTime: '09:00',
    notificationsEnabled: true,
    pin: {
      enabled: false,
      salt: '',
      hash: '',
      autoLockMinutes: 5,
    },
    messageTemplates: { ...DEFAULT_MESSAGE_TEMPLATES },
    lastExternalExportAt: null,
    lastAutoBackupAt: null,
  };
}
