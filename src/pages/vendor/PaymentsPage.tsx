import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IndianRupee, Plus, Search } from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { listBills, listPayments, recordPayment } from '@/services/billingService';
import { listCustomers } from '@/services/customerService';
import { formatDisplayDate, getTodayISO } from '@/utils/dates';
import { formatINR, paiseToRupees, rupeesToPaise } from '@/utils/money';
import type { Bill, Customer, PaymentMethod, PaymentRecord } from '@/types';

export const PaymentsPage: React.FC = () => {
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tab, setTab] = useState<'outstanding' | 'history'>('outstanding');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedBillId, setSelectedBillId] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [paymentDate, setPaymentDate] = useState(getTodayISO());
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!vendorProfile) return;
    setLoading(true);
    try {
      const [bl, pay, cust] = await Promise.all([
        listBills(vendorProfile.id),
        listPayments(vendorProfile.id),
        listCustomers(vendorProfile.id, false),
      ]);
      setBills(bl);
      setPayments(pay);
      setCustomers(cust);
    } catch (err) {
      showToast((err as Error).message || 'Could not load payments.', 'error');
    } finally {
      setLoading(false);
    }
  }, [vendorProfile, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const customerOutstandingList = useMemo(() => {
    const map = new Map<
      string,
      { customerId: string; customerName: string; unpaidBills: Bill[]; totalDuePaise: number }
    >();

    for (const bill of bills) {
      if (
        bill.status !== 'unpaid' &&
        bill.status !== 'partially_paid' &&
        bill.status !== 'finalized'
      ) {
        continue;
      }
      if (bill.remainingPaise <= 0) continue;

      const existing = map.get(bill.customerId) || {
        customerId: bill.customerId,
        customerName: bill.customerName,
        unpaidBills: [],
        totalDuePaise: 0,
      };
      existing.unpaidBills.push(bill);
      existing.totalDuePaise += bill.remainingPaise;
      map.set(bill.customerId, existing);
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values())
      .filter((item) => !q || item.customerName.toLowerCase().includes(q))
      .sort((a, b) => b.totalDuePaise - a.totalDuePaise);
  }, [bills, search]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter(
      (p) =>
        !q ||
        p.customerName.toLowerCase().includes(q) ||
        (p.billNumber || '').toLowerCase().includes(q) ||
        (p.reference || '').toLowerCase().includes(q)
    );
  }, [payments, search]);

  const totalOutstandingPaise = customerOutstandingList.reduce(
    (sum, item) => sum + item.totalDuePaise,
    0
  );

  const openPaymentModal = (customerId?: string, bill?: Bill) => {
    const cid = customerId || customerOutstandingList[0]?.customerId || customers[0]?.id || '';
    const firstBill =
      bill ||
      bills.find(
        (b) =>
          b.customerId === cid &&
          (b.status === 'unpaid' || b.status === 'partially_paid' || b.status === 'finalized') &&
          b.remainingPaise > 0
      );
    setSelectedCustomerId(cid);
    setSelectedBillId(firstBill?.id || '');
    setAmountRupees(firstBill ? paiseToRupees(firstBill.remainingPaise).toString() : '');
    setPaymentDate(getTodayISO());
    setMethod('upi');
    setReference('');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const customerUnpaidBills = useMemo(
    () =>
      bills.filter(
        (b) =>
          b.customerId === selectedCustomerId &&
          (b.status === 'unpaid' || b.status === 'partially_paid' || b.status === 'finalized') &&
          b.remainingPaise > 0
      ),
    [bills, selectedCustomerId]
  );

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorProfile) return;

    const customer = customers.find((c) => c.id === selectedCustomerId);
    if (!customer) {
      setFormError('Select a customer.');
      return;
    }
    const amtNum = parseFloat(amountRupees);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      setFormError('Payment amount must be greater than ₹0.');
      return;
    }
    if (!paymentDate || !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
      setFormError('Select a valid payment date.');
      return;
    }

    const amountPaise = rupeesToPaise(amtNum);
    const linkedBill = bills.find((b) => b.id === selectedBillId);

    setFormError('');
    setSaving(true);
    try {
      await recordPayment({
        vendorId: vendorProfile.id,
        customerId: customer.id,
        customerName: customer.name,
        billId: linkedBill?.id,
        billNumber: linkedBill?.billNumber,
        amountPaise,
        paymentDate,
        method,
        reference,
        notes,
      });
      showToast('Payment recorded!', 'success');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError((err as Error).message || 'Could not record payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#17231F]">Payments</h1>
          <p className="text-xs text-[#64748B]">
            Total Outstanding:{' '}
            <span className="font-bold text-[#DC2626] tabular-nums">
              {formatINR(totalOutstandingPaise)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => openPaymentModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347]"
        >
          <Plus className="w-4 h-4" />
          <span>Record</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="inline-flex rounded-xl bg-white border border-[#E2E8F0] p-1 self-start">
          <button
            type="button"
            onClick={() => setTab('outstanding')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              tab === 'outstanding' ? 'bg-[#087F5B] text-white' : 'text-[#64748B]'
            }`}
          >
            Outstanding ({customerOutstandingList.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              tab === 'history' ? 'bg-[#087F5B] text-white' : 'text-[#64748B]'
            }`}
          >
            History ({payments.length})
          </button>
        </div>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, bill #, or UTR..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0]"
          />
        </div>
      </div>

      {loading ? (
        <CowMilkingLoader label="Loading payments..." />
      ) : tab === 'outstanding' ? (
        customerOutstandingList.length === 0 ? (
          <EmptyState
            icon={IndianRupee}
            title="All caught up!"
            description="There are no unpaid or partially paid bills right now."
          />
        ) : (
          <div className="space-y-2.5">
            {customerOutstandingList.map((item) => {
              const custObj = customers.find((c) => c.id === item.customerId);
              const isPurchase = custObj?.transactionType === 'purchase';
              return (
              <div
                key={item.customerId}
                className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/customers/${item.customerId}`}
                        className="text-base font-bold text-[#17231F] hover:text-[#087F5B]"
                      >
                        {item.customerName}
                      </Link>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          isPurchase
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#087F5B]/10 text-[#087F5B]'
                        }`}
                      >
                        {isPurchase ? 'Purchase' : 'Sell'}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {item.unpaidBills.length} unpaid bill(s)
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold text-[#DC2626] tabular-nums">
                      {formatINR(item.totalDuePaise)}
                    </p>
                    <button
                      type="button"
                      onClick={() => openPaymentModal(item.customerId, item.unpaidBills[0])}
                      className="mt-1 text-xs font-bold text-[#087F5B]"
                    >
                      {isPurchase ? '+ Pay Supplier' : '+ Collect Payment'}
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )
      ) : filteredPayments.length === 0 ? (
        <EmptyState
          icon={IndianRupee}
          title="No payments recorded yet"
          description="Record full or partial UPI, cash, or bank transfer payments from your customers."
          actionLabel="Record Payment"
          onAction={() => openPaymentModal()}
        />
      ) : (
        <div className="rounded-2xl bg-white border border-[#E2E8F0] divide-y divide-[#E2E8F0] shadow-xs">
          {filteredPayments.map((p) => (
            <div key={p.id} className="p-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#17231F]">{p.customerName}</p>
                <p className="text-xs text-[#64748B]">
                  {formatDisplayDate(p.paymentDate)} • {p.method.toUpperCase()}
                  {p.billNumber ? ` • ${p.billNumber}` : ''}
                  {p.reference ? ` • Ref: ${p.reference}` : ''}
                </p>
              </div>
              <span className="text-sm font-bold text-[#16A34A] tabular-nums">
                +{formatINR(p.amountPaise)}
              </span>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
          <form
            onSubmit={handleSavePayment}
            noValidate
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <h2 className="text-lg font-bold text-[#17231F]">Record Payment</h2>

            {formError && (
              <div className="rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 px-3 py-2 text-xs text-[#DC2626]">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Customer <span className="text-[#DC2626]">*</span>
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => {
                  const cid = e.target.value;
                  setSelectedCustomerId(cid);
                  const first = bills.find(
                    (b) =>
                      b.customerId === cid &&
                      (b.status === 'unpaid' ||
                        b.status === 'partially_paid' ||
                        b.status === 'finalized') &&
                      b.remainingPaise > 0
                  );
                  setSelectedBillId(first?.id || '');
                  setAmountRupees(first ? paiseToRupees(first.remainingPaise).toString() : '');
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.mobileNumber})
                  </option>
                ))}
              </select>
            </div>

            {customerUnpaidBills.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  Apply to Bill
                </label>
                <select
                  value={selectedBillId}
                  onChange={(e) => {
                    setSelectedBillId(e.target.value);
                    const b = customerUnpaidBills.find((x) => x.id === e.target.value);
                    if (b) setAmountRupees(paiseToRupees(b.remainingPaise).toString());
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
                >
                  <option value="">General payment (not linked)</option>
                  {customerUnpaidBills.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.billNumber} (Due {formatINR(b.remainingPaise)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  Amount (₹) <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  Date <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">Method</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  Txn Ref (optional)
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="UTR / Ref"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347] disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Payment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
