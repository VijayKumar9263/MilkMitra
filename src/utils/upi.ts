import QRCode from 'qrcode';
import { paiseToRupees } from '@/utils/money';

export interface UpiUriParams {
  upiId: string;
  payeeName: string;
  amountPaise: number;
  transactionNote?: string;
  transactionRef?: string;
}

export function isValidUpiId(upiId: string): boolean {
  const trimmed = upiId.trim();
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(trimmed);
}

export function buildUpiPaymentUri(params: UpiUriParams): string {
  const pa = params.upiId.trim();
  if (!pa) {
    throw new Error('Vendor UPI ID is required to generate a UPI payment link.');
  }

  const pn = (params.payeeName || 'Milk Mitra Vendor').trim().slice(0, 60);
  const amount = Math.max(0, paiseToRupees(params.amountPaise));

  const search = new URLSearchParams();
  search.set('pa', pa);
  search.set('pn', pn);
  if (amount > 0) {
    search.set('am', amount.toFixed(2));
  }
  search.set('cu', 'INR');
  if (params.transactionRef) {
    search.set('tr', params.transactionRef.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 35));
  }
  if (params.transactionNote) {
    search.set('tn', params.transactionNote.trim().slice(0, 80));
  }

  return `upi://pay?${search.toString()}`;
}

export async function generateUpiQrDataUrl(params: UpiUriParams): Promise<{
  uri: string;
  dataUrl: string;
}> {
  const uri = buildUpiPaymentUri(params);
  const dataUrl = await QRCode.toDataURL(uri, {
    width: 280,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#17231F',
      light: '#FFFFFF',
    },
  });
  return { uri, dataUrl };
}
