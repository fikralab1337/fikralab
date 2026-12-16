import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowRight,
  ArrowRightLeft,
  Banknote,
  CalendarClock,
  CheckCircle2,
  FilePlus2,
  FileText,
  Package,
  ReceiptText,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatCurrency } from '../core/money';
import type {
  ClientRecord,
  CurrencyCode,
  DevisSubSection,
  InvoiceDocument,
  LanguageCode,
  PaymentRecord,
  QuoteDocument,
  ReusableItem,
} from '../core/types';
import { useI18n } from '../i18n';

interface DevisOverviewScreenProps {
  currency: CurrencyCode;
  quotes: QuoteDocument[];
  invoices: InvoiceDocument[];
  payments: PaymentRecord[];
  clients: ClientRecord[];
  libraryItems?: ReusableItem[];
  onSelectSubSection: (section: DevisSubSection) => void;
  onOpenQuote: (quoteId: string) => void;
  onOpenInvoice: (invoiceId: string) => void;
  onNewQuote: () => void;
  onNewInvoice: () => void;
  onOpenRecordPayment: (invoice?: InvoiceDocument | null) => void;
  onConvertToInvoice?: (quote: QuoteDocument) => void;
}

type PeriodFilter = 'all' | 'this_month' | 'last_30';

const LOCALE_MAP: Record<LanguageCode, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  ar: 'ar-MA',
};

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDaysIso(baseDate: Date, deltaDays: number): string {
  const copy = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + deltaDays);
  return toLocalIsoDate(copy);
}

const QUOTE_STATUS_TEXT: Record<QuoteDocument['status'], string> = {
  draft: 'text-slate-600 dark:text-slate-400',
  sent: 'text-blue-600 dark:text-blue-400',
  accepted: 'text-emerald-600 dark:text-emerald-400',
  declined: 'text-red-600 dark:text-red-400',
  expired: 'text-amber-600 dark:text-amber-400',
};

const INVOICE_STATUS_TEXT: Record<InvoiceDocument['status'], string> = {
  draft: 'text-slate-600 dark:text-slate-400',
  sent: 'text-blue-600 dark:text-blue-400',
  partially_paid: 'text-amber-600 dark:text-amber-400',
  paid: 'text-emerald-600 dark:text-emerald-400',
  overdue: 'text-red-600 dark:text-red-400',
  void: 'text-slate-400 dark:text-slate-500',
};

export function DevisOverviewScreen({
  currency,
  quotes,
  invoices,
  payments,
  clients,
  libraryItems = [],
  onSelectSubSection,
  onOpenQuote,
  onOpenInvoice,
  onNewQuote,
  onNewInvoice,
  onOpenRecordPayment,
  onConvertToInvoice,
}: DevisOverviewScreenProps) {
  const { t, language } = useI18n();
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode | null>(null);
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);

  const availableCurrencies = useMemo(() => {
    const set = new Set<CurrencyCode>([currency]);
    for (const q of quotes) set.add(q.currency);
    for (const inv of invoices) set.add(inv.currency);
    for (const pay of payments) set.add(pay.currency);
    return Array.from(set);
  }, [currency, quotes, invoices, payments]);

  const activeCurrency =
    selectedCurrency && availableCurrencies.includes(selectedCurrency)
      ? selectedCurrency
      : currency;

  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const thirtyDaysAgoIso = useMemo(() => shiftDaysIso(new Date(), -30), []);
  const sevenDaysAheadIso = useMemo(() => shiftDaysIso(new Date(), 7), []);
  const currentMonthKey = todayIso.slice(0, 7);

  const matchesPeriod = (isoDate: string): boolean => {
    if (period === 'all') return true;
    if (!isoDate) return false;
    if (period === 'this_month') return isoDate.slice(0, 7) === currentMonthKey;
    return isoDate >= thirtyDaysAgoIso;
  };

  const currencyQuotes = useMemo(
    () => quotes.filter((q) => q.currency === activeCurrency && matchesPeriod(q.quoteDate)),
    [quotes, activeCurrency, period, currentMonthKey, thirtyDaysAgoIso]
  );

  const currencyInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          inv.currency === activeCurrency &&
          inv.status !== 'void' &&
          matchesPeriod(inv.invoiceDate)
      ),
    [invoices, activeCurrency, period, currentMonthKey, thirtyDaysAgoIso]
  );

  const currencyPayments = useMemo(
    () => payments.filter((p) => p.currency === activeCurrency && matchesPeriod(p.paymentDate)),
    [payments, activeCurrency, period, currentMonthKey, thirtyDaysAgoIso]
  );

  const convertedQuoteIds = useMemo(() => {
    const set = new Set<string>();
    for (const inv of invoices) {
      if (inv.sourceQuoteId && inv.status !== 'void') {
        set.add(inv.sourceQuoteId);
      }
    }
    return set;
  }, [invoices]);

  // Core KPI metrics
  const openQuotes = useMemo(
    () => currencyQuotes.filter((q) => q.status === 'draft' || q.status === 'sent'),
    [currencyQuotes]
  );
  const pipelineTotal = useMemo(
    () => openQuotes.reduce((sum, q) => sum + (Number(q.grandTotal) || 0), 0),
    [openQuotes]
  );

  const acceptedQuotesCount = useMemo(
    () => currencyQuotes.filter((q) => q.status === 'accepted').length,
    [currencyQuotes]
  );
  const decidedQuotesCount = useMemo(
    () =>
      currencyQuotes.filter(
        (q) => q.status === 'accepted' || q.status === 'declined' || q.status === 'expired'
      ).length,
    [currencyQuotes]
  );
  const conversionRate =
    currencyQuotes.length > 0
      ? Math.round(
          (acceptedQuotesCount / Math.max(decidedQuotesCount || currencyQuotes.length, 1)) * 100
        )
      : 0;

  const invoicedTotal = useMemo(
    () => currencyInvoices.reduce((sum, inv) => sum + (Number(inv.grandTotal) || 0), 0),
    [currencyInvoices]
  );
  const invoiceCollectedTotal = useMemo(
    () => currencyInvoices.reduce((sum, inv) => sum + (Number(inv.amountPaid) || 0), 0),
    [currencyInvoices]
  );
  const outstandingTotal = useMemo(
    () => currencyInvoices.reduce((sum, inv) => sum + (Number(inv.balanceDue) || 0), 0),
    [currencyInvoices]
  );
  const collectionRate =
    invoicedTotal > 0
      ? Math.min(100, Math.round((invoiceCollectedTotal / invoicedTotal) * 100))
      : 0;

  const collectedPaymentsTotal = useMemo(
    () => currencyPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
    [currencyPayments]
  );

  const isInvoiceOverdue = (inv: InvoiceDocument) =>
    inv.status !== 'void' &&
    inv.status !== 'paid' &&
    inv.balanceDue > 0 &&
    (inv.status === 'overdue' || (inv.dueDate ? inv.dueDate < todayIso : false));

  const overdueInvoicesAll = useMemo(
    () =>
      invoices
        .filter((inv) => inv.currency === activeCurrency && isInvoiceOverdue(inv))
        .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '')),
    [invoices, activeCurrency, todayIso]
  );

  // Smart action queue (currency-agnostic or prioritized, displays each doc's real currency)
  const attentionQueue = useMemo(() => {
    const overdue = invoices
      .filter((inv) => isInvoiceOverdue(inv))
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
      .slice(0, 3);

    const readyToInvoice = quotes
      .filter((q) => q.status === 'accepted' && !convertedQuoteIds.has(q.id))
      .slice(0, 3);

    const expiringSoon = quotes
      .filter(
        (q) =>
          (q.status === 'draft' || q.status === 'sent') &&
          typeof q.expirationDate === 'string' &&
          q.expirationDate >= todayIso &&
          q.expirationDate <= sevenDaysAheadIso
      )
      .sort((a, b) => (a.expirationDate || '').localeCompare(b.expirationDate || ''))
      .slice(0, 2);

    return {
      overdue,
      readyToInvoice,
      expiringSoon,
      totalCount: overdue.length + readyToInvoice.length + expiringSoon.length,
    };
  }, [invoices, quotes, convertedQuoteIds, todayIso, sevenDaysAheadIso]);

  // Quote pipeline stages breakdown
  const pipelineStages = useMemo(() => {
    const stageKeys: Array<{
      key: string;
      label: string;
      barColor: string;
      textColor: string;
      items: QuoteDocument[];
    }> = [
      {
        key: 'draft',
        label: t.quote.status.draft,
        barColor: 'bg-slate-400 dark:bg-slate-500',
        textColor: 'text-slate-700 dark:text-slate-300',
        items: currencyQuotes.filter((q) => q.status === 'draft'),
      },
      {
        key: 'sent',
        label: t.quote.status.sent,
        barColor: 'bg-blue-600 dark:bg-blue-500',
        textColor: 'text-blue-700 dark:text-blue-400',
        items: currencyQuotes.filter((q) => q.status === 'sent'),
      },
      {
        key: 'accepted',
        label: t.quote.status.accepted,
        barColor: 'bg-emerald-600 dark:bg-emerald-500',
        textColor: 'text-emerald-700 dark:text-emerald-400',
        items: currencyQuotes.filter((q) => q.status === 'accepted'),
      },
      {
        key: 'closed',
        label: `${t.quote.status.declined} / ${t.quote.status.expired}`,
        barColor: 'bg-amber-500 dark:bg-amber-500',
        textColor: 'text-amber-700 dark:text-amber-400',
        items: currencyQuotes.filter((q) => q.status === 'declined' || q.status === 'expired'),
      },
    ];

    const totalVolume = currencyQuotes.reduce((s, q) => s + (Number(q.grandTotal) || 0), 0);
    return stageKeys.map((stage) => {
      const amount = stage.items.reduce((s, q) => s + (Number(q.grandTotal) || 0), 0);
      const pct = totalVolume > 0 ? Math.round((amount / totalVolume) * 100) : 0;
      return {
        ...stage,
        count: stage.items.length,
        amount,
        pct,
      };
    });
  }, [currencyQuotes, t]);

  // 6-month Quoted vs. Collected series
  const monthlySeries = useMemo(() => {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat(LOCALE_MAP[language] || 'en-US', {
      month: 'short',
    });

    const months: Array<{
      key: string;
      label: string;
      quoted: number;
      collected: number;
    }> = [];

    for (let offset = 5; offset >= 0; offset--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const quoted = quotes
        .filter((q) => q.currency === activeCurrency && q.quoteDate?.slice(0, 7) === key)
        .reduce((s, q) => s + (Number(q.grandTotal) || 0), 0);
      const collected = payments
        .filter((p) => p.currency === activeCurrency && p.paymentDate?.slice(0, 7) === key)
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);

      months.push({
        key,
        label: formatter.format(dt),
        quoted,
        collected,
      });
    }

    const maxVal = Math.max(
      1,
      ...months.flatMap((m) => [m.quoted, m.collected])
    );

    return { months, maxVal };
  }, [quotes, payments, activeCurrency, language]);

  // Top clients leaderboard (ranked by invoiced amount, fallback to quoted)
  const topClients = useMemo(() => {
    const map = new Map<
      string,
      { name: string; docs: number; invoiced: number; collected: number; quoted: number }
    >();

    for (const inv of currencyInvoices) {
      const name = (inv.clientName || '').trim();
      if (!name) continue;
      const key = inv.clientId || name.toLowerCase();
      const curr = map.get(key) ?? { name, docs: 0, invoiced: 0, collected: 0, quoted: 0 };
      curr.docs += 1;
      curr.invoiced += Number(inv.grandTotal) || 0;
      curr.collected += Number(inv.amountPaid) || 0;
      map.set(key, curr);
    }

    for (const q of currencyQuotes) {
      const name = (q.clientName || '').trim();
      if (!name) continue;
      const key = q.clientId || name.toLowerCase();
      const curr = map.get(key) ?? { name, docs: 0, invoiced: 0, collected: 0, quoted: 0 };
      curr.docs += 1;
      curr.quoted += Number(q.grandTotal) || 0;
      map.set(key, curr);
    }

    return Array.from(map.values())
      .sort((a, b) => b.invoiced + b.quoted - (a.invoiced + a.quoted))
      .slice(0, 4);
  }, [currencyInvoices, currencyQuotes]);

  const recentQuotes = useMemo(() => currencyQuotes.slice(0, 5), [currencyQuotes]);
  const recentInvoices = useMemo(() => currencyInvoices.slice(0, 5), [currencyInvoices]);

  const activeMonthDetail =
    monthlySeries.months.find((m) => m.key === hoveredMonthKey) ??
    monthlySeries.months[monthlySeries.months.length - 1];

  return (
    <div className="space-y-6">
      {/* Header & Smart Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 text-start">
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
            {t.devisSuite.overview.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t.devisSuite.overview.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Segmented Buttons */}
          <div
            role="group"
            aria-label={t.devisSuite.overview.allTime}
            className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-800"
          >
            {(
              [
                { id: 'all', label: t.devisSuite.overview.allTime },
                { id: 'this_month', label: t.devisSuite.overview.thisMonth },
                { id: 'last_30', label: t.devisSuite.overview.last30Days },
              ] as const
            ).map((opt) => {
              const active = period === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Currency Switcher (only shown if multiple currencies exist) */}
          {availableCurrencies.length > 1 && (
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-800">
              {availableCurrencies.map((code) => {
                const active = activeCurrency === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setSelectedCurrency(code)}
                    className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <motion.button
          type="button"
          onClick={() => onSelectSubSection('quotes')}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, delay: 0 }}
          whileHover={{ y: -1 }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 rounded-xl p-5 text-start transition-colors space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.devisSuite.overview.openQuotes}
            </span>
            <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {openQuotes.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {t.devisSuite.overview.pipelineValueLabel}:{' '}
            <span className="text-slate-700 dark:text-slate-200 font-medium">
              {formatCurrency(pipelineTotal, activeCurrency, language)}
            </span>
          </p>
        </motion.button>

        <motion.button
          type="button"
          onClick={() => onSelectSubSection('invoices')}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, delay: 0.04 }}
          whileHover={{ y: -1 }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 rounded-xl p-5 text-start transition-colors space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.devisSuite.overview.invoicedLabel} ({activeCurrency})
            </span>
            <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
            {formatCurrency(invoicedTotal, activeCurrency, language)}
          </p>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>{t.devisSuite.overview.collectionRateLabel}</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {collectionRate}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${collectionRate}%` }}
              />
            </div>
          </div>
        </motion.button>

        <motion.button
          type="button"
          onClick={() => onSelectSubSection('invoices')}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, delay: 0.08 }}
          whileHover={{ y: -1 }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 rounded-xl p-5 text-start transition-colors space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.devisSuite.overview.outstandingInvoices} ({activeCurrency})
            </span>
            <ReceiptText className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
            {formatCurrency(outstandingTotal, activeCurrency, language)}
          </p>
          <p className="text-xs font-mono tabular-nums truncate">
            {overdueInvoicesAll.length > 0 ? (
              <span className="text-red-600 dark:text-red-400 font-medium">
                {overdueInvoicesAll.length} · {t.devisSuite.overview.overdueTag}
              </span>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-400">
                {t.devisSuite.overview.attentionAllClear}
              </span>
            )}
          </p>
        </motion.button>

        <motion.button
          type="button"
          onClick={() => onSelectSubSection('payments')}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, delay: 0.12 }}
          whileHover={{ y: -1 }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 rounded-xl p-5 text-start transition-colors space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.devisSuite.overview.totalCollected} ({activeCurrency})
            </span>
            <ArrowDownCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
            {formatCurrency(collectedPaymentsTotal, activeCurrency, language)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {currencyPayments.length} {t.devisSuite.payments.paymentsCount} · {clients.length}{' '}
            {t.devisSuite.subNav.clients} · {libraryItems.length}{' '}
            {t.devisSuite.overview.articlesCountLabel}
          </p>
        </motion.button>
      </div>

      {/* Quick Actions Strip */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-start">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
          {t.devisSuite.overview.quickActions}
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={onNewQuote}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>{t.quote.actions.newQuote}</span>
          </motion.button>
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={onNewInvoice}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
          >
            <ReceiptText className="w-3.5 h-3.5" />
            <span>{t.devisSuite.overview.createInvoice}</span>
          </motion.button>
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => onOpenRecordPayment(null)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg transition-colors"
          >
            <ArrowDownCircle className="w-3.5 h-3.5" />
            <span>{t.devisSuite.overview.recordPayment}</span>
          </motion.button>
          <button
            type="button"
            onClick={() => onSelectSubSection('clients')}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{t.devisSuite.overview.createClient}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectSubSection('articles')}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <Package className="w-3.5 h-3.5" />
            <span>{t.devisSuite.overview.manageArticles}</span>
          </button>
        </div>
      </section>

      {/* Smart Action Queue */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-start">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.devisSuite.overview.attentionTitle}
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {attentionQueue.totalCount}
          </span>
        </div>

        {attentionQueue.totalCount === 0 ? (
          <div className="px-5 py-4 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t.devisSuite.overview.attentionAllClear}</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {attentionQueue.overdue.map((inv) => (
              <div
                key={`overdue-${inv.id}`}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                      {t.devisSuite.overview.overdueInvoicesTitle}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {inv.clientName} ·{' '}
                      <span className="font-mono tabular-nums">{inv.invoiceNumber}</span> ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatCurrency(inv.balanceDue, inv.currency, language)}
                      </span>{' '}
                      {inv.dueDate && (
                        <span className="text-slate-400 font-mono tabular-nums">
                          ({inv.dueDate})
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 ps-7 sm:ps-0">
                  <button
                    type="button"
                    onClick={() => onOpenRecordPayment(inv)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors"
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    <span>{t.devisSuite.overview.payAction}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInvoice(inv.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <span>{t.devisSuite.overview.reviewAction}</span>
                  </button>
                </div>
              </div>
            ))}

            {attentionQueue.readyToInvoice.map((q) => (
              <div
                key={`ready-${q.id}`}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <ArrowRightLeft className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                      {t.devisSuite.overview.readyToInvoiceTitle}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {q.clientName} ·{' '}
                      <span className="font-mono tabular-nums">{q.quoteNumber}</span> ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatCurrency(q.grandTotal, q.currency, language)}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 ps-7 sm:ps-0">
                  {onConvertToInvoice && (
                    <button
                      type="button"
                      onClick={() => onConvertToInvoice(q)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>{t.devisSuite.overview.convertAction}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenQuote(q.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <span>{t.devisSuite.overview.reviewAction}</span>
                  </button>
                </div>
              </div>
            ))}

            {attentionQueue.expiringSoon.map((q) => (
              <div
                key={`exp-${q.id}`}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      {t.devisSuite.overview.expiringQuotesTitle}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {q.clientName} ·{' '}
                      <span className="font-mono tabular-nums">{q.quoteNumber}</span> ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatCurrency(q.grandTotal, q.currency, language)}
                      </span>{' '}
                      · <span className="font-mono tabular-nums">{q.expirationDate}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 ps-7 sm:ps-0">
                  <button
                    type="button"
                    onClick={() => onOpenQuote(q.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <span>{t.devisSuite.overview.reviewAction}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Analytics Split Row: Pipeline & 6-Month Cash Flow + Top Clients */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Quote Pipeline & Invoice Settlement */}
        <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 text-start">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.devisSuite.overview.pipelineHeading}
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {t.devisSuite.overview.conversionRateLabel}:{' '}
              <strong className="text-slate-900 dark:text-slate-100">{conversionRate}%</strong>
            </span>
          </div>

          {/* Segmented Quote Pipeline Bar */}
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            {pipelineStages.map((stage) =>
              stage.pct > 0 ? (
                <div
                  key={stage.key}
                  style={{ width: `${stage.pct}%` }}
                  className={`${stage.barColor} h-full transition-all duration-300`}
                  title={`${stage.label}: ${formatCurrency(stage.amount, activeCurrency, language)}`}
                />
              ) : null
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pipelineStages.map((stage) => (
              <button
                key={stage.key}
                type="button"
                onClick={() => onSelectSubSection('quotes')}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-start transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-medium ${stage.textColor}`}>
                    {stage.label}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {stage.count}
                  </span>
                </div>
                <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                  {formatCurrency(stage.amount, activeCurrency, language)}
                </p>
              </button>
            ))}
          </div>

          {/* Invoice Collection Split Summary */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              <span>{t.devisSuite.overview.collectedLabel}</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                {formatCurrency(invoiceCollectedTotal, activeCurrency, language)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              <span>{t.devisSuite.overview.remainingLabel}</span>
              <span className="text-amber-700 dark:text-amber-400 font-semibold">
                {formatCurrency(outstandingTotal, activeCurrency, language)}
              </span>
            </div>
          </div>
        </section>

        {/* 6-Month Cash Flow & Top Clients */}
        <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 text-start">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.devisSuite.overview.cashFlowHeading} ({activeCurrency})
            </h3>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 dark:bg-blue-500" />
                <span>{t.devisSuite.overview.quotedSeries}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500" />
                <span>{t.devisSuite.overview.collectedSeries}</span>
              </span>
            </div>
          </div>

          {/* Interactive Month Readout */}
          {activeMonthDetail && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pb-2 border-b border-slate-100 dark:border-slate-800 font-mono tabular-nums">
              <span className="font-sans font-semibold text-slate-900 dark:text-slate-100">
                {activeMonthDetail.label}
              </span>
              <div className="flex flex-wrap items-center gap-4">
                <span>
                  {t.devisSuite.overview.quotedSeries}:{' '}
                  <strong className="text-blue-700 dark:text-blue-400">
                    {formatCurrency(activeMonthDetail.quoted, activeCurrency, language)}
                  </strong>
                </span>
                <span>
                  {t.devisSuite.overview.collectedSeries}:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(activeMonthDetail.collected, activeCurrency, language)}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {/* 6-Month Paired Vertical Bars */}
          <div className="grid grid-cols-6 gap-2 sm:gap-4 h-36 items-end pt-2">
            {monthlySeries.months.map((m) => {
              const quotedHeight = Math.max(4, Math.round((m.quoted / monthlySeries.maxVal) * 100));
              const collectedHeight = Math.max(
                4,
                Math.round((m.collected / monthlySeries.maxVal) * 100)
              );
              const isSelected = activeMonthDetail?.key === m.key;

              return (
                <button
                  key={m.key}
                  type="button"
                  onMouseEnter={() => setHoveredMonthKey(m.key)}
                  onFocus={() => setHoveredMonthKey(m.key)}
                  onClick={() => setHoveredMonthKey(m.key)}
                  className={`flex flex-col items-center justify-end h-full gap-1.5 rounded-lg px-1 py-1 transition-colors ${
                    isSelected
                      ? 'bg-slate-50 dark:bg-slate-800/70'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-1 sm:gap-1.5 px-1">
                    <div
                      className="w-2.5 sm:w-3.5 rounded-t-sm bg-blue-600/85 dark:bg-blue-500/85 transition-all duration-300"
                      style={{ height: `${m.quoted > 0 ? quotedHeight : 3}%` }}
                    />
                    <div
                      className="w-2.5 sm:w-3.5 rounded-t-sm bg-emerald-600/85 dark:bg-emerald-500/85 transition-all duration-300"
                      style={{ height: `${m.collected > 0 ? collectedHeight : 3}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate max-w-full">
                    {m.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Top Clients Leaderboard */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.devisSuite.overview.topClientsHeading}
              </h4>
              <button
                type="button"
                onClick={() => onSelectSubSection('clients')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                {t.devisSuite.subNav.clients}
              </button>
            </div>
            {topClients.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.devisSuite.overview.noClientActivity}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {topClients.map((client) => (
                  <div
                    key={client.name}
                    className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {client.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {client.docs} {t.devisSuite.overview.docsCountLabel}
                      </p>
                    </div>
                    <div className="text-end shrink-0 font-mono tabular-nums">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {formatCurrency(
                          client.invoiced > 0 ? client.invoiced : client.quoted,
                          activeCurrency,
                          language
                        )}
                      </p>
                      {client.collected > 0 && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(client.collected, activeCurrency, language)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Two-Column Recent Quotes & Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Quotes */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.devisSuite.overview.recentQuotes}
            </h3>
            <button
              type="button"
              onClick={() => onSelectSubSection('quotes')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              {t.quote.allQuotes}
            </button>
          </div>
          {recentQuotes.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.quote.noQuotesFound}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {recentQuotes.map((q) => {
                const canConvert =
                  Boolean(onConvertToInvoice) &&
                  q.status === 'accepted' &&
                  !convertedQuoteIds.has(q.id);
                return (
                  <div
                    key={q.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenQuote(q.id)}
                      className="flex-1 min-w-0 text-start space-y-0.5"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {q.clientName || '—'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                        {q.quoteNumber} · {q.quoteDate} ·{' '}
                        <span
                          className={`font-sans uppercase text-[11px] font-semibold ${QUOTE_STATUS_TEXT[q.status]}`}
                        >
                          {t.quote.status[q.status]}
                        </span>
                      </p>
                    </button>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {canConvert && (
                        <button
                          type="button"
                          onClick={() => onConvertToInvoice!(q)}
                          className="px-2 py-1 text-[11px] font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-md transition-colors"
                        >
                          {t.devisSuite.overview.convertAction}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenQuote(q.id)}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100"
                      >
                        <span>{formatCurrency(q.grandTotal, q.currency, language)}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 rtl:rotate-180" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Invoices */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.devisSuite.overview.recentInvoices}
            </h3>
            <button
              type="button"
              onClick={() => onSelectSubSection('invoices')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              {t.devisSuite.invoices.allInvoices}
            </button>
          </div>
          {recentInvoices.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.devisSuite.invoices.noInvoicesFound}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {recentInvoices.map((inv) => {
                const overdue = isInvoiceOverdue(inv);
                const canPay = inv.balanceDue > 0 && inv.status !== 'void';
                return (
                  <div
                    key={inv.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenInvoice(inv.id)}
                      className="flex-1 min-w-0 text-start space-y-0.5"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {inv.clientName || '—'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                        {inv.invoiceNumber} · {inv.invoiceDate} ·{' '}
                        <span
                          className={`font-sans uppercase text-[11px] font-semibold ${
                            overdue
                              ? 'text-red-600 dark:text-red-400'
                              : INVOICE_STATUS_TEXT[inv.status]
                          }`}
                        >
                          {overdue ? t.devisSuite.overview.overdueTag : t.devisSuite.invoices.status[inv.status]}
                        </span>
                      </p>
                    </button>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {canPay && (
                        <button
                          type="button"
                          onClick={() => onOpenRecordPayment(inv)}
                          className="px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-md transition-colors"
                        >
                          {t.devisSuite.overview.payAction}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(inv.id)}
                        className="text-end"
                      >
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          <span>{formatCurrency(inv.grandTotal, inv.currency, language)}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 rtl:rotate-180" />
                        </span>
                        {inv.balanceDue > 0 && inv.balanceDue < inv.grandTotal && (
                          <span className="block text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-400">
                            {t.devisSuite.overview.dueLabel}:{' '}
                            {formatCurrency(inv.balanceDue, inv.currency, language)}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
