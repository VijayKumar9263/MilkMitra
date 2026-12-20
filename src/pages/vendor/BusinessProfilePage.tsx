import React, { useEffect, useState } from 'react';
import { Camera, QrCode, Save, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { updateVendorProfile } from '@/services/vendorService';
import { compressImageFileToDataUrl } from '@/utils/imageUpload';
import { isValidIndianMobile } from '@/utils/sharing';
import { generateUpiQrDataUrl, isValidUpiId } from '@/utils/upi';

export const BusinessProfilePage: React.FC = () => {
  const { vendorProfile, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [businessName, setBusinessName] = useState(vendorProfile?.businessName || '');
  const [ownerName, setOwnerName] = useState(vendorProfile?.ownerName || '');
  const [mobileNumber, setMobileNumber] = useState(vendorProfile?.mobileNumber || '');
  const [address, setAddress] = useState(vendorProfile?.address || '');
  const [upiId, setUpiId] = useState(vendorProfile?.upiId || '');
  const [upiPayeeName, setUpiPayeeName] = useState(vendorProfile?.upiPayeeName || '');
  const [ownerPhotoDataUrl, setOwnerPhotoDataUrl] = useState(
    vendorProfile?.ownerPhotoDataUrl || ''
  );
  const [customQrDataUrl, setCustomQrDataUrl] = useState(vendorProfile?.customQrDataUrl || '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [previewQr, setPreviewQr] = useState('');

  useEffect(() => {
    if (customQrDataUrl) {
      setPreviewQr(customQrDataUrl);
      return;
    }
    if (!upiId.trim() || !isValidUpiId(upiId.trim())) {
      setPreviewQr('');
      return;
    }
    generateUpiQrDataUrl({
      upiId: upiId.trim(),
      payeeName: upiPayeeName.trim() || businessName.trim() || 'Milk Mitra Vendor',
      amountPaise: 0,
      transactionNote: 'Milk Mitra Payment',
    })
      .then((res) => setPreviewQr(res.dataUrl))
      .catch(() => setPreviewQr(''));
  }, [upiId, upiPayeeName, businessName, customQrDataUrl]);

  if (!vendorProfile) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxSizePx: 256,
        mimeType: 'image/jpeg',
        quality: 0.82,
      });
      setOwnerPhotoDataUrl(compressed);
      showToast('Profile photo ready — tap Save to apply.', 'info');
    } catch (err) {
      showToast((err as Error).message || 'Could not process image.', 'error');
    }
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxSizePx: 480,
        mimeType: 'image/png',
      });
      setCustomQrDataUrl(compressed);
      showToast('Custom QR image uploaded — tap Save to apply.', 'info');
    } catch (err) {
      showToast((err as Error).message || 'Could not process QR image.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (businessName.trim().length < 2) {
      nextErrors.businessName = 'Enter business name (minimum 2 characters).';
    }
    if (ownerName.trim().length < 2) {
      nextErrors.ownerName = 'Enter owner name (minimum 2 characters).';
    }
    if (!isValidIndianMobile(mobileNumber)) {
      nextErrors.mobileNumber = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (upiId.trim() && !isValidUpiId(upiId.trim())) {
      nextErrors.upiId = 'Enter a valid UPI ID (example: rameshdairy@okaxis).';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      showToast('Please fix the highlighted fields.', 'error');
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await updateVendorProfile(vendorProfile.id, {
        businessName: businessName.trim(),
        ownerName: ownerName.trim(),
        mobileNumber: mobileNumber.trim(),
        address: address.trim(),
        upiId: upiId.trim(),
        upiPayeeName: upiPayeeName.trim() || businessName.trim(),
        ownerPhotoDataUrl: ownerPhotoDataUrl || '',
        customQrDataUrl: customQrDataUrl || '',
      });
      await refreshProfile();
      showToast('Business profile saved!', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Could not save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-[#17231F]">Business Profile &amp; Payment QR</h1>
        <p className="text-xs text-[#64748B]">
          Manage owner photo, dairy details, UPI ID, or upload your own QR code image
        </p>
      </div>

      <form
        onSubmit={handleSave}
        noValidate
        className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xs space-y-4"
      >
        {/* Owner Profile Photo Upload */}
        <div className="flex items-center gap-4 pb-3 border-b border-[#E2E8F0]">
          <div className="w-16 h-16 rounded-full border-2 border-[#087F5B]/30 bg-[#087F5B]/10 text-[#087F5B] font-bold text-xl flex items-center justify-center overflow-hidden shrink-0">
            {ownerPhotoDataUrl ? (
              <img
                src={ownerPhotoDataUrl}
                alt={ownerName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{ownerName?.slice(0, 1).toUpperCase() || 'M'}</span>
            )}
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-[#17231F]">Owner Profile Photo</p>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#087F5B]/10 text-[#087F5B] text-xs font-bold cursor-pointer hover:bg-[#087F5B]/15">
                <Camera className="w-3.5 h-3.5" />
                {ownerPhotoDataUrl ? 'Change Photo' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {ownerPhotoDataUrl && (
                <button
                  type="button"
                  onClick={() => setOwnerPhotoDataUrl('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#DC2626]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#17231F] mb-1">
            Dairy / Business Name <span className="text-[#DC2626]">*</span>
          </label>
          <input
            type="text"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0]"
          />
          {errors.businessName && (
            <p className="mt-1 text-xs text-[#DC2626]">{errors.businessName}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#17231F] mb-1">
              Owner Name <span className="text-[#DC2626]">*</span>
            </label>
            <input
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0]"
            />
            {errors.ownerName && (
              <p className="mt-1 text-xs text-[#DC2626]">{errors.ownerName}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#17231F] mb-1">
              Contact Mobile <span className="text-[#DC2626]">*</span>
            </label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0]"
            />
            {errors.mobileNumber && (
              <p className="mt-1 text-xs text-[#DC2626]">{errors.mobileNumber}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#17231F] mb-1">
            Dairy Address
          </label>
          <textarea
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="e.g. Shop 4, Main Market, Anand Nagar"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0]"
          />
        </div>

        {/* UPI ID + OR + Custom QR Upload */}
        <div className="pt-3 border-t border-[#E2E8F0] space-y-4">
          <p className="text-xs font-bold text-[#17231F] flex items-center gap-1.5">
            <QrCode className="w-4 h-4 text-[#087F5B]" />
            Payment QR Settings
          </p>

          <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-3">
            <p className="text-xs font-bold text-[#17231F]">Option 1: Auto-Generate QR via UPI ID</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  UPI ID (VPA)
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. rameshdairy@okaxis"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-white"
                />
                {errors.upiId && <p className="mt-1 text-xs text-[#DC2626]">{errors.upiId}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  UPI Payee Name
                </label>
                <input
                  type="text"
                  value={upiPayeeName}
                  onChange={(e) => setUpiPayeeName(e.target.value)}
                  placeholder="e.g. Shree Krishna Dairy"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-white"
                />
              </div>
            </div>
          </div>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-[#E2E8F0]" />
            <span className="shrink mx-3 px-2.5 py-0.5 rounded-full bg-[#F6F8F6] border border-[#E2E8F0] text-[11px] font-bold text-[#64748B] uppercase">
              OR
            </span>
            <div className="flex-grow border-t border-[#E2E8F0]" />
          </div>

          <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#17231F]">Option 2: Upload Your Own Payment QR Image</p>
                <p className="text-[11px] text-[#64748B]">
                  Upload your PhonePe / GPay / Paytm QR screenshot instead of app-generated QR.
                </p>
              </div>
              <div className="flex gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#17231F] cursor-pointer hover:border-[#087F5B]">
                  <Upload className="w-3.5 h-3.5 text-[#087F5B]" />
                  {customQrDataUrl ? 'Replace QR' : 'Upload QR'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleQrUpload}
                    className="hidden"
                  />
                </label>
                {customQrDataUrl && (
                  <button
                    type="button"
                    onClick={() => setCustomQrDataUrl('')}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-[#DC2626]/30 text-xs font-semibold text-[#DC2626]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Use UPI QR
                  </button>
                )}
              </div>
            </div>

            {previewQr && (
              <div className="flex items-center gap-4 pt-1">
                <img
                  src={previewQr}
                  alt="Active Bill QR Preview"
                  className="w-24 h-24 rounded-xl bg-white p-1 border border-[#E2E8F0] object-contain"
                />
                <div className="text-xs text-[#64748B]">
                  <p className="font-semibold text-[#17231F]">
                    {customQrDataUrl ? 'Using Your Uploaded QR Image' : 'Using Auto-Generated UPI QR'}
                  </p>
                  {upiId && <p className="mt-0.5">UPI: {upiId}</p>}
                </div>
              </div>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347] disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Business Profile'}
        </button>
      </form>
    </div>
  );
};
