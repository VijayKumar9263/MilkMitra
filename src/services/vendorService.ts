import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type {
  AuditEntityType,
  AuditLog,
  BillingSettings,
  MilkType,
  VendorProfile,
} from '@/types';

function requireDb() {
  if (!db) {
    throw new Error('Firebase is not configured. Check your .env settings.');
  }
  return db;
}

export async function logVendorAudit(
  vendorId: string,
  actorUid: string,
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  summary: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const firestore = requireDb();
  const payload: Omit<AuditLog, 'id'> = {
    vendorId,
    actorUid,
    action,
    entityType,
    entityId,
    summary,
    ...(metadata ? { metadata } : {}),
    createdAt: new Date().toISOString(),
  };
  await addDoc(collection(firestore, 'vendors', vendorId, 'auditLogs'), payload);
}

export async function getVendorProfile(vendorId: string): Promise<VendorProfile | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'vendors', vendorId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<VendorProfile, 'id'>) };
}

export async function createVendorProfile(
  uid: string,
  input: {
    businessName: string;
    ownerName: string;
    mobileNumber: string;
    email?: string;
  }
): Promise<VendorProfile> {
  const firestore = requireDb();
  const now = new Date().toISOString();

  const profileData: Omit<VendorProfile, 'id'> = {
    ownerUid: uid,
    businessName: input.businessName.trim(),
    ownerName: input.ownerName.trim(),
    mobileNumber: input.mobileNumber.trim(),
    email: (input.email || '').trim(),
    address: '',
    upiId: '',
    upiPayeeName: input.businessName.trim(),
    status: 'active',
    onboardingCompleted: false,
    createdAt: now,
    updatedAt: now,
  };

  // Write the vendor root document FIRST so subcollection security rules (isActiveVendor)
  // see vendors/{uid} as existing and active.
  await setDoc(doc(firestore, 'vendors', uid), profileData);

  const batch = writeBatch(firestore);

  const defaultSettings: Omit<BillingSettings, 'id'> = {
    vendorId: uid,
    cycleType: 'calendar_month',
    cycleStartDay: 1,
    billPrefix: 'MM',
    dueDays: 7,
    defaultNotes: 'Thank you for your continued business!',
    updatedAt: now,
  };
  batch.set(doc(firestore, 'vendors', uid, 'billingSettings', 'default'), defaultSettings);

  const cowRef = doc(collection(firestore, 'vendors', uid, 'milkTypes'));
  batch.set(cowRef, {
    vendorId: uid,
    name: 'Cow Milk',
    defaultRatePaise: 6000,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  const buffaloRef = doc(collection(firestore, 'vendors', uid, 'milkTypes'));
  batch.set(buffaloRef, {
    vendorId: uid,
    name: 'Buffalo Milk',
    defaultRatePaise: 7500,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  await batch.commit();

  await logVendorAudit(
    uid,
    uid,
    'vendor_created',
    'vendor',
    uid,
    `Vendor registered: ${profileData.businessName}`
  );

  return { id: uid, ...profileData };
}

export async function updateVendorProfile(
  vendorId: string,
  updates: Partial<
    Pick<
      VendorProfile,
      | 'businessName'
      | 'ownerName'
      | 'mobileNumber'
      | 'address'
      | 'upiId'
      | 'upiPayeeName'
      | 'ownerPhotoDataUrl'
      | 'customQrDataUrl'
      | 'onboardingCompleted'
    >
  >
): Promise<void> {
  const firestore = requireDb();
  const payload = {
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await updateDoc(doc(firestore, 'vendors', vendorId), payload);
  await logVendorAudit(vendorId, vendorId, 'vendor_updated', 'vendor', vendorId, 'Updated business profile');
}

export async function getBillingSettings(vendorId: string): Promise<BillingSettings> {
  const firestore = requireDb();
  const ref = doc(firestore, 'vendors', vendorId, 'billingSettings', 'default');
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return { id: snap.id, ...(snap.data() as Omit<BillingSettings, 'id'>) };
  }
  return {
    id: 'default',
    vendorId,
    cycleType: 'calendar_month',
    cycleStartDay: 1,
    billPrefix: 'MM',
    dueDays: 7,
    defaultNotes: 'Thank you for your continued business!',
    updatedAt: new Date().toISOString(),
  };
}

export async function saveBillingSettings(
  vendorId: string,
  input: Omit<BillingSettings, 'id' | 'vendorId' | 'updatedAt'>
): Promise<BillingSettings> {
  const firestore = requireDb();
  const now = new Date().toISOString();
  const payload: Omit<BillingSettings, 'id'> = {
    vendorId,
    cycleType: input.cycleType,
    cycleStartDay: input.cycleType === 'calendar_month' ? 1 : Math.min(28, Math.max(1, input.cycleStartDay)),
    billPrefix: input.billPrefix.trim().toUpperCase() || 'MM',
    dueDays: Math.max(0, input.dueDays),
    defaultNotes: input.defaultNotes.trim(),
    updatedAt: now,
  };
  await setDoc(doc(firestore, 'vendors', vendorId, 'billingSettings', 'default'), payload, {
    merge: true,
  });
  await logVendorAudit(
    vendorId,
    vendorId,
    'billing_settings_updated',
    'settings',
    'default',
    `Updated billing cycle (${payload.cycleType}, start day ${payload.cycleStartDay})`
  );
  return { id: 'default', ...payload };
}

export async function listMilkTypes(vendorId: string, activeOnly = false): Promise<MilkType[]> {
  const firestore = requireDb();
  const col = collection(firestore, 'vendors', vendorId, 'milkTypes');
  // Single-field orderBy avoids composite index errors; filter activeOnly in memory.
  const snap = await getDocs(query(col, orderBy('name', 'asc')));
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MilkType, 'id'>) }));
  return activeOnly ? all.filter((m) => m.isActive) : all;
}

export async function createMilkType(
  vendorId: string,
  input: { name: string; defaultRatePaise: number }
): Promise<MilkType> {
  const firestore = requireDb();
  const existing = await listMilkTypes(vendorId, false);
  const trimmedName = input.name.trim();
  if (existing.some((m) => m.name.toLowerCase() === trimmedName.toLowerCase())) {
    throw new Error(`Milk type "${trimmedName}" already exists.`);
  }

  const now = new Date().toISOString();
  const payload: Omit<MilkType, 'id'> = {
    vendorId,
    name: trimmedName,
    defaultRatePaise: Math.max(0, Math.round(input.defaultRatePaise)),
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  const docRef = await addDoc(collection(firestore, 'vendors', vendorId, 'milkTypes'), payload);
  await logVendorAudit(vendorId, vendorId, 'milk_type_created', 'milkType', docRef.id, `Added milk type ${payload.name}`);
  return { id: docRef.id, ...payload };
}

export async function updateMilkType(
  vendorId: string,
  milkTypeId: string,
  updates: Partial<Pick<MilkType, 'name' | 'defaultRatePaise' | 'isActive'>>
): Promise<void> {
  const firestore = requireDb();
  if (updates.name) {
    const existing = await listMilkTypes(vendorId, false);
    const trimmed = updates.name.trim();
    if (
      existing.some(
        (m) => m.id !== milkTypeId && m.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      throw new Error(`Milk type "${trimmed}" already exists.`);
    }
  }
  await updateDoc(doc(firestore, 'vendors', vendorId, 'milkTypes', milkTypeId), {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
  await logVendorAudit(vendorId, vendorId, 'milk_type_updated', 'milkType', milkTypeId, `Updated milk type`);
}

export async function listVendorAuditLogs(vendorId: string): Promise<AuditLog[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'vendors', vendorId, 'auditLogs'),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
}
