import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link2, Paperclip } from 'lucide-react';
import {
  getDisplayHostFromUrl,
  isSafeLegacyDataUrl,
  validateHttpsUrl,
} from '../core/documentMedia';
import { calculateQuoteTotals, formatBytes, formatCurrency, formatNumber } from '../core/money';
import { isElectronRuntime } from '../core/platform';
import type { InvoiceDocument, QuoteDocument, SessionAttachment } from '../core/types';
import { useI18n } from '../i18n';

interface QuotePreviewSheetProps {
  quote: QuoteDocument | InvoiceDocument;
  documentType?: 'quote' | 'invoice';
  showRibbon?: boolean;
  sheetId?: string;
  sessionAttachments?: SessionAttachment[];
}

interface PageSlice {
  showFullHeader: boolean;
  showContinuationHeader: boolean;
  showTableHeader: boolean;
  itemIndices: number[];
  showTotals: boolean;
  showNotes: boolean;
  showTermsHeading: boolean;
  termsLines: string[];
  showAttachments: boolean;
}

// 297mm A4 height minus 2x12mm margin = 273mm (~1032px at 96dpi).
// Reserve ~56px for page footer and bottom breathing room so pages never clip or spill a blank trailing sheet.
const PAGE_BODY_MAX_PX = 970;

function arePagesEqual(a: PageSlice[], b: PageSlice[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const p1 = a[i];
    const p2 = b[i];
    if (
      p1.showFullHeader !== p2.showFullHeader ||
      p1.showContinuationHeader !== p2.showContinuationHeader ||
      p1.showTableHeader !== p2.showTableHeader ||
      p1.showTotals !== p2.showTotals ||
      p1.showNotes !== p2.showNotes ||
      p1.showTermsHeading !== p2.showTermsHeading ||
      p1.showAttachments !== p2.showAttachments ||
      p1.itemIndices.length !== p2.itemIndices.length ||
      p1.termsLines.length !== p2.termsLines.length
    ) {
      return false;
    }
    for (let j = 0; j < p1.itemIndices.length; j += 1) {
      if (p1.itemIndices[j] !== p2.itemIndices[j]) return false;
    }
    for (let j = 0; j < p1.termsLines.length; j += 1) {
      if (p1.termsLines[j] !== p2.termsLines[j]) return false;
    }
  }
  return true;
}

export function QuotePreviewSheet({
  quote,
  documentType = 'quote',
  showRibbon = false,
  sheetId = 'quote-print-sheet',
  sessionAttachments = [],
}: QuotePreviewSheetProps) {
  const { t, language } = useI18n();
  const isDesktop = isElectronRuntime();

  const totals = useMemo(
    () =>
      calculateQuoteTotals({
        items: quote.items,
        discountType: quote.discountType,
        discountValue: quote.discountValue,
        shippingFee: quote.shippingFee,
        adjustmentType: quote.adjustmentType,
        adjustmentValue: quote.adjustmentValue,
      }),
    [
      quote.items,
      quote.discountType,
      quote.discountValue,
      quote.shippingFee,
      quote.adjustmentType,
      quote.adjustmentValue,
    ]
  );

  const isInvoice = documentType === 'invoice';
  const invoiceDoc = isInvoice ? (quote as InvoiceDocument) : null;
  const quoteDoc = !isInvoice ? (quote as QuoteDocument) : null;

  const docNumber = isInvoice ? invoiceDoc!.invoiceNumber : quoteDoc!.quoteNumber;
  const issueDate = isInvoice ? invoiceDoc!.invoiceDate : quoteDoc!.quoteDate;
  const dueDate = isInvoice ? invoiceDoc!.dueDate : quoteDoc!.expirationDate;
  const docHeading = isInvoice
    ? t.devisSuite.invoices.documentHeading
    : t.quote.preview.documentHeading;

  const statusLabel = isInvoice
    ? t.devisSuite.invoices.status[invoiceDoc!.status]
    : t.quote.status[quoteDoc!.status];

  const ribbonToneMap: Record<string, string> = {
    draft: 'bg-slate-500 text-white',
    sent: 'bg-blue-600 text-white',
    accepted: 'bg-emerald-600 text-white',
    paid: 'bg-emerald-600 text-white',
    partially_paid: 'bg-amber-600 text-white',
    overdue: 'bg-red-600 text-white',
    declined: 'bg-red-600 text-white',
    expired: 'bg-amber-600 text-white',
    void: 'bg-slate-700 text-white',
  };

  const trimmedNotes = (quote.notes ?? '').trim();
  const trimmedTerms = (quote.termsAndConditions ?? '').trim();
  const termsLines = useMemo(
    () => (trimmedTerms ? trimmedTerms.split('\n') : []),
    [trimmedTerms]
  );
  const hasAttachments = quote.attachments.length > 0 || sessionAttachments.length > 0;

  const [layoutTick, setLayoutTick] = useState(0);
  const bumpLayout = useCallback(() => {
    setLayoutTick((n) => n + 1);
  }, []);

  const [pages, setPages] = useState<PageSlice[]>(() => [
    {
      showFullHeader: true,
      showContinuationHeader: false,
      showTableHeader: true,
      itemIndices: totals.items.map((_, idx) => idx),
      showTotals: true,
      showNotes: Boolean(trimmedNotes),
      showTermsHeading: termsLines.length > 0,
      termsLines,
      showAttachments: hasAttachments,
    },
  ]);

  // Off-screen A4 width probe refs for exact pagination
  const introRef = useRef<HTMLDivElement | null>(null);
  const contHeaderRef = useRef<HTMLDivElement | null>(null);
  const tableHeadRef = useRef<HTMLTableSectionElement | null>(null);
  const itemRefs = useRef<(HTMLTableRowElement | null)[]>([]);
  const totalsRef = useRef<HTMLDivElement | null>(null);
  const notesRef = useRef<HTMLDivElement | null>(null);
  const termsHeadingRef = useRef<HTMLParagraphElement | null>(null);
  const termsLineRefs = useRef<(HTMLParagraphElement | null)[]>([]);
  const attachmentsRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const introH = introRef.current?.getBoundingClientRect().height || introRef.current?.offsetHeight || 0;
    const contH =
      contHeaderRef.current?.getBoundingClientRect().height ||
      contHeaderRef.current?.offsetHeight ||
      44;
    const theadH =
      tableHeadRef.current?.getBoundingClientRect().height ||
      tableHeadRef.current?.offsetHeight ||
      38;
    const totalsH =
      totalsRef.current?.getBoundingClientRect().height || totalsRef.current?.offsetHeight || 0;
    const notesH =
      notesRef.current?.getBoundingClientRect().height || notesRef.current?.offsetHeight || 0;
    const termsHeadingH =
      termsHeadingRef.current?.getBoundingClientRect().height ||
      termsHeadingRef.current?.offsetHeight ||
      20;
    const attachmentsH =
      attachmentsRef.current?.getBoundingClientRect().height ||
      attachmentsRef.current?.offsetHeight ||
      0;

    if (introH <= 0) {
      return;
    }

    const builtPages: PageSlice[] = [];
    const makePage = (fullHeader: boolean): PageSlice => ({
      showFullHeader: fullHeader,
      showContinuationHeader: !fullHeader,
      showTableHeader: false,
      itemIndices: [],
      showTotals: false,
      showNotes: false,
      showTermsHeading: false,
      termsLines: [],
      showAttachments: false,
    });

    let current = makePage(true);
    let used = introH;

    const pushCurrentAndStartNext = () => {
      builtPages.push(current);
      current = makePage(false);
      used = contH + 16;
    };

    // 1. Paginate Line Items
    if (totals.items.length > 0) {
      const firstItemEl = itemRefs.current[0];
      const firstItemH = firstItemEl?.getBoundingClientRect().height || firstItemEl?.offsetHeight || 48;

      if (used + 24 + theadH + firstItemH > PAGE_BODY_MAX_PX) {
        pushCurrentAndStartNext();
      } else {
        used += 24;
      }

      current.showTableHeader = true;
      used += theadH;

      for (let i = 0; i < totals.items.length; i += 1) {
        const rowEl = itemRefs.current[i];
        const rowH = rowEl?.getBoundingClientRect().height || rowEl?.offsetHeight || 48;
        if (current.itemIndices.length > 0 && used + rowH > PAGE_BODY_MAX_PX) {
          pushCurrentAndStartNext();
          current.showTableHeader = true;
          used += theadH;
        }
        current.itemIndices.push(i);
        used += rowH;
      }
    } else {
      current.showTableHeader = true;
      used += 24 + theadH;
    }

    // 2. Totals block (never split mid-totals)
    const totalsBlockNeed = totalsH + 24;
    if (used + totalsBlockNeed > PAGE_BODY_MAX_PX) {
      pushCurrentAndStartNext();
    } else {
      used += 24;
    }
    current.showTotals = true;
    used += totalsH;

    // 3. Notes, Terms & Attachments wrapper spacing
    const hasExtraFooterSection = Boolean(trimmedNotes) || termsLines.length > 0 || hasAttachments;
    let footerDividerUsed = false;
    const ensureFooterGap = () => {
      if (!footerDividerUsed) {
        used += 24;
        footerDividerUsed = true;
      }
    };

    if (hasExtraFooterSection) {
      if (trimmedNotes) {
        const gap = footerDividerUsed ? 14 : 24;
        if (used + gap + notesH > PAGE_BODY_MAX_PX) {
          pushCurrentAndStartNext();
          footerDividerUsed = true;
        } else {
          used += gap;
          footerDividerUsed = true;
        }
        current.showNotes = true;
        used += notesH;
      }

      if (termsLines.length > 0) {
        let headingPlaced = false;
        for (let i = 0; i < termsLines.length; i += 1) {
          const lineEl = termsLineRefs.current[i];
          const lineH = lineEl?.getBoundingClientRect().height || lineEl?.offsetHeight || 16;
          const gap = !footerDividerUsed ? 24 : !headingPlaced ? 14 : 0;
          const headH = !headingPlaced ? termsHeadingH + 4 : 0;

          if (
            used + gap + headH + lineH > PAGE_BODY_MAX_PX &&
            (current.itemIndices.length > 0 ||
              current.showTotals ||
              current.showNotes ||
              current.termsLines.length > 0)
          ) {
            pushCurrentAndStartNext();
            footerDividerUsed = true;
            current.showTermsHeading = true;
            headingPlaced = true;
            used += termsHeadingH + 4;
          } else {
            ensureFooterGap();
            if (!headingPlaced) {
              used += gap === 24 ? 0 : gap;
              current.showTermsHeading = true;
              headingPlaced = true;
              used += termsHeadingH + 4;
            }
          }

          current.termsLines.push(termsLines[i]);
          used += lineH;
        }
      }

      if (hasAttachments) {
        const gap = footerDividerUsed ? 14 : 24;
        if (used + gap + attachmentsH > PAGE_BODY_MAX_PX) {
          pushCurrentAndStartNext();
          footerDividerUsed = true;
        } else {
          used += gap;
          footerDividerUsed = true;
        }
        current.showAttachments = true;
      }
    }

    builtPages.push(current);

    setPages((prev) => (arePagesEqual(prev, builtPages) ? prev : builtPages));
  }, [
    totals,
    quote,
    documentType,
    language,
    trimmedNotes,
    termsLines,
    hasAttachments,
    sessionAttachments,
    layoutTick,
  ]);

  const renderTableColGroup = () => (
    <colgroup>
      <col className="w-[42%]" />
      <col className="w-[12%]" />
      <col className="w-[16%]" />
      <col className="w-[13%]" />
      <col className="w-[17%]" />
    </colgroup>
  );

  const renderTableHeaderRow = () => (
    <tr className="border-y border-slate-200 bg-slate-900 text-xs font-semibold text-white">
      <th className="py-2.5 px-3 text-start">{t.quote.preview.itemCol}</th>
      <th className="py-2.5 px-3 text-end">{t.quote.preview.qtyCol}</th>
      <th className="py-2.5 px-3 text-end">{t.quote.preview.unitPriceCol}</th>
      <th className="py-2.5 px-3 text-end">{t.quote.preview.taxCol}</th>
      <th className="py-2.5 px-3 text-end">{t.quote.preview.amountCol}</th>
    </tr>
  );

  const renderItemRow = (item: (typeof totals.items)[number]) => (
    <tr key={item.id}>
      <td className="py-2.5 px-3 align-top break-words">
        <p className="font-medium text-slate-900">{item.details || '—'}</p>
        {item.description && (
          <p className="text-xs text-slate-500 whitespace-pre-line mt-0.5">{item.description}</p>
        )}
      </td>
      <td className="py-2.5 px-3 text-end align-top font-mono tabular-nums text-slate-700 whitespace-nowrap">
        {formatNumber(item.quantity, language)}
        {item.unit ? ` ${item.unit}` : ''}
      </td>
      <td className="py-2.5 px-3 text-end align-top font-mono tabular-nums text-slate-700 whitespace-nowrap">
        {formatCurrency(item.unitPrice, quote.currency, language)}
      </td>
      <td className="py-2.5 px-3 text-end align-top font-mono tabular-nums text-slate-600 whitespace-nowrap">
        <span>{formatNumber(item.taxRate, language)}%</span>
        <span className="block text-[11px] text-slate-400">
          {item.taxMode === 'inclusive' ? t.quote.items.inclusive : t.quote.items.exclusive}
        </span>
      </td>
      <td className="py-2.5 px-3 text-end align-top font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
        {formatCurrency(item.lineTotal, quote.currency, language)}
      </td>
    </tr>
  );

  const renderFullIntro = () => (
    <div className="space-y-6">
      {/* Document Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-6 pb-5 border-b border-slate-200">
        <div className="space-y-3 text-start">
          {quote.companyLogoUrl ? (
            <img
              src={quote.companyLogoUrl}
              alt={quote.sellerName || 'Company Logo'}
              referrerPolicy="no-referrer"
              onLoad={bumpLayout}
              className="h-14 w-auto max-w-[200px] object-contain"
            />
          ) : null}
          {(quote.sellerName?.trim() || quote.sellerDetails) && (
            <div className="space-y-1">
              {quote.sellerName?.trim() ? (
                <h2 className="text-xl font-semibold text-slate-900">{quote.sellerName}</h2>
              ) : null}
              {quote.sellerDetails && (
                <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed max-w-sm">
                  {quote.sellerDetails}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="sm:text-end space-y-2 shrink-0">
          <p className="text-xl font-bold tracking-tight text-blue-700">{docHeading}</p>
          <dl className="space-y-1 text-xs text-slate-600">
            <div className="flex sm:justify-end gap-2">
              <dt className="text-slate-500">
                {isInvoice ? t.devisSuite.invoices.invoiceNumber : t.quote.fields.quoteNumber}:
              </dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">{docNumber}</dd>
            </div>
            {quote.referenceNumber && (
              <div className="flex sm:justify-end gap-2">
                <dt className="text-slate-500">{t.quote.preview.reference}:</dt>
                <dd className="font-mono text-slate-900 tabular-nums">{quote.referenceNumber}</dd>
              </div>
            )}
            {isInvoice && invoiceDoc?.sourceQuoteNumber && (
              <div className="flex sm:justify-end gap-2">
                <dt className="text-slate-500">{t.devisSuite.invoices.sourceQuote}:</dt>
                <dd className="font-mono text-slate-900 tabular-nums">
                  {invoiceDoc.sourceQuoteNumber}
                </dd>
              </div>
            )}
            <div className="flex sm:justify-end gap-2">
              <dt className="text-slate-500">
                {isInvoice ? t.devisSuite.invoices.invoiceDate : t.quote.preview.issuedOn}:
              </dt>
              <dd className="font-mono text-slate-900 tabular-nums">{issueDate}</dd>
            </div>
            {dueDate && (
              <div className="flex sm:justify-end gap-2">
                <dt className="text-slate-500">
                  {isInvoice ? t.devisSuite.invoices.dueDate : t.quote.preview.validUntil}:
                </dt>
                <dd className="font-mono text-slate-900 tabular-nums">{dueDate}</dd>
              </div>
            )}
            <div className="flex sm:justify-end gap-2">
              <dt className="text-slate-500">{t.quote.fields.status}:</dt>
              <dd className="font-medium text-slate-900">{statusLabel}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Client & Project Info */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-start">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">{t.quote.preview.billTo}</p>
          <p className="text-sm font-semibold text-slate-900">{quote.clientName || '—'}</p>
          {quote.billingAddress && (
            <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
              {quote.billingAddress}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">{t.quote.preview.shipTo}</p>
          <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
            {quote.shippingAddress || quote.billingAddress || '—'}
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">{t.quote.preview.project}</p>
          <p className="text-sm font-medium text-slate-900">{quote.projectName || '—'}</p>
          <p className="text-xs text-slate-500">
            {t.quote.fields.currency}:{' '}
            <span className="font-mono text-slate-800">{quote.currency}</span>
          </p>
        </div>
      </div>
    </div>
  );

  const renderContinuationHeader = () => (
    <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-bold text-blue-700 shrink-0">{docHeading}</span>
        <span className="text-slate-300" aria-hidden="true">
          ·
        </span>
        <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
          {docNumber}
        </span>
        {quote.clientName && (
          <>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-600 truncate">{quote.clientName}</span>
          </>
        )}
      </div>
      <span className="font-mono text-slate-500 shrink-0">{issueDate}</span>
    </div>
  );

  const renderTotalsSection = () => (
    <div className="a4-avoid-break flex flex-col sm:flex-row sm:justify-between gap-6 pt-4 border-t border-slate-200">
      <div className="space-y-1.5 text-xs text-slate-500 text-start max-w-sm">
        <p className="font-semibold text-slate-700">{t.quote.totals.calculationBreakdown}</p>
        {totals.taxBreakdown.map((tb) => (
          <p key={`${tb.rate}-${tb.taxMode}`} className="font-mono tabular-nums">
            {formatNumber(tb.rate, language)}% (
            {tb.taxMode === 'inclusive' ? t.quote.items.inclusive : t.quote.items.exclusive}):{' '}
            {formatCurrency(tb.taxAmount, quote.currency, language)} on{' '}
            {formatCurrency(tb.netBase, quote.currency, language)}
          </p>
        ))}
      </div>

      <dl className="w-full sm:w-80 space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-slate-600">{t.quote.totals.subtotal}</dt>
          <dd className="font-mono tabular-nums text-slate-900">
            {formatCurrency(totals.subtotal, quote.currency, language)}
          </dd>
        </div>

        {totals.discountAmount > 0 && (
          <div className="flex items-center justify-between text-slate-600">
            <dt>
              {t.quote.totals.discount}
              {quote.discountType === 'percent' ? ` (${quote.discountValue}%)` : ''}
            </dt>
            <dd className="font-mono tabular-nums text-red-700">
              -{formatCurrency(totals.discountAmount, quote.currency, language)}
            </dd>
          </div>
        )}

        <div className="flex items-center justify-between">
          <dt className="text-slate-600">{t.quote.totals.taxTotal}</dt>
          <dd className="font-mono tabular-nums text-slate-900">
            {formatCurrency(totals.taxTotal, quote.currency, language)}
          </dd>
        </div>

        {totals.shippingFee > 0 && (
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">{t.quote.totals.shippingFee}</dt>
            <dd className="font-mono tabular-nums text-slate-900">
              {formatCurrency(totals.shippingFee, quote.currency, language)}
            </dd>
          </div>
        )}

        {totals.adjustmentAmount !== 0 && (
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">
              {quote.adjustmentLabel || t.quote.totals.adjustment}
              {quote.adjustmentType === 'percent' ? ` (${quote.adjustmentValue}%)` : ''}
            </dt>
            <dd className="font-mono tabular-nums text-slate-900">
              {formatCurrency(totals.adjustmentAmount, quote.currency, language)}
            </dd>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-slate-300 text-base font-bold">
          <dt className="text-slate-900">{t.quote.totals.grandTotal}</dt>
          <dd className="font-mono tabular-nums text-blue-700">
            {formatCurrency(totals.grandTotal, quote.currency, language)}
          </dd>
        </div>

        {isInvoice && invoiceDoc && (
          <>
            <div className="flex items-center justify-between text-xs pt-1 text-emerald-700">
              <dt>{t.devisSuite.invoices.amountPaid}</dt>
              <dd className="font-mono tabular-nums">
                -{formatCurrency(invoiceDoc.amountPaid, quote.currency, language)}
              </dd>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
              <dt>{t.devisSuite.invoices.balanceDue}</dt>
              <dd className="font-mono tabular-nums">
                {formatCurrency(
                  Math.max(0, totals.grandTotal - invoiceDoc.amountPaid),
                  quote.currency,
                  language
                )}
              </dd>
            </div>
          </>
        )}
      </dl>
    </div>
  );

  const renderNotesBlock = () =>
    trimmedNotes ? (
      <div className="space-y-1 text-start">
        <p className="text-xs font-semibold text-slate-700">{t.quote.preview.notesHeading}</p>
        <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">{trimmedNotes}</p>
      </div>
    ) : null;

  const renderAttachmentsBlock = () =>
    hasAttachments ? (
      <div className="space-y-1.5 text-start">
        <p className="text-xs font-semibold text-slate-700">
          {t.quote.preview.attachmentsHeading}
        </p>
        <ul className="space-y-1">
          {quote.attachments.map((att) => {
            const safeHttps = validateHttpsUrl(att.downloadUrl);
            const isLegacyData = !safeHttps && isSafeLegacyDataUrl(att.downloadUrl);
            const displayHost = safeHttps ? getDisplayHostFromUrl(safeHttps) : null;

            return (
              <li key={att.id} className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                {safeHttps ? (
                  <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                {safeHttps && !isDesktop ? (
                  <a
                    href={safeHttps}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-700 underline underline-offset-2"
                  >
                    {att.name}
                  </a>
                ) : (
                  <span className="font-medium text-slate-800">{att.name}</span>
                )}
                {displayHost && (
                  <span className="text-slate-400 font-mono break-all">({safeHttps})</span>
                )}
                {isLegacyData && att.size > 0 && (
                  <span className="text-slate-400 font-mono">({formatBytes(att.size)})</span>
                )}
                {!safeHttps && !isLegacyData && (
                  <span className="text-amber-700 text-[11px]">
                    ({t.quote.attachments.invalidLinkBadge})
                  </span>
                )}
              </li>
            );
          })}
          {sessionAttachments.map((tmp) => (
            <li key={tmp.id} className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-medium text-slate-800">{tmp.name}</span>
              {tmp.size > 0 && (
                <span className="text-slate-400 font-mono">({formatBytes(tmp.size)})</span>
              )}
              <span className="text-[11px] text-amber-700">· {t.quote.attachments.tempBadge}</span>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  const totalPages = pages.length;

  return (
    <div id={sheetId} className="print-only-container space-y-6 print:space-y-0">
      {/* Off-screen fixed A4 printable width probe (186mm = 210mm - 2*12mm margin) */}
      <div
        aria-hidden="true"
        className="no-print fixed -left-[9999px] top-0 w-[186mm] pointer-events-none opacity-0 text-slate-900 bg-white"
      >
        <div ref={introRef}>{renderFullIntro()}</div>
        <div ref={contHeaderRef}>{renderContinuationHeader()}</div>

        <table className="w-full table-fixed text-sm border-collapse text-start">
          {renderTableColGroup()}
          <thead ref={tableHeadRef}>{renderTableHeaderRow()}</thead>
          <tbody className="divide-y divide-slate-100">
            {totals.items.map((item, idx) => (
              <tr
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
              >
                <td className="py-2.5 px-3 align-top break-words">
                  <p className="font-medium text-slate-900">{item.details || '—'}</p>
                  {item.description && (
                    <p className="text-xs text-slate-500 whitespace-pre-line mt-0.5">
                      {item.description}
                    </p>
                  )}
                </td>
                <td className="py-2.5 px-3 text-end align-top font-mono tabular-nums whitespace-nowrap">
                  {formatNumber(item.quantity, language)}
                  {item.unit ? ` ${item.unit}` : ''}
                </td>
                <td className="py-2.5 px-3 text-end align-top font-mono tabular-nums whitespace-nowrap">
                  {formatCurrency(item.unitPrice, quote.currency, language)}
                </td>
                <td className="py-2.5 px-3 text-end align-top font-mono tabular-nums whitespace-nowrap">
                  <span>{formatNumber(item.taxRate, language)}%</span>
                  <span className="block text-[11px]">
                    {item.taxMode === 'inclusive'
                      ? t.quote.items.inclusive
                      : t.quote.items.exclusive}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-end align-top font-mono font-semibold tabular-nums whitespace-nowrap">
                  {formatCurrency(item.lineTotal, quote.currency, language)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div ref={totalsRef}>{renderTotalsSection()}</div>
        {trimmedNotes && <div ref={notesRef}>{renderNotesBlock()}</div>}

        {termsLines.length > 0 && (
          <div className="space-y-1 text-start">
            <p ref={termsHeadingRef} className="text-xs font-semibold text-slate-700">
              {t.quote.preview.termsHeading}
            </p>
            {termsLines.map((line, idx) => (
              <p
                key={`probe-term-${idx}`}
                ref={(el) => {
                  termsLineRefs.current[idx] = el;
                }}
                className="text-xs text-slate-600 leading-relaxed min-h-[1rem]"
              >
                {line || '\u00A0'}
              </p>
            ))}
          </div>
        )}

        {hasAttachments && <div ref={attachmentsRef}>{renderAttachmentsBlock()}</div>}
      </div>

      {/* Rendered A4 Paper Sheets */}
      {pages.map((page, pageIdx) => {
        const isLastPage = pageIdx === totalPages - 1;
        const hasFooterContent =
          page.showNotes || page.termsLines.length > 0 || page.showAttachments;

        return (
          <div key={`a4-sheet-${pageIdx}`} className="space-y-2 print:space-y-0">
            {pageIdx > 0 && (
              <div className="no-print max-w-[210mm] mx-auto flex items-center justify-between px-1 text-[11px] font-mono text-slate-400 dark:text-slate-500">
                <span>
                  A4 · {t.quote.preview.pageLabel} {pageIdx + 1} / {totalPages}
                </span>
                <span>{docNumber}</span>
              </div>
            )}

            <article
              className={`a4-page-sheet relative overflow-hidden bg-white text-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-[12mm] w-full max-w-[210mm] md:min-h-[297mm] mx-auto flex flex-col justify-between gap-6 shadow-xs ${
                !isLastPage ? 'a4-page-break' : ''
              }`}
            >
              {/* Status Corner Ribbon strictly on Page 1 */}
              {showRibbon && pageIdx === 0 && (
                <div
                  className={`no-print-ribbon pointer-events-none select-none absolute top-4 -start-9 w-36 py-1 text-center text-[11px] font-semibold tracking-wide -rotate-45 rtl:rotate-45 shadow-xs ${
                    ribbonToneMap[quote.status] || 'bg-slate-600 text-white'
                  }`}
                >
                  {statusLabel}
                </div>
              )}

              <div className="space-y-6">
                {page.showFullHeader && renderFullIntro()}
                {page.showContinuationHeader && renderContinuationHeader()}

                {page.showTableHeader && (
                  <div className="overflow-x-auto">
                    <table className="w-full table-fixed min-w-[540px] sm:min-w-0 text-sm border-collapse text-start">
                      {renderTableColGroup()}
                      <thead>{renderTableHeaderRow()}</thead>
                      <tbody className="divide-y divide-slate-100">
                        {page.itemIndices.map((itemIndex) =>
                          renderItemRow(totals.items[itemIndex])
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {page.showTotals && renderTotalsSection()}

                {hasFooterContent && (
                  <div className="pt-5 border-t border-slate-200 space-y-3.5 text-start">
                    {page.showNotes && renderNotesBlock()}

                    {page.termsLines.length > 0 && (
                      <div className="space-y-1">
                        {page.showTermsHeading && (
                          <p className="text-xs font-semibold text-slate-700">
                            {t.quote.preview.termsHeading}
                          </p>
                        )}
                        <div className="space-y-0.5">
                          {page.termsLines.map((line, lIdx) => (
                            <p
                              key={`page-${pageIdx}-term-${lIdx}`}
                              className="text-xs text-slate-600 leading-relaxed min-h-[1rem]"
                            >
                              {line || '\u00A0'}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    {page.showAttachments && renderAttachmentsBlock()}
                  </div>
                )}
              </div>

              {/* Clean A4 Paper Footer */}
              <footer className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4 text-[11px] text-slate-400 font-mono tabular-nums">
                <span className="truncate">
                  {docHeading} · {docNumber}
                  {quote.sellerName?.trim() ? ` · ${quote.sellerName.trim()}` : ''}
                </span>
                <span className="shrink-0">
                  {t.quote.preview.pageLabel} {pageIdx + 1} / {totalPages}
                </span>
              </footer>
            </article>
          </div>
        );
      })}
    </div>
  );
}
