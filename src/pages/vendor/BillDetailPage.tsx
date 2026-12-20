import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  Copy,
  Download,
  ExternalLink,
  Eye,
  IndianRupee,
  MessageCircle,
  MessageSquare,
  Printer,
  RefreshCw,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  listBills,
  publishPublicBillShare,
  recordPayment,
  syncActiveBillWithEntries,
} from '@/services/billingService';
import { getCustomerById } from '@/services/customerService';
import { listCustomerEntriesInRange } from '@/services/entryService';
import { formatDisplayDate, getTodayISO } from '@/utils/dates';
import { formatINR, formatLitres, paiseToRupees, rupeesToPaise } from '@/utils/money';
import {
  downloadBillPdf,
  generateBillPdfBlobUrl,
  printBillPdf,
  shareBillPdf,
} from '@/utils/pdfGenerator';
import {
  buildBillShareMessage,
  buildSmsBillUrl,
  buildWhatsAppBillUrl,
} from '@/utils/sharing';
import { generateUpiQrDataUrl } from '@/utils/upi';
import type { Bill, Customer, PaymentMethod } from '@/types';

export const BillDetailPage: React.FC = () => {
  const { billId } = useParams<{ billId: string }>();
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [bill, setBill] = useState<Bill | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [sharingSms, setSharingSms] = useState(false);

  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<'upi' | 'cash'>('upi');
  const [excessHandling, setExcessHandling] = useState<'carry_forward' | 'returned'>(
    'carry_forward'
  );
  const [paySaving, setPaySaving] = useState(false);

  const loadBill = useCallback(async () => {
    if (!vendorProfile || !billId) return;
    setLoading(true);
    try {
      const all = await listBills(vendorProfile.id);
      const found = all.find((b) => b.id === billId) || null;
      setBill(found);
      if (found) {
        const cust = await getCustomerById(vendorProfile.id, found.customerId);
        setCustomer(cust);
      }
    } catch (err) {
      showToast((err as Error).message || 'Could not load bill.', 'error');
    } finally {
      setLoading(false);
    }
  }, [vendorProfile, billId, showToast]);

  useEffect(() => {
    void loadBill();
  }, [loadBill]);

  useEffect(() => {
    if (!bill || !vendorProfile) {
      setQrDataUrl('');
      return;
    }
    if (vendorProfile.customQrDataUrl) {
      setQrDataUrl(vendorProfile.customQrDataUrl);
      return;
    }
    if (!vendorProfile.upiId) {
      setQrDataUrl('');
      return;
    }
    const qrAmount = bill.remainingPaise > 0 ? bill.remainingPaise : bill.finalPayablePaise;
    generateUpiQrDataUrl({
      upiId: vendorProfile.upiId,
      payeeName: vendorProfile.upiPayeeName || vendorProfile.businessName,
      amountPaise: qrAmount,
      transactionRef: bill.billNumber,
      transactionNote: `Milk Bill ${bill.billNumber}`,
    })
      .then((res) => setQrDataUrl(res.dataUrl))
      .catch(() => setQrDataUrl(''));
  }, [bill, vendorProfile]);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) {
        URL.revokeObjectURL(pdfPreviewUrl);
      }
    };
  }, [pdfPreviewUrl]);

  if (loading) {
    return <CowMilkingLoader label="Loading bill details..." />;
  }

  if (!bill || !vendorProfile) {
    return (
      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 text-center">
        <p className="text-sm font-semibold text-[#17231F]">Bill not found.</p>
        <Link to="/bills" className="mt-2 inline-block text-xs font-semibold text-[#087F5B]">
          ← Back to Bills
        </Link>
      </div>
    );
  }

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(vendorProfile.upiId);
      showToast('UPI ID copied!', 'success');
    } catch {
      showToast('Could not copy UPI ID.', 'error');
    }
  };

  const handleOpenPreview = async () => {
    setPdfBusy(true);
    try {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
      const url = await generateBillPdfBlobUrl(bill, vendorProfile);
      setPdfPreviewUrl(url);
    } catch (err) {
      showToast((err as Error).message || 'Could not generate PDF preview.', 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleClosePreview = () => {
    if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    setPdfPreviewUrl(null);
  };

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      await downloadBillPdf(bill, vendorProfile);
      showToast('PDF downloaded!', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Failed to generate PDF.', 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  const handlePrintPdf = async () => {
    setPdfBusy(true);
    try {
      await printBillPdf(bill, vendorProfile);
    } catch (err) {
      showToast((err as Error).message || 'Could not print PDF.', 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleSharePdf = async () => {
    setPdfBusy(true);
    try {
      const msg = buildBillShareMessage(bill, vendorProfile);
      const mode = await shareBillPdf(bill, vendorProfile, msg);
      showToast(
        mode === 'shared'
          ? 'Bill PDF shared!'
          : 'PDF downloaded — select it to attach when sharing.',
        'info'
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        showToast('Could not share PDF.', 'error');
      }
    } finally {
      setPdfBusy(false);
    }
  };

  const tryPublishPublicBillUrl = async (): Promise<string | undefined> => {
    try {
      const token = await publishPublicBillShare(vendorProfile, bill);
      return `${window.location.origin}/bill/${token}?download=1`;
    } catch {
      // Gracefully continue even if publicBills Firestore rules are not yet deployed
      return undefined;
    }
  };

  const handleWhatsAppShare = async () => {
    setPdfBusy(true);
    try {
      const billUrl = await tryPublishPublicBillUrl();
      const whatsappTarget = customer?.whatsappNumber || bill.customerMobile;
      const url = buildWhatsAppBillUrl(bill, vendorProfile, whatsappTarget, billUrl);
      window.open(url, '_blank', 'noopener,noreferrer');
      showToast(
        billUrl
          ? 'WhatsApp opened with bill summary & PDF link!'
          : 'WhatsApp opened with bill summary! Deploy hosting & rules to attach the live PDF link.',
        billUrl ? 'success' : 'info'
      );
    } catch (err) {
      showToast((err as Error).message || 'Could not open WhatsApp share.', 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleSmsShare = async () => {
    setSharingSms(true);
    try {
      const billUrl = await tryPublishPublicBillUrl();
      const smsHref = buildSmsBillUrl(bill, vendorProfile, bill.customerMobile, billUrl);
      window.location.href = smsHref;
    } catch (err) {
      showToast((err as Error).message || 'Could not open SMS composer.', 'error');
    } finally {
      setSharingSms(false);
    }
  };

  const handleSyncEntries = async () => {
    if (!customer) {
      showToast('Customer record not found.', 'error');
      return;
    }
    setSyncing(true);
    try {
      const entries = await listCustomerEntriesInRange(
        vendorProfile.id,
        customer.id,
        bill.periodStart,
        bill.periodEnd
      );
      const updated = await syncActiveBillWithEntries(vendorProfile.id, bill, customer, entries);
      setBill(updated);
      showToast('Bill updated with latest milk entries!', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Could not sync entries.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = rupeesToPaise(payAmount);
    if (amountPaise <= 0) {
      showToast('Enter a valid amount greater than ₹0.', 'error');
      return;
    }
    setPaySaving(true);
    try {
      await recordPayment({
        vendorId: vendorProfile.id,
        customerId: bill.customerId,
        customerName: bill.customerName,
        billId: bill.id,
        billNumber: bill.billNumber,
        amountPaise,
        paymentDate: getTodayISO(),
        method: payMode as PaymentMethod,
        excessHandling: amountPaise > bill.remainingPaise ? excessHandling : undefined,
      });
      showToast('Payment recorded!', 'success');
      setPayOpen(false);
      await loadBill();
    } catch (err) {
      showToast((err as Error).message || 'Could not record payment.', 'error');
    } finally {
      setPaySaving(false);
    }
  };

  const payAmountPaise = rupeesToPaise(payAmount);
  const excessPaise = Math.max(0, payAmountPaise - bill.remainingPaise);

  return (
    <div className="space-y-4">
      {/* Top Bar: Back + Clean Top-Right Icon Actions */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/bills"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#64748B] hover:text-[#17231F]"
        >
          <ArrowLeft className="w-4 h-4" />
          All Bills
        </Link>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncEntries()}
            className="p-2 rounded-xl text-[#64748B] hover:bg-white hover:text-[#087F5B]"
            title="Sync latest milk entries"
            aria-label="Sync latest milk entries"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handleSharePdf()}
            className="p-2 rounded-xl text-[#64748B] hover:bg-white hover:text-[#087F5B]"
            title="Share PDF file"
            aria-label="Share PDF file"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handlePrintPdf()}
            className="p-2 rounded-xl text-[#64748B] hover:bg-white hover:text-[#087F5B]"
            title="Print PDF"
            aria-label="Print PDF"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Invoice Header Card with Balanced 2x2 / 4-col Action Grid */}
      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#087F5B]">{bill.billNumber}</p>
            <h1 className="text-xl font-bold text-[#17231F] mt-0.5">{bill.customerName}</h1>
            <p className="text-xs text-[#64748B]">
              {bill.customerMobile} • {formatDisplayDate(bill.periodStart)} –{' '}
              {formatDisplayDate(bill.periodEnd)}
            </p>
          </div>

          <div className="sm:text-right">
            <p className="text-xs text-[#64748B]">Remaining Balance</p>
            <p
              className={`text-2xl font-bold tabular-nums ${
                bill.remainingPaise > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
              }`}
            >
              {formatINR(bill.remainingPaise)}
            </p>
            <p className="text-xs text-[#64748B] tabular-nums">
              Total Payable: {formatINR(bill.finalPayablePaise)}
            </p>
          </div>
        </div>

        {/* Strict 2x2 / 4-col Symmetrical Action Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E2E8F0]">
          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handleOpenPreview()}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#087F5B]/10 text-[#087F5B] text-xs font-bold hover:bg-[#087F5B]/15"
          >
            <Eye className="w-4 h-4" />
            Preview
          </button>

          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handleDownloadPdf()}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#087F5B] text-white text-xs font-semibold hover:bg-[#066347]"
          >
            <Download className="w-4 h-4" />
            Download
          </button>

          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handleWhatsAppShare()}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D]"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp
          </button>

          <button
            type="button"
            disabled={sharingSms}
            onClick={() => void handleSmsShare()}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[#E2E8F0] text-[#17231F] text-xs font-semibold hover:bg-[#F6F8F6]"
          >
            <MessageSquare className="w-4 h-4" />
            {sharingSms ? 'Opening...' : 'SMS'}
          </button>
        </div>

        {bill.remainingPaise > 0 && (
          <button
            type="button"
            onClick={() => {
              setPayAmount(paiseToRupees(bill.remainingPaise).toString());
              setPayMode('upi');
              setExcessHandling('carry_forward');
              setPayOpen(true);
            }}
            className="w-full flex items-center justify-center gap-1.5 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-bold hover:bg-[#066347]"
          >
            <IndianRupee className="w-4 h-4" />
            Payment Received
          </button>
        )}
      </div>

      {/* Symmetrical Milk Summary + Financial Breakdown + QR Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#17231F] mb-2">Milk-wise Summary</h2>
            <div className="divide-y divide-[#E2E8F0]">
              {bill.milkSummaries.map((line, i) => (
                <div key={i} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-[#17231F]">{line.milkTypeName}</p>
                    <p className="text-xs text-[#64748B]">
                      {formatLitres(line.totalQuantityMl)} @ {formatINR(line.ratePaisePerLitre)}/L
                    </p>
                  </div>
                  <span className="font-bold text-[#17231F] tabular-nums">
                    {formatINR(line.totalAmountPaise)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] space-y-1.5 text-sm">
            <div className="flex justify-between text-[#64748B]">
              <span>Total Quantity</span>
              <span className="font-semibold text-[#17231F]">
                {formatLitres(bill.totalQuantityMl)}
              </span>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>Month Subtotal</span>
              <span className="font-semibold text-[#17231F] tabular-nums">
                {formatINR(bill.subtotalPaise)}
              </span>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>
                {bill.previousBalancePaise < 0 ? 'Less Advance Credit' : 'Previous Outstanding'}
              </span>
              <span className="font-semibold text-[#17231F] tabular-nums">
                {formatINR(bill.previousBalancePaise)}
              </span>
            </div>
            <div className="flex justify-between font-bold text-[#17231F] pt-1.5 border-t border-[#E2E8F0]">
              <span>Final Payable</span>
              <span className="tabular-nums">{formatINR(bill.finalPayablePaise)}</span>
            </div>
            <div className="flex justify-between text-[#16A34A]">
              <span>Paid</span>
              <span className="font-semibold tabular-nums">-{formatINR(bill.paidPaise)}</span>
            </div>
            <div className="flex justify-between font-bold text-base text-[#DC2626] pt-1">
              <span>Remaining Due</span>
              <span className="tabular-nums">{formatINR(bill.remainingPaise)}</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xs flex flex-col items-center justify-center text-center">
          <h2 className="text-sm font-bold text-[#087F5B]">SCAN TO PAY VIA UPI</h2>
          {qrDataUrl ? (
            <>
              <img
                src={qrDataUrl}
                alt="Payment QR Code"
                className="w-48 h-48 mt-3 rounded-xl border border-[#E2E8F0] p-1.5 object-contain bg-white"
              />
              {vendorProfile.upiId && (
                <div className="mt-3 flex items-center gap-1.5 bg-[#F6F8F6] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                  <span className="text-xs font-mono text-[#17231F]">{vendorProfile.upiId}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyUpi()}
                    className="text-[#087F5B] p-0.5"
                    aria-label="Copy UPI ID"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="py-6 text-xs text-[#64748B]">
              <p>UPI ID or QR image is not configured yet.</p>
              <Link to="/profile" className="mt-2 inline-block font-semibold text-[#087F5B]">
                Add UPI / QR in Business Profile →
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Date-wise Daily Items */}
      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xs">
        <h2 className="text-sm font-bold text-[#17231F] mb-3">
          Date-wise Milk Deliveries ({bill.dailyItems.length})
        </h2>
        {bill.dailyItems.length === 0 ? (
          <p className="text-xs text-[#64748B] py-4 text-center">
            No deliveries recorded in this period.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {bill.dailyItems.map((item, idx) => (
              <div key={idx} className="py-2 flex items-center justify-between text-xs sm:text-sm">
                <div>
                  <span className="font-medium text-[#17231F]">
                    {formatDisplayDate(item.date)} ({item.shift === 'evening' ? 'Night' : 'Day'})
                  </span>
                  <span className="text-[#64748B]">
                    {' '}
                    • {item.milkTypeName} ({formatLitres(item.quantityMl)} @{' '}
                    {formatINR(item.ratePaisePerLitre)}/L)
                  </span>
                  {item.reason && (
                    <span className="block text-[11px] text-[#B45309]">Note: {item.reason}</span>
                  )}
                </div>
                <span className="font-semibold text-[#17231F] tabular-nums">
                  {formatINR(item.amountPaise)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Simple Payment Received Modal */}
      {payOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
          <form
            onSubmit={handleRecordPayment}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#17231F]">Payment Received</h2>
                <p className="text-xs text-[#64748B]">
                  {bill.customerName} • Due {formatINR(bill.remainingPaise)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="p-1.5 rounded-xl text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-2">
                Payment Mode <span className="text-[#DC2626]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPayMode('upi')}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-bold transition-colors ${
                    payMode === 'upi'
                      ? 'bg-[#087F5B] text-white border-[#087F5B]'
                      : 'bg-white text-[#17231F] border-[#E2E8F0]'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  Online (UPI)
                </button>
                <button
                  type="button"
                  onClick={() => setPayMode('cash')}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-bold transition-colors ${
                    payMode === 'cash'
                      ? 'bg-[#087F5B] text-white border-[#087F5B]'
                      : 'bg-white text-[#17231F] border-[#E2E8F0]'
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  By Cash
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Amount Received (₹) <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-[#E2E8F0] font-bold text-lg"
              />
            </div>

            {excessPaise > 0 && (
              <div className="rounded-2xl bg-[#087F5B]/8 border border-[#087F5B]/25 p-3.5 space-y-2">
                <p className="text-xs font-bold text-[#17231F]">
                  Extra {formatINR(excessPaise)} received above due amount
                </p>
                <label className="flex items-start gap-2 text-xs text-[#17231F] cursor-pointer">
                  <input
                    type="radio"
                    name="excessDetail"
                    checked={excessHandling === 'carry_forward'}
                    onChange={() => setExcessHandling('carry_forward')}
                    className="mt-0.5 accent-[#087F5B]"
                  />
                  <span>
                    Save <strong>{formatINR(excessPaise)}</strong> as Advance Credit (will be
                    deducted from next month&apos;s bill)
                  </span>
                </label>
                <label className="flex items-start gap-2 text-xs text-[#64748B] cursor-pointer">
                  <input
                    type="radio"
                    name="excessDetail"
                    checked={excessHandling === 'returned'}
                    onChange={() => setExcessHandling('returned')}
                    className="mt-0.5 accent-[#087F5B]"
                  />
                  <span>Change returned to customer (mark exact bill due as paid)</span>
                </label>
              </div>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paySaving}
                className="flex-1 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-bold hover:bg-[#066347]"
              >
                {paySaving ? 'Saving...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Real-Time PDF Preview Modal (Icon-only ExternalLink in header) */}
      {pdfPreviewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4">
          <div className="w-full max-w-3xl h-[92vh] rounded-3xl bg-white shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <img
                  src="/icons/MilkMitra_Cow_Mascot.png"
                  alt="Milk Mitra"
                  className="w-8 h-8 object-contain"
                />
                <div>
                  <h2 className="text-sm font-bold text-[#17231F]">
                    PDF Preview — {bill.billNumber}
                  </h2>
                  <p className="text-[11px] text-[#64748B]">{bill.customerName}</p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <a
                  href={pdfPreviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 text-[#64748B] hover:text-[#087F5B]"
                  title="Open PDF in new tab"
                  aria-label="Open PDF in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={handleClosePreview}
                  className="p-2 text-[#64748B] hover:text-[#17231F]"
                  aria-label="Close preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-5 space-y-4">
              <div className="hidden md:block h-[65vh] rounded-2xl overflow-hidden border border-[#E2E8F0] bg-white">
                <iframe
                  src={pdfPreviewUrl}
                  title={`Bill PDF Preview ${bill.billNumber}`}
                  className="w-full h-full border-0"
                />
              </div>

              <div className="md:hidden rounded-2xl bg-white border border-[#E2E8F0] overflow-hidden shadow-xs">
                <div className="bg-[#087F5B] text-white p-4 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center p-1">
                      <img
                        src="/icons/MilkMitra_Cow_Mascot.png"
                        alt="Milk Mitra"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold">MILK MITRA</p>
                      <p className="text-[10px] text-emerald-100">
                        Doodh ka hisab, ab aur bhi aasan !
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold">MILK INVOICE</p>
                    <p className="text-[10px] text-emerald-100">#{bill.billNumber}</p>
                  </div>
                </div>

                <div className="p-4 space-y-3 text-xs">
                  <div className="flex justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold text-[#64748B]">FROM</p>
                      <p className="font-bold text-[#17231F]">{vendorProfile.businessName}</p>
                      <p className="text-[#64748B]">{vendorProfile.mobileNumber}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-[#64748B]">BILLED TO</p>
                      <p className="font-bold text-[#17231F]">{bill.customerName}</p>
                      <p className="text-[#64748B]">{bill.customerMobile}</p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F6F8F6] p-2.5 flex justify-between">
                    <span>
                      Period: <strong>{formatDisplayDate(bill.periodStart)}</strong> –{' '}
                      <strong>{formatDisplayDate(bill.periodEnd)}</strong>
                    </span>
                  </div>

                  <div className="border-t border-[#E2E8F0] pt-2 space-y-1">
                    {bill.milkSummaries.map((s, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>
                          {s.milkTypeName} ({formatLitres(s.totalQuantityMl)} @{' '}
                          {formatINR(s.ratePaisePerLitre)}/L)
                        </span>
                        <span className="font-bold">{formatINR(s.totalAmountPaise)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-[#E2E8F0] pt-2 space-y-1">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatINR(bill.subtotalPaise)}</span>
                    </div>
                    {bill.previousBalancePaise !== 0 && (
                      <div className="flex justify-between">
                        <span>
                          {bill.previousBalancePaise < 0 ? 'Less Advance' : 'Previous Due'}
                        </span>
                        <span>{formatINR(bill.previousBalancePaise)}</span>
                      </div>
                    )}
                    {bill.paidPaise > 0 && (
                      <div className="flex justify-between text-[#16A34A]">
                        <span>Paid</span>
                        <span>{formatINR(bill.paidPaise)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-sm text-[#087F5B]">
                      <span>Remaining Due</span>
                      <span>{formatINR(bill.remainingPaise)}</span>
                    </div>
                  </div>

                  {bill.dailyItems.length > 0 && (
                    <div className="border-t border-[#E2E8F0] pt-2 space-y-1.5">
                      <p className="text-[10px] font-bold text-[#64748B] uppercase">
                        Date-wise Entries ({bill.dailyItems.length})
                      </p>
                      <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] overflow-hidden">
                        {bill.dailyItems.map((item, idx) => (
                          <div
                            key={`${item.date}-${item.milkTypeName}-${item.shift || idx}`}
                            className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="text-[#17231F] truncate">
                              {formatDisplayDate(item.date)} • {item.milkTypeName} (
                              {formatLitres(item.quantityMl)})
                            </span>
                            <span className="font-semibold tabular-nums shrink-0">
                              {formatINR(item.amountPaise)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {qrDataUrl && (
                    <div className="pt-2 flex flex-col items-center">
                      <img src={qrDataUrl} alt="UPI QR" className="w-32 h-32 object-contain" />
                      {vendorProfile.upiId && (
                        <p className="text-[10px] text-[#64748B] mt-1">{vendorProfile.upiId}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="p-3 border-t border-[#E2E8F0] bg-white grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#087F5B] text-white text-xs font-semibold hover:bg-[#066347]"
              >
                <Download className="w-4 h-4" />
                Download
              </button>
              <button
                type="button"
                onClick={() => void handleWhatsAppShare()}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D]"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => void handleSmsShare()}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-[#E2E8F0] text-[#17231F] text-xs font-semibold hover:bg-[#F6F8F6]"
              >
                <MessageSquare className="w-4 h-4" />
                SMS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
