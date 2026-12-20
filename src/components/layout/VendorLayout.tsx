import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarCog,
  ChevronLeft,
  ChevronRight,
  Droplets,
  FileText,
  HelpCircle,
  Home,
  IndianRupee,
  LogOut,
  Menu,
  Milk,
  ShieldAlert,
  Store,
  Users,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { useAuth } from '@/contexts/AuthContext';

const PRIMARY_TABS = [
  { to: '/dashboard', label: 'Home', icon: Home },
  { to: '/entries', label: 'Entries', icon: Milk },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/bills', label: 'Bills', icon: FileText },
  { to: '/more', label: 'More', icon: Menu },
];

const SIDEBAR_LINKS = [
  { to: '/dashboard', label: 'Home', icon: Home },
  { to: '/entries', label: 'Daily Entries', icon: Milk },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/bills', label: 'Bills & Invoices', icon: FileText },
  { to: '/payments', label: 'Payments', icon: IndianRupee },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/milk-types', label: 'Milk Types', icon: Droplets },
  { to: '/profile', label: 'Business Profile', icon: Store },
  { to: '/billing-settings', label: 'Billing Settings', icon: CalendarCog },
  { to: '/help', label: 'Help & Guide', icon: HelpCircle },
];

export const VendorLayout: React.FC = () => {
  const { vendorProfile, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  if (vendorProfile?.status === 'suspended') {
    return (
      <div className="min-h-screen bg-[#F6F8F6] flex flex-col">
        <OfflineBanner />
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#DC2626]/10 text-[#DC2626] flex items-center justify-center mb-4">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-[#17231F]">Account Suspended</h1>
            <p className="mt-2 text-sm text-[#64748B]">
              Your vendor account{' '}
              <span className="font-semibold text-[#17231F]">{vendorProfile.businessName}</span> is
              currently suspended.
            </p>
            {vendorProfile.suspendedReason && (
              <div className="mt-3 rounded-xl bg-[#DC2626]/5 border border-[#DC2626]/20 p-3 text-xs text-[#DC2626]">
                Reason: {vendorProfile.suspendedReason}
              </div>
            )}
            <p className="mt-4 text-xs text-[#64748B]">
              Write operations are disabled. Please contact Milk Mitra support to reactivate your
              account.
            </p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="mt-5 w-full py-2.5 px-4 rounded-xl bg-[#17231F] text-white text-sm font-semibold hover:bg-black transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isMoreSubroute = [
    '/more',
    '/payments',
    '/reports',
    '/milk-types',
    '/profile',
    '/billing-settings',
    '/help',
  ].some((prefix) => location.pathname.startsWith(prefix));

  return (
    <div className="min-h-screen bg-[#F6F8F6] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col md:sticky md:top-0 md:h-screen bg-white border-r border-[#E2E8F0] transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0]">
          {!collapsed ? (
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="flex items-center gap-2.5 text-left focus:outline-none"
            >
              <img
                src="/icons/MilkMitra_Cow_Mascot.png"
                alt="Milk Mitra"
                className="w-11 h-11 object-contain shrink-0"
              />
              <span className="text-base font-extrabold tracking-tight text-[#17231F]">
                Milk <span className="text-[#087F5B]">Mitra</span>
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="mx-auto focus:outline-none"
              title="Milk Mitra"
            >
              <img
                src="/icons/MilkMitra_Cow_Mascot.png"
                alt="Milk Mitra"
                className="w-11 h-11 object-contain"
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F6F8F6] hover:text-[#17231F]"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {!collapsed && vendorProfile && (
          <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F6F8F6]/60 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full border border-[#087F5B]/30 bg-[#087F5B]/10 text-[#087F5B] font-bold flex items-center justify-center overflow-hidden shrink-0">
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
              <p className="text-sm font-semibold text-[#17231F] truncate">
                {vendorProfile.ownerName}
              </p>
              <p className="text-xs text-[#64748B] truncate">{vendorProfile.mobileNumber}</p>
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
          {SIDEBAR_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#087F5B]/10 text-[#087F5B] font-semibold'
                      : 'text-[#64748B] hover:bg-[#F6F8F6] hover:text-[#17231F]'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#DC2626] hover:bg-[#DC2626]/10 transition-colors"
            title={collapsed ? 'Logout' : undefined}
          >
            <LogOut className="w-5 h-5 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <OfflineBanner />

        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E2E8F0] safe-top">
          <div className="h-16 px-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="flex items-center gap-2.5 text-left min-w-0"
            >
              <img
                src="/icons/MilkMitra_Cow_Mascot.png"
                alt="Milk Mitra"
                className="w-11 h-11 object-contain shrink-0"
              />
              <span className="text-lg font-extrabold tracking-tight text-[#17231F]">
                Milk <span className="text-[#087F5B]">Mitra</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="w-10 h-10 rounded-full border-2 border-[#087F5B]/30 bg-[#087F5B]/10 text-[#087F5B] font-bold flex items-center justify-center overflow-hidden shrink-0"
              aria-label="Business Profile"
            >
              {vendorProfile?.ownerPhotoDataUrl ? (
                <img
                  src={vendorProfile.ownerPhotoDataUrl}
                  alt={vendorProfile.ownerName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{vendorProfile?.ownerName?.slice(0, 1).toUpperCase() || 'M'}</span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Primary mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E2E8F0] safe-bottom shadow-[0_-2px_10px_rgba(0,0,0,0.04)]"
        >
          <div className="grid grid-cols-5 h-16">
            {PRIMARY_TABS.map((tab) => {
              const Icon = tab.icon;
              const isMoreTab = tab.to === '/more';
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) => {
                    const active = isActive || (isMoreTab && isMoreSubroute);
                    return `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                      active ? 'text-[#087F5B]' : 'text-[#64748B]'
                    }`;
                  }}
                >
                  {({ isActive }) => {
                    const active = isActive || (isMoreTab && isMoreSubroute);
                    return (
                      <>
                        <div
                          className={`px-3 py-1 rounded-full transition-colors ${
                            active ? 'bg-[#087F5B]/12' : ''
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className={active ? 'font-semibold' : ''}>{tab.label}</span>
                      </>
                    );
                  }}
                </NavLink>
              );
            })}
          </div>
        </nav>
      </div>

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
