import { describe, expect, it } from 'vitest';
import { buildSmsBillUrl, buildWhatsAppBillUrl, isValidIndianMobile } from '@/utils/sharing';
import { buildBillPdfFileName } from '@/utils/pdfGenerator';
import { buildUpiPaymentUri, generateUpiQrDataUrl, isValidUpiId } from '@/utils/upi';
import type { Bill } from '@/types';

const mockBill: Bill = {
  id: '2026-12-01_2026-12-31__cust_1',
  vendorId: 'v1',
  customerId: 'cust_1',
  customerName: 'Rahul',
  customerMobile: '9876543210',
  billNumber: 'MM-202612-CUST',
  periodKey: '2026-12-01_2026-12-31',
  periodStart: '2026-12-01',
  periodEnd: '2026-12-31',
  generatedDate: '2026-12-31',
  milkSummaries: [],
  dailyItems: [],
  totalQuantityMl: 45000,
  subtotalPaise: 270000,
  previousBalancePaise: 0,
  adjustmentsPaise: 0,
  paidPaise: 50000,
  finalPayablePaise: 270000,
  remainingPaise: 220000,
  status: 'partially_paid',
  revision: 1,
  createdAt: '',
  updatedAt: '',
};

describe('UPI QR & Manual WhatsApp / SMS Sharing', () => {
  it('validates UPI IDs and Indian mobile numbers', () => {
    expect(isValidUpiId('rameshdairy@okaxis')).toBe(true);
    expect(isValidUpiId('invalid-upi')).toBe(false);
    expect(isValidIndianMobile('9876543210')).toBe(true);
    expect(isValidIndianMobile('12345')).toBe(false);
  });

  it('builds a valid UPI payment URI and QR data URL', async () => {
    const uri = buildUpiPaymentUri({
      upiId: 'vendor@upi',
      payeeName: 'Shree Krishna Dairy',
      amountPaise: 220000,
      transactionRef: 'MM-202612-CUST',
      transactionNote: 'Milk Bill',
    });

    expect(uri).toContain('upi://pay?');
    expect(uri).toContain('pa=vendor%40upi');
    expect(uri).toContain('am=2200.00');
    expect(uri).toContain('cu=INR');

    const { dataUrl } = await generateUpiQrDataUrl({
      upiId: 'vendor@upi',
      payeeName: 'Shree Krishna Dairy',
      amountPaise: 220000,
    });
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('encodes WhatsApp wa.me and SMS composer links properly with PDF URL', () => {
    const waUrl = buildWhatsAppBillUrl(
      mockBill,
      { businessName: 'Krishna Dairy', upiId: 'vendor@upi' },
      '9876543210',
      'https://milkmitra.web.app/bill/abc123'
    );
    expect(waUrl.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    const decoded = decodeURIComponent(waUrl.split('text=')[1]);
    expect(decoded).toContain('Customer: Rahul');
    expect(decoded).toContain('45 L');
    expect(decoded).toContain('UPI ID: vendor@upi');
    expect(decoded).toContain('https://milkmitra.web.app/bill/abc123');

    const smsUrl = buildSmsBillUrl(
      mockBill,
      { businessName: 'Krishna Dairy', upiId: 'vendor@upi' },
      '9876543210',
      'https://milkmitra.web.app/bill/abc123'
    );
    expect(smsUrl.startsWith('sms:+919876543210?body=')).toBe(true);
    expect(decodeURIComponent(smsUrl)).toContain('https://milkmitra.web.app/bill/abc123');
  });

  it('formats bill PDF filenames as Customer_Name_DD_Month_YYYY_Bill.pdf', () => {
    expect(
      buildBillPdfFileName({
        customerName: 'Vijay Kumar',
        generatedDate: '2026-12-15',
      })
    ).toBe('Vijay_Kumar_15_December_2026_Bill.pdf');
  });
});
