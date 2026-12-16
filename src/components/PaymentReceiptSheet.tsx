import { CheckCircle2 } from 'lucide-react';
import { formatCurrency } from '../core/money';
import type { PaymentRecord } from '../core/types';
import { useI18n } from '../i18n';

interface PaymentReceiptSheetProps {
  payment: PaymentRecord;
  sellerName?: string;
  sellerDetails?: string;
}

export function PaymentReceiptSheet({
  payment,
  sellerName,
  sellerDetails,
}: PaymentReceiptSheetProps) {
  const { t, language } = useI18n();

  return (
    <div
      id="payment-receipt-sheet"
      className="print-only-container bg-white text-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-10 max-w-3xl mx-auto space-y-8 shadow-xs"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="space-y-1 text-start">
          {sellerName?.trim() ? (
            <h2 className="text-xl font-semibold text-slate-900">
              {sellerName}
            </h2>
          ) : null}
          {sellerDetails && (
            <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed max-w-sm">
              {sellerDetails}
            </p>
          )}
        </div>

        <div className="sm:text-end space-y-1">
          <p className="text-lg font-bold tracking-tight text-emerald-700">
            {t.devisSuite.payments.receiptHeading}
          </p>
          <p className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
            #{payment.paymentNumber}
          </p>
        </div>
      </div>

      {/* Paid Amount Highlight */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 text-center space-y-1.5">
        <div className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700">
          <CheckCircle2 className="w-4 h-4" />
          <span>{t.devisSuite.payments.amount}</span>
        </div>
        <p className="text-3xl font-bold font-mono tabular-nums text-emerald-900">
          {formatCurrency(payment.amount, payment.currency, language)}
        </p>
      </div>

      {/* Payment Details */}
      <dl className="divide-y divide-slate-100 text-sm text-start">
        <div className="py-3 flex items-center justify-between gap-4">
          <dt className="text-slate-500">{t.devisSuite.payments.paymentDate}</dt>
          <dd className="font-mono font-medium text-slate-900 tabular-nums">
            {payment.paymentDate}
          </dd>
        </div>
        <div className="py-3 flex items-center justify-between gap-4">
          <dt className="text-slate-500">{t.quote.fields.clientName}</dt>
          <dd className="font-semibold text-slate-900">{payment.clientName}</dd>
        </div>
        <div className="py-3 flex items-center justify-between gap-4">
          <dt className="text-slate-500">{t.devisSuite.invoices.invoiceNumber}</dt>
          <dd className="font-mono font-semibold text-blue-700 tabular-nums">
            {payment.invoiceNumber}
          </dd>
        </div>
        <div className="py-3 flex items-center justify-between gap-4">
          <dt className="text-slate-500">{t.devisSuite.payments.method}</dt>
          <dd className="font-medium text-slate-900">
            {t.devisSuite.payments.methods[payment.method]}
          </dd>
        </div>
        {payment.reference && (
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-500">{t.devisSuite.payments.reference}</dt>
            <dd className="font-mono text-slate-900">{payment.reference}</dd>
          </div>
        )}
      </dl>

      {payment.notes && (
        <div className="pt-4 border-t border-slate-200 space-y-1 text-start">
          <p className="text-xs font-semibold text-slate-700">{t.devisSuite.payments.notes}</p>
          <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
            {payment.notes}
          </p>
        </div>
      )}
    </div>
  );
}
