import { describe, expect, it } from 'vitest';
import {
  addMonthsWithAnchor,
  adToBS,
  bsToAD,
  computeDueItem,
  computeNextDueDate,
  estimateLateFee,
  markPaidTransition,
  undoPaymentTransition,
} from '../dueDates';
import type { Client, Policy } from '../../types';

const sampleClient: Client = {
  id: 'c-1',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  deletedAt: null,
  fullName: 'Sita Sharma',
  phone: '9841234567',
};

const samplePolicy: Policy = {
  id: 'p-1',
  createdAt: '2025-01-31T00:00:00.000Z',
  updatedAt: '2025-01-31T00:00:00.000Z',
  deletedAt: null,
  clientId: 'c-1',
  policyNumber: 'NLIC-100201',
  companyName: 'Nepal Life',
  planName: 'Surakshit Jeevan',
  sumAssured: 1000000,
  premiumAmount: 10000,
  frequency: 'monthly',
  termYears: 15,
  startDate: '2025-01-31',
  nextDueDate: '2025-01-31',
  status: 'active',
  installmentsPaid: 0,
  riders: [],
};

describe('dueDates service', () => {
  it('handles month-end clamping and recovers anchor day', () => {
    // Jan 31 + 1 month = Feb 28 (non-leap year 2025)
    expect(addMonthsWithAnchor('2025-01-31', 1)).toBe('2025-02-28');
    // Jan 31 + 2 months = Mar 31 (anchor preserved!)
    expect(addMonthsWithAnchor('2025-01-31', 2)).toBe('2025-03-31');
    // Leap year 2024: Jan 31 + 1 month = Feb 29
    expect(addMonthsWithAnchor('2024-01-31', 1)).toBe('2024-02-29');
    // Apr 30 is 30-day month
    expect(addMonthsWithAnchor('2025-01-31', 3)).toBe('2025-04-30');
  });

  it('computes next due date by frequency', () => {
    expect(computeNextDueDate('2025-01-31', 'monthly', 0)).toBe('2025-02-28');
    expect(computeNextDueDate('2025-01-31', 'monthly', 1)).toBe('2025-03-31');
    expect(computeNextDueDate('2025-01-15', 'quarterly', 0)).toBe('2025-04-15');
    expect(computeNextDueDate('2025-01-15', 'half-yearly', 0)).toBe('2025-07-15');
    expect(computeNextDueDate('2025-01-15', 'yearly', 0)).toBe('2026-01-15');
  });

  it('round-trips AD <-> BS offline conversion', () => {
    const ad = '2026-04-14';
    const bs = adToBS(ad);
    expect(bs).toMatch(/^2083-01-01$/);
    expect(bsToAD(bs)).toBe(ad);
  });

  it('returns null for late fee when agent has not set a rate', () => {
    expect(estimateLateFee(10000, 15, undefined)).toBeNull();
    expect(estimateLateFee(10000, 15, null)).toBeNull();
    const fee = estimateLateFee(10000, 365, 10);
    expect(fee).toBe(1000);
  });

  it('classifies overdue, due today, due soon, and lapsed statuses', () => {
    const overdue = computeDueItem(
      { ...samplePolicy, nextDueDate: '2026-12-16' },
      sampleClient,
      { today: '2026-12-26', defaultGracePeriodDays: 30, dueSoonDays: 7 }
    );
    expect(overdue.status).toBe('overdue');
    expect(overdue.daysUntilDue).toBe(-10);
    expect(overdue.lateFee).toBeNull();

    const dueToday = computeDueItem(
      { ...samplePolicy, nextDueDate: '2026-12-26' },
      sampleClient,
      { today: '2026-12-26', defaultGracePeriodDays: 30, dueSoonDays: 7 }
    );
    expect(dueToday.status).toBe('due_today');

    const dueSoon = computeDueItem(
      { ...samplePolicy, nextDueDate: '2026-12-31' },
      sampleClient,
      { today: '2026-12-26', defaultGracePeriodDays: 30, dueSoonDays: 7 }
    );
    expect(dueSoon.status).toBe('due_soon');
    expect(dueSoon.daysUntilDue).toBe(5);

    const lapsed = computeDueItem(
      { ...samplePolicy, nextDueDate: '2026-11-10' },
      sampleClient,
      { today: '2026-12-26', defaultGracePeriodDays: 30, dueSoonDays: 7 }
    );
    expect(lapsed.status).toBe('lapsed');
    expect(lapsed.daysPastGrace).toBe(16);
  });

  it('marks paid and cleanly undoes back to exact previous state', () => {
    const { updatedPolicy, payment } = markPaidTransition(samplePolicy, {
      paymentId: 'pay-1',
      paidDate: '2025-02-01',
      now: '2025-02-01T10:00:00.000Z',
    });

    expect(updatedPolicy.nextDueDate).toBe('2025-02-28');
    expect(updatedPolicy.installmentsPaid).toBe(1);
    expect(payment.installmentNumber).toBe(1);
    expect(payment.totalPaid).toBe(10000);

    const { updatedPolicy: reverted, deletedPayment } = undoPaymentTransition(
      updatedPolicy,
      payment,
      '2025-02-01T10:05:00.000Z'
    );

    expect(reverted.nextDueDate).toBe('2025-01-31');
    expect(reverted.installmentsPaid).toBe(0);
    expect(reverted.status).toBe('active');
    expect(deletedPayment.deletedAt).toBe('2025-02-01T10:05:00.000Z');
  });
});
