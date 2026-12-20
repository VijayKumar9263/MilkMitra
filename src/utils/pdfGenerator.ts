import { format, isValid, parseISO } from 'date-fns';
import { jsPDF } from 'jspdf';
import { formatDisplayDate } from '@/utils/dates';
import { formatINRPlain, formatLitres } from '@/utils/money';
import { generateUpiQrDataUrl } from '@/utils/upi';
import type { Bill, PublicBillShare } from '@/types';

type PdfVendorInfo = PublicBillShare['vendorSnapshot'];

let cachedMascotDataUrl: string | null = null;

async function loadMascotDataUrl(): Promise<string | null> {
  if (cachedMascotDataUrl) return cachedMascotDataUrl;
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 180;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(img, 14, 14, size - 28, size - 28);
        cachedMascotDataUrl = canvas.toDataURL('image/png');
        resolve(cachedMascotDataUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = '/icons/MilkMitra_Cow_Mascot.png';
  });
}

export async function generateBillPdfDocument(
  bill: Bill,
  vendor: PdfVendorInfo
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage();
      y = 14;
    }
  };

  // Header band with Mascot Logo
  doc.setFillColor(8, 127, 91); // #087F5B
  doc.roundedRect(margin, y, contentWidth, 25, 3, 3, 'F');

  const mascotImg = await loadMascotDataUrl();
  const textStartX = mascotImg ? margin + 23 : margin + 5;
  if (mascotImg) {
    doc.addImage(mascotImg, 'PNG', margin + 4, y + 4, 17, 17);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('MILK MITRA', textStartX, y + 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Doodh ka hisab, ab aur bhi aasan !', textStartX, y + 16.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('MILK INVOICE', pageWidth - margin - 5, y + 10.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Bill #${bill.billNumber}`, pageWidth - margin - 5, y + 16.5, { align: 'right' });

  y += 31;

  // Vendor & Customer two-column block
  const colWidth = (contentWidth - 6) / 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('FROM VENDOR', margin, y);

  doc.setTextColor(23, 35, 31);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  const vendorNameLines = doc.splitTextToSize(vendor.businessName || 'Milk Vendor', colWidth);
  doc.text(vendorNameLines, margin, y + 5);

  let leftY = y + 5 + vendorNameLines.length * 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Owner: ${vendor.ownerName || ''}`, margin, leftY);
  leftY += 4.2;
  doc.text(`Mobile: ${vendor.mobileNumber || ''}`, margin, leftY);
  leftY += 4.2;
  if (vendor.address) {
    const addrLines = doc.splitTextToSize(vendor.address, colWidth);
    doc.text(addrLines, margin, leftY);
    leftY += addrLines.length * 4;
  }

  const rightX = margin + colWidth + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('BILLED TO CUSTOMER', rightX, y);

  doc.setTextColor(23, 35, 31);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  const custNameLines = doc.splitTextToSize(bill.customerName, colWidth);
  doc.text(custNameLines, rightX, y + 5);

  let rightY = y + 5 + custNameLines.length * 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`WhatsApp / SMS: ${bill.customerMobile || ''}`, rightX, rightY);
  rightY += 4.2;
  if (bill.customerAddress) {
    const cAddrLines = doc.splitTextToSize(bill.customerAddress, colWidth);
    doc.text(cAddrLines, rightX, rightY);
    rightY += cAddrLines.length * 4;
  }

  y = Math.max(leftY, rightY) + 4;

  // Clean Meta Strip (Billing Period & Generated Date only — no Status text)
  doc.setFillColor(246, 248, 246);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 14, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('BILLING PERIOD', margin + 4, y + 5);
  doc.text('GENERATED ON', pageWidth - margin - 4, y + 5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 35, 31);
  doc.text(
    `${formatDisplayDate(bill.periodStart)} - ${formatDisplayDate(bill.periodEnd)}`,
    margin + 4,
    y + 10.5
  );
  doc.text(formatDisplayDate(bill.generatedDate), pageWidth - margin - 4, y + 10.5, {
    align: 'right',
  });

  y += 20;

  // Milk-wise summary table
  doc.setTextColor(23, 35, 31);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Milk Summary', margin, y);
  y += 3.5;

  doc.setFillColor(236, 245, 241);
  doc.rect(margin, y, contentWidth, 7.5, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 35, 31);
  doc.text('Milk Type', margin + 3, y + 5.2);
  doc.text('Total Qty', margin + 88, y + 5.2, { align: 'right' });
  doc.text('Rate / L', margin + 128, y + 5.2, { align: 'right' });
  doc.text('Amount', pageWidth - margin - 3, y + 5.2, { align: 'right' });
  y += 7.5;

  doc.setFont('helvetica', 'normal');
  for (const line of bill.milkSummaries) {
    ensureSpace(8);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 7, pageWidth - margin, y + 7);
    doc.text(line.milkTypeName, margin + 3, y + 4.8);
    doc.text(formatLitres(line.totalQuantityMl), margin + 88, y + 4.8, { align: 'right' });
    doc.text(formatINRPlain(line.ratePaisePerLitre), margin + 128, y + 4.8, { align: 'right' });
    doc.text(formatINRPlain(line.totalAmountPaise), pageWidth - margin - 3, y + 4.8, {
      align: 'right',
    });
    y += 7.2;
  }

  if (bill.milkSummaries.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text('No milk entries recorded in this billing period.', margin + 3, y + 5);
    y += 8;
  }

  y += 5;

  // Symmetrical Equal-Height Totals Box (left) & QR Code Box (right)
  ensureSpace(62);
  const summaryBoxY = y;
  const hasQrOption = Boolean(vendor.customQrDataUrl || vendor.upiId);
  const qrBoxW = 54;
  const gapMm = 5;
  const totalsWidth = hasQrOption ? contentWidth - qrBoxW - gapMm : contentWidth;

  const summaryRows: Array<{ label: string; value: string; bold?: boolean; highlight?: boolean }> = [
    { label: 'Total Milk Quantity', value: formatLitres(bill.totalQuantityMl) },
    { label: 'Current Month Subtotal', value: formatINRPlain(bill.subtotalPaise) },
    {
      label:
        bill.previousBalancePaise < 0
          ? 'Less Advance Credit'
          : 'Previous Outstanding',
      value: formatINRPlain(bill.previousBalancePaise),
    },
  ];

  if (bill.adjustmentsPaise !== 0) {
    summaryRows.push({ label: 'Adjustments', value: formatINRPlain(bill.adjustmentsPaise) });
  }

  summaryRows.push({
    label: 'Total Payable',
    value: formatINRPlain(bill.finalPayablePaise),
    bold: true,
  });
  summaryRows.push({
    label: 'Amount Paid',
    value: formatINRPlain(bill.paidPaise),
  });
  summaryRows.push({
    label: 'Remaining Balance Due',
    value: formatINRPlain(bill.remainingPaise),
    bold: true,
    highlight: true,
  });

  const rowHeightMm = 7.2;
  const summaryHeight = summaryRows.length * rowHeightMm + 8;
  const boxHeight = Math.max(summaryHeight, 58);

  // Left Box: Price Breakdown
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, summaryBoxY, totalsWidth, boxHeight, 2.5, 2.5, 'FD');

  let sy = summaryBoxY + 8;
  for (const row of summaryRows) {
    doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
    doc.setFontSize(row.bold ? 9.5 : 8.5);
    doc.setTextColor(row.highlight ? 8 : 23, row.highlight ? 127 : 35, row.highlight ? 91 : 31);
    doc.text(row.label, margin + 5, sy);
    doc.text(row.value, margin + totalsWidth - 5, sy, { align: 'right' });
    sy += rowHeightMm;
  }

  // Right Box: Symmetrical QR Card (Custom Uploaded QR or Generated UPI QR)
  if (hasQrOption) {
    const qrBoxX = margin + totalsWidth + gapMm;
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(qrBoxX, summaryBoxY, qrBoxW, boxHeight, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(8, 127, 91);
    doc.text('SCAN TO PAY VIA UPI', qrBoxX + qrBoxW / 2, summaryBoxY + 6, { align: 'center' });

    const qrImgSize = 36;
    const qrImgX = qrBoxX + (qrBoxW - qrImgSize) / 2;
    const qrImgY = summaryBoxY + (boxHeight - qrImgSize) / 2 - 1;

    let qrImageSource: string | null = vendor.customQrDataUrl || null;
    if (!qrImageSource && vendor.upiId) {
      const qrAmount = bill.remainingPaise > 0 ? bill.remainingPaise : bill.finalPayablePaise;
      try {
        const { dataUrl } = await generateUpiQrDataUrl({
          upiId: vendor.upiId,
          payeeName: vendor.upiPayeeName || vendor.businessName,
          amountPaise: qrAmount,
          transactionRef: bill.billNumber,
          transactionNote: `Milk Bill ${bill.billNumber}`,
        });
        qrImageSource = dataUrl;
      } catch {
        qrImageSource = null;
      }
    }

    if (qrImageSource) {
      const fmt = qrImageSource.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(qrImageSource, fmt, qrImgX, qrImgY, qrImgSize, qrImgSize);
    }

    if (vendor.upiId) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(71, 85, 105);
      const upiLines = doc.splitTextToSize(vendor.upiId, qrBoxW - 6);
      doc.text(upiLines, qrBoxX + qrBoxW / 2, summaryBoxY + boxHeight - 4.5, {
        align: 'center',
      });
    }
  }

  y = summaryBoxY + boxHeight + 7;

  // Daily Milk Breakdown Table (includes Day/Night shift + optional reason)
  if (bill.dailyItems.length > 0) {
    ensureSpace(18);
    doc.setTextColor(23, 35, 31);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Date-wise Milk Delivery Ledger', margin, y);
    y += 3.5;

    const drawDailyHeader = () => {
      doc.setFillColor(236, 245, 241);
      doc.rect(margin, y, contentWidth, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(23, 35, 31);
      doc.text('Date & Shift', margin + 3, y + 4.8);
      doc.text('Milk Type', margin + 48, y + 4.8);
      doc.text('Qty (L)', margin + 108, y + 4.8, { align: 'right' });
      doc.text('Rate / L', margin + 138, y + 4.8, { align: 'right' });
      doc.text('Amount', pageWidth - margin - 3, y + 4.8, { align: 'right' });
      y += 7;
    };

    drawDailyHeader();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);

    for (const item of bill.dailyItems) {
      if (y + 6.5 > pageHeight - 16) {
        doc.addPage();
        y = 14;
        drawDailyHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
      }
      doc.setDrawColor(241, 245, 249);
      doc.line(margin, y + 5.8, pageWidth - margin, y + 5.8);
      doc.setTextColor(23, 35, 31);
      const shiftLabel = item.shift === 'evening' ? 'Night' : 'Day';
      doc.text(`${formatDisplayDate(item.date)} (${shiftLabel})`, margin + 3, y + 4.2);
      const typeLabel = item.reason ? `${item.milkTypeName} (${item.reason.slice(0, 18)})` : item.milkTypeName;
      doc.text(typeLabel, margin + 48, y + 4.2);
      doc.text(formatLitres(item.quantityMl), margin + 108, y + 4.2, { align: 'right' });
      doc.text(formatINRPlain(item.ratePaisePerLitre), margin + 138, y + 4.2, { align: 'right' });
      doc.text(formatINRPlain(item.amountPaise), pageWidth - margin - 3, y + 4.2, { align: 'right' });
      y += 6;
    }
  }

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated with Milk Mitra | ${vendor.businessName} | Page ${p} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  return doc;
}

export function buildBillPdfFileName(bill: Pick<Bill, 'customerName' | 'generatedDate'>): string {
  const safeName =
    bill.customerName
      .trim()
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 40) || 'Customer';
  const parsed = bill.generatedDate ? parseISO(bill.generatedDate) : new Date();
  const datePart = format(isValid(parsed) ? parsed : new Date(), 'dd_MMMM_yyyy');
  return `${safeName}_${datePart}_Bill.pdf`;
}

export async function generateBillPdfFile(bill: Bill, vendor: PdfVendorInfo): Promise<File> {
  const doc = await generateBillPdfDocument(bill, vendor);
  const fileName = buildBillPdfFileName(bill);
  const pdfBlob = doc.output('blob');
  return new File([pdfBlob], fileName, { type: 'application/pdf' });
}

export async function generateBillPdfBlobUrl(
  bill: Bill,
  vendor: PdfVendorInfo
): Promise<string> {
  const doc = await generateBillPdfDocument(bill, vendor);
  const blob = doc.output('blob');
  return URL.createObjectURL(blob);
}

export async function downloadBillPdf(bill: Bill, vendor: PdfVendorInfo): Promise<void> {
  const doc = await generateBillPdfDocument(bill, vendor);
  doc.save(buildBillPdfFileName(bill));
}

export async function printBillPdf(bill: Bill, vendor: PdfVendorInfo): Promise<void> {
  const doc = await generateBillPdfDocument(bill, vendor);
  doc.autoPrint();
  const blobUrl = doc.output('bloburl');
  window.open(blobUrl, '_blank', 'noopener,noreferrer');
}

export async function shareBillPdf(
  bill: Bill,
  vendor: PdfVendorInfo,
  customText?: string
): Promise<'shared' | 'downloaded'> {
  const file = await generateBillPdfFile(bill, vendor);

  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({
      title: `Milk Bill ${bill.billNumber}`,
      text:
        customText ||
        `Milk bill for ${bill.customerName} (${formatDisplayDate(bill.periodStart)} - ${formatDisplayDate(bill.periodEnd)})`,
      files: [file],
    });
    return 'shared';
  }

  const doc = await generateBillPdfDocument(bill, vendor);
  doc.save(file.name);
  return 'downloaded';
}
