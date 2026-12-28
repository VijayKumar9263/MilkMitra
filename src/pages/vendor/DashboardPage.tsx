import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calendar,
  FileText,
  IndianRupee,
  Milk,
  Plus,
  Receipt,
  Send,
  UserPlus,
  Users,
} from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { listBills } from '@/services/billingService';
import { listCustomers } from '@/services/customerService';
import { listAllEntries } from '@/services/entryService';
import { computeTotalMilkSelling } from '@/utils/billingEngine';
import {
  getBillingPeriodForDate,
  getPreviousBillingPeriod,
  getTodayISO,
} from '@/utils/dates';
import { formatINR, formatLitres } from '@/utils/money';
import type { Bill, Customer, MilkEntry } from '@/types';

const CALENDAR_SETTINGS = { cycleType: 'calendar_month' as const, cycleStartDay: 1 };

export const DashboardPage: React.FC = () => {
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [allEntries, setAllEntries] = useState<MilkEntry[]>([]);
  const [periodEntries, setPeriodEntries] = useState<MilkEntry[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [duePrevPeriodInfo, setDuePrevPeriodInfo] = useState<{
    label: string;
    startDate: string;
    endDate: string;
    unbilledCount: number;
  } | null>(null);

  useEffect(() => {
    if (!vendorProfile) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const today = getTodayISO();
        const currentPeriod = getBillingPeriodForDate(today, CALENDAR_SETTINGS);
        const prevPeriod = getPreviousBillingPeriod(today, CALENDAR_SETTINGS);

        const [custList, everyEntry, billList] = await Promise.all([
          listCustomers(vendorProfile.id, false),
          listAllEntries(vendorProfile.id),
          listBills(vendorProfile.id),
        ]);

        if (cancelled) return;

        const pEntries = everyEntry.filter(
          (e) => e.date >= currentPeriod.startDate && e.date <= currentPeriod.endDate
        );
        const prevEntries = everyEntry.filter(
          (e) => e.date >= prevPeriod.startDate && e.date <= prevPeriod.endDate
        );

        setCustomers(custList);
        setAllEntries(everyEntry);
        setPeriodEntries(pEntries);
        setBills(billList);

        const customersWithPrevEntries = new Set(prevEntries.map((e) => e.customerId));
        const billedPrevCustomers = new Set(
          billList
            .filter(
              (b) =>
                b.periodKey === prevPeriod.periodKey &&
                b.status !== 'cancelled' &&
                b.status !== 'revised'
            )
            .map((b) => b.customerId)
        );
        let unbilledCount = 0;
        for (const cid of customersWithPrevEntries) {
          if (!billedPrevCustomers.has(cid)) unbilledCount++;
        }

        if (unbilledCount > 0) {
          setDuePrevPeriodInfo({
            label: prevPeriod.label,
            startDate: prevPeriod.startDate,
            endDate: prevPeriod.endDate,
            unbilledCount,
          });
        } else {
          setDuePrevPeriodInfo(null);
        }
      } catch (err) {
        if (!cancelled) {
          showToast((err as Error).message || 'Could not load dashboard metrics.', 'error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [vendorProfile, showToast]);

  if (!vendorProfile) return null;

  if (loading) {
    return <CowMilkingLoader label="Loading your dairy dashboard..." size="lg" />;
  }

  const purchaseCustomerIds = new Set(
    customers.filter((c) => c.transactionType === 'purchase').map((c) => c.id)
  );
  const sellCustomers = customers.filter((c) => c.transactionType !== 'purchase');
  const purchaseCustomers = customers.filter((c) => c.transactionType === 'purchase');
  const activeSellCustomers = sellCustomers.filter((c) => c.isActive);

  const sellEntries = allEntries.filter((e) => !purchaseCustomerIds.has(e.customerId));
  const purchaseEntries = allEntries.filter((e) => purchaseCustomerIds.has(e.customerId));
  const sellPeriodEntries = periodEntries.filter((e) => !purchaseCustomerIds.has(e.customerId));

  const sellBills = bills.filter((b) => !purchaseCustomerIds.has(b.customerId));
  const purchaseBills = bills.filter((b) => purchaseCustomerIds.has(b.customerId));

  const { totalQtyMl: totalSellingQtyMl, totalValuePaise: totalSellingPaise } =
    computeTotalMilkSelling(sellEntries);

  const { totalQtyMl: totalPurchaseQtyMl, totalValuePaise: totalPurchasePaise } =
    computeTotalMilkSelling(purchaseEntries);

  const periodQtyMl = sellPeriodEntries.reduce((sum, e) => sum + e.quantityMl, 0);
  const periodValuePaise = sellPeriodEntries.reduce((sum, e) => sum + e.amountPaise, 0);

  const totalOutstandingPaise = sellBills
    .filter((b) => b.status === 'unpaid' || b.status === 'partially_paid' || b.status === 'finalized')
    .reduce((sum, b) => sum + Math.max(0, b.remainingPaise), 0);

  const totalPurchasePayablePaise = purchaseBills
    .filter((b) => b.status === 'unpaid' || b.status === 'partially_paid' || b.status === 'finalized')
    .reduce((sum, b) => sum + Math.max(0, b.remainingPaise), 0);

  const hasPurchaseData =
    purchaseCustomers.length > 0 || purchaseEntries.length > 0 || purchaseBills.length > 0;

  return (
    <div className="space-y-5">
      {/* Hero Card: Today's Milk Collection */}
      <div className="rounded-3xl bg-[#087F5B] text-white p-5 shadow-sm flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 48 48" className="w-9 h-9" fill="none" aria-hidden="true">
              <path
                d="M14 10H34L31 38C30.8 39.7 29.4 41 27.7 41H20.3C18.6 41 17.2 39.7 17 38L14 10Z"
                fill="#FFFFFF"
                fillOpacity="0.95"
              />
              <path
                d="M15.5 21C19 19 22 23 26 21C29 19.5 31 20.5 32.5 21.5L30.8 38C30.6 39.1 29.7 40 28.5 40H19.5C18.3 40 17.4 39.1 17.2 38L15.5 21Z"
                fill="#DCFCE7"
              />
              <ellipse cx="24" cy="10" rx="10" ry="2.2" fill="#E2E8F0" />
            </svg>
          </div>
          <div>
            <p className="text-xs font-medium text-white/85">Total Milk Selling</p>
            <p className="text-3xl font-extrabold tabular-nums tracking-tight mt-0.5">
              {formatINR(totalSellingPaise)}
            </p>
            <p className="text-xs font-semibold text-emerald-100 mt-0.5 tabular-nums">
              Total Sold: {formatLitres(totalSellingQtyMl)} • {sellCustomers.length} customer(s)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/entries')}
          className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#087F5B] text-xs font-bold hover:bg-emerald-50 shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Entry
        </button>
      </div>

      {/* Separate Purchase Summary Card (shown when Purchase customers/entries exist) */}
      {hasPurchaseData && (
        <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4 flex items-center justify-between gap-3 shadow-xs">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-xs font-bold text-amber-900">Total Milk Purchased</p>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200/70 text-amber-900">
                Purchase
              </span>
            </div>
            <p className="text-2xl font-extrabold text-[#17231F] tabular-nums mt-0.5">
              {formatINR(totalPurchasePaise)}
            </p>
            <p className="text-xs font-medium text-amber-900/80 mt-0.5 tabular-nums">
              Bought: {formatLitres(totalPurchaseQtyMl)} • {purchaseCustomers.length} supplier(s)
            </p>
          </div>

          <Link
            to="/payments"
            className="text-right px-3 py-2 rounded-xl bg-white border border-amber-200 shrink-0 hover:border-amber-400"
          >
            <p className="text-[10px] font-semibold uppercase text-[#64748B]">To Pay</p>
            <p className="text-sm font-extrabold text-[#B45309] tabular-nums">
              {formatINR(totalPurchasePayablePaise)}
            </p>
          </Link>
        </div>
      )}

      {/* First-Time Beginner Guide (only when 0 customers exist) */}
      {customers.length === 0 && (
        <div className="rounded-2xl bg-white border-2 border-[#087F5B]/30 p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/MilkMitra_Cow_Mascot.png"
              alt="Milk Mitra"
              className="w-10 h-10 object-contain"
            />
            <div>
              <h2 className="text-sm font-bold text-[#17231F]">3 Easy Steps to Get Started</h2>
              <p className="text-xs text-[#64748B]">Set up your daily milk register in 2 minutes</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[#F6F8F6] border border-[#E2E8F0]">
              <span className="font-bold text-[#087F5B]">1. Add Customers</span>
              <p className="text-[#64748B] mt-0.5">Save customer name, WhatsApp number, and rate</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F6F8F6] border border-[#E2E8F0]">
              <span className="font-bold text-[#087F5B]">2. Monthly Milk Calendar</span>
              <p className="text-[#64748B] mt-0.5">Tap dates to adjust milk or fill defaults</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F6F8F6] border border-[#E2E8F0]">
              <span className="font-bold text-[#087F5B]">3. Share Bills</span>
              <p className="text-[#64748B] mt-0.5">Send monthly PDF &amp; UPI QR on WhatsApp / SMS</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/customers?new=1')}
            className="w-full py-3 rounded-xl bg-[#087F5B] text-white text-sm font-bold hover:bg-[#066347]"
          >
            + Add First Customer
          </button>
        </div>
      )}

      {/* Due Bill Detection Banner */}
      {duePrevPeriodInfo && (
        <div className="rounded-2xl bg-[#087F5B]/8 border border-[#087F5B]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#087F5B] text-white flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#17231F]">
                Monthly bills ready ({duePrevPeriodInfo.label})
              </p>
              <p className="text-xs text-[#64748B] mt-0.5">
                {duePrevPeriodInfo.unbilledCount} customer(s) have entries without generated bills.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              navigate(
                `/bills?generate=1&month=${duePrevPeriodInfo.startDate.slice(0, 7)}`
              )
            }
            className="px-4 py-2.5 rounded-xl bg-[#087F5B] text-white text-xs font-semibold hover:bg-[#066347] shrink-0"
          >
            Generate Bills
          </button>
        </div>
      )}

      {/* 3 Core Summary Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <Link
          to="/customers"
          className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-xs hover:border-[#087F5B]/40"
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-[#64748B]">
            <span>Customers</span>
            <Users className="w-4 h-4 text-[#087F5B]" />
          </div>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-[#17231F] tabular-nums">
            {activeSellCustomers.length}
          </p>
          <p className="text-[10px] text-[#64748B]">
            {hasPurchaseData
              ? `Sell (+${purchaseCustomers.filter((c) => c.isActive).length} Buy)`
              : 'Active'}
          </p>
        </Link>

        <Link
          to="/reports"
          className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-xs hover:border-[#087F5B]/40"
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-[#64748B]">
            <span>This Month</span>
            <Calendar className="w-4 h-4 text-[#20A477]" />
          </div>
          <p className="mt-1.5 text-lg sm:text-2xl font-bold text-[#17231F] tabular-nums truncate">
            {formatINR(periodValuePaise)}
          </p>
          <p className="text-[10px] text-[#64748B] tabular-nums">{formatLitres(periodQtyMl)}</p>
        </Link>

        <Link
          to="/payments"
          className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-xs hover:border-[#087F5B]/40"
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-[#64748B]">
            <span>Outstanding</span>
            <IndianRupee className="w-4 h-4 text-[#DC2626]" />
          </div>
          <p className="mt-1.5 text-lg sm:text-2xl font-bold text-[#DC2626] tabular-nums truncate">
            {formatINR(totalOutstandingPaise)}
          </p>
          <p className="text-[10px] text-[#64748B]">Pending</p>
        </Link>
      </div>

      {/* 4 Quick Action Shortcut Cards */}
      <div>
        <h2 className="text-sm font-bold text-[#17231F] mb-2.5">Quick Actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => navigate('/entries')}
            className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#087F5B] shadow-xs text-center active:scale-[0.98] transition-all"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#087F5B]/10 text-[#087F5B] flex items-center justify-center">
              <Milk className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#17231F]">Add Milk Entry</p>
              <p className="text-[11px] text-[#64748B]">Monthly calendar</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/bills?generate=1')}
            className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#087F5B] shadow-xs text-center active:scale-[0.98] transition-all"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#20A477]/12 text-[#087F5B] flex items-center justify-center">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#17231F]">Generate Bills</p>
              <p className="text-[11px] text-[#64748B]">PDF &amp; WhatsApp</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/customers?new=1')}
            className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#087F5B] shadow-xs text-center active:scale-[0.98] transition-all"
          >
            <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#17231F]">Add Customer</p>
              <p className="text-[11px] text-[#64748B]">New subscriber</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/payments')}
            className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#087F5B] shadow-xs text-center active:scale-[0.98] transition-all"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/15 text-[#B45309] flex items-center justify-center">
              <IndianRupee className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#17231F]">Collect Payments</p>
              <p className="text-[11px] text-[#64748B]">Online / Cash</p>
            </div>
          </button>
        </div>
      </div>

      <div className="text-center pt-1">
        <Link
          to="/help"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#087F5B]"
        >
          <FileText className="w-3.5 h-3.5" />
          How to use Milk Mitra (Help &amp; Guide)
        </Link>
      </div>
    </div>
  );
};
