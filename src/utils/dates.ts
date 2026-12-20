import {
  addDays,
  addMonths,
  endOfMonth,
  format,
  isValid,
  lastDayOfMonth,
  parseISO,
  setDate,
  startOfMonth,
  subMonths,
} from 'date-fns';
import type { BillingSettings } from '@/types';

export interface BillingPeriod {
  periodKey: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label: string;
}

export function getTodayISO(referenceDate: Date = new Date()): string {
  return format(referenceDate, 'yyyy-MM-dd');
}

export function formatDisplayDate(isoDate: string): string {
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) return isoDate;
  return format(parsed, 'dd MMM yyyy');
}

export function formatShortDate(isoDate: string): string {
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) return isoDate;
  return format(parsed, 'dd MMM');
}

/**
 * Clamp a target day of month (e.g. 28/29/30/31) to the actual last day of that month,
 * handling leap years and short months accurately.
 */
function clampDayInMonth(yearMonthDate: Date, desiredDay: number): Date {
  const last = lastDayOfMonth(yearMonthDate).getDate();
  return setDate(yearMonthDate, Math.min(Math.max(1, desiredDay), last));
}

/**
 * Compute the billing period containing `referenceDate` given vendor BillingSettings.
 * - calendar_month: 1st to last day of month (handles 28/29 Feb, 30, 31)
 * - custom_day (startDay S in 1..28):
 *     If refDay >= S -> S of current month to (S - 1) of next month
 *     If refDay < S  -> S of previous month to (S - 1) of current month
 */
export function getBillingPeriodForDate(
  referenceDate: Date | string,
  settings: Pick<BillingSettings, 'cycleType' | 'cycleStartDay'>
): BillingPeriod {
  const ref = typeof referenceDate === 'string' ? parseISO(referenceDate) : referenceDate;

  if (settings.cycleType === 'calendar_month' || settings.cycleStartDay === 1) {
    const start = startOfMonth(ref);
    const end = endOfMonth(ref);
    const startStr = format(start, 'yyyy-MM-dd');
    const endStr = format(end, 'yyyy-MM-dd');
    return {
      periodKey: `${startStr}_${endStr}`,
      startDate: startStr,
      endDate: endStr,
      label: `${format(start, 'dd MMM')} - ${format(end, 'dd MMM yyyy')}`,
    };
  }

  const startDay = Math.min(28, Math.max(2, settings.cycleStartDay));
  const currentDay = ref.getDate();

  let start: Date;
  let end: Date;

  if (currentDay >= startDay) {
    start = clampDayInMonth(ref, startDay);
    const nextMonthStart = clampDayInMonth(addMonths(ref, 1), startDay);
    end = addDays(nextMonthStart, -1);
  } else {
    const prevMonth = subMonths(ref, 1);
    start = clampDayInMonth(prevMonth, startDay);
    const currentMonthStart = clampDayInMonth(ref, startDay);
    end = addDays(currentMonthStart, -1);
  }

  const startStr = format(start, 'yyyy-MM-dd');
  const endStr = format(end, 'yyyy-MM-dd');
  return {
    periodKey: `${startStr}_${endStr}`,
    startDate: startStr,
    endDate: endStr,
    label: `${format(start, 'dd MMM')} - ${format(end, 'dd MMM yyyy')}`,
  };
}

/**
 * Returns the previous completed billing period relative to `referenceDate`
 * (used for due-bill detection on dashboard).
 */
export function getPreviousBillingPeriod(
  referenceDate: Date | string,
  settings: Pick<BillingSettings, 'cycleType' | 'cycleStartDay'>
): BillingPeriod {
  const current = getBillingPeriodForDate(referenceDate, settings);
  const dayBeforeStart = addDays(parseISO(current.startDate), -1);
  return getBillingPeriodForDate(dayBeforeStart, settings);
}

/**
 * Build a custom billing period from explicit start/end YYYY-MM-DD strings.
 */
export function buildCustomPeriod(startDate: string, endDate: string): BillingPeriod {
  const s = parseISO(startDate);
  const e = parseISO(endDate);
  const label =
    isValid(s) && isValid(e)
      ? `${format(s, 'dd MMM')} - ${format(e, 'dd MMM yyyy')}`
      : `${startDate} - ${endDate}`;
  return {
    periodKey: `${startDate}_${endDate}`,
    startDate,
    endDate,
    label,
  };
}
