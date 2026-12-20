import React from 'react';
import { Calendar, CheckCircle2, FileText, IndianRupee, Smartphone } from 'lucide-react';

export const HelpPage: React.FC = () => {
  return (
    <div className="space-y-4 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-[#17231F]">Help &amp; Quick Guide</h1>
        <p className="text-xs text-[#64748B]">
          Everything you need to run monthly milk calendars, bills, and payments smoothly
        </p>
      </div>

      <div className="space-y-3">
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
          <h2 className="text-sm font-bold text-[#17231F] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#087F5B]" />
            1. Monthly Calendar Milk Entries &amp; Hold
          </h2>
          <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
            Open <strong>Entries</strong>, pick the month and tap <strong>Switch</strong> to choose a customer. Tap <strong>Confirm Default Day(s)</strong> to fill routine deliveries up to today, tap any date to change Day/Night quantities with a reason, or tap <strong>Hold</strong> to mark 0 L across a vacation date range.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
          <h2 className="text-sm font-bold text-[#17231F] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#087F5B]" />
            2. Customers, Day/Night Schedule &amp; Pausing
          </h2>
          <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
            Set each customer&apos;s WhatsApp number, rate per litre, and choose <strong>Combined (Once daily)</strong> or <strong>Day &amp; Night (Separate)</strong>. Use the <strong>Active / Inactive</strong> button on any customer card to pause deliveries for 1–2 months without losing history.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
          <h2 className="text-sm font-bold text-[#17231F] flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#087F5B]" />
            3. Monthly Bills, PDF Preview, WhatsApp &amp; SMS
          </h2>
          <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
            Go to <strong>Bills → Generate</strong>, choose the Bill Month and customers, and generate. Open any bill to <strong>Preview</strong> or <strong>Download</strong> the PDF, tap <strong>WhatsApp</strong> to share the PDF &amp; summary, or tap <strong>SMS</strong> to send the bill summary with a clickable PDF view/download link.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
          <h2 className="text-sm font-bold text-[#17231F] flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-[#087F5B]" />
            4. Payment Received, Custom QR &amp; Advance Credit
          </h2>
          <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
            In <strong>Business Profile &amp; QR</strong>, add your UPI ID or upload your own PhonePe/GPay/Paytm QR image. When collecting cash or UPI on a bill, tap <strong>Payment Received</strong>; any extra amount paid (e.g. change left with you) can be saved as Advance Credit to automatically deduct from next month&apos;s bill.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
          <h2 className="text-sm font-bold text-[#17231F] flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#087F5B]" />
            5. Install as an Android App (PWA)
          </h2>
          <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
            Open Milk Mitra in Chrome on Android, tap the <strong>⋮ Menu</strong>, and choose <strong>Add to Home screen / Install App</strong> for full-screen app launch.
          </p>
        </div>
      </div>
    </div>
  );
};
