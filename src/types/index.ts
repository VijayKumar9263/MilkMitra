export type VendorStatus = 'active' | 'suspended';

export interface VendorProfile {
  id: string;
  ownerUid: string;
  businessName: string;
  ownerName: string;
  mobileNumber: string;
  email: string;
  address: string;
  upiId: string;
  upiPayeeName: string;
  ownerPhotoDataUrl?: string;
  customQrDataUrl?: string;
  status: VendorStatus;
  suspendedReason?: string;
  suspendedAt?: string;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MilkType {
  id: string;
  vendorId: string;
  name: string;
  defaultRatePaise: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MilkShift = 'morning' | 'evening';
export type CustomerEntryMode = 'combined' | 'day_night';
export type CustomerTransactionType = 'sell' | 'purchase';

export interface CustomerMilkSubscription {
  milkTypeId: string;
  milkTypeName: string;
  defaultQuantityMl: number;
  eveningQuantityMl?: number;
  ratePaisePerLitre: number;
  hikeRatePaisePerLitre?: number;
  hikeEffectiveFrom?: string;
}

export interface Customer {
  id: string;
  vendorId: string;
  name: string;
  mobileNumber: string;
  whatsappNumber: string;
  address: string;
  entryMode?: CustomerEntryMode;
  transactionType?: CustomerTransactionType;
  advanceCreditPaise?: number;
  defaultMilkTypeId: string;
  defaultQuantityMl: number;
  ratePaisePerLitre: number;
  subscriptions: CustomerMilkSubscription[];
  joiningDate: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRateHistory {
  id: string;
  vendorId: string;
  customerId: string;
  milkTypeId: string;
  milkTypeName: string;
  ratePaisePerLitre: number;
  effectiveFrom: string;
  isHike?: boolean;
  createdAt: string;
}

export interface MilkEntry {
  id: string;
  vendorId: string;
  customerId: string;
  customerName: string;
  milkTypeId: string;
  milkTypeName: string;
  date: string;
  shift?: MilkShift;
  quantityMl: number;
  ratePaisePerLitre: number;
  amountPaise: number;
  reason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type BillingCycleType = 'calendar_month' | 'custom_day';

export interface BillingSettings {
  id: string;
  vendorId: string;
  cycleType: BillingCycleType;
  cycleStartDay: number;
  billPrefix: string;
  dueDays: number;
  defaultNotes: string;
  updatedAt: string;
}

export type BillStatus =
  | 'draft'
  | 'finalized'
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'revised'
  | 'cancelled';

export interface BillMilkSummaryLine {
  milkTypeId: string;
  milkTypeName: string;
  totalQuantityMl: number;
  ratePaisePerLitre: number;
  totalAmountPaise: number;
}

export interface BillDayItem {
  date: string;
  shift?: MilkShift;
  milkTypeId: string;
  milkTypeName: string;
  quantityMl: number;
  ratePaisePerLitre: number;
  amountPaise: number;
  reason?: string;
}

export interface Bill {
  id: string;
  vendorId: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerAddress?: string;
  billNumber: string;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  generatedDate: string;
  milkSummaries: BillMilkSummaryLine[];
  dailyItems: BillDayItem[];
  totalQuantityMl: number;
  subtotalPaise: number;
  previousBalancePaise: number;
  adjustmentsPaise: number;
  paidPaise: number;
  finalPayablePaise: number;
  remainingPaise: number;
  status: BillStatus;
  shareToken?: string;
  revision: number;
  revisionOfBillId?: string;
  revisedToBillId?: string;
  revisionReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicBillShare {
  id: string;
  vendorId: string;
  billId: string;
  bill: Bill;
  vendorSnapshot: {
    businessName: string;
    ownerName: string;
    mobileNumber: string;
    address: string;
    upiId: string;
    upiPayeeName: string;
    customQrDataUrl?: string;
  };
  updatedAt: string;
}

export type PaymentMethod = 'upi' | 'cash' | 'bank_transfer' | 'other';

export interface PaymentRecord {
  id: string;
  vendorId: string;
  customerId: string;
  customerName: string;
  billId?: string;
  billNumber?: string;
  amountPaise: number;
  advanceAddedPaise?: number;
  paymentDate: string;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  createdAt: string;
}

export type AuditEntityType =
  | 'vendor'
  | 'customer'
  | 'milkType'
  | 'rate'
  | 'entry'
  | 'bill'
  | 'payment'
  | 'settings';

export interface AuditLog {
  id: string;
  vendorId: string;
  actorUid: string;
  action: string;
  entityType: AuditEntityType;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface PlatformAdmin {
  uid: string;
  email: string;
  name: string;
  active: boolean;
  createdAt: string;
}

export interface PlatformAuditLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  action: string;
  targetVendorId?: string;
  summary: string;
  createdAt: string;
}

export interface PlatformSettings {
  id: string;
  supportEmail: string;
  supportPhone: string;
  announcementText: string;
  allowNewRegistrations: boolean;
  updatedAt: string;
  updatedBy: string;
}
