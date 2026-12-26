import presetsData from '../data/nepalRatePresets.json';
import type { CalculatorRate } from '../types';

export interface PresetPlanRaw {
  id: string;
  planName: string;
  company: string;
  category: string;
  sourceFiscalYear: string;
  isVerified: boolean;
  tabularRatesVerified: boolean;
  monthlyFactor: number | null;
  quarterlyFactor: number | null;
  halfYearlyFactor: number | null;
  bonusPer1000Default?: number;
  bonusPer1000ByTerm?: Record<string, number>;
  bonusPer1000ByTermRange?: Record<string, number>;
  bonusPer1000ByPPT?: Record<string, number>;
  bonusPer1000Range?: { min: number; max: number };
  guaranteedAdditionPer1000ByTermRange?: Record<string, number>;
  bonusPer1000ByPlan?: Record<string, { min: number; max: number }>;
  listedPremiumRangePer1000?: { min: number; max: number } | null;
  loanPercentOfSurrender: number | null;
  minCompletedYearsForLoanOrSurrender?: number;
  lateFeeAnnualPercent: number | null;
}

export interface OtherInsurerBonusRange {
  company: string;
  sourceFiscalYear: string;
  bonusPer1000Range: { min: number; max: number };
  notes: string;
}

export const NEPAL_PRESET_PLANS: PresetPlanRaw[] = presetsData.plans as PresetPlanRaw[];
export const NEPAL_OTHER_INSURERS: OtherInsurerBonusRange[] =
  presetsData.otherInsurersBonusRanges as OtherInsurerBonusRange[];
export const NEPAL_PRESET_NOTE: string = presetsData.note;

/** Extracts a representative verified bonus rate (or undefined for non-participating/range-only). */
export function extractPresetBonusRate(plan: PresetPlanRaw): number | undefined {
  if (typeof plan.bonusPer1000Default === 'number') {
    return plan.bonusPer1000Default;
  }
  if (plan.bonusPer1000ByTerm) {
    const vals = Object.values(plan.bonusPer1000ByTerm);
    if (vals.length > 0) return vals[Math.floor(vals.length / 2)];
  }
  if (plan.bonusPer1000ByTermRange) {
    const vals = Object.values(plan.bonusPer1000ByTermRange);
    if (vals.length > 0) return vals[0];
  }
  if (plan.bonusPer1000ByPPT) {
    const vals = Object.values(plan.bonusPer1000ByPPT);
    if (vals.length > 0) return vals[Math.floor(vals.length / 2)];
  }
  if (plan.bonusPer1000Range) {
    return Math.round((plan.bonusPer1000Range.min + plan.bonusPer1000Range.max) / 2);
  }
  if (plan.guaranteedAdditionPer1000ByTermRange) {
    const vals = Object.values(plan.guaranteedAdditionPer1000ByTermRange);
    if (vals.length > 0) return vals[0];
  }
  return undefined;
}

export function buildPresetSummaryNote(plan: PresetPlanRaw): string {
  const parts = [`${plan.category} (${plan.sourceFiscalYear})`];
  if (plan.listedPremiumRangePer1000) {
    parts.push(
      `Listed premium range: Rs. ${plan.listedPremiumRangePer1000.min}–${plan.listedPremiumRangePer1000.max} per 1,000`
    );
  }
  if (!plan.tabularRatesVerified) {
    parts.push('Tabular age-term rates not pre-filled — enter from official brochure.');
  }
  return parts.join(' · ');
}

export function presetToCalculatorRate(
  plan: PresetPlanRaw
): Omit<CalculatorRate, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> {
  return {
    planName: plan.planName,
    planCode: plan.id,
    companyName: plan.company,
    minAge: 18,
    maxAge: 65,
    minTerm: 5,
    maxTerm: 40,
    tabularRatesPer1000: {},
    modalFactors: {
      monthly: plan.monthlyFactor ?? undefined,
      quarterly: plan.quarterlyFactor ?? undefined,
      halfYearly: plan.halfYearlyFactor ?? undefined,
      yearly: 1,
    },
    bonusRatePer1000: extractPresetBonusRate(plan),
    loanPercentOfSurrender: plan.loanPercentOfSurrender ?? undefined,
    surrenderFactorByYear: {},
    lateFeeAnnualPercent: plan.lateFeeAnnualPercent ?? undefined,
    notes: buildPresetSummaryNote(plan),
  };
}
