import { describe, expect, it } from 'vitest';
import {
  applyPaymentToBill,
  buildBillId,
  buildMilkEntryId,
  computeBillDraft,
  computeTotalMilkSelling,
  hasActiveBillForPeriod,
  resolveEffectiveRatePaise,
} from '@/utils/billingEngine';
import type { Bill, Customer, CustomerRateHistory, MilkEntry } from '@/types';

const sampleCustomer: Customer = {
  id: 'cust_rahul',
  vendorId: 'vendor_1',
  name: 'Rahul Sharma',
  mobileNumber: '9876543210',
  whatsappNumber: '9876543210',
  address: 'Block A',
  defaultMilkTypeId: 'milk_cow',
  defaultQuantityMl: 1500,
  ratePaisePerLitre: 6000,
  subscriptions: [
    {
      milkTypeId: 'milk_cow',
      milkTypeName: 'Cow Milk',
      defaultQuantityMl: 1500,
      ratePaisePerLitre: 6000,
    },
    {
      milkTypeId: 'milk_buffalo',
      milkTypeName: 'Buffalo Milk',
      defaultQuantityMl: 1000,
      ratePaisePerLitre: 7500,
    },
  ],
  joiningDate: '2026-01-01',
  notes: '',
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

describe('Billing Engine & Historical Rate Accuracy', () => {
  it('generates deterministic entry IDs preventing duplicate customer+date+milkType+shift entries', () => {
    const id1 = buildMilkEntryId('2026-12-05', 'cust_rahul', 'milk_cow');
    const id2 = buildMilkEntryId('2026-12-05', 'cust_rahul', 'milk_cow', 'morning');
    const idNight = buildMilkEntryId('2026-12-05', 'cust_rahul', 'milk_cow', 'evening');
    const idDiffMilk = buildMilkEntryId('2026-12-05', 'cust_rahul', 'milk_buffalo');
    expect(id1).toBe(id2);
    expect(id1).not.toBe(idNight);
    expect(id1).not.toBe(idDiffMilk);
  });

  it('resolves historical rates accurately for backdated entries', () => {
    const history: CustomerRateHistory[] = [
      {
        id: 'r1',
        vendorId: 'vendor_1',
        customerId: 'cust_rahul',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        ratePaisePerLitre: 5800,
        effectiveFrom: '2026-11-01',
        createdAt: '2026-11-01T00:00:00Z',
      },
      {
        id: 'r2',
        vendorId: 'vendor_1',
        customerId: 'cust_rahul',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        ratePaisePerLitre: 6200,
        effectiveFrom: '2026-12-15',
        createdAt: '2026-12-15T00:00:00Z',
      },
    ];

    expect(resolveEffectiveRatePaise('2026-12-10', sampleCustomer, 'milk_cow', history)).toBe(5800);
    expect(resolveEffectiveRatePaise('2026-12-15', sampleCustomer, 'milk_cow', history)).toBe(6200);
    expect(resolveEffectiveRatePaise('2026-12-20', sampleCustomer, 'milk_cow', history)).toBe(6200);
  });

  it('calculates multi-milk-type bills with mid-month rate changes, zero entries, and missing entries', () => {
    const entries: MilkEntry[] = [
      {
        id: buildMilkEntryId('2026-12-01', 'cust_rahul', 'milk_cow'),
        vendorId: 'vendor_1',
        customerId: 'cust_rahul',
        customerName: 'Rahul Sharma',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-12-01',
        quantityMl: 1500,
        ratePaisePerLitre: 6000, // snapshot Rs 60
        amountPaise: 9000,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: buildMilkEntryId('2026-12-02', 'cust_rahul', 'milk_cow'),
        vendorId: 'vendor_1',
        customerId: 'cust_rahul',
        customerName: 'Rahul Sharma',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-12-02',
        quantityMl: 0, // explicit zero delivery
        ratePaisePerLitre: 6000,
        amountPaise: 0,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: buildMilkEntryId('2026-12-15', 'cust_rahul', 'milk_cow', 'morning'),
        vendorId: 'vendor_1',
        customerId: 'cust_rahul',
        customerName: 'Rahul Sharma',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-12-15',
        shift: 'morning',
        quantityMl: 1500,
        ratePaisePerLitre: 6500, // rate updated to Rs 65
        amountPaise: 9750,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: buildMilkEntryId('2026-12-15', 'cust_rahul', 'milk_cow', 'evening'),
        vendorId: 'vendor_1',
        customerId: 'cust_rahul',
        customerName: 'Rahul Sharma',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-12-15',
        shift: 'evening',
        quantityMl: 500,
        ratePaisePerLitre: 6500,
        amountPaise: 3250,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: buildMilkEntryId('2026-12-15', 'cust_rahul', 'milk_buffalo'),
        vendorId: 'vendor_1',
        customerId: 'cust_rahul',
        customerName: 'Rahul Sharma',
        milkTypeId: 'milk_buffalo',
        milkTypeName: 'Buffalo Milk',
        date: '2026-12-15',
        quantityMl: 1000,
        ratePaisePerLitre: 7500,
        amountPaise: 7500,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const draft = computeBillDraft({
      vendorId: 'vendor_1',
      customer: sampleCustomer,
      entries,
      periodKey: '2026-12-01_2026-12-31',
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      generatedDate: '2026-12-31',
      billNumber: 'MM-202612-CUST',
      previousBalancePaise: 5000, // Rs 50 previous due
    });

    expect(draft.totalQuantityMl).toBe(4500); // 4.5 L
    expect(draft.subtotalPaise).toBe(29500); // 90 + 0 + 130 + 75 = Rs 295
    expect(draft.finalPayablePaise).toBe(34500); // 295 + 50 = Rs 345
    expect(draft.milkSummaries).toHaveLength(3); // Cow@60, Cow@65, Buffalo@75
    expect(draft.status).toBe('unpaid');
  });

  it('prevents duplicate active bills and tracks revisions & partial/full payments', () => {
    const existing: Bill[] = [
      {
        id: buildBillId('2026-12-01_2026-12-31', 'cust_rahul', 1),
        vendorId: 'vendor_1',
        customerId: 'cust_rahul',
        customerName: 'Rahul Sharma',
        customerMobile: '9876543210',
        billNumber: 'MM-202612-CUST',
        periodKey: '2026-12-01_2026-12-31',
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
        generatedDate: '2026-12-31',
        milkSummaries: [],
        dailyItems: [],
        totalQuantityMl: 45000,
        subtotalPaise: 270000,
        previousBalancePaise: 0,
        adjustmentsPaise: 0,
        paidPaise: 0,
        finalPayablePaise: 270000,
        remainingPaise: 270000,
        status: 'unpaid',
        revision: 1,
        createdAt: '',
        updatedAt: '',
      },
    ];

    expect(
      hasActiveBillForPeriod(existing, 'cust_rahul', '2026-12-01_2026-12-31')
    ).toBeDefined();

    // Cancelled/revised bills allow re-generation
    const revisedOnly: Bill[] = [{ ...existing[0], status: 'revised' }];
    expect(
      hasActiveBillForPeriod(revisedOnly, 'cust_rahul', '2026-12-01_2026-12-31')
    ).toBeUndefined();

    // Partial payment then full payment
    const afterPart = applyPaymentToBill(existing[0], 50000);
    expect(afterPart.paidPaise).toBe(50000);
    expect(afterPart.remainingPaise).toBe(220000);
    expect(afterPart.status).toBe('partially_paid');

    const afterFull = applyPaymentToBill(
      { finalPayablePaise: 270000, paidPaise: afterPart.paidPaise, status: afterPart.status },
      220000
    );
    expect(afterFull.paidPaise).toBe(270000);
    expect(afterFull.remainingPaise).toBe(0);
    expect(afterFull.status).toBe('paid');

    // Negative/zero payment rejected
    expect(() => applyPaymentToBill(existing[0], -100)).toThrow();
    expect(() => applyPaymentToBill(existing[0], 0)).toThrow();
  });

  it('computes start-to-end total milk selling across all recorded entries without cutting off future month dates', () => {
    const entries: MilkEntry[] = [
      // Past month entry
      {
        id: buildMilkEntryId('2026-11-30', 'c1', 'milk_cow', 'morning'),
        vendorId: 'vendor_1',
        customerId: 'c1',
        customerName: 'Rahul Sharma',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-11-30',
        shift: 'morning',
        quantityMl: 2000,
        ratePaisePerLitre: 6000,
        amountPaise: 12000,
        createdAt: '',
        updatedAt: '',
      },
      // Hold day (0L)
      {
        id: buildMilkEntryId('2026-12-02', 'c1', 'milk_cow', 'morning'),
        vendorId: 'vendor_1',
        customerId: 'c1',
        customerName: 'Rahul Sharma',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-12-02',
        shift: 'morning',
        quantityMl: 0,
        ratePaisePerLitre: 6000,
        amountPaise: 0,
        createdAt: '',
        updatedAt: '',
      },
      // Mid-month entry
      {
        id: buildMilkEntryId('2026-12-15', 'c1', 'milk_cow', 'morning'),
        vendorId: 'vendor_1',
        customerId: 'c1',
        customerName: 'Rahul Sharma',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-12-15',
        shift: 'morning',
        quantityMl: 14000,
        ratePaisePerLitre: 6057,
        amountPaise: 84800,
        createdAt: '',
        updatedAt: '',
      },
      // Later-in-month entry (> today) included in Both This Month & Total Milk Selling
      {
        id: buildMilkEntryId('2026-12-20', 'c2', 'milk_cow', 'morning'),
        vendorId: 'vendor_1',
        customerId: 'c2',
        customerName: 'Second Customer',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-12-20',
        shift: 'morning',
        quantityMl: 4000,
        ratePaisePerLitre: 6125,
        amountPaise: 24500,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const res = computeTotalMilkSelling(entries);
    expect(res.totalQtyMl).toBe(20000); // 2L + 0L + 14L + 4L
    expect(res.totalValuePaise).toBe(121300); // 120 + 0 + 848 + 245
  });

  it('resolves updated rate from effective date onward while preserving historical rate and isolating Sell vs Purchase', () => {
    const rateHistory: CustomerRateHistory[] = [
      {
        id: 'r1',
        vendorId: 'vendor_1',
        customerId: sampleCustomer.id,
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        ratePaisePerLitre: 6000,
        effectiveFrom: '2026-12-01',
        createdAt: '2026-12-01T08:00:00Z',
      },
      {
        id: 'r2',
        vendorId: 'vendor_1',
        customerId: sampleCustomer.id,
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        ratePaisePerLitre: 6500,
        effectiveFrom: '2026-12-15',
        createdAt: '2026-12-15T08:00:00Z',
      },
      // Same-day override: ₹70 replaces ₹65 on 2026-12-15 when created later
      {
        id: 'r3',
        vendorId: 'vendor_1',
        customerId: sampleCustomer.id,
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        ratePaisePerLitre: 7000,
        effectiveFrom: '2026-12-28',
        createdAt: '2026-12-28T10:05:00Z',
      },
      {
        id: 'r4_older_same_day',
        vendorId: 'vendor_1',
        customerId: sampleCustomer.id,
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        ratePaisePerLitre: 6500,
        effectiveFrom: '2026-12-28',
        createdAt: '2026-12-28T09:00:00Z',
      },
    ];

    expect(
      resolveEffectiveRatePaise('2026-12-10', sampleCustomer, 'milk_cow', rateHistory, 7000)
    ).toBe(6000);
    expect(
      resolveEffectiveRatePaise('2026-12-15', sampleCustomer, 'milk_cow', rateHistory, 7000)
    ).toBe(6500);
    expect(
      resolveEffectiveRatePaise('2026-12-28', sampleCustomer, 'milk_cow', rateHistory, 7000)
    ).toBe(7000);

    // Scheduled Rate Hike on subscription overrides base rate only on/after hikeEffectiveFrom
    const customerWithHike: Customer = {
      ...sampleCustomer,
      subscriptions: [
        {
          milkTypeId: 'milk_cow',
          milkTypeName: 'Cow Milk',
          defaultQuantityMl: 2000,
          ratePaisePerLitre: 6500,
          hikeRatePaisePerLitre: 6800,
          hikeEffectiveFrom: '2027-01-01',
        },
      ],
    };
    const decRateHistory: CustomerRateHistory[] = [
      {
        id: 'base1',
        vendorId: 'vendor_1',
        customerId: customerWithHike.id,
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        ratePaisePerLitre: 6500,
        effectiveFrom: '2026-12-01',
        isHike: false,
        createdAt: '2026-12-01T00:00:00Z',
      },
    ];
    expect(
      resolveEffectiveRatePaise('2026-12-28', customerWithHike, 'milk_cow', decRateHistory, 6500)
    ).toBe(6500);
    expect(
      resolveEffectiveRatePaise('2027-01-01', customerWithHike, 'milk_cow', decRateHistory, 6500)
    ).toBe(6800);

    // Customers without transactionType default to Sell; Purchase customers stay separated
    const customers: Customer[] = [
      { ...sampleCustomer, id: 'sell_legacy' },
      { ...sampleCustomer, id: 'buy_1', transactionType: 'purchase' },
    ];
    const purchaseIds = new Set(
      customers.filter((c) => c.transactionType === 'purchase').map((c) => c.id)
    );
    const allEntries: MilkEntry[] = [
      {
        id: 'e_sell',
        vendorId: 'vendor_1',
        customerId: 'sell_legacy',
        customerName: 'Rahul',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-12-20',
        quantityMl: 2000,
        ratePaisePerLitre: 6500,
        amountPaise: 13000,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'e_buy',
        vendorId: 'vendor_1',
        customerId: 'buy_1',
        customerName: 'Supplier',
        milkTypeId: 'milk_cow',
        milkTypeName: 'Cow Milk',
        date: '2026-12-20',
        quantityMl: 5000,
        ratePaisePerLitre: 5000,
        amountPaise: 25000,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const sellTotals = computeTotalMilkSelling(
      allEntries.filter((e) => !purchaseIds.has(e.customerId))
    );
    const purchaseTotals = computeTotalMilkSelling(
      allEntries.filter((e) => purchaseIds.has(e.customerId))
    );
    expect(sellTotals).toEqual({ totalQtyMl: 2000, totalValuePaise: 13000 });
    expect(purchaseTotals).toEqual({ totalQtyMl: 5000, totalValuePaise: 25000 });
  });
});
