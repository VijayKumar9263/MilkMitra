import {
  addDoc,
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { PlatformAdmin, PlatformAuditLog, PlatformSettings, VendorProfile } from '@/types';

function requireDb() {
  if (!db) {
    throw new Error('Firebase is not configured.');
  }
  return db;
}

/**
 * Checks whether the current signed-in user is a genuine Platform Super Admin
 * via Firebase Auth Custom Claims OR a server-provisioned `platformAdmins/{uid}` doc.
 * Never trusts localStorage or vendor-editable fields.
 */
export async function checkIsPlatformAdmin(uid: string): Promise<PlatformAdmin | null> {
  if (!db || !auth?.currentUser) return null;

  try {
    const tokenResult = await auth.currentUser.getIdTokenResult();
    const hasClaim = tokenResult.claims?.platformAdmin === true;

    const adminSnap = await getDoc(doc(db, 'platformAdmins', uid));
    if (adminSnap.exists()) {
      const data = adminSnap.data() as Omit<PlatformAdmin, 'uid'>;
      if (data.active) {
        return { uid: adminSnap.id, ...data };
      }
    }

    if (hasClaim) {
      return {
        uid,
        email: auth.currentUser.email || '',
        name: auth.currentUser.displayName || 'Super Admin',
        active: true,
        createdAt: new Date().toISOString(),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export interface PlatformOverviewStats {
  totalVendors: number;
  activeVendors: number;
  suspendedVendors: number;
  totalCustomers: number;
  totalBills: number;
}

export async function fetchAllVendors(): Promise<VendorProfile[]> {
  const firestore = requireDb();
  const snap = await getDocs(query(collection(firestore, 'vendors'), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VendorProfile, 'id'>) }));
}

export async function fetchPlatformOverviewStats(vendors: VendorProfile[]): Promise<PlatformOverviewStats> {
  const firestore = requireDb();

  let totalCustomers = 0;
  let totalBills = 0;

  await Promise.all(
    vendors.map(async (v) => {
      try {
        const [custCountSnap, billCountSnap] = await Promise.all([
          getCountFromServer(collection(firestore, 'vendors', v.id, 'customers')),
          getCountFromServer(collection(firestore, 'vendors', v.id, 'bills')),
        ]);
        totalCustomers += custCountSnap.data().count;
        totalBills += billCountSnap.data().count;
      } catch {
        // Skip inaccessible counts if any
      }
    })
  );

  return {
    totalVendors: vendors.length,
    activeVendors: vendors.filter((v) => v.status === 'active').length,
    suspendedVendors: vendors.filter((v) => v.status === 'suspended').length,
    totalCustomers,
    totalBills,
  };
}

export async function setVendorAccountStatus(params: {
  adminUid: string;
  adminEmail: string;
  vendor: VendorProfile;
  nextStatus: 'active' | 'suspended';
  reason?: string;
}): Promise<void> {
  const firestore = requireDb();
  const now = new Date().toISOString();

  await updateDoc(doc(firestore, 'vendors', params.vendor.id), {
    status: params.nextStatus,
    suspendedReason: params.nextStatus === 'suspended' ? params.reason?.trim() || 'Suspended by Platform Admin' : '',
    suspendedAt: params.nextStatus === 'suspended' ? now : '',
    updatedAt: now,
  });

  const logPayload: Omit<PlatformAuditLog, 'id'> = {
    actorUid: params.adminUid,
    actorEmail: params.adminEmail,
    action: params.nextStatus === 'suspended' ? 'vendor_suspended' : 'vendor_activated',
    targetVendorId: params.vendor.id,
    summary: `${params.nextStatus === 'suspended' ? 'Suspended' : 'Activated'} vendor "${params.vendor.businessName}"${
      params.reason ? ` (${params.reason})` : ''
    }`,
    createdAt: now,
  };
  await addDoc(collection(firestore, 'platformAuditLogs'), logPayload);
}

export async function listPlatformAuditLogs(): Promise<PlatformAuditLog[]> {
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'platformAuditLogs'), orderBy('createdAt', 'desc'))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlatformAuditLog, 'id'>) }));
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'platformSettings', 'public'));
  if (snap.exists()) {
    return { id: snap.id, ...(snap.data() as Omit<PlatformSettings, 'id'>) };
  }
  return {
    id: 'public',
    supportEmail: 'support@milkmitra.in',
    supportPhone: '',
    announcementText: '',
    allowNewRegistrations: true,
    updatedAt: new Date().toISOString(),
    updatedBy: '',
  };
}

export async function savePlatformSettings(
  adminUid: string,
  adminEmail: string,
  input: Omit<PlatformSettings, 'id' | 'updatedAt' | 'updatedBy'>
): Promise<PlatformSettings> {
  const firestore = requireDb();
  const now = new Date().toISOString();
  const payload: Omit<PlatformSettings, 'id'> = {
    ...input,
    updatedAt: now,
    updatedBy: adminUid,
  };
  await setDoc(doc(firestore, 'platformSettings', 'public'), payload, { merge: true });

  await addDoc(collection(firestore, 'platformAuditLogs'), {
    actorUid: adminUid,
    actorEmail: adminEmail,
    action: 'platform_settings_updated',
    summary: `Updated platform settings (registrations ${input.allowNewRegistrations ? 'open' : 'paused'})`,
    createdAt: now,
  });

  return { id: 'public', ...payload };
}
