import React, { useCallback, useEffect, useState } from 'react';
import { Droplets, Edit2, Plus, Power, X } from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { createMilkType, listMilkTypes, updateMilkType } from '@/services/vendorService';
import { formatINR, paiseToRupees, rupeesToPaise } from '@/utils/money';
import type { MilkType } from '@/types';

export const MilkTypesPage: React.FC = () => {
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [milkTypes, setMilkTypes] = useState<MilkType[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MilkType | null>(null);
  const [name, setName] = useState('');
  const [rateRupees, setRateRupees] = useState('60');
  const [fieldError, setFieldError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!vendorProfile) return;
    setLoading(true);
    try {
      const list = await listMilkTypes(vendorProfile.id, false);
      setMilkTypes(list);
    } catch (err) {
      showToast((err as Error).message || 'Could not load milk types.', 'error');
    } finally {
      setLoading(false);
    }
  }, [vendorProfile, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setRateRupees('65');
    setFieldError('');
    setModalOpen(true);
  };

  const openEdit = (mt: MilkType) => {
    setEditing(mt);
    setName(mt.name);
    setRateRupees(paiseToRupees(mt.defaultRatePaise).toString());
    setFieldError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorProfile) return;

    const rateNum = parseFloat(rateRupees);
    if (name.trim().length < 2) {
      setFieldError('Enter a valid milk type name (minimum 2 characters).');
      return;
    }
    if (!Number.isFinite(rateNum) || rateNum < 1 || rateNum > 2000) {
      setFieldError('Default rate must be between ₹1 and ₹2000 per litre.');
      return;
    }

    setFieldError('');
    setSaving(true);
    try {
      const ratePaise = rupeesToPaise(rateNum);
      if (editing) {
        await updateMilkType(vendorProfile.id, editing.id, {
          name: name.trim(),
          defaultRatePaise: ratePaise,
        });
        showToast('Milk type updated.', 'success');
      } else {
        await createMilkType(vendorProfile.id, {
          name: name.trim(),
          defaultRatePaise: ratePaise,
        });
        showToast('Milk type added.', 'success');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFieldError((err as Error).message || 'Could not save milk type.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (mt: MilkType) => {
    if (!vendorProfile) return;
    try {
      await updateMilkType(vendorProfile.id, mt.id, { isActive: !mt.isActive });
      showToast(mt.isActive ? `${mt.name} paused.` : `${mt.name} activated.`, 'success');
      await load();
    } catch (err) {
      showToast((err as Error).message || 'Failed to update milk type.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#17231F]">Milk Types</h1>
          <p className="text-xs text-[#64748B]">
            Configure Cow, Buffalo, Full Cream, or custom milk varieties and default rates
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347]"
        >
          <Plus className="w-4 h-4" />
          <span>Add</span>
        </button>
      </div>

      {loading ? (
        <CowMilkingLoader label="Loading milk types..." />
      ) : milkTypes.length === 0 ? (
        <EmptyState
          icon={Droplets}
          title="No milk types configured"
          description="Add Cow Milk, Buffalo Milk, or custom milk types."
          actionLabel="Add Milk Type"
          onAction={openNew}
        />
      ) : (
        <div className="space-y-2.5">
          {milkTypes.map((mt) => (
            <div
              key={mt.id}
              className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-base font-semibold text-[#17231F]">{mt.name}</p>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      mt.isActive
                        ? 'bg-[#16A34A]/10 text-[#16A34A]'
                        : 'bg-slate-100 text-[#64748B]'
                    }`}
                  >
                    {mt.isActive ? 'Active' : 'Paused'}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Default rate:{' '}
                  <span className="font-semibold text-[#087F5B]">
                    {formatINR(mt.defaultRatePaise)}/L
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(mt)}
                  className="p-2 rounded-xl border border-[#E2E8F0] text-[#17231F] hover:bg-[#F6F8F6]"
                  aria-label={`Edit ${mt.name}`}
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void toggleActive(mt)}
                  className="p-2 rounded-xl border border-[#E2E8F0] text-[#64748B] hover:bg-[#F6F8F6]"
                  aria-label={mt.isActive ? `Pause ${mt.name}` : `Activate ${mt.name}`}
                >
                  <Power className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            noValidate
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#17231F]">
                {editing ? 'Edit Milk Type' : 'Add Milk Type'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {fieldError && (
              <div className="rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 px-3 py-2 text-xs text-[#DC2626]">
                {fieldError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Name <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Full Cream Milk"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#087F5B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Default Rate (₹ / Litre) <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="number"
                step="0.5"
                min="1"
                max="2000"
                value={rateRupees}
                onChange={(e) => setRateRupees(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] font-semibold focus:outline-none focus:border-[#087F5B]"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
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
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
