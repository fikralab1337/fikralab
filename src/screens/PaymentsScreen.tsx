import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDownCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../core/money';
import { exportPaymentReceiptPdf, printPaymentReceiptSheet } from '../core/pdfExport';
import type {
  CurrencyCode,
  InvoiceDocument,
  PaymentMethod,
  PaymentRecord,
} from '../core/types';
import { useI18n } from '../i18n';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PaymentReceiptSheet } from '../components/PaymentReceiptSheet';

interface PaymentsScreenProps {
  payments: PaymentRecord[];
  invoices: InvoiceDocument[];
  currency: CurrencyCode;
  sellerName?: string;
  sellerDetails?: string;
  onOpenNewPayment: () => void;
  onEditPayment: (payment: PaymentRecord) => void;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onOpenInvoice: (invoiceId: string) => void;
}

export function PaymentsScreen({
  payments,
  invoices,
  currency,
  sellerName,
  sellerDetails,
  onOpenNewPayment,
  onEditPayment,
  onDeletePayment,
  onOpenInvoice,
}: PaymentsScreenProps) {
  const { t, language } = useI18n();
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(
    () => payments[0]?.id ?? null
  );
  const [mobilePane, setMobilePane] = useState<'list' | 'detail'>('list');
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [exporting, setExporting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (!selectedPaymentId && payments.length > 0) {
      setSelectedPaymentId(payments[0].id);
    } else if (selectedPaymentId && !payments.some((p) => p.id === selectedPaymentId)) {
      setSelectedPaymentId(payments[0]?.id ?? null);
    }
  }, [payments, selectedPaymentId]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (methodFilter !== 'all' && p.method !== methodFilter) return false;
      if (!q) return true;
      return [p.paymentNumber, p.invoiceNumber, p.clientName, p.reference]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q));
    });
  }, [payments, search, methodFilter]);

  const activePayment = useMemo(
    () => payments.find((p) => p.id === selectedPaymentId) ?? null,
    [payments, selectedPaymentId]
  );

  const totalReceived = useMemo(
    () =>
      payments
        .filter((p) => p.currency === currency)
        .reduce((acc, p) => acc + (Number(p.amount) || 0), 0),
    [payments, currency]
  );

  const paidInvoicesCount = useMemo(
    () => invoices.filter((inv) => inv.status === 'paid').length,
    [invoices]
  );

  const handleExportPdf = async () => {
    if (!activePayment) return;
    setExporting(true);
    setFeedback(null);
    try {
      await exportPaymentReceiptPdf({
        payment: activePayment,
        sellerName,
        sellerDetails,
        language,
        t,
      });
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    if (!activePayment) return;
    setFeedback(null);
    void printPaymentReceiptSheet({
      payment: activePayment,
      sellerName,
      sellerDetails,
      language,
      t,
    }).then((res) => {
      if (res.method === 'pdf-fallback') {
        setFeedback({ type: 'success', text: t.quote.actions.printFallbackNotice });
      } else if (res.method === 'canceled' && res.error) {
        setFeedback({ type: 'error', text: res.error });
      }
    });
  };

  const handleDelete = async () => {
    if (!activePayment) return;
    setDeleting(true);
    try {
      await onDeletePayment(activePayment.id);
      setDeleteConfirmOpen(false);
      setMobilePane('list');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row lg:h-[calc(100vh-4rem)] min-h-[calc(100vh-7rem)] bg-white dark:bg-slate-950 print:block print:h-auto print:min-h-0">
      {/* Left Master Pane */}
      <aside
        className={`no-print w-full lg:w-[340px] xl:w-[370px] shrink-0 border-e border-slate-200 dark:border-slate-800 flex flex-col bg-white dark:bg-slate-900 ${
          mobilePane === 'detail' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Top Bar: Method Filter & Add Button */}
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
              aria-label={t.devisSuite.payments.method}
              className="text-sm font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-600 min-w-0 flex-1"
            >
              <option value="all">{t.devisSuite.payments.allPayments}</option>
              {(['bank_transfer', 'cash', 'check', 'card', 'other'] as const).map((m) => (
                <option key={m} value={m}>
                  {t.devisSuite.payments.methods[m]}
                </option>
              ))}
            </select>

            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={onOpenNewPayment}
              title={t.devisSuite.payments.newPayment}
              aria-label={t.devisSuite.payments.newPayment}
              className="p-2 text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
            </motion.button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.devisSuite.payments.searchPayments}
              className="w-full ps-8 pe-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Compact KPI Strip */}
          <div className="grid grid-cols-2 gap-2 pt-1 text-start">
            <div className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {t.devisSuite.payments.totalReceived}
              </p>
              <p className="text-xs font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
                {formatCurrency(totalReceived, currency, language)}
              </p>
            </div>
            <div className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {t.devisSuite.payments.paidInvoices}
              </p>
              <p className="text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {paidInvoicesCount} · {payments.length} {t.devisSuite.payments.paymentsCount}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Payment List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {filteredPayments.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.devisSuite.payments.noPaymentsFound}
              </p>
              <button
                type="button"
                onClick={onOpenNewPayment}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.devisSuite.payments.newPayment}</span>
              </button>
            </div>
          ) : (
            filteredPayments.map((pay) => {
              const selected = pay.id === selectedPaymentId;
              return (
                <button
                  key={pay.id}
                  type="button"
                  onClick={() => {
                    setSelectedPaymentId(pay.id);
                    setMobilePane('detail');
                  }}
                  className={`w-full px-4 py-3 text-start transition-colors space-y-1 ${
                    selected
                      ? 'bg-blue-50/70 dark:bg-slate-800/90'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {pay.clientName}
                    </span>
                    <span className="text-sm font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                      {formatCurrency(pay.amount, pay.currency, language)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>{pay.paymentNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{pay.paymentDate}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <span>{t.devisSuite.payments.methods[pay.method]}</span>
                    <span className="font-mono text-blue-600 dark:text-blue-400">
                      {pay.invoiceNumber}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Detail Pane */}
      <div
        className={`flex-1 min-w-0 flex flex-col bg-slate-50 dark:bg-slate-950 overflow-y-auto print:flex! print:overflow-visible print:h-auto print:bg-white ${
          mobilePane === 'list' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {!activePayment ? (
          <div className="no-print flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
              <ArrowDownCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t.devisSuite.payments.noPaymentsFound}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                {t.devisSuite.masterList.selectPromptSub}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNewPayment}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.devisSuite.payments.newPayment}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Top Document Header & Action Toolbar */}
            <div className="no-print bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 space-y-3 sticky top-0 z-20">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobilePane('list')}
                    className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                    <span>{t.devisSuite.masterList.backToList}</span>
                  </button>
                  <h2 className="text-base sm:text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                    {activePayment.paymentNumber}
                  </h2>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onEditPayment(activePayment)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{t.common.edit}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t.quote.actions.print}</span>
                </button>

                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.quote.actions.exportPdf}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenInvoice(activePayment.invoiceId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{t.devisSuite.masterList.viewInvoice}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(true)}
                  aria-label={t.common.delete}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.common.delete}</span>
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 lg:p-8 space-y-4 print:p-0">
              {feedback && (
                <div
                  className={`no-print max-w-3xl mx-auto p-3.5 rounded-lg border text-sm flex items-center gap-2.5 text-start ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{feedback.text}</span>
                </div>
              )}
              <PaymentReceiptSheet
                payment={activePayment}
                sellerName={sellerName}
                sellerDetails={sellerDetails}
              />
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title={t.devisSuite.payments.confirmDeleteTitle}
        description={t.devisSuite.payments.confirmDeleteBody}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
