import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Copy, Download, ExternalLink } from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { getPublicBillShare } from '@/services/billingService';
import { formatDisplayDate } from '@/utils/dates';
import { formatINR, formatLitres } from '@/utils/money';
import {
  buildBillPdfFileName,
  downloadBillPdf,
  generateBillPdfBlobUrl,
} from '@/utils/pdfGenerator';
import { generateUpiQrDataUrl } from '@/utils/upi';
import type { PublicBillShare, VendorProfile } from '@/types';

export const PublicBillPage: React.FC = () => {
  const { shareToken } = useParams<{ shareToken: string }>();
  const [searchParams] = useSearchParams();
  const autoDownloadRequested = searchParams.get('download') === '1';

  const [loading, setLoading] = useState(true);
  const [shareData, setShareData] = useState<PublicBillShare | null>(null);
  const [qrUrl, setQrUrl] = useState('');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfStatus, setPdfStatus] = useState<'preparing' | 'ready' | 'downloaded' | 'error'>(
    'preparing'
  );
  const [copied, setCopied] = useState(false);
  const autoTriggeredRef = useRef(false);

  useEffect(() => {
    if (!shareToken) {
      setLoading(false);
      return;
    }
    getPublicBillShare(shareToken)
      .then(async (res) => {
        setShareData(res);
        if (res?.vendorSnapshot.customQrDataUrl) {
          setQrUrl(res.vendorSnapshot.customQrDataUrl);
        } else if (res?.vendorSnapshot.upiId) {
          const amt =
            res.bill.remainingPaise > 0
              ? res.bill.remainingPaise
              : res.bill.finalPayablePaise;
          const qr = await generateUpiQrDataUrl({
            upiId: res.vendorSnapshot.upiId,
            payeeName: res.vendorSnapshot.upiPayeeName || res.vendorSnapshot.businessName,
            amountPaise: amt,
            transactionRef: res.bill.billNumber,
            transactionNote: `Milk Bill ${res.bill.billNumber}`,
          });
          setQrUrl(qr.dataUrl);
        }
      })
      .catch(() => setShareData(null))
      .finally(() => setLoading(false));
  }, [shareToken]);

  const vendorForPdf = useMemo<VendorProfile | null>(() => {
    if (!shareData) return null;
    const { vendorSnapshot } = shareData;
    return {
      id: shareData.vendorId,
      ownerUid: shareData.vendorId,
      businessName: vendorSnapshot.businessName,
      ownerName: vendorSnapshot.ownerName,
      mobileNumber: vendorSnapshot.mobileNumber,
      email: '',
      address: vendorSnapshot.address,
      upiId: vendorSnapshot.upiId,
      upiPayeeName: vendorSnapshot.upiPayeeName,
      customQrDataUrl: vendorSnapshot.customQrDataUrl,
      status: 'active',
      onboardingCompleted: true,
      createdAt: '',
      updatedAt: shareData.updatedAt,
    };
  }, [shareData]);

  const pdfFileName = useMemo(() => {
    if (!shareData) return 'Milk_Bill.pdf';
    return buildBillPdfFileName(shareData.bill);
  }, [shareData]);

  // Pre-generate real PDF Blob URL once bill loads; auto-trigger download when ?download=1
  useEffect(() => {
    if (!shareData || !vendorForPdf) return;
    let revoked = false;
    let objectUrl: string | null = null;

    setPdfStatus('preparing');
    generateBillPdfBlobUrl(shareData.bill, vendorForPdf)
      .then((url) => {
        if (revoked) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setPdfUrl(url);
        setPdfStatus('ready');

        if (autoDownloadRequested && !autoTriggeredRef.current) {
          autoTriggeredRef.current = true;
          const a = document.createElement('a');
          a.href = url;
          a.download = pdfFileName;
          a.rel = 'noopener';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setPdfStatus('downloaded');
        }
      })
      .catch(() => {
        if (!revoked) setPdfStatus('error');
      });

    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [shareData, vendorForPdf, pdfFileName, autoDownloadRequested]);

  const handleManualDownload = async () => {
    if (pdfUrl) {
      const a = document.createElement('a');
      a.href = pdfUrl;
      a.download = pdfFileName;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setPdfStatus('downloaded');
      return;
    }
    if (shareData && vendorForPdf) {
      await downloadBillPdf(shareData.bill, vendorForPdf);
      setPdfStatus('downloaded');
    }
  };

  if (loading) {
    return <CowMilkingLoader label="Loading your milk bill..." size="lg" fullScreen />;
  }

  if (!shareData || !vendorForPdf) {
    return (
      <div className="min-h-screen bg-[#F6F8F6] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-[#E2E8F0] p-6 text-center shadow-sm">
          <AlertCircle className="w-10 h-10 text-[#DC2626] mx-auto mb-3" />
          <h1 className="text-lg font-bold text-[#17231F]">Bill Link Not Found</h1>
          <p className="text-xs text-[#64748B] mt-1">
            This bill link may have expired or is invalid. Please contact your milk vendor.
          </p>
        </div>
      </div>
    );
  }

  const { bill, vendorSnapshot } = shareData;

  return (
    <div className="min-h-screen bg-[#F6F8F6] py-4 sm:py-6 px-3 sm:px-4">
      <div className="max-w-lg mx-auto rounded-3xl bg-white border border-[#E2E8F0] shadow-sm overflow-hidden">
        {/* Header */}
        <div className="bg-[#087F5B] text-white p-4 sm:p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-white flex items-center justify-center p-1 shrink-0">
              <img
                src="/icons/MilkMitra_Cow_Mascot.png"
                alt="Milk Mitra"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold truncate">MILK MITRA</h1>
              <p className="text-[11px] text-emerald-100 truncate">
                Doodh ka hisab, ab aur bhi aasan !
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs font-bold">INVOICE</p>
            <p className="text-[11px] text-emerald-100">{bill.billNumber}</p>
          </div>
        </div>

        {/* Immediate Top PDF Actions */}
        <div className="p-4 sm:p-5 bg-[#F6F8F6] border-b border-[#E2E8F0] space-y-2.5">
          {pdfStatus === 'downloaded' && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#16A34A] bg-[#16A34A]/10 border border-[#16A34A]/20 rounded-xl px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                PDF download started ({pdfFileName}). If your browser blocked it, tap Download PDF
                or Open PDF below.
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={pdfStatus === 'preparing'}
              onClick={() => void handleManualDownload()}
              className="py-3 px-3 rounded-2xl bg-[#087F5B] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#066347] disabled:opacity-60"
            >
              <Download className="w-4 h-4 shrink-0" />
              {pdfStatus === 'preparing' ? 'Preparing PDF...' : 'Download PDF'}
            </button>

            <a
              href={pdfUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!pdfUrl) e.preventDefault();
              }}
              className={`py-3 px-3 rounded-2xl border border-[#087F5B] bg-white text-[#087F5B] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#087F5B]/5 ${
                !pdfUrl ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              Open PDF
            </a>
          </div>
        </div>

        {/* Full Invoice Details */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#64748B] uppercase">From Vendor</p>
              <p className="text-sm font-bold text-[#17231F] truncate">
                {vendorSnapshot.businessName}
              </p>
              <p className="text-[#64748B]">{vendorSnapshot.mobileNumber}</p>
              {vendorSnapshot.address && (
                <p className="text-[#64748B] mt-0.5 break-words">{vendorSnapshot.address}</p>
              )}
            </div>
            <div className="text-right min-w-0">
              <p className="text-[10px] font-bold text-[#64748B] uppercase">Billed To</p>
              <p className="text-sm font-bold text-[#17231F] truncate">{bill.customerName}</p>
              <p className="text-[#64748B]">{bill.customerMobile}</p>
            </div>
          </div>

          <div className="rounded-xl bg-[#F6F8F6] p-3 text-xs flex flex-wrap justify-between gap-2">
            <span className="text-[#64748B]">Billing Period</span>
            <span className="font-bold text-[#17231F]">
              {formatDisplayDate(bill.periodStart)} – {formatDisplayDate(bill.periodEnd)}
            </span>
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            {bill.milkSummaries.map((line, i) => (
              <div key={i} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-[#17231F]">{line.milkTypeName}</p>
                  <p className="text-xs text-[#64748B]">
                    {formatLitres(line.totalQuantityMl)} @ {formatINR(line.ratePaisePerLitre)}/L
                  </p>
                </div>
                <span className="font-bold text-[#17231F] tabular-nums shrink-0">
                  {formatINR(line.totalAmountPaise)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] space-y-1.5 text-sm">
            <div className="flex justify-between text-[#64748B]">
              <span>Month Subtotal</span>
              <span className="font-semibold text-[#17231F] tabular-nums">
                {formatINR(bill.subtotalPaise)}
              </span>
            </div>
            {bill.previousBalancePaise !== 0 && (
              <div className="flex justify-between text-[#64748B]">
                <span>
                  {bill.previousBalancePaise < 0 ? 'Less Advance Credit' : 'Previous Due'}
                </span>
                <span className="font-semibold text-[#17231F] tabular-nums">
                  {formatINR(bill.previousBalancePaise)}
                </span>
              </div>
            )}
            {bill.paidPaise > 0 && (
              <div className="flex justify-between text-[#16A34A]">
                <span>Paid</span>
                <span className="font-semibold tabular-nums">{formatINR(bill.paidPaise)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-base text-[#087F5B] pt-1.5 border-t border-[#E2E8F0]">
              <span>Remaining Due</span>
              <span className="tabular-nums">{formatINR(bill.remainingPaise)}</span>
            </div>
          </div>

          {bill.dailyItems.length > 0 && (
            <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
              <p className="text-xs font-bold text-[#17231F] uppercase tracking-wide">
                Date-wise Milk Log ({bill.dailyItems.length})
              </p>
              <div className="rounded-2xl border border-[#E2E8F0] overflow-hidden divide-y divide-[#E2E8F0]">
                {bill.dailyItems.map((item, idx) => (
                  <div
                    key={`${item.date}-${item.milkTypeName}-${item.shift || idx}`}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#17231F]">
                        {formatDisplayDate(item.date)}
                        {item.shift ? (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#F6F8F6] text-[10px] text-[#64748B] capitalize">
                            {item.shift === 'evening' ? 'Night' : 'Day'}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {item.milkTypeName} • {formatLitres(item.quantityMl)} @{' '}
                        {formatINR(item.ratePaisePerLitre)}/L
                      </p>
                    </div>
                    <span className="font-bold text-[#17231F] tabular-nums shrink-0">
                      {formatINR(item.amountPaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {qrUrl && (
            <div className="rounded-2xl bg-[#F6F8F6] border border-[#E2E8F0] p-4 flex flex-col items-center text-center">
              <p className="text-xs font-bold text-[#087F5B]">SCAN TO PAY VIA UPI</p>
              <img
                src={qrUrl}
                alt="Payment QR"
                className="w-44 h-44 mt-2 rounded-xl bg-white p-1.5 object-contain"
              />
              {vendorSnapshot.upiId && (
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(vendorSnapshot.upiId);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-[#E2E8F0] text-xs font-mono"
                >
                  <span>{vendorSnapshot.upiId}</span>
                  <Copy className="w-3.5 h-3.5 text-[#087F5B]" />
                  {copied && <span className="text-[#16A34A] font-sans">Copied!</span>}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
