import { jsPDF } from 'jspdf';
import { calculateQuoteTotals, formatCurrency } from './money';
import { getDesktopBridge } from './platform';
import type {
  InvoiceDocument,
  LanguageCode,
  PaymentRecord,
  QuoteDocument,
} from './types';
import type { TranslationDictionary } from '../i18n/types';

function hasArabicScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

async function waitForSheetImagesAndFrame(sheetId: string): Promise<void> {
  if (typeof document === 'undefined') return;
  const sheet = document.getElementById(sheetId);
  if (sheet) {
    const imgs = Array.from(sheet.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
              setTimeout(resolve, 1500);
            })
      )
    );
  }
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );
}

/**
 * Exports a quote or invoice document as a PDF.
 * - In Electron desktop mode: uses Chromium native printToPDF for exact multi-script A4 PDF output.
 * - On Web: uses jsPDF vector generation for Latin scripts, or native print dialog when Arabic RTL shaping is required.
 */
export async function exportDocumentToPdf(params: {
  documentData: QuoteDocument | InvoiceDocument;
  documentType?: 'quote' | 'invoice';
  language: LanguageCode;
  t: TranslationDictionary;
  sheetId?: string;
  disablePrintRedirect?: boolean;
}): Promise<{ method: 'electron' | 'jspdf' | 'print'; canceled?: boolean }> {
  const {
    documentData,
    documentType = 'quote',
    language,
    t,
    sheetId = 'quote-print-sheet',
    disablePrintRedirect = false,
  } = params;

  const isInvoice = documentType === 'invoice';
  const invoiceDoc = isInvoice ? (documentData as InvoiceDocument) : null;
  const quoteDoc = !isInvoice ? (documentData as QuoteDocument) : null;

  const docNumber = isInvoice ? invoiceDoc!.invoiceNumber : quoteDoc!.quoteNumber;
  const issueDate = isInvoice ? invoiceDoc!.invoiceDate : quoteDoc!.quoteDate;
  const dueDate = isInvoice ? invoiceDoc!.dueDate : quoteDoc!.expirationDate;

  const filename = `${(docNumber || (isInvoice ? 'invoice' : 'quote')).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;

  const bridge = getDesktopBridge();
  if (bridge) {
    await waitForSheetImagesAndFrame(sheetId);
    const result = await bridge.printToPdf(filename);
    return { method: 'electron', canceled: result.canceled };
  }

  // Standard PDF fonts lack Arabic glyph shaping; route Arabic documents to browser Print-to-PDF when allowed
  const combinedText = [
    documentData.clientName,
    documentData.sellerName,
    documentData.projectName,
    documentData.termsAndConditions,
    ...documentData.items.map((i) => `${i.details} ${i.description ?? ''}`),
  ].join(' ');

  if (!disablePrintRedirect && (language === 'ar' || hasArabicScript(combinedText))) {
    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    const startMs = performance.now();
    try {
      window.print();
    } catch {
      beforePrintFired = false;
    }
    const elapsedMs = performance.now() - startMs;
    window.removeEventListener('beforeprint', onBeforePrint);
    if (beforePrintFired || elapsedMs >= 50) {
      return { method: 'print' };
    }
  }

  const resolveLogoForPdf = async (
    rawUrl?: string
  ): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG'; widthMm: number; heightMm: number } | null> => {
    if (!rawUrl || !rawUrl.trim()) return null;
    if (typeof Image === 'undefined' || typeof document === 'undefined') return null;

    return await new Promise((resolve) => {
      const img = new Image();
      if (/^https:\/\//i.test(rawUrl)) {
        img.crossOrigin = 'anonymous';
      }
      const timer = window.setTimeout(() => resolve(null), 1500);
      img.onload = () => {
        window.clearTimeout(timer);
        try {
          const naturalW = img.naturalWidth || 1;
          const naturalH = img.naturalHeight || 1;
          const maxW = 46;
          const maxH = 15;
          const scale = Math.min(maxW / naturalW, maxH / naturalH);
          const widthMm = Math.max(8, naturalW * scale);
          const heightMm = Math.max(5, naturalH * scale);

          if (/^data:image\/jpeg/i.test(rawUrl)) {
            resolve({ dataUrl: rawUrl, format: 'JPEG', widthMm, heightMm });
            return;
          }
          if (/^data:image\/png/i.test(rawUrl)) {
            resolve({ dataUrl: rawUrl, format: 'PNG', widthMm, heightMm });
            return;
          }

          const canvas = document.createElement('canvas');
          canvas.width = naturalW;
          canvas.height = naturalH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          resolve({
            dataUrl: canvas.toDataURL('image/png'),
            format: 'PNG',
            widthMm,
            heightMm,
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      img.src = rawUrl;
    });
  };

  const totals = calculateQuoteTotals({
    items: documentData.items,
    discountType: documentData.discountType,
    discountValue: documentData.discountValue,
    shippingFee: documentData.shippingFee,
    adjustmentType: documentData.adjustmentType,
    adjustmentValue: documentData.adjustmentValue,
  });

  const docHeading = isInvoice
    ? t.devisSuite.invoices.documentHeading
    : t.quote.preview.documentHeading;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const pageBottomY = pageHeight - 22; // reserve bottom space for clean A4 footer
  let y = 16;

  const drawContinuationHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(29, 78, 216);
    doc.text(`${docHeading} · ${docNumber}`, margin, y);

    if (documentData.clientName) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(documentData.clientName, pageWidth - margin, y, { align: 'right' });
    }

    y += 3.5;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;
  };

  const drawTableHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentWidth, 8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(t.quote.preview.itemCol, margin + 2.5, y + 5.5);
    doc.text(t.quote.preview.qtyCol, margin + 100, y + 5.5, { align: 'right' });
    doc.text(t.quote.preview.unitPriceCol, margin + 128, y + 5.5, { align: 'right' });
    doc.text(t.quote.preview.taxCol, margin + 150, y + 5.5, { align: 'right' });
    doc.text(t.quote.preview.amountCol, pageWidth - margin - 2.5, y + 5.5, { align: 'right' });
    y += 12;
  };

  const startNewPage = (repeatTableHeader = false) => {
    doc.addPage();
    y = 16;
    drawContinuationHeader();
    if (repeatTableHeader) {
      drawTableHeader();
    }
  };

  // Logo + Header band
  const logoInfo = await resolveLogoForPdf(documentData.companyLogoUrl);
  let leftBlockBottomY = y;
  if (logoInfo) {
    doc.addImage(logoInfo.dataUrl, logoInfo.format, margin, y - 2, logoInfo.widthMm, logoInfo.heightMm);
    leftBlockBottomY = y - 2 + logoInfo.heightMm + 4;
  }

  const trimmedSellerName = (documentData.sellerName ?? '').trim();
  if (trimmedSellerName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(15, 23, 42);
    doc.text(trimmedSellerName, margin, leftBlockBottomY + 2);
    leftBlockBottomY += 8;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (documentData.sellerDetails) {
    const sellerLines = doc.splitTextToSize(documentData.sellerDetails, 86);
    doc.text(sellerLines, margin, leftBlockBottomY);
    leftBlockBottomY += sellerLines.length * 4.2 + 2;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(29, 78, 216);
  doc.text(docHeading, pageWidth - margin, y + 1, { align: 'right' });

  const metaStartY = y + 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(71, 85, 105);
  const metaLines = [
    `${isInvoice ? t.devisSuite.invoices.invoiceNumber : t.quote.fields.quoteNumber}: ${docNumber}`,
    documentData.referenceNumber
      ? `${t.quote.preview.reference}: ${documentData.referenceNumber}`
      : '',
    isInvoice && invoiceDoc?.sourceQuoteNumber
      ? `${t.devisSuite.invoices.sourceQuote}: ${invoiceDoc.sourceQuoteNumber}`
      : '',
    `${isInvoice ? t.devisSuite.invoices.invoiceDate : t.quote.preview.issuedOn}: ${issueDate}`,
    dueDate
      ? `${isInvoice ? t.devisSuite.invoices.dueDate : t.quote.preview.validUntil}: ${dueDate}`
      : '',
    documentData.projectName ? `${t.quote.preview.project}: ${documentData.projectName}` : '',
  ].filter(Boolean);
  doc.text(metaLines, pageWidth - margin, metaStartY, { align: 'right' });

  y = Math.max(leftBlockBottomY + 2, metaStartY + metaLines.length * 4.4 + 4, y + 18);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  // Client Bill To / Ship To
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(t.quote.preview.billTo, margin, y);
  doc.text(t.quote.preview.shipTo, margin + contentWidth / 2 + 4, y);
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(documentData.clientName || '—', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const billLines = documentData.billingAddress
    ? doc.splitTextToSize(documentData.billingAddress, contentWidth / 2 - 4)
    : [];
  if (billLines.length) {
    doc.text(billLines, margin, y + 4.8);
  }
  const shipAddressText = documentData.shippingAddress || documentData.billingAddress || '—';
  const shipLines = doc.splitTextToSize(shipAddressText, contentWidth / 2 - 4);
  if (shipLines.length) {
    doc.text(shipLines, margin + contentWidth / 2 + 4, y);
  }

  y += Math.max(billLines.length * 4.3 + 9, shipLines.length * 4.3 + 5, 13);

  // Items Table
  drawTableHeader();

  for (const item of totals.items) {
    const detailsLines = doc.splitTextToSize(item.details || '—', 78);
    const descLines = item.description ? doc.splitTextToSize(item.description, 78) : [];
    const detailsBlockH = detailsLines.length * 4.4;
    const descBlockH = descLines.length ? descLines.length * 3.9 + 1.2 : 0;
    const rowHeight = Math.max(9.5, detailsBlockH + descBlockH + 3.5);

    if (y + rowHeight > pageBottomY) {
      startNewPage(true);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text(detailsLines, margin + 2.5, y);

    if (descLines.length) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(descLines, margin + 2.5, y + detailsBlockH + 0.5);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(30, 41, 59);
    doc.text(`${item.quantity}${item.unit ? ` ${item.unit}` : ''}`, margin + 100, y, {
      align: 'right',
    });
    doc.text(formatCurrency(item.unitPrice, documentData.currency, language), margin + 128, y, {
      align: 'right',
    });
    doc.text(`${item.taxRate}%`, margin + 150, y, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.text(
      formatCurrency(item.lineTotal, documentData.currency, language),
      pageWidth - margin - 2.5,
      y,
      { align: 'right' }
    );

    y += rowHeight;
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y - 2, pageWidth - margin, y - 2);
  }

  // Totals & Tax Breakdown block (keep intact on a single page)
  y += 5;
  const totalRowsCount =
    3 +
    (totals.discountAmount > 0 ? 1 : 0) +
    (totals.shippingFee > 0 ? 1 : 0) +
    (totals.adjustmentAmount !== 0 ? 1 : 0) +
    (isInvoice ? 2 : 0);
  const breakdownLinesAll: string[] = [];
  for (const tb of totals.taxBreakdown) {
    const modeLabel = tb.taxMode === 'inclusive' ? t.quote.items.inclusive : t.quote.items.exclusive;
    const rawLine = `${tb.rate}% (${modeLabel}): ${formatCurrency(tb.taxAmount, documentData.currency, language)} on ${formatCurrency(tb.netBase, documentData.currency, language)}`;
    const wrapped = doc.splitTextToSize(rawLine, 94) as string[];
    breakdownLinesAll.push(...wrapped);
  }
  const breakdownHeight = Math.max(12, 6 + breakdownLinesAll.length * 4.2);
  const estimatedTotalsHeight = Math.max(breakdownHeight, totalRowsCount * 6.2 + 8);

  if (y + estimatedTotalsHeight > pageBottomY) {
    startNewPage(false);
  }

  const breakdownStartY = y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(t.quote.totals.calculationBreakdown, margin, breakdownStartY);
  let by = breakdownStartY + 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  for (const bLine of breakdownLinesAll) {
    doc.text(bLine, margin, by);
    by += 4.2;
  }

  const totalsX = pageWidth - margin - 78;
  const renderTotalRow = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10.5 : 9);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(label, totalsX, y);
    doc.text(value, pageWidth - margin - 2, y, { align: 'right' });
    y += bold ? 6.8 : 5.5;
  };

  renderTotalRow(
    t.quote.totals.subtotal,
    formatCurrency(totals.subtotal, documentData.currency, language)
  );
  if (totals.discountAmount > 0) {
    renderTotalRow(
      t.quote.totals.discount,
      `-${formatCurrency(totals.discountAmount, documentData.currency, language)}`
    );
  }
  renderTotalRow(
    t.quote.totals.taxTotal,
    formatCurrency(totals.taxTotal, documentData.currency, language)
  );
  if (totals.shippingFee > 0) {
    renderTotalRow(
      t.quote.totals.shippingFee,
      formatCurrency(totals.shippingFee, documentData.currency, language)
    );
  }
  if (totals.adjustmentAmount !== 0) {
    renderTotalRow(
      documentData.adjustmentLabel || t.quote.totals.adjustment,
      formatCurrency(totals.adjustmentAmount, documentData.currency, language)
    );
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(totalsX, y - 2, pageWidth - margin, y - 2);
  y += 3;
  renderTotalRow(
    t.quote.totals.grandTotal,
    formatCurrency(totals.grandTotal, documentData.currency, language),
    true
  );

  if (isInvoice && invoiceDoc) {
    renderTotalRow(
      t.devisSuite.invoices.amountPaid,
      `-${formatCurrency(invoiceDoc.amountPaid, documentData.currency, language)}`
    );
    const remaining = Math.max(0, totals.grandTotal - invoiceDoc.amountPaid);
    renderTotalRow(
      t.devisSuite.invoices.balanceDue,
      formatCurrency(remaining, documentData.currency, language),
      true
    );
  }

  y = Math.max(y, by);

  const renderPaginatedTextSection = (heading: string, textBody: string) => {
    const lines = doc.splitTextToSize(textBody, contentWidth) as string[];
    if (lines.length === 0) return;

    y += 5;
    if (y + 12 > pageBottomY) {
      startNewPage(false);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(heading, margin, y);
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(100, 116, 139);
    for (const line of lines) {
      if (y + 4.2 > pageBottomY) {
        startNewPage(false);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.4);
        doc.setTextColor(100, 116, 139);
      }
      doc.text(line, margin, y);
      y += 4.1;
    }
  };

  if (documentData.notes?.trim()) {
    renderPaginatedTextSection(t.quote.preview.notesHeading, documentData.notes.trim());
  }

  if (documentData.termsAndConditions?.trim()) {
    renderPaginatedTextSection(
      t.quote.preview.termsHeading,
      documentData.termsAndConditions.trim()
    );
  }

  if (documentData.attachments.length > 0) {
    const attText = documentData.attachments
      .map((a) => `${a.name}${a.downloadUrl ? ` (${a.downloadUrl})` : ''}`)
      .join('\n');
    renderPaginatedTextSection(t.quote.preview.attachmentsHeading, attText);
  }

  // Stamp clean A4 footer (Page X / Y) across all generated pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, pageHeight - 16, pageWidth - margin, pageHeight - 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const footerLeft = `${docHeading} · ${docNumber}${trimmedSellerName ? ` · ${trimmedSellerName}` : ''}`;
    doc.text(footerLeft, margin, pageHeight - 11);
    doc.text(
      `${t.quote.preview.pageLabel} ${p} / ${totalPages}`,
      pageWidth - margin,
      pageHeight - 11,
      { align: 'right' }
    );
  }

  doc.save(filename);
  return { method: 'jspdf' };
}

export async function exportQuoteToPdf(params: {
  quote: QuoteDocument;
  language: LanguageCode;
  t: TranslationDictionary;
}): Promise<{ method: 'electron' | 'jspdf' | 'print'; canceled?: boolean }> {
  return exportDocumentToPdf({
    documentData: params.quote,
    documentType: 'quote',
    language: params.language,
    t: params.t,
    sheetId: 'quote-print-sheet',
  });
}

export async function exportPaymentReceiptPdf(params: {
  payment: PaymentRecord;
  sellerName?: string;
  sellerDetails?: string;
  language: LanguageCode;
  t: TranslationDictionary;
  disablePrintRedirect?: boolean;
}): Promise<{ method: 'electron' | 'jspdf' | 'print'; canceled?: boolean }> {
  const { payment, sellerName, sellerDetails, language, t, disablePrintRedirect = false } = params;
  const filename = `${(payment.paymentNumber || 'payment').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;

  const bridge = getDesktopBridge();
  if (bridge) {
    await waitForSheetImagesAndFrame('payment-receipt-sheet');
    const result = await bridge.printToPdf(filename);
    return { method: 'electron', canceled: result.canceled };
  }

  const combinedText = [payment.clientName, sellerName, payment.reference, payment.notes].join(' ');
  if (!disablePrintRedirect && (language === 'ar' || hasArabicScript(combinedText))) {
    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    const startMs = performance.now();
    try {
      window.print();
    } catch {
      beforePrintFired = false;
    }
    const elapsedMs = performance.now() - startMs;
    window.removeEventListener('beforeprint', onBeforePrint);
    if (beforePrintFired || elapsedMs >= 50) {
      return { method: 'print' };
    }
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;
  let y = 22;

  const trimmedSellerName = (sellerName ?? '').trim();
  if (trimmedSellerName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text(trimmedSellerName, margin, y);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(5, 150, 105);
  doc.text(t.devisSuite.payments.receiptHeading, pageWidth - margin, y, { align: 'right' });

  const detailsY = trimmedSellerName ? y + 7 : y;
  let detailsHeight = 0;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  if (sellerDetails) {
    const sellerLines = doc.splitTextToSize(sellerDetails, 95);
    doc.text(sellerLines, margin, detailsY);
    detailsHeight = sellerLines.length * 4.5;
  }

  y = Math.max(detailsY + detailsHeight + 12, y + 24);
  doc.setFillColor(240, 253, 244);
  doc.rect(margin, y, pageWidth - margin * 2, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(6, 95, 70);
  doc.text(t.devisSuite.payments.amount, pageWidth / 2, y + 8, { align: 'center' });
  doc.setFontSize(18);
  doc.text(formatCurrency(payment.amount, payment.currency, language), pageWidth / 2, y + 18, {
    align: 'center',
  });

  y += 36;
  const rows: [string, string][] = [
    [t.devisSuite.payments.paymentNumber, payment.paymentNumber],
    [t.devisSuite.payments.paymentDate, payment.paymentDate],
    [t.quote.fields.clientName, payment.clientName],
    [t.devisSuite.invoices.invoiceNumber, payment.invoiceNumber],
    [t.devisSuite.payments.method, t.devisSuite.payments.methods[payment.method]],
    [t.devisSuite.payments.reference, payment.reference || '—'],
  ];

  for (const [label, val] of rows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, pageWidth - margin, y, { align: 'right' });
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + 3, pageWidth - margin, y + 3);
    y += 10;
  }

  if (payment.notes) {
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(t.devisSuite.payments.notes, margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.text(doc.splitTextToSize(payment.notes, pageWidth - margin * 2), margin, y);
  }

  doc.save(filename);
  return { method: 'jspdf' };
}

/**
 * Prints a quote or invoice sheet.
 * - Electron desktop: uses Chromium webContents.print({ printBackground: true }).
 * - Web: invokes window.print() synchronously inside the click activation; if suppressed
 *   by a sandboxed preview iframe, automatically generates & downloads the A4 PDF instead.
 */
export async function printDocumentSheet(params: {
  documentData: QuoteDocument | InvoiceDocument;
  documentType?: 'quote' | 'invoice';
  language: LanguageCode;
  t: TranslationDictionary;
  sheetId?: string;
}): Promise<{ method: 'electron' | 'browser' | 'pdf-fallback' | 'canceled'; error?: string }> {
  const {
    documentData,
    documentType = 'quote',
    language,
    t,
    sheetId = 'quote-print-sheet',
  } = params;

  const bridge = getDesktopBridge();
  if (bridge?.printPage) {
    await waitForSheetImagesAndFrame(sheetId);
    const res = await bridge.printPage();
    if (!res.ok) {
      return { method: 'canceled', error: res.error };
    }
    return { method: 'electron' };
  }

  let beforePrintFired = false;
  const onBeforePrint = () => {
    beforePrintFired = true;
  };
  window.addEventListener('beforeprint', onBeforePrint, { once: true });

  const startMs = performance.now();
  try {
    window.print();
  } catch {
    beforePrintFired = false;
  }
  const elapsedMs = performance.now() - startMs;
  window.removeEventListener('beforeprint', onBeforePrint);

  if (beforePrintFired || elapsedMs >= 50) {
    return { method: 'browser' };
  }

  await exportDocumentToPdf({
    documentData,
    documentType,
    language,
    t,
    sheetId,
    disablePrintRedirect: true,
  });
  return { method: 'pdf-fallback' };
}

export async function printPaymentReceiptSheet(params: {
  payment: PaymentRecord;
  sellerName?: string;
  sellerDetails?: string;
  language: LanguageCode;
  t: TranslationDictionary;
}): Promise<{ method: 'electron' | 'browser' | 'pdf-fallback' | 'canceled'; error?: string }> {
  const { payment, sellerName, sellerDetails, language, t } = params;
  const bridge = getDesktopBridge();
  if (bridge?.printPage) {
    await waitForSheetImagesAndFrame('payment-receipt-sheet');
    const res = await bridge.printPage();
    if (!res.ok) {
      return { method: 'canceled', error: res.error };
    }
    return { method: 'electron' };
  }

  let beforePrintFired = false;
  const onBeforePrint = () => {
    beforePrintFired = true;
  };
  window.addEventListener('beforeprint', onBeforePrint, { once: true });

  const startMs = performance.now();
  try {
    window.print();
  } catch {
    beforePrintFired = false;
  }
  const elapsedMs = performance.now() - startMs;
  window.removeEventListener('beforeprint', onBeforePrint);

  if (beforePrintFired || elapsedMs >= 50) {
    return { method: 'browser' };
  }

  await exportPaymentReceiptPdf({
    payment,
    sellerName,
    sellerDetails,
    language,
    t,
    disablePrintRedirect: true,
  });
  return { method: 'pdf-fallback' };
}
