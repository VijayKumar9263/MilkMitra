import React, { useEffect, useMemo, useState } from 'react';
import { FileText, ShieldCheck, Store, UserCheck, UserX, Users } from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { useToast } from '@/contexts/ToastContext';
import {
  fetchAllVendors,
  fetchPlatformOverviewStats,
  type PlatformOverviewStats,
} from '@/services/adminService';
import type { VendorProfile } from '@/types';

export const AdminOverviewPage: React.FC = () => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [vendors, setVendors] = useState<VendorProfile[]>([]);
  const [stats, setStats] = useState<PlatformOverviewStats | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const list = await fetchAllVendors();
        const s = await fetchPlatformOverviewStats(list);
        if (!cancelled) {
          setVendors(list);
          setStats(s);
        }
      } catch (err) {
        if (!cancelled) {
          showToast((err as Error).message || 'Could not load platform metrics.', 'error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const monthlyRegistrations = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of vendors) {
      const ym = v.createdAt.slice(0, 7);
      map.set(ym, (map.get(ym) || 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 6);
  }, [vendors]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#17231F]">Platform Overview</h1>
        <p className="text-xs text-[#64748B]">
          Milk Mitra Super Admin — multi-tenant vendor health &amp; usage metrics
        </p>
      </div>

      {loading || !stats ? (
        <CowMilkingLoader label="Loading platform overview..." />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>Total Vendors</span>
              <Store className="w-4 h-4 text-[#087F5B]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#17231F] tabular-nums">
              {stats.totalVendors}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>Active</span>
              <UserCheck className="w-4 h-4 text-[#16A34A]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#16A34A] tabular-nums">
              {stats.activeVendors}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>Suspended</span>
              <UserX className="w-4 h-4 text-[#DC2626]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#DC2626] tabular-nums">
              {stats.suspendedVendors}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>Customers</span>
              <Users className="w-4 h-4 text-[#087F5B]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#17231F] tabular-nums">
              {stats.totalCustomers}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>Generated Bills</span>
              <FileText className="w-4 h-4 text-[#20A477]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#17231F] tabular-nums">
              {stats.totalBills}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xs">
          <h2 className="text-sm font-bold text-[#17231F] mb-3">
            Vendor Registrations by Month
          </h2>
          {monthlyRegistrations.length === 0 ? (
            <p className="text-xs text-[#64748B]">No vendor registrations yet.</p>
          ) : (
            <div className="space-y-2.5">
              {monthlyRegistrations.map(([month, count]) => (
                <div key={month} className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[#17231F]">{month}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#087F5B]/10 text-[#087F5B] text-xs font-bold tabular-nums">
                    {count} vendor(s)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xs">
          <h2 className="text-sm font-bold text-[#17231F] flex items-center gap-2 mb-2">
            <ShieldCheck className="w-4 h-4 text-[#087F5B]" />
            Role Security Note
          </h2>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Super Admin accounts are provisioned strictly server-side via Firebase Custom Claims (
            <code className="font-mono text-[#17231F]">platformAdmin: true</code>) or a protected{' '}
            <code className="font-mono text-[#17231F]">platformAdmins/{'{uid}'}</code> document
            created via Firebase Console / Admin SDK. Public registration can never grant admin privileges.
          </p>
        </div>
      </div>
    </div>
  );
};
