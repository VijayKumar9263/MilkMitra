import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import { checkIsPlatformAdmin } from '@/services/adminService';
import { createVendorProfile, getVendorProfile } from '@/services/vendorService';
import {
  identifierToAuthEmail,
  mobileToAuthEmail,
  normalizeIndianMobile10,
} from '@/utils/authPhone';
import type { PlatformAdmin, VendorProfile } from '@/types';

export type AppRole = 'admin' | 'vendor' | 'unauthenticated';

interface AuthContextValue {
  user: User | null;
  vendorProfile: VendorProfile | null;
  platformAdmin: PlatformAdmin | null;
  role: AppRole;
  loading: boolean;
  needsProfileRecovery: boolean;
  firebaseReady: boolean;
  signIn: (identifier: string, password: string) => Promise<void>;
  signUpVendor: (input: {
    businessName: string;
    ownerName: string;
    mobileNumber: string;
    password: string;
  }) => Promise<VendorProfile>;
  completeMissingProfile: (input: {
    businessName: string;
    ownerName: string;
    mobileNumber: string;
  }) => Promise<VendorProfile>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [vendorProfile, setVendorProfile] = useState<VendorProfile | null>(null);
  const [platformAdmin, setPlatformAdmin] = useState<PlatformAdmin | null>(null);
  const [needsProfileRecovery, setNeedsProfileRecovery] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadUserIdentity = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setVendorProfile(null);
      setPlatformAdmin(null);
      setNeedsProfileRecovery(false);
      return;
    }

    const admin = await checkIsPlatformAdmin(firebaseUser.uid);
    if (admin) {
      setPlatformAdmin(admin);
      setVendorProfile(null);
      setNeedsProfileRecovery(false);
      return;
    }

    setPlatformAdmin(null);
    const vendor = await getVendorProfile(firebaseUser.uid);
    setVendorProfile(vendor);
    setNeedsProfileRecovery(!vendor);
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      try {
        await loadUserIdentity(firebaseUser);
      } catch (err) {
        console.error('Failed to load account profile:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [loadUserIdentity]);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      if (!auth) throw new Error('Firebase is not configured.');
      const authEmail = identifierToAuthEmail(identifier);
      const cred = await signInWithEmailAndPassword(auth, authEmail, password);
      await loadUserIdentity(cred.user);
    },
    [loadUserIdentity]
  );

  const signUpVendor = useCallback(
    async (input: {
      businessName: string;
      ownerName: string;
      mobileNumber: string;
      password: string;
    }) => {
      if (!auth) throw new Error('Firebase is not configured.');
      const mobile10 = normalizeIndianMobile10(input.mobileNumber);
      const authEmail = mobileToAuthEmail(mobile10);
      const cred = await createUserWithEmailAndPassword(auth, authEmail, input.password);
      await updateProfile(cred.user, { displayName: input.ownerName.trim() });
      const created = await createVendorProfile(cred.user.uid, {
        businessName: input.businessName,
        ownerName: input.ownerName,
        mobileNumber: mobile10,
        email: '',
      });
      setPlatformAdmin(null);
      setVendorProfile(created);
      setNeedsProfileRecovery(false);
      return created;
    },
    []
  );

  const completeMissingProfile = useCallback(
    async (input: { businessName: string; ownerName: string; mobileNumber: string }) => {
      if (!user) throw new Error('Not signed in.');
      const mobile10 = normalizeIndianMobile10(input.mobileNumber);
      const realEmail =
        user.email && !user.email.endsWith('@phone.milkmitra.app') ? user.email : '';
      const created = await createVendorProfile(user.uid, {
        businessName: input.businessName,
        ownerName: input.ownerName,
        mobileNumber: mobile10,
        email: realEmail,
      });
      setVendorProfile(created);
      setNeedsProfileRecovery(false);
      return created;
    },
    [user]
  );

  const signOut = useCallback(async () => {
    if (!auth) return;
    await firebaseSignOut(auth);
    setUser(null);
    setVendorProfile(null);
    setPlatformAdmin(null);
    setNeedsProfileRecovery(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadUserIdentity(user);
  }, [loadUserIdentity, user]);

  const role: AppRole = !user
    ? 'unauthenticated'
    : platformAdmin
      ? 'admin'
      : 'vendor';

  return (
    <AuthContext.Provider
      value={{
        user,
        vendorProfile,
        platformAdmin,
        role,
        loading,
        needsProfileRecovery,
        firebaseReady: isFirebaseConfigured,
        signIn,
        signUpVendor,
        completeMissingProfile,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
