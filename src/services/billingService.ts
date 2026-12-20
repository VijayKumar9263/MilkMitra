import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { logVendorAudit } from '@/services/vendorService';
import {
  applyPaymentToBill,
  buildBillId,
  computeBillDraft,
  hasActiveBillForPeriod,
} from '@/utils/billingEngine';
import { getTodayISO } from '@/utils/dates';
import type {
  Bill,
  BillStatus,
  Customer,
  MilkEntry,
  PaymentMethod,
  PaymentRecord,
  PublicBillShare,
  VendorProfile,
} from '@/types';

function requireDb() {
  if (!db) {
    throw new Error('Firebase is not configured.');
  }
  return db;
}

export async function listBills(vendorId: string, customerId?: string): Promise<Bill[]> {
  const firestore = requireDb();
  const col = collection(firestore, 'vendors', vendorId, 'bills');
  const q = customerId
    ? query(col, where('customerId', '==', customerId))
    : query(col, orderBy('generatedDate', 'desc'));
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Bill, 'id'>) }));
  return items.sort((a, b) => b.periodStart.localeCompare(a.periodStart));
}

export async function listPayments(vendorId: string, customerId?: string): Promise<PaymentRecord[]> {
  const firestore = requireDb();
  const col = collection(firestore, 'vendors', vendorId, 'payments');
  const q = customerId
    ? query(col, where('customerId', '==', customerId))
    : query(col, orderBy('paymentDate', 'desc'));
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }));
  return items.sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
}

/**
 * Generates a meaningful, human-readable bill number:
 * Pattern: <PREFIX>-<YYYYMM>-<CUST3>-<ID2>  e.g. MM-202612-RAH-4A
 */
export function generateBillNumber(
  prefix: string,
  periodStart: string,
  customerId: string,
  revision = 1,
  customerName = ''
): string {
  const ym = periodStart.slice(0, 7).replace('-', '');
  const cleanName = customerName.replace(/[^a-zA-Z]/g, '').toUpperCase();
  const namePart = (cleanName || 'CUS').slice(0, 3).padEnd(3, 'X');
  const idPart = customerId.replace(/[^a-zA-Z0-9]/g, '').slice(-2).toUpperCase().padStart(2, '0');
  const suffix = revision > 1 ? `-R${revision}` : '';
  return `${prefix || 'MM'}-${ym}-${namePart}-${idPart}${suffix}`;
}

export function computeCustomerPreviousOutstanding(
  bills: Bill[],
  customerId: string,
  currentPeriodStart: string
): number {
  return bills
    .filter(
      (b) =>
        b.customerId === customerId &&
        b.periodEnd < currentPeriodStart &&
        (b.status === 'unpaid' || b.status === 'partially_paid' || b.status === 'finalized')
    )
    .reduce((sum, b) => sum + Math.max(0, b.remainingPaise), 0);
}

export async function generateBillsForCustomers(params: {
  vendorId: string;
  customers: Customer[];
  entries: MilkEntry[];
  existingBills: Bill[];
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  billPrefix: string;
  asDraft?: boolean;
  notes?: string;
}): Promise<{ created: Bill[]; skippedCustomerNames: string[] }> {
  const firestore = requireDb();
  const now = new Date().toISOString();
  const today = getTodayISO();

  const created: Bill[] = [];
  const skippedCustomerNames: string[] = [];

  const batch = writeBatch(firestore);
  let writeCount = 0;

  for (const customer of params.customers) {
    const existing = hasActiveBillForPeriod(params.existingBills, customer.id, params.periodKey);
    if (existing) {
      skippedCustomerNames.push(customer.name);
      continue;
    }

    const previousUnpaid = computeCustomerPreviousOutstanding(
      params.existingBills,
      customer.id,
      params.periodStart
    );
    const availableCredit = Math.max(0, customer.advanceCreditPaise || 0);
    const previousBalancePaise = previousUnpaid - availableCredit;

    const billNumber = generateBillNumber(
      params.billPrefix,
      params.periodStart,
      customer.id,
      1,
      customer.name
    );
    const status: BillStatus = params.asDraft ? 'draft' : 'finalized';

    const draft = computeBillDraft({
      vendorId: params.vendorId,
      customer,
      entries: params.entries,
      periodKey: params.periodKey,
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      generatedDate: today,
      billNumber,
      previousBalancePaise,
      status,
      revision: 1,
      notes: params.notes,
    });

    if (draft.totalQuantityMl === 0 && draft.previousBalancePaise === 0) {
      skippedCustomerNames.push(`${customer.name} (no entries)`);
      continue;
    }

    let remainingCredit = 0;
    if (draft.finalPayablePaise < 0) {
      remainingCredit = Math.abs(draft.finalPayablePaise);
      draft.finalPayablePaise = 0;
      draft.remainingPaise = 0;
      draft.status = 'paid';
    }

    const billId = buildBillId(params.periodKey, customer.id, 1);
    const fullDoc: Omit<Bill, 'id'> = {
      ...draft,
      createdAt: now,
      updatedAt: now,
    };

    batch.set(doc(firestore, 'vendors', params.vendorId, 'bills', billId), fullDoc);

    if (availableCredit > 0) {
      batch.update(doc(firestore, 'vendors', params.vendorId, 'customers', customer.id), {
        advanceCreditPaise: remainingCredit,
        updatedAt: now,
      });
    }

    created.push({ id: billId, ...fullDoc });
    writeCount++;
  }

  if (writeCount > 0) {
    await batch.commit();
    await logVendorAudit(
      params.vendorId,
      params.vendorId,
      'bills_generated',
      'bill',
      params.periodKey,
      `Generated ${created.length} bill(s) for ${params.periodStart} to ${params.periodEnd}`
    );
  }

  return { created, skippedCustomerNames };
}

/**
 * Automatically updates an existing active bill when milk entries are added/modified
 * for that customer & period, keeping paidPaise and previousBalancePaise intact.
 */
export async function syncActiveBillWithEntries(
  vendorId: string,
  bill: Bill,
  customer: Customer,
  periodEntries: MilkEntry[]
): Promise<Bill> {
  const firestore = requireDb();
  const draft = computeBillDraft({
    vendorId,
    customer,
    entries: periodEntries,
    periodKey: bill.periodKey,
    periodStart: bill.periodStart,
    periodEnd: bill.periodEnd,
    generatedDate: bill.generatedDate,
    billNumber: bill.billNumber,
    previousBalancePaise: bill.previousBalancePaise,
    adjustmentsPaise: bill.adjustmentsPaise,
    paidPaise: bill.paidPaise,
    status: bill.status === 'draft' ? 'draft' : 'finalized',
    revision: bill.revision,
    notes: bill.notes,
  });

  if (draft.finalPayablePaise < 0) {
    draft.finalPayablePaise = 0;
    draft.remainingPaise = 0;
    draft.status = 'paid';
  }

  const now = new Date().toISOString();
  await updateDoc(doc(firestore, 'vendors', vendorId, 'bills', bill.id), {
    milkSummaries: draft.milkSummaries,
    dailyItems: draft.dailyItems,
    totalQuantityMl: draft.totalQuantityMl,
    subtotalPaise: draft.subtotalPaise,
    finalPayablePaise: draft.finalPayablePaise,
    remainingPaise: draft.remainingPaise,
    status: draft.status,
    updatedAt: now,
  });

  return {
    ...bill,
    ...draft,
    updatedAt: now,
  };
}

export async function finalizeDraftBill(vendorId: string, bill: Bill): Promise<void> {
  if (bill.status !== 'draft') {
    throw new Error('Only draft bills can be finalized.');
  }
  const firestore = requireDb();
  const nextStatus: BillStatus =
    bill.remainingPaise === 0 ? 'paid' : bill.paidPaise > 0 ? 'partially_paid' : 'unpaid';

  await runTransaction(firestore, async (tx) => {
    const ref = doc(firestore, 'vendors', vendorId, 'bills', bill.id);
    tx.update(ref, {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
  });

  await logVendorAudit(
    vendorId,
    vendorId,
    'bill_finalized',
    'bill',
    bill.id,
    `Finalized bill ${bill.billNumber}`
  );
}

export async function reviseBill(params: {
  vendorId: string;
  originalBill: Bill;
  customer: Customer;
  entries: MilkEntry[];
  billPrefix: string;
  adjustmentsPaise: number;
  reason: string;
}): Promise<Bill> {
  const firestore = requireDb();
  if (params.originalBill.status === 'cancelled' || params.originalBill.status === 'revised') {
    throw new Error('Cannot revise an already cancelled or revised bill.');
  }
  if (!params.reason.trim()) {
    throw new Error('A revision reason is required for the audit trail.');
  }

  const nextRevision = (params.originalBill.revision || 1) + 1;
  const newBillId = buildBillId(params.originalBill.periodKey, params.customer.id, nextRevision);
  const newBillNumber = generateBillNumber(
    params.billPrefix,
    params.originalBill.periodStart,
    params.customer.id,
    nextRevision,
    params.customer.name
  );
  const now = new Date().toISOString();

  const draft = computeBillDraft({
    vendorId: params.vendorId,
    customer: params.customer,
    entries: params.entries,
    periodKey: params.originalBill.periodKey,
    periodStart: params.originalBill.periodStart,
    periodEnd: params.originalBill.periodEnd,
    generatedDate: getTodayISO(),
    billNumber: newBillNumber,
    previousBalancePaise: params.originalBill.previousBalancePaise,
    adjustmentsPaise: params.adjustmentsPaise,
    paidPaise: params.originalBill.paidPaise,
    status: 'finalized',
    revision: nextRevision,
    revisionOfBillId: params.originalBill.id,
    revisionReason: params.reason.trim(),
    notes: params.originalBill.notes,
  });

  const newDoc: Omit<Bill, 'id'> = {
    ...draft,
    createdAt: now,
    updatedAt: now,
  };

  await runTransaction(firestore, async (tx) => {
    const oldRef = doc(firestore, 'vendors', params.vendorId, 'bills', params.originalBill.id);
    const newRef = doc(firestore, 'vendors', params.vendorId, 'bills', newBillId);

    tx.update(oldRef, {
      status: 'revised',
      revisedToBillId: newBillId,
      updatedAt: now,
    });
    tx.set(newRef, newDoc);
  });

  await logVendorAudit(
    params.vendorId,
    params.vendorId,
    'bill_revised',
    'bill',
    newBillId,
    `Revised bill ${params.originalBill.billNumber} -> ${newBillNumber}: ${params.reason.trim()}`
  );

  return { id: newBillId, ...newDoc };
}

export async function cancelBill(vendorId: string, bill: Bill, reason: string): Promise<void> {
  const firestore = requireDb();
  if (bill.paidPaise > 0) {
    throw new Error('Cannot cancel a bill that already has recorded payments.');
  }
  await runTransaction(firestore, async (tx) => {
    const ref = doc(firestore, 'vendors', vendorId, 'bills', bill.id);
    tx.update(ref, {
      status: 'cancelled',
      revisionReason: reason.trim() || 'Cancelled by vendor',
      updatedAt: new Date().toISOString(),
    });
  });

  await logVendorAudit(
    vendorId,
    vendorId,
    'bill_cancelled',
    'bill',
    bill.id,
    `Cancelled bill ${bill.billNumber}: ${reason.trim() || 'Cancelled by vendor'}`
  );
}

export async function recordPayment(params: {
  vendorId: string;
  customerId: string;
  customerName: string;
  billId?: string;
  billNumber?: string;
  amountPaise: number;
  paymentDate: string;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  excessHandling?: 'carry_forward' | 'returned';
}): Promise<PaymentRecord> {
  const firestore = requireDb();
  const amountPaise = Math.round(params.amountPaise);
  if (amountPaise <= 0) {
    throw new Error('Payment amount must be greater than ₹0.');
  }

  const now = new Date().toISOString();
  const paymentRef = doc(collection(firestore, 'vendors', params.vendorId, 'payments'));

  let recordedAmountPaise = amountPaise;
  let advanceAddedPaise = 0;

  await runTransaction(firestore, async (tx) => {
    const custRef = doc(firestore, 'vendors', params.vendorId, 'customers', params.customerId);
    const custSnap = await tx.get(custRef);

    if (params.billId) {
      const billRef = doc(firestore, 'vendors', params.vendorId, 'bills', params.billId);
      const billSnap = await tx.get(billRef);
      if (!billSnap.exists()) {
        throw new Error('Selected bill does not exist.');
      }
      const billData = billSnap.data() as Omit<Bill, 'id'>;
      if (billData.status === 'cancelled' || billData.status === 'revised') {
        throw new Error('Cannot apply payment to a cancelled or revised bill.');
      }

      const billDue = Math.max(0, billData.remainingPaise);
      if (amountPaise > billDue) {
        const excess = amountPaise - billDue;
        if (params.excessHandling === 'carry_forward') {
          advanceAddedPaise = excess;
          recordedAmountPaise = amountPaise;
          const updated = applyPaymentToBill(billData, billDue);
          tx.update(billRef, {
            paidPaise: updated.paidPaise,
            remainingPaise: 0,
            status: 'paid',
            updatedAt: now,
          });
          if (custSnap.exists()) {
            const currentAdv = (custSnap.data().advanceCreditPaise as number) || 0;
            tx.update(custRef, {
              advanceCreditPaise: currentAdv + excess,
              updatedAt: now,
            });
          }
        } else {
          // Excess change was returned to customer; apply exact billDue
          recordedAmountPaise = billDue > 0 ? billDue : amountPaise;
          const updated = applyPaymentToBill(billData, recordedAmountPaise);
          tx.update(billRef, {
            paidPaise: updated.paidPaise,
            remainingPaise: updated.remainingPaise,
            status: updated.status,
            updatedAt: now,
          });
        }
      } else {
        const updated = applyPaymentToBill(billData, amountPaise);
        tx.update(billRef, {
          paidPaise: updated.paidPaise,
          remainingPaise: updated.remainingPaise,
          status: updated.status,
          updatedAt: now,
        });
      }
    }

    const paymentDoc: Omit<PaymentRecord, 'id'> = {
      vendorId: params.vendorId,
      customerId: params.customerId,
      customerName: params.customerName,
      ...(params.billId ? { billId: params.billId } : {}),
      ...(params.billNumber ? { billNumber: params.billNumber } : {}),
      amountPaise: recordedAmountPaise,
      ...(advanceAddedPaise > 0 ? { advanceAddedPaise } : {}),
      paymentDate: params.paymentDate,
      method: params.method,
      ...(params.reference?.trim() ? { reference: params.reference.trim() } : {}),
      ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
      createdAt: now,
    };

    tx.set(paymentRef, paymentDoc);
  });

  await logVendorAudit(
    params.vendorId,
    params.vendorId,
    'payment_recorded',
    'payment',
    paymentRef.id,
    `Recorded ${params.method.toUpperCase()} payment of ₹${(recordedAmountPaise / 100).toFixed(2)} from ${params.customerName}${
      advanceAddedPaise > 0 ? ` (includes ₹${(advanceAddedPaise / 100).toFixed(2)} advance credit)` : ''
    }`
  );

  return {
    id: paymentRef.id,
    vendorId: params.vendorId,
    customerId: params.customerId,
    customerName: params.customerName,
    ...(params.billId ? { billId: params.billId } : {}),
    ...(params.billNumber ? { billNumber: params.billNumber } : {}),
    amountPaise: recordedAmountPaise,
    ...(advanceAddedPaise > 0 ? { advanceAddedPaise } : {}),
    paymentDate: params.paymentDate,
    method: params.method,
    ...(params.reference?.trim() ? { reference: params.reference.trim() } : {}),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    createdAt: now,
  };
}

function generateShareToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 16; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

/**
 * Publishes a safe single-bill snapshot to `publicBills/{token}` so SMS recipients
 * can tap the link to view & download their PDF without logging in.
 */
export async function publishPublicBillShare(
  vendor: VendorProfile,
  bill: Bill
): Promise<string> {
  const firestore = requireDb();
  const token = bill.shareToken || generateShareToken();
  const now = new Date().toISOString();

  const payload: Omit<PublicBillShare, 'id'> = {
    vendorId: vendor.id,
    billId: bill.id,
    bill: { ...bill, shareToken: token },
    vendorSnapshot: {
      businessName: vendor.businessName,
      ownerName: vendor.ownerName,
      mobileNumber: vendor.mobileNumber,
      address: vendor.address,
      upiId: vendor.upiId,
      upiPayeeName: vendor.upiPayeeName,
      ...(vendor.customQrDataUrl ? { customQrDataUrl: vendor.customQrDataUrl } : {}),
    },
    updatedAt: now,
  };

  await setDoc(doc(firestore, 'publicBills', token), payload, { merge: true });

  if (!bill.shareToken) {
    await updateDoc(doc(firestore, 'vendors', vendor.id, 'bills', bill.id), {
      shareToken: token,
      updatedAt: now,
    });
  }

  return token;
}

export async function getPublicBillShare(shareToken: string): Promise<PublicBillShare | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'publicBills', shareToken));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<PublicBillShare, 'id'>) };
}
