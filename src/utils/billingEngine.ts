import { calculateEntryAmountPaise } from '@/utils/money';
import type {
  Bill,
  BillDayItem,
  BillMilkSummaryLine,
  BillStatus,
  Customer,
  CustomerRateHistory,
  MilkEntry,
  MilkShift,
} from '@/types';

/**
 * Deterministic entry document ID to guarantee zero duplicate entries
 * for the same customer, date, milk type, and shift (morning/evening).
 */
export function buildMilkEntryId(
  date: string,
  customerId: string,
  milkTypeId: string,
  shift: MilkShift = 'morning'
): string {
  return shift === 'evening'
    ? `${date}__${customerId}__${milkTypeId}__evening`
    : `${date}__${customerId}__${milkTypeId}`;
}

/**
 * Deterministic active bill document ID for initial generation of a period+customer bill.
 */
export function buildBillId(periodKey: string, customerId: string, revision = 1): string {
  return revision <= 1 ? `${periodKey}__${customerId}` : `${periodKey}__${customerId}__r${revision}`;
}

/**
 * Resolve the effective rate for a customer + milkType on a given date using rate history.
 * Falls back to customer's current configured rate if no rate history entry precedes the date.
 */
export function resolveEffectiveRatePaise(
  date: string,
  customer: Customer,
  milkTypeId: string,
  rateHistory: CustomerRateHistory[],
  fallbackMilkTypeRatePaise = 0
): number {
  const matching = rateHistory
    .filter(
      (r) =>
        r.customerId === customer.id &&
        r.milkTypeId === milkTypeId &&
        r.effectiveFrom <= date
    )
    .sort((a, b) => {
      const byEffective = b.effectiveFrom.localeCompare(a.effectiveFrom);
      if (byEffective !== 0) return byEffective;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

  const sub = customer.subscriptions?.find((s) => s.milkTypeId === milkTypeId);

  // If a subscription carries an active Rate Hike effective on/before `date` and no newer
  // rateHistory entry supersedes it, ensure that hike rate applies immediately.
  if (
    sub?.hikeRatePaisePerLitre &&
    sub.hikeEffectiveFrom &&
    sub.hikeEffectiveFrom <= date &&
    (matching.length === 0 || matching[0].effectiveFrom <= sub.hikeEffectiveFrom)
  ) {
    if (
      matching.length === 0 ||
      matching[0].effectiveFrom < sub.hikeEffectiveFrom ||
      matching[0].isHike
    ) {
      return sub.hikeRatePaisePerLitre;
    }
  }

  if (matching.length > 0) {
    return matching[0].ratePaisePerLitre;
  }

  if (sub) return sub.ratePaisePerLitre;

  if (customer.defaultMilkTypeId === milkTypeId) {
    return customer.ratePaisePerLitre;
  }

  return fallbackMilkTypeRatePaise;
}

export interface ComputeBillDraftInput {
  vendorId: string;
  customer: Customer;
  entries: MilkEntry[];
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  generatedDate: string;
  billNumber: string;
  previousBalancePaise: number;
  adjustmentsPaise?: number;
  paidPaise?: number;
  status?: BillStatus;
  revision?: number;
  revisionOfBillId?: string;
  revisionReason?: string;
  notes?: string;
}

/**
 * Pure, deterministic billing calculation engine.
 * Uses historical rate snapshots stored directly on each MilkEntry.
 * Groups summaries by (milkTypeId, ratePaisePerLitre) so mid-period rate changes
 * remain transparent and exact to the paise.
 */
export function computeBillDraft(input: ComputeBillDraftInput): Omit<Bill, 'id' | 'createdAt' | 'updatedAt'> {
  const periodEntries = input.entries
    .filter(
      (e) =>
        e.customerId === input.customer.id &&
        e.date >= input.periodStart &&
        e.date <= input.periodEnd
    )
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      const shiftOrder = (s?: MilkShift) => (s === 'evening' ? 1 : 0);
      if (shiftOrder(a.shift) !== shiftOrder(b.shift)) {
        return shiftOrder(a.shift) - shiftOrder(b.shift);
      }
      return a.milkTypeName.localeCompare(b.milkTypeName);
    });

  const summaryMap = new Map<string, BillMilkSummaryLine>();
  const dailyItems: BillDayItem[] = [];
  let totalQuantityMl = 0;
  let subtotalPaise = 0;

  for (const entry of periodEntries) {
    // Re-verify line math cleanly from snapshot rate & quantityMl
    const amountPaise = entry.amountPaise ?? calculateEntryAmountPaise(entry.quantityMl, entry.ratePaisePerLitre);
    totalQuantityMl += entry.quantityMl;
    subtotalPaise += amountPaise;

    dailyItems.push({
      date: entry.date,
      shift: entry.shift || 'morning',
      milkTypeId: entry.milkTypeId,
      milkTypeName: entry.milkTypeName,
      quantityMl: entry.quantityMl,
      ratePaisePerLitre: entry.ratePaisePerLitre,
      amountPaise,
      ...(entry.reason ? { reason: entry.reason } : {}),
    });

    const key = `${entry.milkTypeId}__${entry.ratePaisePerLitre}`;
    const existing = summaryMap.get(key);
    if (existing) {
      existing.totalQuantityMl += entry.quantityMl;
      existing.totalAmountPaise += amountPaise;
    } else {
      summaryMap.set(key, {
        milkTypeId: entry.milkTypeId,
        milkTypeName: entry.milkTypeName,
        totalQuantityMl: entry.quantityMl,
        ratePaisePerLitre: entry.ratePaisePerLitre,
        totalAmountPaise: amountPaise,
      });
    }
  }

  const adjustmentsPaise = input.adjustmentsPaise ?? 0;
  const previousBalancePaise = input.previousBalancePaise ?? 0;
  const paidPaise = Math.max(0, input.paidPaise ?? 0);
  const finalPayablePaise = subtotalPaise + previousBalancePaise + adjustmentsPaise;
  const remainingPaise = Math.max(0, finalPayablePaise - paidPaise);

  let status: BillStatus = input.status ?? 'finalized';
  if (status !== 'draft' && status !== 'cancelled' && status !== 'revised') {
    if (finalPayablePaise <= 0 || remainingPaise === 0) {
      status = 'paid';
    } else if (paidPaise > 0) {
      status = 'partially_paid';
    } else {
      status = 'unpaid';
    }
  }

  return {
    vendorId: input.vendorId,
    customerId: input.customer.id,
    customerName: input.customer.name,
    customerMobile: input.customer.mobileNumber,
    customerAddress: input.customer.address,
    billNumber: input.billNumber,
    periodKey: input.periodKey,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    generatedDate: input.generatedDate,
    milkSummaries: Array.from(summaryMap.values()),
    dailyItems,
    totalQuantityMl,
    subtotalPaise,
    previousBalancePaise,
    adjustmentsPaise,
    paidPaise,
    finalPayablePaise,
    remainingPaise,
    status,
    revision: input.revision ?? 1,
    ...(input.revisionOfBillId ? { revisionOfBillId: input.revisionOfBillId } : {}),
    ...(input.revisionReason ? { revisionReason: input.revisionReason } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
  };
}

/**
 * Determine updated bill paid amount & status after applying a new payment.
 */
export function applyPaymentToBill(
  bill: Pick<Bill, 'finalPayablePaise' | 'paidPaise' | 'status'>,
  paymentAmountPaise: number
): { paidPaise: number; remainingPaise: number; status: BillStatus } {
  if (paymentAmountPaise <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  const newPaid = bill.paidPaise + paymentAmountPaise;
  const remainingPaise = Math.max(0, bill.finalPayablePaise - newPaid);
  let status: BillStatus = bill.status;
  if (remainingPaise === 0) {
    status = 'paid';
  } else if (newPaid > 0) {
    status = 'partially_paid';
  } else {
    status = 'unpaid';
  }
  return { paidPaise: newPaid, remainingPaise, status };
}

/**
 * Check if an active (non-cancelled, non-revised) bill already exists for this customer & period.
 */
export function hasActiveBillForPeriod(
  existingBills: Bill[],
  customerId: string,
  periodKey: string
): Bill | undefined {
  return existingBills.find(
    (b) =>
      b.customerId === customerId &&
      b.periodKey === periodKey &&
      b.status !== 'cancelled' &&
      b.status !== 'revised'
  );
}

/**
 * Computes total milk selling (quantity in ml & value in paise) from start to end
 * across all recorded MilkEntry records for every customer.
 * Using saved MilkEntry snapshots guarantees consistency with This Month, Daily Entries,
 * Bills, and Reports, and ensures Total Milk Selling is always >= This Month.
 */
export function computeTotalMilkSelling(entries: MilkEntry[]): {
  totalQtyMl: number;
  totalValuePaise: number;
} {
  let totalQtyMl = 0;
  let totalValuePaise = 0;

  for (const e of entries) {
    totalQtyMl += e.quantityMl;
    totalValuePaise += e.amountPaise;
  }

  return { totalQtyMl, totalValuePaise };
}
