import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  Calendar,
  Droplets,
  IndianRupee,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Power,
  Smartphone,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { DeleteCustomerModal } from '@/components/ui/DeleteCustomerModal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { listBills, listPayments, recordPayment } from '@/services/billingService';
import {
  deleteCustomerWithOptions,
  getCustomerById,
  listCustomerRateHistory,
  toggleCustomerActive,
} from '@/services/customerService';
import { listCustomerEntries } from '@/services/entryService';
import { formatDisplayDate, getTodayISO } from '@/utils/dates';
import { formatINR, formatLitres, paiseToRupees, rupeesToPaise } from '@/utils/money';
import { normalizeIndianPhoneForWhatsApp } from '@/utils/sharing';
import type {
  Bill,
  Customer,
  CustomerRateHistory,
  MilkEntry,
  PaymentMethod,
  PaymentRecord,
} from '@/types';

export const CustomerDetailPage: React.FC = () => {
  const { customerId } = useParams<{ customerId: string }>();
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [entries, setEntries] = useState<MilkEntry[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [rateHistory, setRateHistory] = useState<CustomerRateHistory[]>([]);
  const [activeTab, setActiveTab] = useState<'entries' | 'bills' | 'payments' | 'rates'>('entries');

  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Payment Received modal
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payBillId, setPayBillId] = useState('');
  const [payMethod, setPayMethod] = useState<'upi' | 'cash'>('upi');
  const [excessHandling, setExcessHandling] = useState<'carry_forward' | 'returned'>(
    'carry_forward'
  );
  const [paySubmitting, setPaySubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!vendorProfile || !customerId) return;
    setLoading(true);
    try {
      const [cust, ent, bl, pay, rates] = await Promise.all([
        getCustomerById(vendorProfile.id, customerId),
        listCustomerEntries(vendorProfile.id, customerId),
        listBills(vendorProfile.id, customerId),
        listPayments(vendorProfile.id, customerId),
        listCustomerRateHistory(vendorProfile.id, customerId),
      ]);
      setCustomer(cust);
      setEntries(ent);
      setBills(bl);
      setPayments(pay);
      setRateHistory(rates);
    } catch (err) {
      showToast((err as Error).message || 'Could not load customer profile.', 'error');
    } finally {
      setLoading(false);
    }
  }, [vendorProfile, customerId, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (loading) {
    return <CowMilkingLoader label="Loading customer details..." />;
  }

  if (!customer || !vendorProfile) {
    return (
      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 text-center">
        <p className="text-sm font-semibold text-[#17231F]">Customer not found.</p>
        <Link to="/customers" className="mt-3 inline-block text-xs font-semibold text-[#087F5B]">
          ← Back to Customers
        </Link>
      </div>
    );
  }

  const outstandingBills = bills.filter(
    (b) => b.status === 'unpaid' || b.status === 'partially_paid' || b.status === 'finalized'
  );
  const totalOutstandingPaise = outstandingBills.reduce(
    (sum, b) => sum + Math.max(0, b.remainingPaise),
    0
  );
  const isDayNight =
    customer.entryMode === 'day_night' ||
    customer.subscriptions?.some((s) => (s.eveningQuantityMl || 0) > 0);

  const phone = customer.whatsappNumber || customer.mobileNumber;
  const waHref = `https://wa.me/${normalizeIndianPhoneForWhatsApp(phone)}`;

  const handleToggleStatus = async () => {
    try {
      await toggleCustomerActive(vendorProfile.id, customer.id, !customer.isActive);
      showToast(customer.isActive ? 'Customer marked Inactive.' : 'Customer reactivated.', 'success');
      setConfirmDeactivate(false);
      await loadData();
    } catch (err) {
      showToast((err as Error).message || 'Failed to update status.', 'error');
    }
  };

  const handleConfirmDelete = async (mode: 'customer_only' | 'all_data') => {
    setDeleting(true);
    try {
      const res = await deleteCustomerWithOptions(vendorProfile.id, customer.id, mode);
      setConfirmDelete(false);
      showToast(
        mode === 'all_data'
          ? `Deleted ${customer.name} (${res.entriesDeleted} entries, ${res.billsDeleted} bills cleared).`
          : `Deleted customer ${customer.name}.`,
        'success'
      );
      navigate('/customers', { replace: true });
    } catch (err) {
      showToast((err as Error).message || 'Could not delete customer.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = rupeesToPaise(payAmount);
    if (amountPaise <= 0) {
      showToast('Enter a valid payment amount greater than ₹0.', 'error');
      return;
    }

    const linkedBill = bills.find((b) => b.id === payBillId);
    setPaySubmitting(true);
    try {
      await recordPayment({
        vendorId: vendorProfile.id,
        customerId: customer.id,
        customerName: customer.name,
        billId: linkedBill?.id,
        billNumber: linkedBill?.billNumber,
        amountPaise,
        paymentDate: getTodayISO(),
        method: payMethod as PaymentMethod,
        excessHandling:
          linkedBill && amountPaise > linkedBill.remainingPaise ? excessHandling : undefined,
      });
      showToast('Payment recorded!', 'success');
      setPayOpen(false);
      setPayAmount('');
      await loadData();
    } catch (err) {
      showToast((err as Error).message || 'Could not record payment.', 'error');
    } finally {
      setPaySubmitting(false);
    }
  };

  const selectedBill = bills.find((b) => b.id === payBillId);
  const payAmountPaise = rupeesToPaise(payAmount);
  const excessPaise = selectedBill
    ? Math.max(0, payAmountPaise - selectedBill.remainingPaise)
    : 0;

  return (
    <div className="space-y-4">
      {/* Top Header Actions */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#64748B] hover:text-[#17231F]"
        >
          <ArrowLeft className="w-4 h-4" />
          Customers
        </Link>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setConfirmDeactivate(true)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              customer.isActive
                ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                : 'bg-slate-100 text-[#64748B] border-[#E2E8F0]'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {customer.isActive ? 'Active' : 'Inactive'}
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="p-2 rounded-xl border border-[#DC2626]/30 bg-white text-[#DC2626] hover:bg-[#DC2626]/5"
            aria-label="Remove customer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Centered Identity Profile Card */}
      <div className="rounded-3xl bg-white border border-[#E2E8F0] p-5 shadow-xs space-y-4">
        <div className="flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-full bg-[#087F5B]/12 text-[#087F5B] font-extrabold text-2xl flex items-center justify-center border-2 border-[#087F5B]/20">
            {customer.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="flex items-center gap-2 mt-2.5">
            <h1 className="text-xl font-bold text-[#17231F]">{customer.name}</h1>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                customer.transactionType === 'purchase'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-[#087F5B]/10 text-[#087F5B]'
              }`}
            >
              {customer.transactionType === 'purchase' ? 'Purchase' : 'Sell'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F6F8F6] border border-[#E2E8F0] font-semibold text-[#17231F]">
              {isDayNight ? (
                <>
                  <Moon className="w-3 h-3 text-indigo-500" /> Day &amp; Night
                </>
              ) : (
                <>
                  <Sun className="w-3 h-3 text-[#F59E0B]" /> Once Daily
                </>
              )}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              Joined {formatDisplayDate(customer.joiningDate)}
            </span>
          </div>
        </div>

        {/* Contact & Info Grid */}
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E2E8F0]">
          <a
            href={`tel:${phone}`}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-bold text-[#17231F] hover:border-[#087F5B]/40"
          >
            <Phone className="w-4 h-4 text-[#087F5B]" />
            <span>Call {phone}</span>
          </a>

          <a
            href={waHref}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#16A34A]/10 border border-[#16A34A]/25 text-xs font-bold text-[#16A34A] hover:bg-[#16A34A]/15"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp</span>
          </a>
        </div>

        {(customer.address || customer.notes) && (
          <div className="rounded-2xl bg-[#F6F8F6] border border-[#E2E8F0] p-3 space-y-1 text-xs text-[#64748B]">
            {customer.address && (
              <p className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0 mt-0.5" />
                <span className="text-[#17231F]">{customer.address}</span>
              </p>
            )}
            {customer.notes && <p className="pl-5">Note: {customer.notes}</p>}
          </div>
        )}
      </div>

      {/* 2-Card Grid: Account Balance & Milk Subscriptions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Account Balance Card */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">
                {customer.transactionType === 'purchase'
                  ? 'Amount Payable (Purchase)'
                  : 'Account Balance'}
              </p>
              <p
                className={`text-2xl font-extrabold tabular-nums mt-1 ${
                  totalOutstandingPaise > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                }`}
              >
                {formatINR(totalOutstandingPaise)}
              </p>
              <p className="text-[11px] text-[#64748B]">
                {outstandingBills.length} unpaid bill(s)
              </p>
            </div>
            {(customer.advanceCreditPaise || 0) > 0 && (
              <span className="px-2.5 py-1 rounded-xl bg-[#16A34A]/10 text-[#16A34A] text-xs font-bold">
                Advance: {formatINR(customer.advanceCreditPaise || 0)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setPayBillId(outstandingBills[0]?.id || '');
              setPayAmount(
                outstandingBills[0]
                  ? paiseToRupees(outstandingBills[0].remainingPaise).toString()
                  : ''
              );
              setPayMethod('upi');
              setExcessHandling('carry_forward');
              setPayOpen(true);
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#087F5B] text-white text-xs font-bold hover:bg-[#066347] inline-flex items-center justify-center gap-1.5"
          >
            <IndianRupee className="w-3.5 h-3.5" />
            Payment Received
          </button>
        </div>

        {/* Milk Subscriptions Card */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs space-y-2.5">
          <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
            <Droplets className="w-3.5 h-3.5 text-[#087F5B]" />
            Milk Subscriptions &amp; Rates
          </p>
          <div className="divide-y divide-[#E2E8F0]">
            {(customer.subscriptions || []).map((sub) => (
              <div key={sub.milkTypeId} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#17231F]">{sub.milkTypeName}</p>
                  <p className="text-xs text-[#64748B]">
                    {isDayNight
                      ? `Day ${formatLitres(sub.defaultQuantityMl)} • Night ${formatLitres(
                          sub.eveningQuantityMl || 0
                        )}`
                      : `${formatLitres(sub.defaultQuantityMl)} / day`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="px-2.5 py-1 rounded-xl bg-[#087F5B]/10 text-[#087F5B] text-xs font-bold tabular-nums">
                    {formatINR(sub.ratePaisePerLitre)}/L
                  </span>
                  {sub.hikeRatePaisePerLitre && sub.hikeEffectiveFrom && (
                    <p className="text-[10px] font-semibold text-[#B45309] mt-1">
                      Hike {formatINR(sub.hikeRatePaisePerLitre)}/L from{' '}
                      {formatDisplayDate(sub.hikeEffectiveFrom)}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Scrollbar-Free 4-Column Tab Bar */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs no-scrollbar">
        {(
          [
            { key: 'entries', label: 'Entries', count: entries.length },
            { key: 'bills', label: 'Bills', count: bills.length },
            { key: 'payments', label: 'Payments', count: payments.length },
            { key: 'rates', label: 'Rates', count: rateHistory.length },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold text-center transition-colors ${
              activeTab === tab.key
                ? 'bg-[#087F5B] text-white'
                : 'text-[#64748B] hover:text-[#17231F]'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
        {activeTab === 'entries' &&
          (entries.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-6">No milk entries recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {entries.slice(0, 60).map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <p className="font-semibold text-[#17231F]">
                      {formatDisplayDate(entry.date)} ({entry.shift === 'evening' ? 'Night' : 'Day'})
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {entry.milkTypeName} • {formatLitres(entry.quantityMl)} @{' '}
                      {formatINR(entry.ratePaisePerLitre)}/L
                    </p>
                    {entry.reason && (
                      <p className="text-[11px] text-[#B45309]">{entry.reason}</p>
                    )}
                  </div>
                  <span className="font-bold text-[#17231F] tabular-nums shrink-0">
                    {formatINR(entry.amountPaise)}
                  </span>
                </div>
              ))}
            </div>
          ))}

        {activeTab === 'bills' &&
          (bills.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-6">No bills generated yet.</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {bills.map((bill) => (
                <Link
                  key={bill.id}
                  to={`/bills/${bill.id}`}
                  className="py-3 flex items-center justify-between hover:bg-[#F6F8F6] px-2 rounded-xl"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#17231F]">{bill.billNumber}</p>
                    <p className="text-xs text-[#64748B]">
                      {formatDisplayDate(bill.periodStart)} – {formatDisplayDate(bill.periodEnd)} •{' '}
                      <span className="capitalize">{bill.status.replace('_', ' ')}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#17231F] tabular-nums">
                      {formatINR(bill.finalPayablePaise)}
                    </p>
                    <p className="text-xs text-[#DC2626] tabular-nums">
                      Due: {formatINR(bill.remainingPaise)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ))}

        {activeTab === 'payments' &&
          (payments.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-6">No payments recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {payments.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#17231F]">
                      {formatDisplayDate(p.paymentDate)} •{' '}
                      {p.method === 'upi' ? 'Online (UPI)' : p.method.toUpperCase()}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {p.billNumber ? `Bill ${p.billNumber}` : 'General Payment'}
                      {(p.advanceAddedPaise || 0) > 0 &&
                        ` • Advance +${formatINR(p.advanceAddedPaise || 0)}`}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-[#16A34A] tabular-nums">
                    +{formatINR(p.amountPaise)}
                  </span>
                </div>
              ))}
            </div>
          ))}

        {activeTab === 'rates' &&
          (rateHistory.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-6">No rate history entries yet.</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {rateHistory.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#17231F]">{r.milkTypeName}</p>
                    <p className="text-xs text-[#64748B]">
                      Effective from {formatDisplayDate(r.effectiveFrom)}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-[#087F5B] tabular-nums">
                    {formatINR(r.ratePaisePerLitre)}/L
                  </span>
                </div>
              ))}
            </div>
          ))}
      </div>

      {/* Simple Payment Received Modal */}
      {payOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
          <form
            onSubmit={handleRecordPayment}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#17231F]">Payment Received</h2>
                <p className="text-xs text-[#64748B]">{customer.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="p-1.5 rounded-xl text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {outstandingBills.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  Apply to Bill
                </label>
                <select
                  value={payBillId}
                  onChange={(e) => {
                    setPayBillId(e.target.value);
                    const b = outstandingBills.find((x) => x.id === e.target.value);
                    if (b) setPayAmount(paiseToRupees(b.remainingPaise).toString());
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
                >
                  <option value="">General Payment</option>
                  {outstandingBills.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.billNumber} (Due {formatINR(b.remainingPaise)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-2">
                Payment Mode <span className="text-[#DC2626]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPayMethod('upi')}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-bold ${
                    payMethod === 'upi'
                      ? 'bg-[#087F5B] text-white border-[#087F5B]'
                      : 'bg-white text-[#17231F] border-[#E2E8F0]'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  Online (UPI)
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod('cash')}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-bold ${
                    payMethod === 'cash'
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
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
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
                    name="excessCust"
                    checked={excessHandling === 'carry_forward'}
                    onChange={() => setExcessHandling('carry_forward')}
                    className="mt-0.5 accent-[#087F5B]"
                  />
                  <span>
                    Save <strong>{formatINR(excessPaise)}</strong> as Advance Credit for next
                    month&apos;s bill
                  </span>
                </label>
                <label className="flex items-start gap-2 text-xs text-[#64748B] cursor-pointer">
                  <input
                    type="radio"
                    name="excessCust"
                    checked={excessHandling === 'returned'}
                    onChange={() => setExcessHandling('returned')}
                    className="mt-0.5 accent-[#087F5B]"
                  />
                  <span>Change returned to customer</span>
                </label>
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paySubmitting}
                className="flex-1 py-2.5 rounded-xl bg-[#087F5B] text-white text-sm font-bold hover:bg-[#066347] disabled:opacity-60"
              >
                {paySubmitting ? 'Saving...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeactivate}
        title={customer.isActive ? 'Mark Customer Inactive?' : 'Reactivate Customer?'}
        description={
          customer.isActive
            ? 'Inactive customers are paused from daily milk entries while keeping all past bills and payments intact.'
            : 'Reactivating will allow recording daily milk entries and monthly bills again.'
        }
        confirmLabel={customer.isActive ? 'Mark Inactive' : 'Reactivate'}
        variant={customer.isActive ? 'danger' : 'primary'}
        onConfirm={() => void handleToggleStatus()}
        onCancel={() => setConfirmDeactivate(false)}
      />

      <DeleteCustomerModal
        customer={confirmDelete ? customer : null}
        loading={deleting}
        onConfirm={(mode) => void handleConfirmDelete(mode)}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
};
