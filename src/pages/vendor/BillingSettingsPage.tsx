import React, { useEffect, useState } from 'react';
import { Info, Save } from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getBillingSettings, saveBillingSettings } from '@/services/vendorService';
import type { BillingCycleType } from '@/types';

export const BillingSettingsPage: React.FC = () => {
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cycleType, setCycleType] = useState<BillingCycleType>('calendar_month');
  const [cycleStartDay, setCycleStartDay] = useState(1);
  const [billPrefix, setBillPrefix] = useState('MM');
  const [dueDays, setDueDays] = useState(7);
  const [defaultNotes, setDefaultNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!vendorProfile) return;
    setLoading(true);
    getBillingSettings(vendorProfile.id)
      .then((s) => {
        setCycleType(s.cycleType);
        setCycleStartDay(s.cycleStartDay);
        setBillPrefix(s.billPrefix);
        setDueDays(s.dueDays);
        setDefaultNotes(s.defaultNotes);
      })
      .finally(() => setLoading(false));
  }, [vendorProfile]);

  if (!vendorProfile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPrefix = billPrefix.trim().toUpperCase();
    if (!/^[A-Z0-9]{2,6}$/.test(cleanedPrefix)) {
      setErrorMsg('Bill prefix must be 2 to 6 letters or numbers (e.g. MM or DAIRY).');
      return;
    }
    if (!Number.isFinite(dueDays) || dueDays < 0 || dueDays > 60) {
      setErrorMsg('Payment due days must be between 0 and 60.');
      return;
    }

    setErrorMsg('');
    setSaving(true);
    try {
      await saveBillingSettings(vendorProfile.id, {
        cycleType,
        cycleStartDay,
        billPrefix: cleanedPrefix,
        dueDays,
        defaultNotes,
      });
      showToast('Billing settings saved!', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-[#17231F]">Billing Settings</h1>
        <p className="text-xs text-[#64748B]">
          Configure your monthly or custom billing cycle and invoice defaults
        </p>
      </div>

      {loading ? (
        <CowMilkingLoader label="Loading billing settings..." />
      ) : (
        <form
          onSubmit={handleSave}
          noValidate
          className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xs space-y-4"
        >
          {errorMsg && (
            <div className="rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 px-3 py-2 text-xs text-[#DC2626]">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-[#17231F]">Billing Cycle</label>
            <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-[#E2E8F0] cursor-pointer">
              <input
                type="radio"
                name="cycleType"
                checked={cycleType === 'calendar_month'}
                onChange={() => setCycleType('calendar_month')}
                className="mt-1 accent-[#087F5B]"
              />
              <div>
                <p className="text-sm font-semibold text-[#17231F]">
                  Calendar Month (1st – End of Month)
                </p>
                <p className="text-xs text-[#64748B]">Automatically handles 28/29/30/31 day months</p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-[#E2E8F0] cursor-pointer">
              <input
                type="radio"
                name="cycleType"
                checked={cycleType === 'custom_day'}
                onChange={() => {
                  setCycleType('custom_day');
                  if (cycleStartDay === 1) setCycleStartDay(5);
                }}
                className="mt-1 accent-[#087F5B]"
              />
              <div className="flex-1">
                <p className="text-sm font-semibold text-[#17231F]">Custom Monthly Start Day</p>
                <p className="text-xs text-[#64748B]">
                  e.g. 5th of one month to 4th of next month
                </p>
                {cycleType === 'custom_day' && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <span className="text-xs font-medium">Start Day:</span>
                    <select
                      value={cycleStartDay}
                      onChange={(e) => setCycleStartDay(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-sm"
                    >
                      {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          Day {d}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Bill Number Prefix
              </label>
              <input
                type="text"
                maxLength={6}
                value={billPrefix}
                onChange={(e) => setBillPrefix(e.target.value.toUpperCase())}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Payment Due Days
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={dueDays}
                onChange={(e) => setDueDays(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#17231F] mb-1">
              Default Invoice Notes
            </label>
            <input
              type="text"
              value={defaultNotes}
              onChange={(e) => setDefaultNotes(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
            />
          </div>

          <div className="rounded-xl bg-[#F6F8F6] border border-[#E2E8F0] p-3 flex items-start gap-2 text-xs text-[#64748B]">
            <Info className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" />
            <span>
              When a billing cycle finishes, Milk Mitra highlights due bills on your dashboard so you
              can review and generate them with one tap.
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347]"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      )}
    </div>
  );
};
