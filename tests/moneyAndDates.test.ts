import { describe, expect, it } from 'vitest';
import { getBillingPeriodForDate, getPreviousBillingPeriod } from '@/utils/dates';
import {
  calculateEntryAmountPaise,
  formatINR,
  formatLitres,
  litresToMl,
  paiseToRupees,
  rupeesToPaise,
} from '@/utils/money';

describe('Money & Quantity Precision (Integer Paise & Millilitres)', () => {
  it('converts rupees to integer paise without floating-point drift', () => {
    expect(rupeesToPaise(60)).toBe(6000);
    expect(rupeesToPaise('62.50')).toBe(6250);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
    expect(paiseToRupees(6250)).toBe(62.5);
  });

  it('supports decimal milk quantities and zero quantity accurately', () => {
    expect(litresToMl(1.5)).toBe(1500);
    expect(litresToMl('0.25')).toBe(250);
    expect(litresToMl(0)).toBe(0);

    // 1.5 L @ Rs 60/L = Rs 90 (9000 paise)
    expect(calculateEntryAmountPaise(1500, 6000)).toBe(9000);
    // 0.75 L @ Rs 75/L = Rs 56.25 (5625 paise)
    expect(calculateEntryAmountPaise(750, 7500)).toBe(5625);
    // 0 L = Rs 0
    expect(calculateEntryAmountPaise(0, 6000)).toBe(0);
  });

  it('formats INR and Litres cleanly', () => {
    expect(formatLitres(1500)).toBe('1.5 L');
    expect(formatLitres(2000)).toBe('2 L');
    expect(formatLitres(0)).toBe('0 L');
    expect(formatINR(9000)).toContain('90');
  });
});

describe('Billing Cycle Date Calculations (Month-End, Leap Year, Custom Cycles)', () => {
  it('handles standard 30-day and 31-day calendar months', () => {
    const dec = getBillingPeriodForDate('2026-12-15', {
      cycleType: 'calendar_month',
      cycleStartDay: 1,
    });
    expect(dec.startDate).toBe('2026-12-01');
    expect(dec.endDate).toBe('2026-12-31');

    const nov = getBillingPeriodForDate('2026-11-20', {
      cycleType: 'calendar_month',
      cycleStartDay: 1,
    });
    expect(nov.startDate).toBe('2026-11-01');
    expect(nov.endDate).toBe('2026-11-30');
  });

  it('handles February in leap years and non-leap years', () => {
    const leapFeb = getBillingPeriodForDate('2024-02-10', {
      cycleType: 'calendar_month',
      cycleStartDay: 1,
    });
    expect(leapFeb.startDate).toBe('2024-02-01');
    expect(leapFeb.endDate).toBe('2024-02-29');

    const nonLeapFeb = getBillingPeriodForDate('2026-02-10', {
      cycleType: 'calendar_month',
      cycleStartDay: 1,
    });
    expect(nonLeapFeb.startDate).toBe('2026-02-01');
    expect(nonLeapFeb.endDate).toBe('2026-02-28');
  });

  it('computes custom billing cycles (e.g. 5th to 4th of next month)', () => {
    const afterStart = getBillingPeriodForDate('2026-12-10', {
      cycleType: 'custom_day',
      cycleStartDay: 5,
    });
    expect(afterStart.startDate).toBe('2026-12-05');
    expect(afterStart.endDate).toBe('2027-01-04');

    const beforeStart = getBillingPeriodForDate('2026-12-03', {
      cycleType: 'custom_day',
      cycleStartDay: 5,
    });
    expect(beforeStart.startDate).toBe('2026-11-05');
    expect(beforeStart.endDate).toBe('2026-12-04');

    const prev = getPreviousBillingPeriod('2026-12-10', {
      cycleType: 'custom_day',
      cycleStartDay: 5,
    });
    expect(prev.startDate).toBe('2026-11-05');
    expect(prev.endDate).toBe('2026-12-04');
  });
});
