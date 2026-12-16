import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, X } from 'lucide-react';
import { formatCurrency } from '../core/money';
import { createBlankPayment, generatePaymentNumber } from '../core/quoteUtils';
import {
  FIELD_LIMITS,
  type InvoiceDocument,
  type PaymentMethod,
  type PaymentRecord,
} from '../core/types';
import { useI18n } from '../i18n';

interface RecordPaymentModalProps {
  open: boolean;
  ownerId: string;
  invoices: InvoiceDocument[];
  preselectedInvoice?: InvoiceDocument | null;
  editingPayment?: PaymentRecord | null;
  onClose: () => void;
  onSavePayment: (payment: PaymentRecord, isNew: boolean) => Promise<void>;
}

const PAYMENT_METHODS: PaymentMethod[] = ['bank_transfer', 'cash', 'check', 'card', 'other'];

export function RecordPaymentModal({
  open,
  ownerId,
  invoices,
  preselectedInvoice,
  editingPayment,
  onClose,
  onSavePayment,
}: RecordPaymentModalProps) {
  const { t, language } = useI18n();
  const isNew = !editingPayment;

  const [form, setForm] = useState<PaymentRecord>(() =>
    createBlankPayment({ ownerId, invoice: preselectedInvoice ?? undefined })
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingPayment) {
      setForm({ ...editingPayment });
      return;
    }
    const fallbackInvoice =
      preselectedInvoice ??
      invoices.find((inv) => inv.balanceDue > 0 && inv.status !== 'void') ??
      invoices[0];
    setForm(createBlankPayment({ ownerId, invoice: fallbackInvoice }));
  }, [open, ownerId, preselectedInvoice, editingPayment, invoices]);

  if (!open) return null;

  const selectedInvoice = invoices.find((inv) => inv.id === form.invoiceId);

  const handleInvoiceChange = (invoiceId: string) => {
    const inv = invoices.find((item) => item.id === invoiceId);
    if (!inv) return;
    setForm((prev) => ({
      ...prev,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      clientId: inv.clientId ?? '',
      clientName: inv.clientName,
      currency: inv.currency,
      amount: Math.max(0, Number((inv.balanceDue ?? inv.grandTotal).toFixed(2))),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.invoiceId) {
      setError(t.devisSuite.payments.invoiceRequired);
      return;
    }
    if (!form.amount || form.amount <= 0) {
      setError(t.devisSuite.payments.amountRequired);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSavePayment(form, isNew);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto text-start shadow-lg"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {isNew ? t.devisSuite.payments.newPayment : t.devisSuite.payments.editPayment}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.devisSuite.payments.selectInvoice} *
            </label>
            {invoices.length === 0 && isNew ? (
              <p className="text-xs text-amber-700 dark:text-amber-400 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                {t.devisSuite.payments.noInvoicesAvailable}
              </p>
            ) : (
              <select
                value={form.invoiceId}
                disabled={!isNew || Boolean(preselectedInvoice)}
                onChange={(e) => handleInvoiceChange(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-65"
              >
                <option value="">{t.devisSuite.payments.selectInvoicePlaceholder}</option>
                {invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} — {inv.clientName} (
                    {formatCurrency(inv.balanceDue, inv.currency, language)})
                  </option>
                ))}
              </select>
            )}
            {selectedInvoice && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {t.quote.totals.grandTotal}:{' '}
                {formatCurrency(selectedInvoice.grandTotal, selectedInvoice.currency, language)} ·{' '}
                {t.devisSuite.invoices.balanceDue}:{' '}
                {formatCurrency(selectedInvoice.balanceDue, selectedInvoice.currency, language)}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.devisSuite.payments.paymentNumber} *
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.paymentNumber}
                value={form.paymentNumber}
                onChange={(e) => setForm({ ...form, paymentNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => setForm({ ...form, paymentNumber: generatePaymentNumber() })}
                title={t.quote.fields.regenerateNumber}
                className="p-2 text-slate-500 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.devisSuite.payments.paymentDate} *
            </label>
            <input
              type="date"
              required
              value={form.paymentDate}
              onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.devisSuite.payments.amount} ({form.currency}) *
            </label>
            <input
              type="number"
              required
              min={0.01}
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.devisSuite.payments.method} *
            </label>
            <select
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethod })}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {t.devisSuite.payments.methods[m]}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.devisSuite.payments.reference}
            </label>
            <input
              type="text"
              maxLength={120}
              value={form.reference ?? ''}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.devisSuite.payments.notes}
            </label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.notes}
              value={form.notes ?? ''}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            disabled={saving || (isNew && invoices.length === 0)}
            aria-busy={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors"
          >
            {saving ? t.quote.actions.saving : t.common.save}
          </button>
        </div>
      </motion.form>
    </div>
  );
}
