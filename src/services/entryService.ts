import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { listBills, syncActiveBillWithEntries } from '@/services/billingService';
import { getCustomerById } from '@/services/customerService';
import { logVendorAudit } from '@/services/vendorService';
import { buildMilkEntryId } from '@/utils/billingEngine';
import { calculateEntryAmountPaise } from '@/utils/money';
import type { MilkEntry, MilkShift } from '@/types';

function requireDb() {
  if (!db) {
    throw new Error('Firebase is not configured.');
  }
  return db;
}

export async function listAllEntries(vendorId: string): Promise<MilkEntry[]> {
  const firestore = requireDb();
  const snap = await getDocs(collection(firestore, 'vendors', vendorId, 'milkEntries'));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MilkEntry, 'id'>) }));
}

export async function listEntriesForDate(vendorId: string, date: string): Promise<MilkEntry[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'vendors', vendorId, 'milkEntries'),
    where('date', '==', date)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MilkEntry, 'id'>) }));
}

export async function listEntriesInRange(
  vendorId: string,
  startDate: string,
  endDate: string
): Promise<MilkEntry[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'vendors', vendorId, 'milkEntries'),
    where('date', '>=', startDate),
    where('date', '<=', endDate),
    orderBy('date', 'asc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MilkEntry, 'id'>) }));
}

export async function listCustomerEntries(
  vendorId: string,
  customerId: string
): Promise<MilkEntry[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'vendors', vendorId, 'milkEntries'),
    where('customerId', '==', customerId)
  );
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MilkEntry, 'id'>) }));
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

export async function listCustomerEntriesInRange(
  vendorId: string,
  customerId: string,
  startDate: string,
  endDate: string
): Promise<MilkEntry[]> {
  const all = await listCustomerEntries(vendorId, customerId);
  return all.filter((e) => e.date >= startDate && e.date <= endDate);
}

export interface BatchMilkEntryInput {
  customerId: string;
  customerName: string;
  milkTypeId: string;
  milkTypeName: string;
  date: string;
  shift?: MilkShift;
  quantityMl: number;
  ratePaisePerLitre: number;
  reason?: string;
  notes?: string;
  existingCreatedAt?: string;
}

export async function saveMilkEntriesBatch(
  vendorId: string,
  entries: BatchMilkEntryInput[]
): Promise<MilkEntry[]> {
  const firestore = requireDb();
  if (entries.length === 0) return [];

  const now = new Date().toISOString();
  const saved: MilkEntry[] = [];
  const CHUNK_SIZE = 400;

  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(firestore);

    for (const item of chunk) {
      const shift: MilkShift = item.shift || 'morning';
      const id = buildMilkEntryId(item.date, item.customerId, item.milkTypeId, shift);
      const quantityMl = Math.max(0, Math.round(item.quantityMl));
      const ratePaisePerLitre = Math.max(0, Math.round(item.ratePaisePerLitre));
      const amountPaise = calculateEntryAmountPaise(quantityMl, ratePaisePerLitre);

      const payload: Omit<MilkEntry, 'id'> = {
        vendorId,
        customerId: item.customerId,
        customerName: item.customerName,
        milkTypeId: item.milkTypeId,
        milkTypeName: item.milkTypeName,
        date: item.date,
        shift,
        quantityMl,
        ratePaisePerLitre,
        amountPaise,
        ...(item.reason?.trim() ? { reason: item.reason.trim() } : {}),
        ...(item.notes ? { notes: item.notes } : {}),
        createdAt: item.existingCreatedAt || now,
        updatedAt: now,
      };

      batch.set(doc(firestore, 'vendors', vendorId, 'milkEntries', id), payload, { merge: true });
      saved.push({ id, ...payload });
    }

    await batch.commit();
  }

  await logVendorAudit(
    vendorId,
    vendorId,
    'milk_entries_saved',
    'entry',
    entries[0].date,
    `Saved ${entries.length} milk entr${entries.length === 1 ? 'y' : 'ies'} starting ${entries[0].date}`
  );

  // Auto-sync any existing active bills whose period covers the updated customer+date(s)
  try {
    const customerIds = Array.from(new Set(entries.map((e) => e.customerId)));
    for (const cid of customerIds) {
      const custBills = (await listBills(vendorId, cid)).filter(
        (b) => b.status !== 'cancelled' && b.status !== 'revised'
      );
      if (custBills.length === 0) continue;

      const datesForCust = entries.filter((e) => e.customerId === cid).map((e) => e.date);
      const affectedBills = custBills.filter((b) =>
        datesForCust.some((d) => d >= b.periodStart && d <= b.periodEnd)
      );
      if (affectedBills.length === 0) continue;

      const customer = await getCustomerById(vendorId, cid);
      if (!customer) continue;
      const allCustEntries = await listCustomerEntries(vendorId, cid);

      for (const bill of affectedBills) {
        const periodEntries = allCustEntries.filter(
          (e) => e.date >= bill.periodStart && e.date <= bill.periodEnd
        );
        await syncActiveBillWithEntries(vendorId, bill, customer, periodEntries);
      }
    }
  } catch (err) {
    console.warn('Auto-sync of active bills after entry update skipped:', err);
  }

  return saved;
}
