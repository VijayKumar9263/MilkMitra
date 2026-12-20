import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { listBills } from '@/services/billingService';
import { listEntriesInRange } from '@/services/entryService';
import { getBillingSettings } from '@/services/vendorService';
import { formatDisplayDate, getBillingPeriodForDate, getTodayISO } from '@/utils/dates';
import { formatINR, formatLitres, mlToLitres, paiseToRupees } from '@/utils/money';
import type { Bill, MilkEntry } from '@/types';

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const str = String(val);
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const ReportsPage: React.FC = () => {
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<MilkEntry[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);

  useEffect(() => {
    if (!vendorProfile) return;
    getBillingSettings(vendorProfile.id).then((settings) => {
      const period = getBillingPeriodForDate(getTodayISO(), settings);
      setStartDate(period.startDate);
      setEndDate(period.endDate);
    });
  }, [vendorProfile]);

  const loadReports = useCallback(async () => {
    if (!vendorProfile || !startDate || !endDate) return;
    if (startDate > endDate) {
      showToast('"From" date cannot be after "To" date.', 'error');
      return;
    }
    setLoading(true);
    try {
      const [ent, bl] = await Promise.all([
        listEntriesInRange(vendorProfile.id, startDate, endDate),
        listBills(vendorProfile.id),
      ]);
      setEntries(ent);
      setBills(bl);
    } catch (err) {
      showToast((err as Error).message || 'Could not load reports.', 'error');
    } finally {
      setLoading(false);
    }
  }, [vendorProfile, startDate, endDate, showToast]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const dailySummary = useMemo(() => {
    const map = new Map<string, { date: string; qtyMl: number; amountPaise: number; count: number }>();
    for (const e of entries) {
      const item = map.get(e.date) || { date: e.date, qtyMl: 0, amountPaise: 0, count: 0 };
      item.qtyMl += e.quantityMl;
      item.amountPaise += e.amountPaise;
      item.count += 1;
      map.set(e.date, item);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [entries]);

  const milkTypeSummary = useMemo(() => {
    const map = new Map<string, { name: string; qtyMl: number; amountPaise: number }>();
    for (const e of entries) {
      const item = map.get(e.milkTypeId) || { name: e.milkTypeName, qtyMl: 0, amountPaise: 0 };
      item.qtyMl += e.quantityMl;
      item.amountPaise += e.amountPaise;
      map.set(e.milkTypeId, item);
    }
    return Array.from(map.values()).sort((a, b) => b.qtyMl - a.qtyMl);
  }, [entries]);

  const customerConsumption = useMemo(() => {
    const map = new Map<string, { customerId: string; name: string; qtyMl: number; amountPaise: number }>();
    for (const e of entries) {
      const item = map.get(e.customerId) || {
        customerId: e.customerId,
        name: e.customerName,
        qtyMl: 0,
        amountPaise: 0,
      };
      item.qtyMl += e.quantityMl;
      item.amountPaise += e.amountPaise;
      map.set(e.customerId, item);
    }
    return Array.from(map.values()).sort((a, b) => b.amountPaise - a.amountPaise);
  }, [entries]);

  const billingTotals = useMemo(() => {
    const activeBills = bills.filter(
      (b) =>
        b.status !== 'cancelled' &&
        b.status !== 'revised' &&
        (!startDate || b.periodEnd >= startDate) &&
        (!endDate || b.periodStart <= endDate)
    );
    const totalBilledPaise = activeBills.reduce((s, b) => s + b.subtotalPaise, 0);
    const totalPaidPaise = activeBills.reduce((s, b) => s + b.paidPaise, 0);
    const totalUnpaidPaise = activeBills.reduce((s, b) => s + b.remainingPaise, 0);
    return { count: activeBills.length, totalBilledPaise, totalPaidPaise, totalUnpaidPaise };
  }, [bills, startDate, endDate]);

  const totalMilkMl = entries.reduce((s, e) => s + e.quantityMl, 0);
  const totalMilkValuePaise = entries.reduce((s, e) => s + e.amountPaise, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#17231F]">Reports &amp; Collection</h1>
          <p className="text-xs text-[#64748B]">
            Daily/monthly milk totals, milk-type breakdown, and billing collections
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `milk-collection-${startDate}_to_${endDate}.csv`,
                ['Date', 'Entries', 'Total Litres', 'Total Value (INR)'],
                dailySummary.map((d) => [
                  d.date,
                  d.count,
                  mlToLitres(d.qtyMl).toFixed(3),
                  paiseToRupees(d.amountPaise).toFixed(2),
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#17231F]"
          >
            <Download className="w-3.5 h-3.5 text-[#087F5B]" />
            Collection CSV
          </button>

          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `customer-consumption-${startDate}_to_${endDate}.csv`,
                ['Customer', 'Total Litres', 'Total Value (INR)'],
                customerConsumption.map((c) => [
                  c.name,
                  mlToLitres(c.qtyMl).toFixed(3),
                  paiseToRupees(c.amountPaise).toFixed(2),
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#17231F]"
          >
            <Download className="w-3.5 h-3.5 text-[#087F5B]" />
            Customer CSV
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#17231F] mb-1">From</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#17231F] mb-1">To</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
          />
        </div>
      </div>

      {loading ? (
        <CowMilkingLoader label="Loading reports..." />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">Period Milk</p>
              <p className="text-xl font-bold text-[#17231F] mt-1 tabular-nums">
                {formatLitres(totalMilkMl)}
              </p>
              <p className="text-xs text-[#087F5B] font-semibold tabular-nums">
                {formatINR(totalMilkValuePaise)}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">Billed ({billingTotals.count})</p>
              <p className="text-xl font-bold text-[#17231F] mt-1 tabular-nums">
                {formatINR(billingTotals.totalBilledPaise)}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">Collected</p>
              <p className="text-xl font-bold text-[#16A34A] mt-1 tabular-nums">
                {formatINR(billingTotals.totalPaidPaise)}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">Unpaid</p>
              <p className="text-xl font-bold text-[#DC2626] mt-1 tabular-nums">
                {formatINR(billingTotals.totalUnpaidPaise)}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
            <h2 className="text-sm font-bold text-[#17231F] mb-3">Milk Type-wise Collection</h2>
            {milkTypeSummary.length === 0 ? (
              <p className="text-xs text-[#64748B]">No entries in this date range.</p>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {milkTypeSummary.map((m) => (
                  <div key={m.name} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-[#17231F]">{m.name}</span>
                    <div className="text-right tabular-nums">
                      <span className="font-semibold text-[#17231F] mr-3">
                        {formatLitres(m.qtyMl)}
                      </span>
                      <span className="font-bold text-[#087F5B]">
                        {formatINR(m.amountPaise)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
            <h2 className="text-sm font-bold text-[#17231F] mb-3">
              Customer-wise Consumption ({customerConsumption.length})
            </h2>
            {customerConsumption.length === 0 ? (
              <p className="text-xs text-[#64748B]">No customer entries in this date range.</p>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {customerConsumption.map((c) => (
                  <div
                    key={c.customerId}
                    className="py-2.5 flex items-center justify-between text-sm"
                  >
                    <span className="font-medium text-[#17231F]">{c.name}</span>
                    <div className="text-right tabular-nums">
                      <span className="text-[#64748B] mr-3">{formatLitres(c.qtyMl)}</span>
                      <span className="font-bold text-[#17231F]">{formatINR(c.amountPaise)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
            <h2 className="text-sm font-bold text-[#17231F] mb-3">
              Daily Milk Collection ({dailySummary.length} days)
            </h2>
            {dailySummary.length === 0 ? (
              <p className="text-xs text-[#64748B]">No daily records in this date range.</p>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {dailySummary.map((d) => (
                  <div key={d.date} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-[#17231F]">{formatDisplayDate(d.date)}</p>
                      <p className="text-xs text-[#64748B]">{d.count} deliveries</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-bold text-[#17231F]">{formatLitres(d.qtyMl)}</p>
                      <p className="text-xs text-[#087F5B] font-semibold">
                        {formatINR(d.amountPaise)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
