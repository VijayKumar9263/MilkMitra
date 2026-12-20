import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getPlatformSettings, savePlatformSettings } from '@/services/adminService';
import { isValidIndianMobile } from '@/utils/sharing';

export const AdminSettingsPage: React.FC = () => {
  const { platformAdmin } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [supportEmail, setSupportEmail] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [announcementText, setAnnouncementText] = useState('');
  const [allowNewRegistrations, setAllowNewRegistrations] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    getPlatformSettings()
      .then((s) => {
        setSupportEmail(s.supportEmail);
        setSupportPhone(s.supportPhone);
        setAnnouncementText(s.announcementText);
        setAllowNewRegistrations(s.allowNewRegistrations);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!platformAdmin) return;
    if (supportEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail.trim())) {
      setErrorMsg('Enter a valid support email address.');
      return;
    }
    if (supportPhone.trim() && !isValidIndianMobile(supportPhone)) {
      setErrorMsg('Enter a valid 10-digit Indian mobile number or leave blank.');
      return;
    }

    setErrorMsg('');
    setSaving(true);
    try {
      await savePlatformSettings(platformAdmin.uid, platformAdmin.email, {
        supportEmail: supportEmail.trim(),
        supportPhone: supportPhone.trim(),
        announcementText: announcementText.trim(),
        allowNewRegistrations,
      });
      showToast('Platform settings saved!', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-[#17231F]">Platform Settings</h1>
        <p className="text-xs text-[#64748B]">Global configuration managed by Super Admins</p>
      </div>

      {loading ? (
        <CowMilkingLoader label="Loading platform settings..." />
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Support Email
              </label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Support Phone
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#17231F] mb-1">
              Platform Announcement Banner
            </label>
            <input
              type="text"
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              placeholder="Optional announcement for vendors"
              className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0]"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-[#17231F]">
            <input
              type="checkbox"
              checked={allowNewRegistrations}
              onChange={(e) => setAllowNewRegistrations(e.target.checked)}
              className="w-4 h-4 accent-[#087F5B]"
            />
            Allow new vendor registrations
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347]"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Platform Settings'}
          </button>
        </form>
      )}
    </div>
  );
};
