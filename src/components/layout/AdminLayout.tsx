import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  LayoutDashboard,
  LogOut,
  Mail,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { useAuth } from '@/contexts/AuthContext';

const ADMIN_LINKS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/vendors', label: 'Vendors', icon: Users, end: false },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: Activity, end: false },
  { to: '/admin/settings', label: 'Settings', icon: Settings, end: false },
];

export const AdminLayout: React.FC = () => {
  const { platformAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const desktopMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideMobile = mobileMenuRef.current?.contains(target);
      const insideDesktop = desktopMenuRef.current?.contains(target);
      if (!insideMobile && !insideDesktop) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const renderUserMenu = () => (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((o) => !o)}
        className="w-10 h-10 rounded-full border-2 border-[#087F5B]/30 bg-[#087F5B]/10 text-[#087F5B] font-bold flex items-center justify-center shrink-0 hover:bg-[#087F5B]/15 transition-colors"
        aria-label="Admin Account Menu"
        aria-expanded={menuOpen}
      >
        <span>A</span>
      </button>

      {menuOpen && (
        <div className="absolute right-0 mt-2.5 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border border-[#E2E8F0] shadow-xl overflow-hidden z-50 text-left">
          <div className="px-4 py-3.5 bg-[#F6F8F6] border-b border-[#E2E8F0] flex items-center gap-3 text-left">
            <div className="w-10 h-10 rounded-full bg-[#087F5B] text-white font-bold flex items-center justify-center shrink-0">
              A
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className="text-sm font-bold text-[#17231F] truncate">
                {platformAdmin?.name || 'Platform Admin'}
              </p>
              <span className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-[#087F5B]/10 text-[#087F5B]">
                <ShieldCheck className="w-3 h-3" />
                Super Admin
              </span>
            </div>
          </div>

          <div className="px-4 py-3 space-y-2.5 border-b border-[#E2E8F0] text-left">
            <div className="flex items-start gap-2.5 text-left">
              <ShieldCheck className="w-4 h-4 text-[#087F5B] mt-0.5 shrink-0" />
              <div className="min-w-0 text-left">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Role
                </p>
                <p className="text-xs font-semibold text-[#17231F]">Platform Super Admin</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-left">
              <Mail className="w-4 h-4 text-[#64748B] mt-0.5 shrink-0" />
              <div className="min-w-0 text-left">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Email
                </p>
                <p className="text-xs font-medium text-[#17231F] break-all">
                  {platformAdmin?.email || '—'}
                </p>
              </div>
            </div>
          </div>

          <div className="p-2 text-left">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setLogoutOpen(true);
              }}
              className="w-full flex items-center justify-start gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#DC2626] hover:bg-[#DC2626]/10 transition-colors text-left"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8F6] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 bg-white border-r border-[#E2E8F0] md:sticky md:top-0 md:h-screen shrink-0">
        <div className="h-16 px-4 flex items-center border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => navigate('/admin')}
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
        </div>

        <nav className="flex-1 p-2.5 space-y-1">
          {ADMIN_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#087F5B]/10 text-[#087F5B] font-semibold'
                      : 'text-[#64748B] hover:bg-[#F6F8F6] hover:text-[#17231F]'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#DC2626] hover:bg-[#DC2626]/10 transition-colors"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <OfflineBanner />

        {/* Mobile Navbar */}
        <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E2E8F0] safe-top">
          <div className="h-16 px-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/admin')}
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
            <div ref={mobileMenuRef}>{renderUserMenu()}</div>
          </div>
        </header>

        {/* Desktop Top Navbar */}
        <header className="hidden md:flex sticky top-0 z-30 h-16 px-6 bg-white/95 backdrop-blur border-b border-[#E2E8F0] items-center justify-end">
          <div ref={desktopMenuRef}>{renderUserMenu()}</div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-8">
          <Outlet />
        </main>

        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E2E8F0] safe-bottom">
          <div className="grid grid-cols-4 h-16">
            {ADMIN_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                      isActive ? 'text-[#087F5B] font-semibold' : 'text-[#64748B]'
                    }`
                  }
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        title="Sign out of Admin Console?"
        description="You will be signed out of the Platform Super Admin session."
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
