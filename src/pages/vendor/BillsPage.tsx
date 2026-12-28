import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { endOfMonth, format, parseISO, subMonths } from 'date-fns';
import {
  Banknote,
  CheckCircle2,
  FileText,
  IndianRupee,
  Plus,
  Search,
  Smartphone,
  X,
} from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  computeCustomerPreviousOutstanding,
  generateBillNumber,
  generateBillsForCustomers,
  listBills,
  recordPayment,
} from '@/services/billingService';
import { listCustomers } from '@/services/customerService';
import { listEntriesInRange } from '@/services/entryService';
import { getBillingSettings } from '@/services/vendorService';
import { computeBillDraft, hasActiveBillForPeriod } from '@/utils/billingEngine';
import { buildCustomPeriod, formatDisplayDate, getTodayISO } from '@/utils/dates';
import { formatINR, formatLitres, paiseToRupees, rupeesToPaise } from '@/utils/money';
import type { Bill, BillingSettings, Customer, MilkEntry, PaymentMethod } from '@/types';

export const BillsPage: React.FC = () => {
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [bills, setBills] = useState<Bill[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Simplified Monthly Generate Modal
  const [genOpen, setGenOpen] = useState(false);
  const [billMonth, setBillMonth] = useState(() => getTodayISO().slice(0, 7)); // YYYY-MM
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewEntries, setPreviewEntries] = useState<MilkEntry[] | null>(null);
  const [generating, setGenerating] = useState(false);

  // Payment Received Modal directly from Bill Card
  const [payBill, setPayBill] = useState<Bill | null>(null);
  const [payMode, setPayMode] = useState<'upi' | 'cash'>('upi');
  const [payAmountStr, setPayAmountStr] = useState('');
  const [excessHandling, setExcessHandling] = useState<'carry_forward' | 'returned'>('carry_forward');
  const [paySaving, setPaySaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!vendorProfile) return;
    setLoading(true);
    try {
      const [billList, custList, bSettings] = await Promise.all([
        listBills(vendorProfile.id),
        listCustomers(vendorProfile.id, false),
        getBillingSettings(vendorProfile.id),
      ]);
      setBills(billList);
      setCustomers(custList);
      setSettings(bSettings);
    } catch (err) {
      showToast((err as Error).message || 'Could not load bills.', 'error');
    } finally {
      setLoading(false);
    }
  }, [vendorProfile, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openGenerator = useCallback(
    (monthOverride?: string) => {
      setBillMonth(monthOverride || getTodayISO().slice(0, 7));
      setSelectedCustomerIds(customers.filter((c) => c.isActive).map((c) => c.id));
      setPreviewEntries(null);
      setGenOpen(true);
    },
    [customers]
  );

  useEffect(() => {
    if (searchParams.get('generate') === '1' && !loading && settings) {
      const monthParam = searchParams.get('month') || undefined;
      openGenerator(monthParam);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, loading, settings, openGenerator, setSearchParams]);

  const periodObj = useMemo(() => {
    if (!billMonth || !/^\d{4}-\d{2}$/.test(billMonth)) return null;
    const startStr = `${billMonth}-01`;
    const endStr = format(endOfMonth(parseISO(startStr)), 'yyyy-MM-dd');
    return buildCustomPeriod(startStr, endStr);
  }, [billMonth]);

  const loadPreview = async () => {
    if (!vendorProfile || !periodObj) {
      showToast('Select a valid billing month.', 'error');
      return;
    }
    if (selectedCustomerIds.length === 0) {
      showToast('Select at least one customer.', 'error');
      return;
    }
    setPreviewLoading(true);
    try {
      const entries = await listEntriesInRange(
        vendorProfile.id,
        periodObj.startDate,
        periodObj.endDate
      );
      setPreviewEntries(entries);
    } catch (err) {
      showToast((err as Error).message || 'Could not load entries for preview.', 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  const previewRows = useMemo(() => {
    if (!previewEntries || !periodObj || !vendorProfile || !settings) return [];
    const targetCustomers = customers.filter((c) => selectedCustomerIds.includes(c.id));

    return targetCustomers.map((cust) => {
      const duplicate = hasActiveBillForPeriod(bills, cust.id, periodObj.periodKey);
      const prevUnpaid = computeCustomerPreviousOutstanding(bills, cust.id, periodObj.startDate);
      const prevBal = prevUnpaid - Math.max(0, cust.advanceCreditPaise || 0);
      const draft = computeBillDraft({
        vendorId: vendorProfile.id,
        customer: cust,
        entries: previewEntries,
        periodKey: periodObj.periodKey,
        periodStart: periodObj.startDate,
        periodEnd: periodObj.endDate,
        generatedDate: getTodayISO(),
        billNumber: generateBillNumber(
          settings.billPrefix,
          periodObj.startDate,
          cust.id,
          1,
          cust.name
        ),
        previousBalancePaise: prevBal,
        status: 'finalized',
      });
      if (draft.finalPayablePaise < 0) {
        draft.finalPayablePaise = 0;
        draft.remainingPaise = 0;
      }
      return { customer: cust, draft, duplicate };
    });
  }, [previewEntries, periodObj, vendorProfile, settings, customers, selectedCustomerIds, bills]);

  const handleGenerate = async () => {
    if (!vendorProfile || !periodObj || !settings || !previewEntries) return;
    const targetCustomers = customers.filter((c) => selectedCustomerIds.includes(c.id));
    if (targetCustomers.length === 0) {
      showToast('Select at least one customer.', 'error');
      return;
    }

    setGenerating(true);
    try {
      const result = await generateBillsForCustomers({
        vendorId: vendorProfile.id,
        customers: targetCustomers,
        entries: previewEntries,
        existingBills: bills,
        periodKey: periodObj.periodKey,
        periodStart: periodObj.startDate,
        periodEnd: periodObj.endDate,
        billPrefix: settings.billPrefix,
        asDraft: false,
        notes: settings.defaultNotes,
      });

      if (result.created.length > 0) {
        showToast(`Generated ${result.created.length} monthly bill(s)!`, 'success');
      } else {
        showToast('No new bills generated (already billed or no entries).', 'info');
      }
      setGenOpen(false);
      await loadData();
    } catch (err) {
      showToast((err as Error).message || 'Could not generate bills.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const openPaymentReceivedModal = (bill: Bill) => {
    setPayBill(bill);
    setPayMode('upi');
    setPayAmountStr(paiseToRupees(bill.remainingPaise).toString());
    setExcessHandling('carry_forward');
  };

  const handleSaveCardPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorProfile || !payBill) return;
    const amountPaise = rupeesToPaise(payAmountStr);
    if (amountPaise <= 0) {
      showToast('Enter a valid amount greater than ₹0.', 'error');
      return;
    }

    setPaySaving(true);
    try {
      await recordPayment({
        vendorId: vendorProfile.id,
        customerId: payBill.customerId,
        customerName: payBill.customerName,
        billId: payBill.id,
        billNumber: payBill.billNumber,
        amountPaise,
        paymentDate: getTodayISO(),
        method: payMode as PaymentMethod,
        excessHandling: amountPaise > payBill.remainingPaise ? excessHandling : undefined,
      });
      showToast('Payment recorded!', 'success');
      setPayBill(null);
      await loadData();
    } catch (err) {
      showToast((err as Error).message || 'Could not record payment.', 'error');
    } finally {
      setPaySaving(false);
    }
  };

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (b.status === 'revised' || b.status === 'cancelled') return statusFilter === b.status;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.customerName.toLowerCase().includes(q) ||
        b.billNumber.toLowerCase().includes(q) ||
        b.periodKey.includes(q)
      );
    });
  }, [bills, search, statusFilter]);

  const payAmountPaise = rupeesToPaise(payAmountStr);
  const excessPaise = payBill ? Math.max(0, payAmountPaise - payBill.remainingPaise) : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#17231F]">Monthly Bills</h1>
          <p className="text-xs text-[#64748B]">
            1st to end of month bills with PDF, QR &amp; payment tracking
          </p>
        </div>
        <button
          type="button"
          onClick={() => openGenerator()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#087F5B] text-white text-xs sm:text-sm font-semibold hover:bg-[#066347] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Generate</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer or bill number..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#E2E8F0] focus:outline-none focus:border-[#087F5B]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-white border border-[#E2E8F0] text-sm font-medium"
        >
          <option value="all">All Active Bills</option>
          <option value="unpaid">Unpaid</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="paid">Paid</option>
        </select>
      </div>

      {loading ? (
        <CowMilkingLoader label="Loading monthly bills..." />
      ) : filteredBills.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No bills found"
          description="Select a billing month to generate bills for one or all customers."
          actionLabel="Generate Monthly Bills"
          onAction={() => openGenerator()}
        />
      ) : (
        <div className="space-y-2.5">
          {filteredBills.map((bill) => {
            const billCustomer = customers.find((c) => c.id === bill.customerId);
            const isPurchase = billCustomer?.transactionType === 'purchase';
            return (
              <div
                key={bill.id}
                className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs space-y-3"
              >
                <Link to={`/bills/${bill.id}`} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-base font-bold text-[#17231F] truncate">
                        {bill.customerName}
                      </p>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          isPurchase
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#087F5B]/10 text-[#087F5B]'
                        }`}
                      >
                        {isPurchase ? 'Purchase' : 'Sell'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          bill.status === 'paid'
                            ? 'bg-[#16A34A]/10 text-[#16A34A]'
                            : bill.status === 'partially_paid'
                              ? 'bg-[#F59E0B]/15 text-[#B45309]'
                              : 'bg-[#DC2626]/10 text-[#DC2626]'
                        }`}
                      >
                        {bill.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {bill.billNumber} • {formatDisplayDate(bill.periodStart)} –{' '}
                      {formatDisplayDate(bill.periodEnd)}
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Total Milk: {formatLitres(bill.totalQuantityMl)}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-base font-bold text-[#17231F] tabular-nums">
                      {formatINR(bill.finalPayablePaise)}
                    </p>
                    {bill.remainingPaise > 0 && (
                      <p className="text-xs font-semibold text-[#DC2626] tabular-nums">
                        {isPurchase ? 'Payable' : 'Due'}: {formatINR(bill.remainingPaise)}
                      </p>
                    )}
                  </div>
                </Link>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                  <Link
                    to={`/bills/${bill.id}`}
                    className="text-xs font-semibold text-[#087F5B] hover:underline"
                  >
                    Open Bill &amp; PDF →
                  </Link>
                  {bill.remainingPaise > 0 && (
                    <button
                      type="button"
                      onClick={() => openPaymentReceivedModal(bill)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#087F5B] text-white text-xs font-bold hover:bg-[#066347]"
                    >
                      <IndianRupee className="w-3.5 h-3.5" />
                      {isPurchase ? 'Payment Paid' : 'Payment Received'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Simplified Monthly Bill Generation Modal */}
      {genOpen && settings && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
          <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h2 className="text-lg font-bold text-[#17231F]">Generate Monthly Bills</h2>
              <button
                type="button"
                onClick={() => setGenOpen(false)}
                className="p-1.5 rounded-xl text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bill Month Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#17231F]">
                Bill Month <span className="text-[#DC2626]">*</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="month"
                  value={billMonth}
                  onChange={(e) => {
                    setBillMonth(e.target.value);
                    setPreviewEntries(null);
                  }}
                  className="px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] font-semibold text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    setBillMonth(getTodayISO().slice(0, 7));
                    setPreviewEntries(null);
                  }}
                  className="px-3 py-2 rounded-xl bg-[#F6F8F6] border border-[#E2E8F0] text-xs font-semibold"
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBillMonth(format(subMonths(new Date(), 1), 'yyyy-MM'));
                    setPreviewEntries(null);
                  }}
                  className="px-3 py-2 rounded-xl bg-[#F6F8F6] border border-[#E2E8F0] text-xs font-semibold"
                >
                  Last Month
                </button>
              </div>
              {periodObj && (
                <p className="text-xs text-[#64748B]">
                  Billing Period: <strong>{periodObj.label}</strong>
                </p>
              )}
            </div>

            {/* Customer Selection (One-by-one or Batch) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-[#17231F]">
                  Select Customers ({selectedCustomerIds.length} selected)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCustomerIds(customers.filter((c) => c.isActive).map((c) => c.id))
                    }
                    className="text-xs font-semibold text-[#087F5B]"
                  >
                    Select All Active
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomerIds([])}
                    className="text-xs font-semibold text-[#64748B]"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="max-h-40 overflow-y-auto rounded-xl border border-[#E2E8F0] divide-y divide-[#E2E8F0]">
                {customers.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-2.5 px-3 py-2 text-sm cursor-pointer hover:bg-[#F6F8F6]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedCustomerIds.includes(c.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedCustomerIds((prev) => [...prev, c.id]);
                        } else {
                          setSelectedCustomerIds((prev) => prev.filter((id) => id !== c.id));
                        }
                      }}
                      className="accent-[#087F5B]"
                    />
                    <span className="flex-1 truncate font-medium">{c.name}</span>
                    {!c.isActive && <span className="text-[10px] text-[#64748B]">Inactive</span>}
                  </label>
                ))}
              </div>
            </div>

            {!previewEntries ? (
              <button
                type="button"
                disabled={previewLoading}
                onClick={() => void loadPreview()}
                className="w-full py-3 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347] disabled:opacity-60"
              >
                {previewLoading ? 'Calculating Preview...' : 'Preview Bills'}
              </button>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[#F6F8F6] border border-[#E2E8F0] p-3 max-h-60 overflow-y-auto space-y-2">
                  <p className="text-xs font-bold text-[#17231F]">
                    Bill Preview ({previewRows.length} customer(s))
                  </p>
                  {previewRows.map(({ customer, draft, duplicate }) => (
                    <div
                      key={customer.id}
                      className="rounded-xl bg-white border border-[#E2E8F0] p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#17231F]">{customer.name}</p>
                        {duplicate ? (
                          <p className="text-[#F59E0B] font-semibold">
                            Already billed ({duplicate.billNumber}) — skipped
                          </p>
                        ) : draft.totalQuantityMl === 0 && draft.previousBalancePaise === 0 ? (
                          <p className="text-[#64748B]">No entries or balance — skipped</p>
                        ) : (
                          <p className="text-[#64748B]">
                            {formatLitres(draft.totalQuantityMl)} • Bill{' '}
                            {formatINR(draft.subtotalPaise)}
                            {draft.previousBalancePaise > 0
                              ? ` + Prev Due ${formatINR(draft.previousBalancePaise)}`
                              : draft.previousBalancePaise < 0
                                ? ` - Advance ${formatINR(Math.abs(draft.previousBalancePaise))}`
                                : ''}
                          </p>
                        )}
                      </div>
                      <span className="font-bold text-[#087F5B] tabular-nums">
                        {formatINR(draft.finalPayablePaise)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewEntries(null)}
                    className="px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void handleGenerate()}
                    className="flex-1 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347] flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {generating ? 'Generating...' : 'Confirm & Generate Bills'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Simple Payment Received Modal (Online / Cash + Overpayment / Advance Credit) */}
      {payBill && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
          <form
            onSubmit={handleSaveCardPayment}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#17231F]">Payment Received</h2>
                <p className="text-xs text-[#64748B]">
                  {payBill.customerName} • Due {formatINR(payBill.remainingPaise)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayBill(null)}
                className="p-1.5 rounded-xl text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-2">
                Payment Mode <span className="text-[#DC2626]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPayMode('upi')}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-bold transition-colors ${
                    payMode === 'upi'
                      ? 'bg-[#087F5B] text-white border-[#087F5B]'
                      : 'bg-white text-[#17231F] border-[#E2E8F0]'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  Online (UPI)
                </button>
                <button
                  type="button"
                  onClick={() => setPayMode('cash')}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-bold transition-colors ${
                    payMode === 'cash'
                      ? 'bg-[#087F5B] text-white border-[#087F5B]'
                      : 'bg-white text-[#17231F] border-[#E2E8F0]'
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  By Cash
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Amount Received (₹) <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={payAmountStr}
                onChange={(e) => setPayAmountStr(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-[#E2E8F0] font-bold text-lg"
              />
            </div>

            {excessPaise > 0 && (
              <div className="rounded-2xl bg-[#087F5B]/8 border border-[#087F5B]/25 p-3.5 space-y-2">
                <p className="text-xs font-bold text-[#17231F]">
                  Extra {formatINR(excessPaise)} received above due amount
                </p>
                <label className="flex items-start gap-2 text-xs text-[#17231F] cursor-pointer">
                  <input
                    type="radio"
                    name="excessCard"
                    checked={excessHandling === 'carry_forward'}
                    onChange={() => setExcessHandling('carry_forward')}
                    className="mt-0.5 accent-[#087F5B]"
                  />
                  <span>
                    Save <strong>{formatINR(excessPaise)}</strong> as Advance Credit (will be deducted from next month&apos;s bill)
                  </span>
                </label>
                <label className="flex items-start gap-2 text-xs text-[#64748B] cursor-pointer">
                  <input
                    type="radio"
                    name="excessCard"
                    checked={excessHandling === 'returned'}
                    onChange={() => setExcessHandling('returned')}
                    className="mt-0.5 accent-[#087F5B]"
                  />
                  <span>Change returned to customer (mark exact bill due as paid)</span>
                </label>
              </div>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setPayBill(null)}
                className="px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paySaving}
                className="flex-1 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-bold hover:bg-[#066347] disabled:opacity-60"
              >
                {paySaving ? 'Saving...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
