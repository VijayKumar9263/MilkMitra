import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, ShieldAlert, ShieldCheck, Store } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { fetchAllVendors, setVendorAccountStatus } from '@/services/adminService';
import { formatDisplayDate } from '@/utils/dates';
import type { VendorProfile } from '@/types';

export const AdminVendorsPage: React.FC = () => {
  const { platformAdmin } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [vendors, setVendors] = useState<VendorProfile[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [selectedVendor, setSelectedVendor] = useState<VendorProfile | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [confirmVendor, setConfirmVendor] = useState<{
    vendor: VendorProfile;
    nextStatus: 'active' | 'suspended';
  } | null>(null);
  const [updating, setUpdating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAllVendors();
      setVendors(list);
    } catch (err) {
      showToast((err as Error).message || 'Could not load vendors.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.businessName.toLowerCase().includes(q) ||
        v.ownerName.toLowerCase().includes(q) ||
        v.mobileNumber.includes(q) ||
        ((v.email || '').toLowerCase().includes(q) &&
          !(v.email || '').endsWith('@phone.milkmitra.app'))
      );
    });
  }, [vendors, search, statusFilter]);

  const handleToggleStatus = async () => {
    if (!confirmVendor || !platformAdmin) return;
    setUpdating(true);
    try {
      await setVendorAccountStatus({
        adminUid: platformAdmin.uid,
        adminEmail: platformAdmin.email,
        vendor: confirmVendor.vendor,
        nextStatus: confirmVendor.nextStatus,
        reason: suspendReason,
      });
      showToast(
        `Vendor ${
          confirmVendor.nextStatus === 'suspended' ? 'suspended' : 'activated'
        } successfully.`,
        'success'
      );
      setConfirmVendor(null);
      setSuspendReason('');
      setSelectedVendor(null);
      await load();
    } catch (err) {
      showToast((err as Error).message || 'Could not update vendor status.', 'error');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#17231F]">Registered Vendors</h1>
        <p className="text-xs text-[#64748B]">Search, inspect, and activate/suspend vendor accounts</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search business, owner, mobile, or email..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#E2E8F0]"
          />
        </div>
        <div className="inline-flex rounded-xl bg-white border border-[#E2E8F0] p-1 self-start">
          {(['all', 'active', 'suspended'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                statusFilter === s ? 'bg-[#087F5B] text-white' : 'text-[#64748B]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <CowMilkingLoader label="Loading vendors..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No vendors found"
          description="Try adjusting your search or status filter."
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((vendor) => (
            <div
              key={vendor.id}
              className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-base font-bold text-[#17231F] truncate">
                    {vendor.businessName}
                  </p>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      vendor.status === 'active'
                        ? 'bg-[#16A34A]/10 text-[#16A34A]'
                        : 'bg-[#DC2626]/10 text-[#DC2626]'
                    }`}
                  >
                    {vendor.status}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {vendor.ownerName} • {vendor.mobileNumber}
                  {vendor.email && !vendor.email.endsWith('@phone.milkmitra.app')
                    ? ` • ${vendor.email}`
                    : ''}
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Joined {formatDisplayDate(vendor.createdAt.slice(0, 10))} • UPI:{' '}
                  {vendor.upiId || 'Not set'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedVendor(vendor)}
                  className="px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#17231F]"
                >
                  Details
                </button>
                {vendor.status === 'active' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSuspendReason('');
                      setConfirmVendor({ vendor, nextStatus: 'suspended' });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#DC2626]/10 text-[#DC2626] text-xs font-semibold"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Suspend
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmVendor({ vendor, nextStatus: 'active' })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#16A34A]/10 text-[#16A34A] text-xs font-semibold"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Activate
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedVendor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl space-y-3">
            <h2 className="text-lg font-bold text-[#17231F]">{selectedVendor.businessName}</h2>
            <div className="text-xs text-[#64748B] space-y-1.5">
              <p>
                <strong className="text-[#17231F]">Owner:</strong> {selectedVendor.ownerName}
              </p>
              <p>
                <strong className="text-[#17231F]">Mobile:</strong> {selectedVendor.mobileNumber}
              </p>
              {selectedVendor.email &&
                !selectedVendor.email.endsWith('@phone.milkmitra.app') && (
                  <p>
                    <strong className="text-[#17231F]">Email:</strong> {selectedVendor.email}
                  </p>
                )}
              <p>
                <strong className="text-[#17231F]">Address:</strong>{' '}
                {selectedVendor.address || '—'}
              </p>
              <p>
                <strong className="text-[#17231F]">UPI ID:</strong> {selectedVendor.upiId || '—'}
              </p>
              <p>
                <strong className="text-[#17231F]">Status:</strong> {selectedVendor.status}
              </p>
              {selectedVendor.suspendedReason && (
                <p className="text-[#DC2626]">
                  <strong>Suspended Reason:</strong> {selectedVendor.suspendedReason}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedVendor(null)}
              className="w-full py-2.5 rounded-xl bg-[#17231F] text-white text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {confirmVendor?.nextStatus === 'suspended' ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-[#DC2626]">
              Suspend {confirmVendor.vendor.businessName}?
            </h2>
            <p className="text-xs text-[#64748B]">
              Suspending blocks this vendor from creating or modifying entries, customers, bills, or payments.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Reason (optional)
              </label>
              <input
                type="text"
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Account verification pending"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmVendor(null)}
                className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updating}
                onClick={() => void handleToggleStatus()}
                className="flex-1 py-2.5 rounded-xl bg-[#DC2626] text-white text-sm font-semibold"
              >
                {updating ? 'Suspending...' : 'Confirm Suspend'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <ConfirmDialog
          open={Boolean(confirmVendor)}
          title={`Activate ${confirmVendor?.vendor.businessName}?`}
          description="This vendor will regain full access to manage customers, entries, and bills."
          confirmLabel="Activate Vendor"
          loading={updating}
          onConfirm={() => void handleToggleStatus()}
          onCancel={() => setConfirmVendor(null)}
        />
      )}
    </div>
  );
};
