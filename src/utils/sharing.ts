import { format, isValid, parseISO } from 'date-fns';
import { formatDisplayDate } from '@/utils/dates';
import { formatINR, formatLitres } from '@/utils/money';
import type { Bill, VendorProfile } from '@/types';

export function normalizeIndianPhoneForWhatsApp(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

export function isValidIndianMobile(rawPhone: string): boolean {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 10) {
    return /^[6-9]\d{9}$/.test(digits);
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return /^[6-9]\d{9}$/.test(digits.slice(2));
  }
  return false;
}

function formatMonthTitle(periodStart: string): string {
  const d = parseISO(periodStart);
  return isValid(d) ? format(d, 'MMMM yyyy') : periodStart;
}

/**
 * Short, well-formatted WhatsApp / Share bill message showing Total Milk, Rates, and Total Bill.
 */
export function buildBillShareMessage(
  bill: Bill,
  vendor: Pick<VendorProfile, 'businessName' | 'upiId'>,
  billViewUrl?: string
): string {
  const monthTitle = formatMonthTitle(bill.periodStart);
  const rateLine =
    bill.milkSummaries.length > 0
      ? bill.milkSummaries
          .map(
            (s) =>
              `${s.milkTypeName}: ${formatLitres(s.totalQuantityMl)} @ ${formatINR(s.ratePaisePerLitre)}/L`
          )
          .join(', ')
      : formatLitres(bill.totalQuantityMl);

  const lines = [
    `*${vendor.businessName || 'Milk Mitra'}* — ${monthTitle}`,
    `Customer: ${bill.customerName}`,
    `Total Milk: ${formatLitres(bill.totalQuantityMl)} (${rateLine})`,
    `Total Bill: *${formatINR(bill.finalPayablePaise)}*`,
  ];

  if (bill.paidPaise > 0) {
    lines.push(`Paid: ${formatINR(bill.paidPaise)} • Due: *${formatINR(bill.remainingPaise)}*`);
  }

  if (vendor.upiId) {
    lines.push(`UPI ID: ${vendor.upiId}`);
  }

  if (billViewUrl) {
    lines.push('');
    lines.push(`*Download / Open Bill PDF:*`);
    lines.push(billViewUrl);
  }

  return lines.join('\n');
}

export function buildWhatsAppBillUrl(
  bill: Bill,
  vendor: Pick<VendorProfile, 'businessName' | 'upiId'>,
  customerWhatsAppOrMobile: string,
  billViewUrl?: string
): string {
  const phone = normalizeIndianPhoneForWhatsApp(customerWhatsAppOrMobile);
  const text = buildBillShareMessage(bill, vendor, billViewUrl);
  const encoded = encodeURIComponent(text);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildSmsBillUrl(
  bill: Bill,
  vendor: Pick<VendorProfile, 'businessName' | 'upiId'>,
  customerMobile: string,
  billViewUrl?: string
): string {
  const digits = customerMobile.replace(/\D/g, '');
  const phone = digits.length === 10 ? `+91${digits}` : customerMobile.trim();
  const shortSummary =
    `${vendor.businessName || 'Milk Mitra'} Bill ${bill.billNumber} (${formatDisplayDate(bill.periodStart)}-${formatDisplayDate(bill.periodEnd)}): ` +
    `${formatLitres(bill.totalQuantityMl)}, Total ${formatINR(bill.finalPayablePaise)}, ` +
    `Due ${formatINR(bill.remainingPaise)}.` +
    (vendor.upiId ? ` UPI: ${vendor.upiId}` : '') +
    (billViewUrl ? ` View/Download PDF: ${billViewUrl}` : '');

  return `sms:${phone}?body=${encodeURIComponent(shortSummary)}`;
}
