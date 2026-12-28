import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  type DocumentReference,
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
import { listBills, syncActiveBillWithEntries } from '@/services/billingService';
import { logVendorAudit } from '@/services/vendorService';
import { resolveEffectiveRatePaise } from '@/utils/billingEngine';
import { calculateEntryAmountPaise } from '@/utils/money';
import type {
  Bill,
  Customer,
  CustomerEntryMode,
  CustomerMilkSubscription,
  CustomerRateHistory,
  CustomerTransactionType,
  MilkEntry,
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
  transactionType?: CustomerTransactionType;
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
    transactionType: input.transactionType || 'sell',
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
      isHike: false,
      createdAt: now,
    };
    batch.set(rateRef, rateDoc);

    if (sub.hikeRatePaisePerLitre && sub.hikeEffectiveFrom) {
      const hikeRef = doc(collection(firestore, 'vendors', vendorId, 'customerRates'));
      const hikeDoc: Omit<CustomerRateHistory, 'id'> = {
        vendorId,
        customerId: customerRef.id,
        milkTypeId: sub.milkTypeId,
        milkTypeName: sub.milkTypeName,
        ratePaisePerLitre: sub.hikeRatePaisePerLitre,
        effectiveFrom: sub.hikeEffectiveFrom,
        isHike: true,
        createdAt: new Date(Date.now() + 1).toISOString(),
      };
      batch.set(hikeRef, hikeDoc);
    }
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
  input: SaveCustomerInput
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
    transactionType: input.transactionType ?? prev.transactionType ?? 'sell',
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

  const existingRates = await listCustomerRateHistory(vendorId, customerId);
  const mergedRates: CustomerRateHistory[] = existingRates.map((r) => ({ ...r }));

  const batch = writeBatch(firestore);
  batch.update(doc(firestore, 'vendors', vendorId, 'customers', customerId), updatedFields);

  for (const sub of input.subscriptions) {
    const subRates = mergedRates.filter((r) => r.milkTypeId === sub.milkTypeId);
    const hasScheduledHike = Boolean(sub.hikeRatePaisePerLitre && sub.hikeEffectiveFrom);

    // Base rate docs = any rate doc not marked as a scheduled hike (or if no hike exists, all prior base adjustments)
    const baseDocs = subRates.filter((r) =>
      hasScheduledHike
        ? !r.isHike &&
          !(r.effectiveFrom === sub.hikeEffectiveFrom && r.ratePaisePerLitre === sub.hikeRatePaisePerLitre)
        : !r.isHike
    );

    if (baseDocs.length > 0) {
      for (const baseDoc of baseDocs) {
        if (baseDoc.ratePaisePerLitre !== sub.ratePaisePerLitre) {
          baseDoc.ratePaisePerLitre = sub.ratePaisePerLitre;
          batch.update(doc(firestore, 'vendors', vendorId, 'customerRates', baseDoc.id), {
            ratePaisePerLitre: sub.ratePaisePerLitre,
            isHike: false,
          });
        }
      }
    } else {
      const rateRef = doc(collection(firestore, 'vendors', vendorId, 'customerRates'));
      const rateDoc: Omit<CustomerRateHistory, 'id'> = {
        vendorId,
        customerId,
        milkTypeId: sub.milkTypeId,
        milkTypeName: sub.milkTypeName,
        ratePaisePerLitre: sub.ratePaisePerLitre,
        effectiveFrom: input.joiningDate,
        isHike: false,
        createdAt: now,
      };
      batch.set(rateRef, rateDoc);
      mergedRates.push({ id: rateRef.id, ...rateDoc });
    }

    // Optional scheduled Rate Hike (applies strictly from hikeEffectiveFrom onward)
    if (sub.hikeRatePaisePerLitre && sub.hikeEffectiveFrom) {
      const alreadyRecorded = subRates.some(
        (r) =>
          r.effectiveFrom === sub.hikeEffectiveFrom &&
          r.ratePaisePerLitre === sub.hikeRatePaisePerLitre &&
          r.isHike
      );
      if (!alreadyRecorded) {
        const hikeRef = doc(collection(firestore, 'vendors', vendorId, 'customerRates'));
        const hikeDoc: Omit<CustomerRateHistory, 'id'> = {
          vendorId,
          customerId,
          milkTypeId: sub.milkTypeId,
          milkTypeName: sub.milkTypeName,
          ratePaisePerLitre: sub.hikeRatePaisePerLitre,
          effectiveFrom: sub.hikeEffectiveFrom,
          isHike: true,
          createdAt: new Date(Date.now() + 1).toISOString(),
        };
        batch.set(hikeRef, hikeDoc);
        mergedRates.push({ id: hikeRef.id, ...hikeDoc });
      }
    }
  }

  await batch.commit();

  const updatedCustomer: Customer = {
    id: customerId,
    vendorId,
    createdAt: prev.createdAt,
    ...updatedFields,
  };

  // Sync existing saved MilkEntries to match base rate (before hike) and hike rate (on/after hike date)
  const entriesSnap = await getDocs(
    query(
      collection(firestore, 'vendors', vendorId, 'milkEntries'),
      where('customerId', '==', customerId)
    )
  );
  const allCustomerEntries = entriesSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<MilkEntry, 'id'>),
  }));

  const entriesToUpdate: MilkEntry[] = [];
  const updatedMap = new Map<string, MilkEntry>();

  for (const entry of allCustomerEntries) {
    const matchingSub = input.subscriptions.find((s) => s.milkTypeId === entry.milkTypeId);
    if (!matchingSub) {
      updatedMap.set(entry.id, entry);
      continue;
    }

    const expectedRate = resolveEffectiveRatePaise(
      entry.date,
      updatedCustomer,
      entry.milkTypeId,
      mergedRates,
      matchingSub.ratePaisePerLitre
    );

    if (entry.ratePaisePerLitre !== expectedRate) {
      const nextAmountPaise = calculateEntryAmountPaise(entry.quantityMl, expectedRate);
      const nextEntry: MilkEntry = {
        ...entry,
        ratePaisePerLitre: expectedRate,
        amountPaise: nextAmountPaise,
        updatedAt: now,
      };
      entriesToUpdate.push(nextEntry);
      updatedMap.set(entry.id, nextEntry);
    } else {
      updatedMap.set(entry.id, entry);
    }
  }

  if (entriesToUpdate.length > 0) {
    for (let i = 0; i < entriesToUpdate.length; i += 400) {
      const chunk = entriesToUpdate.slice(i, i + 400);
      const entryBatch = writeBatch(firestore);
      for (const item of chunk) {
        entryBatch.update(doc(firestore, 'vendors', vendorId, 'milkEntries', item.id), {
          ratePaisePerLitre: item.ratePaisePerLitre,
          amountPaise: item.amountPaise,
          updatedAt: item.updatedAt,
        });
      }
      await entryBatch.commit();
    }

    // Sync active bills covering updated entry dates
    try {
      const custBills = (await listBills(vendorId, customerId)).filter(
        (b) => b.status !== 'cancelled' && b.status !== 'revised'
      );
      const updatedDates = entriesToUpdate.map((e) => e.date);
      const mergedEntries = Array.from(updatedMap.values());
      for (const bill of custBills) {
        if (updatedDates.some((d) => d >= bill.periodStart && d <= bill.periodEnd)) {
          const periodEntries = mergedEntries.filter(
            (e) => e.date >= bill.periodStart && e.date <= bill.periodEnd
          );
          await syncActiveBillWithEntries(vendorId, bill, updatedCustomer, periodEntries);
        }
      }
    } catch (err) {
      console.warn('Bill sync after rate update skipped:', err);
    }
  }

  await logVendorAudit(
    vendorId,
    vendorId,
    'customer_updated',
    'customer',
    customerId,
    `Updated customer ${updatedFields.name}`
  );

  return updatedCustomer;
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

export async function deleteCustomerWithOptions(
  vendorId: string,
  customerId: string,
  mode: 'customer_only' | 'all_data'
): Promise<{ entriesDeleted: number; billsDeleted: number; paymentsDeleted: number }> {
  const firestore = requireDb();
  const customerRef = doc(firestore, 'vendors', vendorId, 'customers', customerId);

  if (mode === 'customer_only') {
    await deleteDoc(customerRef);
    await logVendorAudit(
      vendorId,
      vendorId,
      'customer_deleted',
      'customer',
      customerId,
      'Deleted customer profile only (kept historical records)'
    );
    return { entriesDeleted: 0, billsDeleted: 0, paymentsDeleted: 0 };
  }

  const [entriesSnap, billsSnap, paymentsSnap, ratesSnap] = await Promise.all([
    getDocs(
      query(
        collection(firestore, 'vendors', vendorId, 'milkEntries'),
        where('customerId', '==', customerId)
      )
    ),
    getDocs(
      query(
        collection(firestore, 'vendors', vendorId, 'bills'),
        where('customerId', '==', customerId)
      )
    ),
    getDocs(
      query(
        collection(firestore, 'vendors', vendorId, 'payments'),
        where('customerId', '==', customerId)
      )
    ),
    getDocs(
      query(
        collection(firestore, 'vendors', vendorId, 'customerRates'),
        where('customerId', '==', customerId)
      )
    ),
  ]);

  const refsToDelete: DocumentReference[] = [];
  for (const d of entriesSnap.docs) refsToDelete.push(d.ref);
  for (const d of billsSnap.docs) {
    refsToDelete.push(d.ref);
    const billData = d.data() as Partial<Bill>;
    if (billData.shareToken) {
      refsToDelete.push(doc(firestore, 'publicBills', billData.shareToken));
    }
  }
  for (const d of paymentsSnap.docs) refsToDelete.push(d.ref);
  for (const d of ratesSnap.docs) refsToDelete.push(d.ref);
  refsToDelete.push(customerRef);

  for (let i = 0; i < refsToDelete.length; i += 400) {
    const chunk = refsToDelete.slice(i, i + 400);
    const batch = writeBatch(firestore);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await batch.commit();
  }

  await logVendorAudit(
    vendorId,
    vendorId,
    'customer_deleted_all_data',
    'customer',
    customerId,
    `Deleted customer and cleared ${entriesSnap.size} entries, ${billsSnap.size} bills, ${paymentsSnap.size} payments`
  );

  return {
    entriesDeleted: entriesSnap.size,
    billsDeleted: billsSnap.size,
    paymentsDeleted: paymentsSnap.size,
  };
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
