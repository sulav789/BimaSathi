import { describe, expect, it } from 'vitest';
import { calculateEstimate } from '../calculator';
import type { CalculatorRate } from '../../types';

const sampleRate: CalculatorRate = {
  id: 'rate-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
  planName: 'Test Endowment',
  minAge: 18,
  maxAge: 60,
  minTerm: 10,
  maxTerm: 30,
  tabularRatesPer1000: { '30-15': 68 },
  modalFactors: { monthly: 0.089, quarterly: 0.26, halfYearly: 0.51, yearly: 1 },
  bonusRatePer1000: 65,
  surrenderFactorByYear: { '3': 30 },
  loanPercentOfSurrender: 80,
  lateFeeAnnualPercent: 10,
};

describe('calculator service', () => {
  it('returns rateAvailable=false when no rate table is provided (never invents rates)', () => {
    const res = calculateEstimate({
      rate: null,
      age: 30,
      termYears: 15,
      sumAssured: 1000000,
      completedYearsForEstimate: 3,
      lateDays: 10,
      riders: [],
    });
    expect(res.rateAvailable).toBe(false);
    expect(res.premiums).toBeNull();
    expect(res.maturityEstimate.totalMaturity).toBeNull();
    expect(res.surrenderEstimate).toBeNull();
    expect(res.loanEstimate).toBeNull();
    expect(res.lateFeeEstimate).toBeNull();
  });

  it('computes modal premiums, maturity, surrender, loan, and late fee from agent-entered rates', () => {
    const res = calculateEstimate({
      rate: sampleRate,
      age: 30,
      termYears: 15,
      sumAssured: 1000000,
      completedYearsForEstimate: 3,
      lateDays: 365,
      riders: [{ id: 'r1', name: 'ADB', annualPremium: 2000 }],
    });
    expect(res.rateAvailable).toBe(true);
    expect(res.premiums?.annualBase).toBe(68000);
    expect(res.premiums?.annualTotal).toBe(70000);
    expect(res.premiums?.monthly).toBe(Math.round(70000 * 0.089));
    expect(res.maturityEstimate.estimatedBonus).toBe(975000);
    expect(res.maturityEstimate.totalMaturity).toBe(1975000);
    // 3 yrs * 68000 * 30% = 61200
    expect(res.surrenderEstimate).toBe(61200);
    // 80% of 61200 = 48960
    expect(res.loanEstimate).toBe(48960);
    // 10% annual on 70000 for 365 days = 7000
    expect(res.lateFeeEstimate).toBe(7000);
  });
});
