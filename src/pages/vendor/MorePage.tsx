import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  CalendarCog,
  ChevronRight,
  Droplets,
  HelpCircle,
  IndianRupee,
  LogOut,
  Store,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useAuth } from '@/contexts/AuthContext';

const FINANCE_ITEMS = [
  {
    to: '/payments',
    title: 'Payments & Advances',
    subtitle: 'Track Online/Cash receipts & customer advance credits',
    icon: IndianRupee,
    badgeClass: 'bg-emerald-50 text-[#087F5B]',
  },
  {
    to: '/reports',
    title: 'Reports & CSV Export',
    subtitle: 'Monthly milk delivered, customer totals & revenue',
    icon: BarChart3,
    badgeClass: 'bg-sky-50 text-sky-700',
  },
  {
    to: '/milk-types',
    title: 'Milk Types & Rates',
    subtitle: 'Cow, Buffalo & custom varieties with default ₹/L',
    icon: Droplets,
    badgeClass: 'bg-amber-50 text-amber-700',
  },
];

const SETTINGS_ITEMS = [
  {
    to: '/profile',
    title: 'Business Profile & QR',
    subtitle: 'Owner photo, dairy address, UPI ID or custom QR',
    icon: Store,
    badgeClass: 'bg-[#087F5B]/10 text-[#087F5B]',
  },
  {
    to: '/billing-settings',
    title: 'Billing Settings',
    subtitle: 'Invoice prefix, payment due days & default notes',
    icon: CalendarCog,
    badgeClass: 'bg-indigo-50 text-indigo-600',
  },
  {
    to: '/help',
    title: 'Help & Guide',
    subtitle: 'Calendar entries, Hold delivery, WhatsApp/SMS & PWA',
    icon: HelpCircle,
    badgeClass: 'bg-slate-100 text-[#17231F]',
  },
];

export const MorePage: React.FC = () => {
  const { vendorProfile, signOut } = useAuth();
  const [logoutOpen, setLogoutOpen] = useState(false);

  return (
    <div className="space-y-4">
      {/* Owner & Business Header Card */}
      {vendorProfile && (
        <Link
          to="/profile"
          className="rounded-3xl bg-white border border-[#E2E8F0] p-4 shadow-xs flex items-center justify-between gap-3 hover:border-[#087F5B]/40 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-13 h-13 rounded-full border-2 border-[#087F5B]/25 bg-[#087F5B]/10 text-[#087F5B] font-bold text-lg flex items-center justify-center overflow-hidden shrink-0">
              {vendorProfile.ownerPhotoDataUrl ? (
                <img
                  src={vendorProfile.ownerPhotoDataUrl}
                  alt={vendorProfile.ownerName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{vendorProfile.ownerName.slice(0, 1).toUpperCase()}</span>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-[#17231F] truncate">
                {vendorProfile.businessName}
              </h1>
              <p className="text-xs text-[#64748B] truncate">
                {vendorProfile.ownerName} • {vendorProfile.mobileNumber}
              </p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-[#087F5B]/10 text-[#087F5B] text-xs font-bold shrink-0">
            Edit
          </span>
        </Link>
      )}

      {/* Business & Finance Section */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider px-1">
          Business &amp; Finance
        </p>
        <div className="rounded-2xl bg-white border border-[#E2E8F0] divide-y divide-[#E2E8F0] shadow-xs overflow-hidden">
          {FINANCE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center gap-3.5 p-4 hover:bg-[#F6F8F6] transition-colors"
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.badgeClass}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#17231F]">{item.title}</p>
                  <p className="text-xs text-[#64748B] truncate">{item.subtitle}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </Link>
            );
          })}
        </div>
      </div>

      {/* Settings & Support Section */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider px-1">
          Settings &amp; Support
        </p>
        <div className="rounded-2xl bg-white border border-[#E2E8F0] divide-y divide-[#E2E8F0] shadow-xs overflow-hidden">
          {SETTINGS_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center gap-3.5 p-4 hover:bg-[#F6F8F6] transition-colors"
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.badgeClass}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#17231F]">{item.title}</p>
                  <p className="text-xs text-[#64748B] truncate">{item.subtitle}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </Link>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setLogoutOpen(true)}
        className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-white border border-[#DC2626]/30 text-[#DC2626] font-semibold text-sm hover:bg-[#DC2626]/5"
      >
        <LogOut className="w-4 h-4" />
        Logout
      </button>

      <ConfirmDialog
        open={logoutOpen}
        title="Sign out of Milk Mitra?"
        description="You can sign back in anytime with your registered mobile number and password."
        confirmLabel="Sign Out"
        variant="danger"
        onConfirm={() => {
          setLogoutOpen(false);
          void signOut();
        }}
        onCancel={() => setLogoutOpen(false)}
      />
    </div>
  );
};
