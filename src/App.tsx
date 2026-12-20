import React, { useState } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { FirebaseSetupScreen } from '@/components/FirebaseSetupScreen';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { VendorLayout } from '@/components/layout/VendorLayout';
import { PageLoader } from '@/components/ui/Skeleton';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ToastProvider, useToast } from '@/contexts/ToastContext';
import { AdminAuditLogsPage } from '@/pages/admin/AdminAuditLogsPage';
import { AdminOverviewPage } from '@/pages/admin/AdminOverviewPage';
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage';
import { AdminVendorsPage } from '@/pages/admin/AdminVendorsPage';
import { AuthPage } from '@/pages/auth/AuthPage';
import { PublicBillPage } from '@/pages/public/PublicBillPage';
import { BillDetailPage } from '@/pages/vendor/BillDetailPage';
import { BillingSettingsPage } from '@/pages/vendor/BillingSettingsPage';
import { BillsPage } from '@/pages/vendor/BillsPage';
import { BusinessProfilePage } from '@/pages/vendor/BusinessProfilePage';
import { CustomerDetailPage } from '@/pages/vendor/CustomerDetailPage';
import { CustomersPage } from '@/pages/vendor/CustomersPage';
import { DailyEntriesPage } from '@/pages/vendor/DailyEntriesPage';
import { DashboardPage } from '@/pages/vendor/DashboardPage';
import { HelpPage } from '@/pages/vendor/HelpPage';
import { MilkTypesPage } from '@/pages/vendor/MilkTypesPage';
import { MorePage } from '@/pages/vendor/MorePage';
import { OnboardingPage } from '@/pages/vendor/OnboardingPage';
import { PaymentsPage } from '@/pages/vendor/PaymentsPage';
import { ReportsPage } from '@/pages/vendor/ReportsPage';
import { isValidIndianMobile } from '@/utils/sharing';

const RecoverProfileScreen: React.FC = () => {
  const { user, completeMissingProfile, signOut } = useAuth();
  const { showToast } = useToast();
  const defaultMobile = user?.email?.endsWith('@phone.milkmitra.app')
    ? user.email.split('@')[0]
    : '';
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState(user?.displayName || '');
  const [mobileNumber, setMobileNumber] = useState(defaultMobile);
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (businessName.trim().length < 2 || ownerName.trim().length < 2) {
      showToast('Business name and owner name must be at least 2 characters.', 'error');
      return;
    }
    if (!isValidIndianMobile(mobileNumber)) {
      showToast('Enter a valid 10-digit Indian mobile number.', 'error');
      return;
    }
    setSaving(true);
    try {
      await completeMissingProfile({ businessName, ownerName, mobileNumber });
      showToast('Dairy profile ready!', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Could not create dairy profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F6] flex items-center justify-center p-4">
      <form
        onSubmit={handleCreate}
        className="w-full max-w-md rounded-3xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-4"
      >
        <div className="text-center">
          <img src="/icons/MilkMitra_Logo.png" alt="Milk Mitra" className="h-12 mx-auto object-contain" />
          <h1 className="text-lg font-bold text-[#17231F] mt-3">Complete Your Dairy Profile</h1>
          <p className="text-xs text-[#64748B] mt-1">
            Your account is signed in. Enter your dairy details to continue.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#17231F] mb-1">
            Dairy / Business Name <span className="text-[#DC2626]">*</span>
          </label>
          <input
            type="text"
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Shree Krishna Dairy"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#17231F] mb-1">
            Owner Name <span className="text-[#DC2626]">*</span>
          </label>
          <input
            type="text"
            required
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Ramesh Patel"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#17231F] mb-1">
            Mobile Number <span className="text-[#DC2626]">*</span>
          </label>
          <input
            type="tel"
            inputMode="numeric"
            required
            value={mobileNumber}
            onChange={(e) => setMobileNumber(e.target.value)}
            placeholder="9876543210"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0]"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-xl bg-[#087F5B] text-white font-semibold text-sm hover:bg-[#066347]"
        >
          {saving ? 'Saving...' : 'Save & Continue'}
        </button>

        <button
          type="button"
          onClick={() => void signOut()}
          className="w-full py-2 text-xs font-medium text-[#64748B] hover:text-[#DC2626]"
        >
          Sign Out
        </button>
      </form>
    </div>
  );
};

const RequireVendor: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { role, loading, vendorProfile, needsProfileRecovery } = useAuth();
  if (loading) return <PageLoader />;
  if (role === 'unauthenticated') return <Navigate to="/login" replace />;
  if (role === 'admin') return <Navigate to="/admin" replace />;
  if (needsProfileRecovery) return <RecoverProfileScreen />;
  if (!vendorProfile) return <PageLoader label="Loading your dairy profile..." />;
  return <>{children}</>;
};

const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { role, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (role === 'unauthenticated') return <Navigate to="/login" replace />;
  if (role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
};

const PublicOnly: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { role, loading, vendorProfile, needsProfileRecovery } = useAuth();
  if (loading) return <PageLoader />;
  if (role === 'admin') return <Navigate to="/admin" replace />;
  if (role === 'vendor') {
    if (needsProfileRecovery) return <RecoverProfileScreen />;
    if (vendorProfile && !vendorProfile.onboardingCompleted) {
      return <Navigate to="/onboarding" replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

const router = createBrowserRouter([
  {
    path: '/bill/:shareToken',
    element: <PublicBillPage />,
  },
  {
    path: '/login',
    element: (
      <PublicOnly>
        <AuthPage />
      </PublicOnly>
    ),
  },
  {
    path: '/onboarding',
    element: (
      <RequireVendor>
        <OnboardingPage />
      </RequireVendor>
    ),
  },
  {
    path: '/',
    element: (
      <RequireVendor>
        <VendorLayout />
      </RequireVendor>
    ),
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'entries', element: <DailyEntriesPage /> },
      { path: 'customers', element: <CustomersPage /> },
      { path: 'customers/:customerId', element: <CustomerDetailPage /> },
      { path: 'bills', element: <BillsPage /> },
      { path: 'bills/:billId', element: <BillDetailPage /> },
      { path: 'more', element: <MorePage /> },
      { path: 'payments', element: <PaymentsPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'milk-types', element: <MilkTypesPage /> },
      { path: 'profile', element: <BusinessProfilePage /> },
      { path: 'billing-settings', element: <BillingSettingsPage /> },
      { path: 'help', element: <HelpPage /> },
    ],
  },
  {
    path: '/admin',
    element: (
      <RequireAdmin>
        <AdminLayout />
      </RequireAdmin>
    ),
    children: [
      { index: true, element: <AdminOverviewPage /> },
      { path: 'vendors', element: <AdminVendorsPage /> },
      { path: 'audit-logs', element: <AdminAuditLogsPage /> },
      { path: 'settings', element: <AdminSettingsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/dashboard" replace /> },
]);

const AppShell: React.FC = () => {
  const { firebaseReady, loading } = useAuth();
  if (!firebaseReady) return <FirebaseSetupScreen />;
  if (loading) return <PageLoader />;
  return <RouterProvider router={router} />;
};

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
