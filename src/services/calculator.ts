import type { CalculatorRate, PaymentFrequency } from '../types';

export interface RiderInput {
  id: string;
  name: string;
  annualPremium: number;
}

export interface CalculatorInput {
  rate: CalculatorRate | null;
  age: number;
  termYears: number;
  sumAssured: number;
  completedYearsForEstimate: number;
  lateDays: number;
  riders: RiderInput[];
}

export interface PremiumBreakdown {
  annualBase: number;
  annualRiders: number;
  annualTotal: number;
  monthly: number | null;
  quarterly: number | null;
  halfYearly: number | null;
  yearly: number;
}

export interface CalculatorEstimate {
  rateAvailable: boolean;
  reason?: string;
  premiums: PremiumBreakdown | null;
  maturityEstimate: {
    sumAssured: number;
    estimatedBonus: number | null;
    totalMaturity: number | null;
  };
  surrenderEstimate: number | null;
  loanEstimate: number | null;
  lateFeeEstimate: number | null;
  frequencyFactorMissing: PaymentFrequency[];
}

/**
 * Pure estimate calculator.
 * Rule: NEVER invent insurance rates. If a rate table or factor is missing,
 * returns null for that field so the UI explicitly displays "Rate not set".
 */
export function calculateEstimate(input: CalculatorInput): CalculatorEstimate {
  const { rate, age, termYears, sumAssured, completedYearsForEstimate, lateDays, riders } = input;

  if (!rate) {
    return {
      rateAvailable: false,
      reason: 'no_rate_table',
      premiums: null,
      maturityEstimate: { sumAssured, estimatedBonus: null, totalMaturity: null },
      surrenderEstimate: null,
      loanEstimate: null,
      lateFeeEstimate: null,
      frequencyFactorMissing: [],
    };
  }

  // Lookup tabular rate per 1,000 sum assured: try exact age-term, fallback to term
  const exactKey = `${age}-${termYears}`;
  const termKey = `${termYears}`;
  const ratePer1000 =
    rate.tabularRatesPer1000[exactKey] ?? rate.tabularRatesPer1000[termKey] ?? null;

  if (ratePer1000 == null || Number.isNaN(ratePer1000) || ratePer1000 <= 0) {
    return {
      rateAvailable: false,
      reason: 'missing_age_term_rate',
      premiums: null,
      maturityEstimate: { sumAssured, estimatedBonus: null, totalMaturity: null },
      surrenderEstimate: null,
      loanEstimate: null,
      lateFeeEstimate: null,
      frequencyFactorMissing: [],
    };
  }

  const annualBase = (sumAssured / 1000) * ratePer1000;
  const annualRiders = riders.reduce((sum, r) => sum + Math.max(0, r.annualPremium || 0), 0);
  const annualTotal = annualBase + annualRiders;

  const missing: PaymentFrequency[] = [];
  const mf = rate.modalFactors;

  const monthly = mf.monthly != null && mf.monthly > 0 ? annualTotal * mf.monthly : null;
  if (monthly === null) missing.push('monthly');

  const quarterly = mf.quarterly != null && mf.quarterly > 0 ? annualTotal * mf.quarterly : null;
  if (quarterly === null) missing.push('quarterly');

  const halfYearly = mf.halfYearly != null && mf.halfYearly > 0 ? annualTotal * mf.halfYearly : null;
  if (halfYearly === null) missing.push('half-yearly');

  const yearly = mf.yearly != null && mf.yearly > 0 ? annualTotal * mf.yearly : annualTotal;

  // Maturity estimate (only if bonus rate set)
  const estimatedBonus =
    rate.bonusRatePer1000 != null && rate.bonusRatePer1000 >= 0
      ? (sumAssured / 1000) * rate.bonusRatePer1000 * termYears
      : null;

  const totalMaturity = estimatedBonus !== null ? sumAssured + estimatedBonus : null;

  // Surrender estimate (only if factor for completed years is set)
  const surrenderPct =
    rate.surrenderFactorByYear?.[String(completedYearsForEstimate)] ?? null;
  const totalPaidEstimate = annualBase * completedYearsForEstimate;
  const surrenderEstimate =
    surrenderPct != null && surrenderPct >= 0
      ? totalPaidEstimate * (surrenderPct / 100)
      : null;

  // Loan estimate (only if surrender estimate and loan % are both available)
  const loanEstimate =
    surrenderEstimate !== null &&
    rate.loanPercentOfSurrender != null &&
    rate.loanPercentOfSurrender >= 0
      ? surrenderEstimate * (rate.loanPercentOfSurrender / 100)
      : null;

  // Late fee estimate (only if annual late fee % is set)
  const lateFeeEstimate =
    rate.lateFeeAnnualPercent != null && rate.lateFeeAnnualPercent >= 0 && lateDays > 0
      ? annualTotal * (rate.lateFeeAnnualPercent / 100) * (lateDays / 365)
      : rate.lateFeeAnnualPercent != null && lateDays <= 0
        ? 0
        : null;

  return {
    rateAvailable: true,
    premiums: {
      annualBase: Math.round(annualBase),
      annualRiders: Math.round(annualRiders),
      annualTotal: Math.round(annualTotal),
      monthly: monthly !== null ? Math.round(monthly) : null,
      quarterly: quarterly !== null ? Math.round(quarterly) : null,
      halfYearly: halfYearly !== null ? Math.round(halfYearly) : null,
      yearly: Math.round(yearly),
    },
    maturityEstimate: {
      sumAssured,
      estimatedBonus: estimatedBonus !== null ? Math.round(estimatedBonus) : null,
      totalMaturity: totalMaturity !== null ? Math.round(totalMaturity) : null,
    },
    surrenderEstimate: surrenderEstimate !== null ? Math.round(surrenderEstimate) : null,
    loanEstimate: loanEstimate !== null ? Math.round(loanEstimate) : null,
    lateFeeEstimate: lateFeeEstimate !== null ? Math.round(lateFeeEstimate) : null,
    frequencyFactorMissing: missing,
  };
}
