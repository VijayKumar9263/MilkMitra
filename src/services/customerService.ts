import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { logVendorAudit } from '@/services/vendorService';
import type {
  Customer,
  CustomerEntryMode,
  CustomerMilkSubscription,
  CustomerRateHistory,
} from '@/types';

function requireDb() {
  if (!db) {
    throw new Error('Firebase is not configured.');
  }
  return db;
}

export async function listCustomers(vendorId: string, activeOnly = false): Promise<Customer[]> {
  const firestore = requireDb();
  const col = collection(firestore, 'vendors', vendorId, 'customers');
  // Single-field orderBy uses Firestore's automatic index (no composite index needed).
  const snap = await getDocs(query(col, orderBy('name', 'asc')));
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) }));
  return activeOnly ? all.filter((c) => c.isActive) : all;
}

export async function getCustomerById(vendorId: string, customerId: string): Promise<Customer | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'vendors', vendorId, 'customers', customerId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<Customer, 'id'>) };
}

export interface SaveCustomerInput {
  name: string;
  mobileNumber: string;
  whatsappNumber?: string;
  address?: string;
  entryMode?: CustomerEntryMode;
  subscriptions: CustomerMilkSubscription[];
  joiningDate: string;
  notes?: string;
  isActive?: boolean;
}

export async function createCustomer(vendorId: string, input: SaveCustomerInput): Promise<Customer> {
  const firestore = requireDb();

  const existing = await listCustomers(vendorId, false);
  const normalizedMobile = input.mobileNumber.replace(/\D/g, '').slice(-10);
  const duplicateMobile = existing.find(
    (c) => c.mobileNumber.replace(/\D/g, '').slice(-10) === normalizedMobile && normalizedMobile.length >= 10
  );
  if (duplicateMobile) {
    throw new Error(`Customer "${duplicateMobile.name}" already uses mobile number ${input.mobileNumber}.`);
  }

  if (input.subscriptions.length === 0) {
    throw new Error('Select at least one milk type subscription for the customer.');
  }

  const primarySub = input.subscriptions[0];
  const now = new Date().toISOString();

  const hasEveningDefault = input.subscriptions.some((s) => (s.eveningQuantityMl || 0) > 0);
  const entryMode: CustomerEntryMode =
    input.entryMode || (hasEveningDefault ? 'day_night' : 'combined');

  const payload: Omit<Customer, 'id'> = {
    vendorId,
    name: input.name.trim(),
    mobileNumber: normalizedMobile || input.mobileNumber.trim(),
    whatsappNumber: (input.whatsappNumber || normalizedMobile || input.mobileNumber).replace(/\D/g, '').slice(-10),
    address: (input.address || '').trim(),
    entryMode,
    advanceCreditPaise: 0,
    defaultMilkTypeId: primarySub.milkTypeId,
    defaultQuantityMl: primarySub.defaultQuantityMl,
    ratePaisePerLitre: primarySub.ratePaisePerLitre,
    subscriptions: input.subscriptions,
    joiningDate: input.joiningDate,
    notes: (input.notes || '').trim(),
    isActive: input.isActive ?? true,
    createdAt: now,
    updatedAt: now,
  };

  const customerRef = await addDoc(collection(firestore, 'vendors', vendorId, 'customers'), payload);

  const batch = writeBatch(firestore);
  for (const sub of input.subscriptions) {
    const rateRef = doc(collection(firestore, 'vendors', vendorId, 'customerRates'));
    const rateDoc: Omit<CustomerRateHistory, 'id'> = {
      vendorId,
      customerId: customerRef.id,
      milkTypeId: sub.milkTypeId,
      milkTypeName: sub.milkTypeName,
      ratePaisePerLitre: sub.ratePaisePerLitre,
      effectiveFrom: input.joiningDate,
      createdAt: now,
    };
    batch.set(rateRef, rateDoc);
  }
  await batch.commit();

  await logVendorAudit(
    vendorId,
    vendorId,
    'customer_created',
    'customer',
    customerRef.id,
    `Added customer ${payload.name}`
  );

  return { id: customerRef.id, ...payload };
}

export async function updateCustomer(
  vendorId: string,
  customerId: string,
  input: SaveCustomerInput,
  rateEffectiveDate: string
): Promise<Customer> {
  const firestore = requireDb();
  const prev = await getCustomerById(vendorId, customerId);
  if (!prev) {
    throw new Error('Customer not found.');
  }
  if (input.subscriptions.length === 0) {
    throw new Error('At least one milk type subscription is required.');
  }

  const existing = await listCustomers(vendorId, false);
  const normalizedMobile = input.mobileNumber.replace(/\D/g, '').slice(-10);
  const duplicateMobile = existing.find(
    (c) =>
      c.id !== customerId &&
      c.mobileNumber.replace(/\D/g, '').slice(-10) === normalizedMobile &&
      normalizedMobile.length >= 10
  );
  if (duplicateMobile) {
    throw new Error(`Another customer "${duplicateMobile.name}" already uses mobile number ${input.mobileNumber}.`);
  }

  const primarySub = input.subscriptions[0];
  const now = new Date().toISOString();

  const hasEveningDefault = input.subscriptions.some((s) => (s.eveningQuantityMl || 0) > 0);
  const entryMode: CustomerEntryMode =
    input.entryMode || (hasEveningDefault ? 'day_night' : prev.entryMode || 'combined');

  const updatedFields: Omit<Customer, 'id' | 'vendorId' | 'createdAt'> = {
    name: input.name.trim(),
    mobileNumber: normalizedMobile || input.mobileNumber.trim(),
    whatsappNumber: (input.whatsappNumber || normalizedMobile || input.mobileNumber).replace(/\D/g, '').slice(-10),
    address: (input.address || '').trim(),
    entryMode,
    advanceCreditPaise: prev.advanceCreditPaise ?? 0,
    defaultMilkTypeId: primarySub.milkTypeId,
    defaultQuantityMl: primarySub.defaultQuantityMl,
    ratePaisePerLitre: primarySub.ratePaisePerLitre,
    subscriptions: input.subscriptions,
    joiningDate: input.joiningDate,
    notes: (input.notes || '').trim(),
    isActive: input.isActive ?? prev.isActive,
    updatedAt: now,
  };

  const batch = writeBatch(firestore);
  batch.update(doc(firestore, 'vendors', vendorId, 'customers', customerId), updatedFields);

  for (const sub of input.subscriptions) {
    const oldSub = prev.subscriptions?.find((s) => s.milkTypeId === sub.milkTypeId);
    if (!oldSub || oldSub.ratePaisePerLitre !== sub.ratePaisePerLitre) {
      const rateRef = doc(collection(firestore, 'vendors', vendorId, 'customerRates'));
      const rateDoc: Omit<CustomerRateHistory, 'id'> = {
        vendorId,
        customerId,
        milkTypeId: sub.milkTypeId,
        milkTypeName: sub.milkTypeName,
        ratePaisePerLitre: sub.ratePaisePerLitre,
        effectiveFrom: rateEffectiveDate,
        createdAt: now,
      };
      batch.set(rateRef, rateDoc);
    }
  }

  await batch.commit();

  await logVendorAudit(
    vendorId,
    vendorId,
    'customer_updated',
    'customer',
    customerId,
    `Updated customer ${updatedFields.name}`
  );

  return { id: customerId, vendorId, createdAt: prev.createdAt, ...updatedFields };
}

export async function toggleCustomerActive(
  vendorId: string,
  customerId: string,
  isActive: boolean
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'vendors', vendorId, 'customers', customerId), {
    isActive,
    updatedAt: new Date().toISOString(),
  });
  await logVendorAudit(
    vendorId,
    vendorId,
    isActive ? 'customer_activated' : 'customer_deactivated',
    'customer',
    customerId,
    `${isActive ? 'Activated' : 'Deactivated'} customer`
  );
}

export async function deleteCustomerIfNoHistory(
  vendorId: string,
  customerId: string
): Promise<'deleted' | 'deactivated'> {
  const firestore = requireDb();

  const [entriesSnap, billsSnap, paymentsSnap] = await Promise.all([
    getDocs(
      query(
        collection(firestore, 'vendors', vendorId, 'milkEntries'),
        where('customerId', '==', customerId),
        limit(1)
      )
    ),
    getDocs(
      query(
        collection(firestore, 'vendors', vendorId, 'bills'),
        where('customerId', '==', customerId),
        limit(1)
      )
    ),
    getDocs(
      query(
        collection(firestore, 'vendors', vendorId, 'payments'),
        where('customerId', '==', customerId),
        limit(1)
      )
    ),
  ]);

  if (!entriesSnap.empty || !billsSnap.empty || !paymentsSnap.empty) {
    await toggleCustomerActive(vendorId, customerId, false);
    return 'deactivated';
  }

  await deleteDoc(doc(firestore, 'vendors', vendorId, 'customers', customerId));
  await logVendorAudit(
    vendorId,
    vendorId,
    'customer_deleted',
    'customer',
    customerId,
    'Deleted customer with no transaction history'
  );
  return 'deleted';
}

export async function listCustomerRateHistory(
  vendorId: string,
  customerId?: string
): Promise<CustomerRateHistory[]> {
  const firestore = requireDb();
  const col = collection(firestore, 'vendors', vendorId, 'customerRates');
  // Avoid composite index requirement by querying single-field and sorting in JS
  const q = customerId
    ? query(col, where('customerId', '==', customerId))
    : query(col, orderBy('effectiveFrom', 'desc'));
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<CustomerRateHistory, 'id'>),
  }));
  return items.sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
}
