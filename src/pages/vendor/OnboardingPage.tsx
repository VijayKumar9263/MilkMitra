import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, MapPin, QrCode } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { updateVendorProfile } from '@/services/vendorService';
import { isValidUpiId } from '@/utils/upi';

export const OnboardingPage: React.FC = () => {
  const { vendorProfile, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2>(1);
  const [address, setAddress] = useState(vendorProfile?.address || '');
  const [upiId, setUpiId] = useState(vendorProfile?.upiId || '');
  const [upiPayeeName, setUpiPayeeName] = useState(
    vendorProfile?.upiPayeeName || vendorProfile?.businessName || ''
  );
  const [saving, setSaving] = useState(false);

  if (!vendorProfile) return null;

  const handleFinish = async (skipOptional = false) => {
    setSaving(true);
    try {
      if (!skipOptional && upiId.trim() && !isValidUpiId(upiId.trim())) {
        showToast('Enter a valid UPI ID (e.g. dairy@okaxis) or leave blank for now.', 'error');
        setSaving(false);
        return;
      }

      await updateVendorProfile(vendorProfile.id, {
        address: address.trim(),
        upiId: skipOptional ? '' : upiId.trim(),
        upiPayeeName: (upiPayeeName || vendorProfile.businessName).trim(),
        onboardingCompleted: true,
      });

      await refreshProfile();
      showToast('Business setup complete!', 'success');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      showToast((err as Error).message || 'Could not save setup details.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F6] flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/MilkMitra_Cow_Mascot.png"
              alt="Milk Mitra"
              className="w-10 h-10 object-contain"
            />
            <span className="text-base font-extrabold text-[#17231F]">
              Milk <span className="text-[#087F5B]">Mitra</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleFinish(true)}
            disabled={saving}
            className="text-xs font-semibold text-[#64748B] hover:text-[#087F5B]"
          >
            Skip for now
          </button>
        </div>

        <div className="rounded-3xl bg-white border border-[#E2E8F0] p-6 shadow-sm">
          {/* 2-Step Progress Bar */}
          <div className="flex items-center gap-2 mb-6">
            {[1, 2].map((s) => (
              <div
                key={s}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  s <= step ? 'bg-[#087F5B]' : 'bg-[#E2E8F0]'
                }`}
              />
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-2xl bg-[#087F5B]/10 text-[#087F5B] flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-[#17231F]">Business Address</h1>
                <p className="text-sm text-[#64748B] mt-1">
                  Printed on your customer PDF bills (optional — you can edit this anytime).
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1.5">
                  Shop / Dairy Address
                </label>
                <textarea
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Shop 4, Main Market, Anand Nagar"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/30 focus:border-[#087F5B]"
                />
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full py-3.5 rounded-xl bg-[#087F5B] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#066347]"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-2xl bg-[#087F5B]/10 text-[#087F5B] flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-[#17231F]">Configure UPI QR Payments</h1>
                <p className="text-sm text-[#64748B] mt-1">
                  Add your UPI ID so every PDF bill includes a scannable payment QR code.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1.5">
                  UPI ID (VPA)
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. rameshdairy@okaxis"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/30 focus:border-[#087F5B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1.5">
                  UPI Payee Name
                </label>
                <input
                  type="text"
                  value={upiPayeeName}
                  onChange={(e) => setUpiPayeeName(e.target.value)}
                  placeholder="e.g. Shree Krishna Dairy"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/30 focus:border-[#087F5B]"
                />
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm font-medium text-[#17231F]"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleFinish(false)}
                  className="flex-1 py-3 rounded-xl bg-[#087F5B] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#066347] disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Go to Dashboard'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
