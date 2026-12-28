import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  Edit2,
  Moon,
  Plus,
  Power,
  Search,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { DeleteCustomerModal } from '@/components/ui/DeleteCustomerModal';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  createCustomer,
  deleteCustomerWithOptions,
  listCustomers,
  toggleCustomerActive,
  updateCustomer,
} from '@/services/customerService';
import { listMilkTypes } from '@/services/vendorService';
import { getTodayISO } from '@/utils/dates';
import {
  formatINR,
  litresToMl,
  mlToLitres,
  paiseToRupees,
  rupeesToPaise,
} from '@/utils/money';
import { isValidIndianMobile } from '@/utils/sharing';
import type {
  Customer,
  CustomerEntryMode,
  CustomerMilkSubscription,
  CustomerTransactionType,
  MilkType,
} from '@/types';

interface SubDraft {
  milkTypeId: string;
  milkTypeName: string;
  enabled: boolean;
  defaultLitres: string;
  eveningLitres: string;
  rateRupees: string;
  hikeRateRupees: string;
  hikeEffectiveFrom: string;
}

interface FieldErrors {
  name?: string;
  whatsappNumber?: string;
  subscriptions?: string;
  joiningDate?: string;
}

export const CustomersPage: React.FC = () => {
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [milkTypes, setMilkTypes] = useState<MilkType[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [typeFilter, setTypeFilter] = useState<'all' | CustomerTransactionType>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  // Quick Active/Inactive confirm dialog
  const [statusToggleTarget, setStatusToggleTarget] = useState<Customer | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // 2-Option Delete Customer Modal
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState(false);

  const [name, setName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [address, setAddress] = useState('');
  const [transactionType, setTransactionType] = useState<CustomerTransactionType>('sell');
  const [entryMode, setEntryMode] = useState<CustomerEntryMode>('combined');
  const [joiningDate, setJoiningDate] = useState(getTodayISO());
  const [notes, setNotes] = useState('');
  const [subDrafts, setSubDrafts] = useState<SubDraft[]>([]);

  const loadData = useCallback(async () => {
    if (!vendorProfile) return;
    setLoading(true);
    try {
      const [custs, mTypes] = await Promise.all([
        listCustomers(vendorProfile.id, false),
        listMilkTypes(vendorProfile.id, false),
      ]);
      setCustomers(custs);
      setMilkTypes(mTypes);
    } catch (err) {
      showToast((err as Error).message || 'Could not load customers.', 'error');
    } finally {
      setLoading(false);
    }
  }, [vendorProfile, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openNewCustomerModal = useCallback(() => {
    setEditingCustomer(null);
    setErrors({});
    setName('');
    setWhatsappNumber('');
    setAddress('');
    setTransactionType('sell');
    setEntryMode('combined');
    setJoiningDate(getTodayISO());
    setNotes('');
    const activeTypes = milkTypes.filter((m) => m.isActive);
    setSubDrafts(
      activeTypes.map((mt, idx) => ({
        milkTypeId: mt.id,
        milkTypeName: mt.name,
        enabled: idx === 0,
        defaultLitres: '1',
        eveningLitres: '1',
        rateRupees: paiseToRupees(mt.defaultRatePaise).toString(),
        hikeRateRupees: '',
        hikeEffectiveFrom: '',
      }))
    );
    setModalOpen(true);
  }, [milkTypes]);

  useEffect(() => {
    if (searchParams.get('new') === '1' && !loading) {
      openNewCustomerModal();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, loading, openNewCustomerModal, setSearchParams]);

  const openEditCustomerModal = (customer: Customer) => {
    setEditingCustomer(customer);
    setErrors({});
    setName(customer.name);
    setWhatsappNumber(customer.whatsappNumber || customer.mobileNumber || '');
    setAddress(customer.address || '');
    setTransactionType(customer.transactionType === 'purchase' ? 'purchase' : 'sell');
    const inferredMode: CustomerEntryMode =
      customer.entryMode ||
      (customer.subscriptions?.some((s) => (s.eveningQuantityMl || 0) > 0)
        ? 'day_night'
        : 'combined');
    setEntryMode(inferredMode);
    setJoiningDate(customer.joiningDate);
    setNotes(customer.notes || '');

    const relevantTypes = milkTypes.filter(
      (mt) => mt.isActive || customer.subscriptions?.some((s) => s.milkTypeId === mt.id)
    );

    setSubDrafts(
      relevantTypes.map((mt) => {
        const existingSub = customer.subscriptions?.find((s) => s.milkTypeId === mt.id);
        return {
          milkTypeId: mt.id,
          milkTypeName: mt.name,
          enabled: Boolean(existingSub),
          defaultLitres: existingSub ? mlToLitres(existingSub.defaultQuantityMl).toString() : '1',
          eveningLitres:
            existingSub?.eveningQuantityMl && existingSub.eveningQuantityMl > 0
              ? mlToLitres(existingSub.eveningQuantityMl).toString()
              : '1',
          rateRupees: existingSub
            ? paiseToRupees(existingSub.ratePaisePerLitre).toString()
            : paiseToRupees(mt.defaultRatePaise).toString(),
          hikeRateRupees: existingSub?.hikeRatePaisePerLitre
            ? paiseToRupees(existingSub.hikeRatePaisePerLitre).toString()
            : '',
          hikeEffectiveFrom: existingSub?.hikeEffectiveFrom || '',
        };
      })
    );
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorProfile) return;

    const nextErrors: FieldErrors = {};
    const trimmedName = name.trim();
    if (trimmedName.length < 2 || /^\d+$/.test(trimmedName)) {
      nextErrors.name = 'Enter a valid customer name (at least 2 letters).';
    }
    if (!isValidIndianMobile(whatsappNumber)) {
      nextErrors.whatsappNumber = 'Enter a valid 10-digit WhatsApp / SMS number (starts with 6–9).';
    }
    if (!joiningDate || !/^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) {
      nextErrors.joiningDate = 'Select a valid joining date.';
    }

    const subscriptions: CustomerMilkSubscription[] = [];
    for (const draft of subDrafts) {
      if (!draft.enabled) continue;
      const qtyLitres = parseFloat(draft.defaultLitres);
      const eveLitres = entryMode === 'day_night' ? parseFloat(draft.eveningLitres || '0') : 0;
      const rateRupees = parseFloat(draft.rateRupees);

      if (!Number.isFinite(qtyLitres) || qtyLitres <= 0 || qtyLitres > 500) {
        nextErrors.subscriptions = `${
          entryMode === 'day_night' ? 'Day' : 'Daily'
        } quantity for ${draft.milkTypeName} must be between 0.1 and 500 L.`;
        break;
      }
      if (
        entryMode === 'day_night' &&
        (!Number.isFinite(eveLitres) || eveLitres < 0 || eveLitres > 500)
      ) {
        nextErrors.subscriptions = `Night quantity for ${draft.milkTypeName} must be between 0 and 500 L.`;
        break;
      }
      if (!Number.isFinite(rateRupees) || rateRupees < 1 || rateRupees > 2000) {
        nextErrors.subscriptions = `Rate for ${draft.milkTypeName} must be between ₹1 and ₹2000/L.`;
        break;
      }

      const hikeTrimmed = draft.hikeRateRupees.trim();
      let hikeRatePaise: number | undefined;
      let hikeEffectiveFrom: string | undefined;
      if (hikeTrimmed !== '') {
        const parsedHike = parseFloat(hikeTrimmed);
        if (!Number.isFinite(parsedHike) || parsedHike < 1 || parsedHike > 2000) {
          nextErrors.subscriptions = `Rate Hike for ${draft.milkTypeName} must be between ₹1 and ₹2000/L.`;
          break;
        }
        if (!draft.hikeEffectiveFrom || !/^\d{4}-\d{2}-\d{2}$/.test(draft.hikeEffectiveFrom)) {
          nextErrors.subscriptions = `Select an Effective Date for ${draft.milkTypeName} Rate Hike.`;
          break;
        }
        hikeRatePaise = rupeesToPaise(parsedHike);
        hikeEffectiveFrom = draft.hikeEffectiveFrom;
      }

      subscriptions.push({
        milkTypeId: draft.milkTypeId,
        milkTypeName: draft.milkTypeName,
        defaultQuantityMl: litresToMl(qtyLitres),
        ...(entryMode === 'day_night' && eveLitres > 0
          ? { eveningQuantityMl: litresToMl(eveLitres) }
          : {}),
        ratePaisePerLitre: rupeesToPaise(rateRupees),
        ...(hikeRatePaise && hikeEffectiveFrom
          ? { hikeRatePaisePerLitre: hikeRatePaise, hikeEffectiveFrom }
          : {}),
      });
    }

    if (!nextErrors.subscriptions && subscriptions.length === 0) {
      nextErrors.subscriptions = 'Select at least one milk type for this customer.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      showToast('Please check the highlighted fields.', 'error');
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        mobileNumber: whatsappNumber.trim(),
        whatsappNumber: whatsappNumber.trim(),
        address: address.trim(),
        transactionType,
        entryMode,
        subscriptions,
        joiningDate,
        notes: notes.trim(),
      };

      if (editingCustomer) {
        await updateCustomer(vendorProfile.id, editingCustomer.id, payload);
        showToast(`Updated ${payload.name}`, 'success');
      } else {
        await createCustomer(vendorProfile.id, payload);
        showToast(`Customer "${payload.name}" added!`, 'success');
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast((err as Error).message || 'Could not save customer.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!vendorProfile || !statusToggleTarget) return;
    setTogglingStatus(true);
    try {
      const nextActive = !statusToggleTarget.isActive;
      await toggleCustomerActive(vendorProfile.id, statusToggleTarget.id, nextActive);
      showToast(
        nextActive
          ? `${statusToggleTarget.name} is now Active.`
          : `${statusToggleTarget.name} marked Inactive.`,
        'success'
      );
      setStatusToggleTarget(null);
      await loadData();
    } catch (err) {
      showToast((err as Error).message || 'Could not update status.', 'error');
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleConfirmDeleteCustomer = async (mode: 'customer_only' | 'all_data') => {
    if (!vendorProfile || !deleteTarget) return;
    setDeletingCustomer(true);
    try {
      const res = await deleteCustomerWithOptions(vendorProfile.id, deleteTarget.id, mode);
      showToast(
        mode === 'all_data'
          ? `Deleted ${deleteTarget.name} (${res.entriesDeleted} entries, ${res.billsDeleted} bills cleared).`
          : `Deleted customer ${deleteTarget.name}.`,
        'success'
      );
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast((err as Error).message || 'Could not delete customer.', 'error');
    } finally {
      setDeletingCustomer(false);
    }
  };

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter === 'active' && !c.isActive) return false;
      if (statusFilter === 'inactive' && c.isActive) return false;
      const cType: CustomerTransactionType =
        c.transactionType === 'purchase' ? 'purchase' : 'sell';
      if (typeFilter !== 'all' && cType !== typeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.mobileNumber.includes(q) ||
        (c.whatsappNumber || '').includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    });
  }, [customers, search, statusFilter, typeFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#17231F]">My Customers</h1>
          <p className="text-xs text-[#64748B] truncate">
            Manage subscribers, active status &amp; rates
          </p>
        </div>
        <button
          type="button"
          onClick={openNewCustomerModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#087F5B] text-white text-xs sm:text-sm font-semibold hover:bg-[#066347] shadow-xs whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Add Customer</span>
        </button>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, WhatsApp number, or address..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/30 focus:border-[#087F5B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white border border-[#E2E8F0] p-1 self-start">
            {(['active', 'inactive', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  statusFilter === tab
                    ? 'bg-[#087F5B] text-white'
                    : 'text-[#64748B] hover:text-[#17231F]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-white border border-[#E2E8F0] p-1 self-start">
            {(['all', 'sell', 'purchase'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setTypeFilter(tp)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  typeFilter === tp
                    ? tp === 'purchase'
                      ? 'bg-amber-600 text-white'
                      : 'bg-[#087F5B] text-white'
                    : 'text-[#64748B] hover:text-[#17231F]'
                }`}
              >
                {tp}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Clean Customer Cards */}
      {loading ? (
        <CowMilkingLoader label="Loading customers..." />
      ) : filteredCustomers.length === 0 ? (
        <EmptyState
          icon={Users}
          title={customers.length === 0 ? 'No customers yet' : 'No matching customers'}
          description={
            customers.length === 0
              ? 'Add your first customer to start recording daily milk entries and monthly bills.'
              : 'Try clearing your search or changing the status filter.'
          }
          actionLabel={customers.length === 0 ? '+ Add First Customer' : undefined}
          onAction={customers.length === 0 ? openNewCustomerModal : undefined}
        />
      ) : (
        <div className="space-y-2.5">
          {filteredCustomers.map((customer) => {
            const isDayNight =
              customer.entryMode === 'day_night' ||
              customer.subscriptions?.some((s) => (s.eveningQuantityMl || 0) > 0);
            return (
              <div
                key={customer.id}
                className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 sm:p-4 shadow-xs flex items-center justify-between gap-2.5"
              >
                <Link
                  to={`/customers/${customer.id}`}
                  className="flex items-center gap-3 flex-1 min-w-0"
                >
                  <div
                    className={`w-11 h-11 rounded-full font-bold text-base flex items-center justify-center shrink-0 ${
                      customer.isActive
                        ? 'bg-[#087F5B]/12 text-[#087F5B]'
                        : 'bg-slate-100 text-[#64748B]'
                    }`}
                  >
                    {customer.name.slice(0, 1).toUpperCase()}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm sm:text-base font-bold text-[#17231F] truncate">
                        {customer.name}
                      </p>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          customer.transactionType === 'purchase'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#087F5B]/10 text-[#087F5B]'
                        }`}
                      >
                        {customer.transactionType === 'purchase' ? 'Purchase' : 'Sell'}
                      </span>
                      {isDayNight && (
                        <Moon
                          className="w-3.5 h-3.5 text-indigo-500 shrink-0"
                          aria-label="Day and Night delivery"
                        />
                      )}
                    </div>

                    <p className="text-xs text-[#64748B] truncate mt-0.5">
                      {customer.whatsappNumber || customer.mobileNumber}
                      {(customer.advanceCreditPaise || 0) > 0 && (
                        <span className="ml-2 text-[#16A34A] font-semibold">
                          • Advance {formatINR(customer.advanceCreditPaise || 0)}
                        </span>
                      )}
                    </p>
                  </div>
                </Link>

                {/* Clean Card Action Controls: Active/Inactive Toggle + Edit + Delete + Detail Chevron */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setStatusToggleTarget(customer)}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                      customer.isActive
                        ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30 hover:bg-[#16A34A]/15'
                        : 'bg-slate-100 text-[#64748B] border-[#E2E8F0] hover:bg-slate-200'
                    }`}
                    title={customer.isActive ? 'Mark Inactive' : 'Mark Active'}
                  >
                    <Power className="w-3 h-3" />
                    <span className="hidden sm:inline">
                      {customer.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditCustomerModal(customer)}
                    className="p-2 rounded-xl border border-[#E2E8F0] text-[#17231F] hover:bg-[#F6F8F6]"
                    aria-label={`Edit ${customer.name}`}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(customer)}
                    className="p-2 rounded-xl border border-[#DC2626]/25 text-[#DC2626] hover:bg-[#DC2626]/5"
                    aria-label={`Delete ${customer.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <Link
                    to={`/customers/${customer.id}`}
                    className="p-1.5 rounded-xl text-[#64748B] hover:bg-[#F6F8F6] hover:text-[#17231F]"
                    aria-label={`View ${customer.name} details`}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h2 className="text-lg font-bold text-[#17231F]">
                {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-[#64748B] hover:bg-[#F6F8F6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  Customer Name <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#087F5B]"
                />
                {errors.name && <p className="mt-1 text-xs text-[#DC2626]">{errors.name}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  WhatsApp Number <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={whatsappNumber}
                  onChange={(e) =>
                    setWhatsappNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                  placeholder="10-digit number (used for WhatsApp & SMS)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#087F5B]"
                />
                {errors.whatsappNumber && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.whatsappNumber}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Flat 202, Shanti Residency"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#087F5B]"
                />
              </div>

              {/* 1-word Type Label: Sell or Purchase */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#17231F]">
                  Type <span className="text-[#DC2626]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#F6F8F6] border border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setTransactionType('sell')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
                      transactionType === 'sell'
                        ? 'bg-[#087F5B] text-white shadow-xs'
                        : 'text-[#64748B] hover:text-[#17231F]'
                    }`}
                  >
                    Sell
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransactionType('purchase')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
                      transactionType === 'purchase'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-[#64748B] hover:text-[#17231F]'
                    }`}
                  >
                    Purchase
                  </button>
                </div>
              </div>

              {/* Clean Segmented Delivery Schedule Control */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#17231F]">
                  Delivery Schedule <span className="text-[#DC2626]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#F6F8F6] border border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setEntryMode('combined')}
                    className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-xl text-center transition-all ${
                      entryMode === 'combined'
                        ? 'bg-white text-[#087F5B] shadow-xs ring-1 ring-[#087F5B]/30'
                        : 'text-[#64748B]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Sun className="w-4 h-4 text-[#F59E0B]" />
                      <span>Combined</span>
                    </div>
                    <span className="text-[10px] opacity-80 mt-0.5">Once daily</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEntryMode('day_night')}
                    className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-xl text-center transition-all ${
                      entryMode === 'day_night'
                        ? 'bg-white text-[#087F5B] shadow-xs ring-1 ring-[#087F5B]/30'
                        : 'text-[#64748B]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Moon className="w-4 h-4 text-indigo-500" />
                      <span>Day &amp; Night</span>
                    </div>
                    <span className="text-[10px] opacity-80 mt-0.5">Separate shifts</span>
                  </button>
                </div>
              </div>

              {/* Milk Subscriptions */}
              <div className="rounded-2xl bg-[#F6F8F6] border border-[#E2E8F0] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#17231F]">
                    Milk Subscriptions &amp; Rates <span className="text-[#DC2626]">*</span>
                  </span>
                  <Link to="/milk-types" className="text-[11px] font-semibold text-[#087F5B]">
                    + Manage Milk Types
                  </Link>
                </div>

                {subDrafts.length === 0 ? (
                  <p className="text-xs text-[#DC2626]">
                    No active milk types found. Please add a milk type first.
                  </p>
                ) : (
                  subDrafts.map((sub, idx) => (
                    <div
                      key={sub.milkTypeId}
                      className={`rounded-xl p-3 border transition-colors ${
                        sub.enabled
                          ? 'bg-white border-[#087F5B]/40'
                          : 'bg-white/60 border-[#E2E8F0]'
                      }`}
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sub.enabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setSubDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, enabled: checked } : item
                              )
                            );
                          }}
                          className="w-4 h-4 accent-[#087F5B]"
                        />
                        <span className="text-sm font-semibold text-[#17231F]">
                          {sub.milkTypeName}
                        </span>
                      </label>

                      {sub.enabled && (
                        <div className="mt-2.5 space-y-2.5">
                          <div
                            className={`grid gap-2 ${
                              entryMode === 'day_night' ? 'grid-cols-3' : 'grid-cols-2'
                            }`}
                          >
                            <div>
                              <label className="block text-[11px] text-[#64748B] mb-1">
                                {entryMode === 'day_night' ? 'Day Qty (L)' : 'Daily Qty (L)'}{' '}
                                <span className="text-[#DC2626]">*</span>
                              </label>
                              <input
                                type="number"
                                step="0.25"
                                min="0.1"
                                max="500"
                                value={sub.defaultLitres}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSubDrafts((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, defaultLitres: val } : item
                                    )
                                  );
                                }}
                                className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] text-sm font-semibold"
                              />
                            </div>
                            {entryMode === 'day_night' && (
                              <div>
                                <label className="block text-[11px] text-[#64748B] mb-1">
                                  Night Qty (L)
                                </label>
                                <input
                                  type="number"
                                  step="0.25"
                                  min="0"
                                  max="500"
                                  placeholder="0"
                                  value={sub.eveningLitres}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setSubDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, eveningLitres: val } : item
                                      )
                                    );
                                  }}
                                  className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] text-sm font-semibold"
                                />
                              </div>
                            )}
                            <div>
                              <label className="block text-[11px] text-[#64748B] mb-1">
                                Rate (₹/L) <span className="text-[#DC2626]">*</span>
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                min="1"
                                max="2000"
                                value={sub.rateRupees}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSubDrafts((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, rateRupees: val } : item
                                    )
                                  );
                                }}
                                className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] text-sm font-semibold"
                              />
                            </div>
                          </div>

                          {/* Optional Scheduled Rate Hike */}
                          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#17231F]">
                                Rate Hike{' '}
                                <span className="font-normal text-[#64748B]">(Optional)</span>
                              </span>
                              {(sub.hikeRateRupees || sub.hikeEffectiveFrom) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSubDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, hikeRateRupees: '', hikeEffectiveFrom: '' }
                                          : item
                                      )
                                    )
                                  }
                                  className="text-[10px] font-semibold text-[#DC2626] hover:underline"
                                >
                                  Clear
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] text-[#64748B] mb-1">
                                  Hike Rate (₹/L)
                                </label>
                                <input
                                  type="number"
                                  step="0.5"
                                  min="1"
                                  max="2000"
                                  placeholder="e.g. 68"
                                  value={sub.hikeRateRupees}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setSubDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, hikeRateRupees: val } : item
                                      )
                                    );
                                  }}
                                  className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] text-[#64748B] mb-1">
                                  Effective From
                                  {sub.hikeRateRupees.trim() !== '' && (
                                    <span className="text-[#DC2626]"> *</span>
                                  )}
                                </label>
                                <input
                                  type="date"
                                  value={sub.hikeEffectiveFrom}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setSubDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, hikeEffectiveFrom: val } : item
                                      )
                                    );
                                  }}
                                  className="w-full px-2 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                                />
                              </div>
                            </div>

                            <p className="text-[10px] text-[#64748B] leading-snug">
                              Editing Rate above updates existing entries. Use Rate Hike to apply a
                              new price only from the effective date onward.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
                {errors.subscriptions && (
                  <p className="text-xs text-[#DC2626]">{errors.subscriptions}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#17231F] mb-1">
                    Joining Date <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0]"
                  />
                  {errors.joiningDate && (
                    <p className="mt-1 text-xs text-[#DC2626]">{errors.joiningDate}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#17231F] mb-1">Notes</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Morning delivery at gate"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0]"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#17231F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingCustomer ? 'Save Changes' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Active / Inactive Status Toggle */}
      <ConfirmDialog
        open={Boolean(statusToggleTarget)}
        title={
          statusToggleTarget?.isActive
            ? `Mark ${statusToggleTarget.name} Inactive?`
            : `Reactivate ${statusToggleTarget?.name}?`
        }
        description={
          statusToggleTarget?.isActive
            ? 'Inactive customers are paused from daily milk entries (e.g. when not taking milk for 1–2 months). All past bills and payments stay intact.'
            : 'Reactivating will allow recording daily milk entries and monthly bills for this customer again.'
        }
        confirmLabel={statusToggleTarget?.isActive ? 'Mark Inactive' : 'Mark Active'}
        variant={statusToggleTarget?.isActive ? 'danger' : 'primary'}
        loading={togglingStatus}
        onConfirm={() => void handleConfirmToggleStatus()}
        onCancel={() => setStatusToggleTarget(null)}
      />

      <DeleteCustomerModal
        customer={deleteTarget}
        loading={deletingCustomer}
        onConfirm={(mode) => void handleConfirmDeleteCustomer(mode)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
