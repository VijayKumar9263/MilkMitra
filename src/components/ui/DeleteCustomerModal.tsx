import React, { useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import type { Customer } from '@/types';

interface DeleteCustomerModalProps {
  customer: Customer | null;
  loading?: boolean;
  onConfirm: (mode: 'customer_only' | 'all_data') => void;
  onCancel: () => void;
}

export const DeleteCustomerModal: React.FC<DeleteCustomerModalProps> = ({
  customer,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const [mode, setMode] = useState<'customer_only' | 'all_data'>('customer_only');

  if (!customer) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[#DC2626]/10 text-[#DC2626] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#17231F]">Delete {customer.name}?</h2>
              <p className="text-xs text-[#64748B]">
                Choose what should be deleted from the database
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="p-1.5 rounded-xl text-[#64748B] hover:bg-[#F6F8F6]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          <label
            className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-colors ${
              mode === 'customer_only'
                ? 'border-[#087F5B] bg-[#087F5B]/5'
                : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
            }`}
          >
            <input
              type="radio"
              name="deleteCustomerMode"
              checked={mode === 'customer_only'}
              onChange={() => setMode('customer_only')}
              className="mt-1 accent-[#087F5B]"
            />
            <div>
              <p className="text-sm font-bold text-[#17231F]">Delete customer only</p>
              <p className="text-xs text-[#64748B] mt-0.5">
                Removes customer profile only. Past milk entries, bills, and payments stay saved.
              </p>
            </div>
          </label>

          <label
            className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-colors ${
              mode === 'all_data'
                ? 'border-[#DC2626] bg-[#DC2626]/5'
                : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
            }`}
          >
            <input
              type="radio"
              name="deleteCustomerMode"
              checked={mode === 'all_data'}
              onChange={() => setMode('all_data')}
              className="mt-1 accent-[#DC2626]"
            />
            <div>
              <p className="text-sm font-bold text-[#DC2626]">
                Delete customer &amp; all data
              </p>
              <p className="text-xs text-[#64748B] mt-0.5">
                Permanently clears customer profile, milk entries, generated bills, share links, and
                collected payments. Cannot be undone.
              </p>
            </div>
          </label>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="flex-1 py-2.5 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#17231F] hover:bg-[#F6F8F6] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => onConfirm(mode)}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#DC2626] text-white text-sm font-bold hover:bg-[#B91C1C] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            {loading
              ? 'Deleting...'
              : mode === 'all_data'
                ? 'Delete All Data'
                : 'Delete Customer'}
          </button>
        </div>
      </div>
    </div>
  );
};
