import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  CloudOff,
  Code2,
  Download,
  FileCheck2,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Monitor,
  Package,
  Plus,
  QrCode,
  ReceiptText,
  RefreshCw,
  Scissors,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { formatCurrency } from '../core/money';
import { isElectronRuntime } from '../core/platform';
import { loadSavedQrCodes } from '../core/qrStorage';
import { loadUserResumes } from '../core/resumeStorage';
import {
  isWorkspaceAdmin,
  TOOL_ID_TO_ROUTE,
  type AppRoute,
  type ClientRecord,
  type CurrencyCode,
  type DevisSubSection,
  type InvoiceDocument,
  type LanguageCode,
  type MicroTool,
  type PaymentRecord,
  type QuoteDocument,
  type ReusableItem,
  type ToolCategory,
  type UserProfile,
} from '../core/types';
import { useI18n } from '../i18n';

interface DashboardScreenProps {
  user: UserProfile;
  quotes: QuoteDocument[];
  invoices: InvoiceDocument[];
  payments: PaymentRecord[];
  clients: ClientRecord[];
  libraryItems: ReusableItem[];
  tools: MicroTool[];
  loading: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  syncingNow: boolean;
  onSyncNow: () => void;
  onNavigate: (route: AppRoute) => void;
  onSelectDevisSection: (section: DevisSubSection) => void;
  onOpenQuote: (quoteId: string) => void;
  onOpenInvoice: (invoiceId: string) => void;
  onNewQuote: () => void;
  onNewInvoice: () => void;
  onRecordPayment: (invoice?: InvoiceDocument | null) => void;
}

type ChartRange = '6m' | '12m';
type BreakdownTab = 'billing' | 'assets';
type ToolFilter = 'all' | ToolCategory;

const LOCALE_MAP: Record<LanguageCode, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  ar: 'ar-MA',
};

interface ToolVisualMeta {
  route: AppRoute;
  icon: React.ReactNode;
  iconBg: string;
  offlineCapable: boolean;
  highlightBadge?: string;
}

const TOOL_VISUAL_META: Record<string, ToolVisualMeta> = {
  'quote-builder': {
    route: 'quote-builder',
    icon: <FileText className="w-5 h-5" />,
    iconBg: 'bg-amber-500/12 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
    offlineCapable: true,
  },
  'cv-builder': {
    route: 'cv-builder',
    icon: <FileCheck2 className="w-5 h-5" />,
    iconBg: 'bg-indigo-500/12 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
    offlineCapable: true,
  },
  'finance-factoring': {
    route: 'dashboard',
    icon: <Banknote className="w-5 h-5" />,
    iconBg: 'bg-slate-500/12 text-slate-600 dark:bg-slate-500/15 dark:text-slate-400',
    offlineCapable: true,
  },
  'image-studio': {
    route: 'image-studio',
    icon: <ImageIcon className="w-5 h-5" />,
    iconBg: 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
    offlineCapable: true,
  },
  'media-downloader': {
    route: 'media-downloader',
    icon: <Download className="w-5 h-5" />,
    iconBg: 'bg-cyan-500/12 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-400',
    offlineCapable: false,
  },
  'qr-generator': {
    route: 'qr-studio',
    icon: <QrCode className="w-5 h-5" />,
    iconBg: 'bg-emerald-500/12 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
    offlineCapable: true,
  },
  'pdf-utilities': {
    route: 'pdf-studio',
    icon: <Scissors className="w-5 h-5" />,
    iconBg: 'bg-orange-500/12 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400',
    offlineCapable: true,
    highlightBadge: '37+',
  },
  'security-studio': {
    route: 'security-studio',
    icon: <KeyRound className="w-5 h-5" />,
    iconBg: 'bg-violet-500/12 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400',
    offlineCapable: true,
    highlightBadge: '241+',
  },
  'developer-studio': {
    route: 'developer-studio',
    icon: <Code2 className="w-5 h-5" />,
    iconBg: 'bg-sky-500/12 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
    offlineCapable: true,
    highlightBadge: '140+',
  },
};

const QUOTE_STATUS_COLOR: Record<QuoteDocument['status'], string> = {
  draft: 'text-slate-600 dark:text-slate-400',
  sent: 'text-sky-600 dark:text-sky-400',
  accepted: 'text-emerald-600 dark:text-emerald-400',
  declined: 'text-rose-600 dark:text-rose-400',
  expired: 'text-amber-600 dark:text-amber-400',
};

const INVOICE_STATUS_COLOR: Record<InvoiceDocument['status'], string> = {
  draft: 'text-slate-600 dark:text-slate-400',
  sent: 'text-sky-600 dark:text-sky-400',
  partially_paid: 'text-amber-600 dark:text-amber-400',
  paid: 'text-emerald-600 dark:text-emerald-400',
  overdue: 'text-rose-600 dark:text-rose-400',
  void: 'text-slate-400 dark:text-slate-500',
};

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatCompactAxis(value: number): string {
  if (value <= 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(value));
}

function buildSmoothAreaPath(points: Array<{ x: number; y: number }>, baselineY: number): {
  linePath: string;
  areaPath: string;
} {
  if (points.length === 0) return { linePath: '', areaPath: '' };
  if (points.length === 1) {
    const p = points[0];
    return {
      linePath: `M ${p.x} ${p.y}`,
      areaPath: `M ${p.x} ${baselineY} L ${p.x} ${p.y} L ${p.x} ${baselineY} Z`,
    };
  }
  let linePath = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = ((curr.x + next.x) / 2).toFixed(1);
    linePath += ` C ${midX} ${curr.y.toFixed(1)}, ${midX} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
  }
  const first = points[0];
  const last = points[points.length - 1];
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baselineY.toFixed(1)} L ${first.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;
  return { linePath, areaPath };
}

export function DashboardScreen({
  user,
  quotes,
  invoices,
  payments,
  clients,
  libraryItems,
  tools,
  loading,
  isOnline,
  pendingSyncCount,
  syncingNow,
  onSyncNow,
  onNavigate,
  onSelectDevisSection,
  onOpenQuote,
  onOpenInvoice,
  onNewQuote,
  onNewInvoice,
  onRecordPayment,
}: DashboardScreenProps) {
  const { t, language } = useI18n();
  const isAdmin = isWorkspaceAdmin(user);
  const preferredCurrency: CurrencyCode = user.preferences.currency || 'MAD';
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode | null>(null);
  const [chartRange, setChartRange] = useState<ChartRange>('6m');
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<{
    quoted: boolean;
    invoiced: boolean;
    collected: boolean;
  }>({ quoted: true, invoiced: true, collected: true });
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('billing');
  const [hoveredSliceKey, setHoveredSliceKey] = useState<string | null>(null);
  const [toolFilter, setToolFilter] = useState<ToolFilter>('all');
  const [offlineOnlyFilter, setOfflineOnlyFilter] = useState(false);

  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const formattedToday = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(LOCALE_MAP[language] || 'en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(new Date());
    } catch {
      return todayIso;
    }
  }, [language, todayIso]);

  // Real local studio counts (offline-safe)
  const localStudioCounts = useMemo(() => {
    let resumesCount = 0;
    let qrCount = 0;
    try {
      resumesCount = loadUserResumes(user.uid).length;
    } catch {
      resumesCount = 0;
    }
    try {
      qrCount = loadSavedQrCodes(user.uid).length;
    } catch {
      qrCount = 0;
    }
    return { resumesCount, qrCount };
  }, [user.uid]);

  // Available currencies across workspace documents
  const availableCurrencies = useMemo(() => {
    const set = new Set<CurrencyCode>([preferredCurrency]);
    for (const q of quotes) set.add(q.currency);
    for (const inv of invoices) if (inv.status !== 'void') set.add(inv.currency);
    for (const p of payments) set.add(p.currency);
    return Array.from(set);
  }, [preferredCurrency, quotes, invoices, payments]);

  const activeCurrency =
    selectedCurrency && availableCurrencies.includes(selectedCurrency)
      ? selectedCurrency
      : preferredCurrency;

  // Filtered financial datasets for active currency
  const currencyQuotes = useMemo(
    () => quotes.filter((q) => q.currency === activeCurrency),
    [quotes, activeCurrency]
  );

  const activeInvoices = useMemo(
    () => invoices.filter((inv) => inv.status !== 'void'),
    [invoices]
  );

  const currencyInvoices = useMemo(
    () => activeInvoices.filter((inv) => inv.currency === activeCurrency),
    [activeInvoices, activeCurrency]
  );

  const currencyPayments = useMemo(
    () => payments.filter((p) => p.currency === activeCurrency),
    [payments, activeCurrency]
  );

  // Core KPI metrics
  const draftCount = useMemo(
    () => currencyQuotes.filter((q) => q.status === 'draft').length,
    [currencyQuotes]
  );

  const quotedTotal = useMemo(
    () => currencyQuotes.reduce((sum, q) => sum + (Number(q.grandTotal) || 0), 0),
    [currencyQuotes]
  );

  const invoicedTotal = useMemo(
    () => currencyInvoices.reduce((sum, inv) => sum + (Number(inv.grandTotal) || 0), 0),
    [currencyInvoices]
  );

  const outstandingTotal = useMemo(
    () => currencyInvoices.reduce((sum, inv) => sum + (Number(inv.balanceDue) || 0), 0),
    [currencyInvoices]
  );

  const invoiceCollectedTotal = useMemo(
    () => currencyInvoices.reduce((sum, inv) => sum + (Number(inv.amountPaid) || 0), 0),
    [currencyInvoices]
  );

  const collectedPaymentsTotal = useMemo(
    () => currencyPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
    [currencyPayments]
  );

  const collectionRate =
    invoicedTotal > 0
      ? Math.min(100, Math.round((invoiceCollectedTotal / invoicedTotal) * 100))
      : 0;

  const isInvoiceOverdue = (inv: InvoiceDocument) =>
    inv.status !== 'void' &&
    inv.status !== 'paid' &&
    inv.balanceDue > 0 &&
    (inv.status === 'overdue' || (inv.dueDate ? inv.dueDate < todayIso : false));

  const overdueCurrencyInvoices = useMemo(
    () => currencyInvoices.filter(isInvoiceOverdue),
    [currencyInvoices, todayIso]
  );

  const openPipelineQuotesTotal = useMemo(
    () =>
      currencyQuotes
        .filter((q) => q.status === 'draft' || q.status === 'sent')
        .reduce((sum, q) => sum + (Number(q.grandTotal) || 0), 0),
    [currencyQuotes]
  );

  // Monthly Revenue Dynamics Chart Data (6M or 12M)
  const monthlySeries = useMemo(() => {
    const count = chartRange === '12m' ? 12 : 6;
    const now = new Date();
    const formatter = new Intl.DateTimeFormat(LOCALE_MAP[language] || 'en-US', {
      month: 'short',
    });

    const buckets: Array<{
      key: string;
      label: string;
      quoted: number;
      invoiced: number;
      collected: number;
    }> = [];

    for (let offset = count - 1; offset >= 0; offset--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const quoted = currencyQuotes
        .filter((q) => q.quoteDate?.slice(0, 7) === key)
        .reduce((s, q) => s + (Number(q.grandTotal) || 0), 0);
      const invoiced = currencyInvoices
        .filter((inv) => inv.invoiceDate?.slice(0, 7) === key)
        .reduce((s, inv) => s + (Number(inv.grandTotal) || 0), 0);
      const collected = currencyPayments
        .filter((p) => p.paymentDate?.slice(0, 7) === key)
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);

      buckets.push({
        key,
        label: formatter.format(dt),
        quoted,
        invoiced,
        collected,
      });
    }

    const activeMax = Math.max(
      1,
      ...buckets.flatMap((b) => [
        visibleSeries.quoted ? b.quoted : 0,
        visibleSeries.invoiced ? b.invoiced : 0,
        visibleSeries.collected ? b.collected : 0,
      ])
    );

    const hasAnyValue = buckets.some(
      (b) => b.quoted > 0 || b.invoiced > 0 || b.collected > 0
    );

    return { buckets, maxVal: activeMax, hasAnyValue };
  }, [chartRange, currencyQuotes, currencyInvoices, currencyPayments, language, visibleSeries]);

  const activeMonthDetail =
    monthlySeries.buckets.find((b) => b.key === hoveredMonthKey) ??
    monthlySeries.buckets[monthlySeries.buckets.length - 1];

  // Billing Status Donut Chart Data
  const billingBreakdown = useMemo(() => {
    const overdueAmount = overdueCurrencyInvoices.reduce(
      (sum, inv) => sum + (Number(inv.balanceDue) || 0),
      0
    );
    const pendingNonOverdueAmount = Math.max(0, outstandingTotal - overdueAmount);

    const slices = [
      {
        key: 'paid',
        label: t.dashboard.analytics.paidStatus,
        value: invoiceCollectedTotal,
        color: '#10b981',
        dotClass: 'bg-emerald-500',
        textClass: 'text-emerald-600 dark:text-emerald-400',
      },
      {
        key: 'pending',
        label: t.dashboard.analytics.pendingStatus,
        value: pendingNonOverdueAmount,
        color: '#f59e0b',
        dotClass: 'bg-amber-500',
        textClass: 'text-amber-600 dark:text-amber-400',
      },
      {
        key: 'overdue',
        label: t.dashboard.analytics.overdueStatus,
        value: overdueAmount,
        color: '#ef4444',
        dotClass: 'bg-rose-500',
        textClass: 'text-rose-600 dark:text-rose-400',
      },
      {
        key: 'pipeline',
        label: t.dashboard.analytics.pipelineStatus,
        value: openPipelineQuotesTotal,
        color: '#6366f1',
        dotClass: 'bg-indigo-500',
        textClass: 'text-indigo-600 dark:text-indigo-400',
      },
    ];

    const total = slices.reduce((sum, s) => sum + s.value, 0);
    return { slices, total };
  }, [
    overdueCurrencyInvoices,
    outstandingTotal,
    invoiceCollectedTotal,
    openPipelineQuotesTotal,
    t,
  ]);

  // Workspace Assets Mix (for Chart 2 second tab)
  const workspaceAssetsMix = useMemo(() => {
    const items = [
      {
        key: 'quotes',
        label: t.devisSuite.subNav.quotes,
        count: quotes.length,
        barClass: 'bg-indigo-500',
        onClick: () => {
          onSelectDevisSection('quotes');
          onNavigate('quote-builder');
        },
      },
      {
        key: 'invoices',
        label: t.dashboard.hub.invoicesLabel,
        count: activeInvoices.length,
        barClass: 'bg-amber-500',
        onClick: () => {
          onSelectDevisSection('invoices');
          onNavigate('quote-builder');
        },
      },
      {
        key: 'payments',
        label: t.dashboard.hub.paymentsLabel,
        count: payments.length,
        barClass: 'bg-emerald-500',
        onClick: () => {
          onSelectDevisSection('payments');
          onNavigate('quote-builder');
        },
      },
      {
        key: 'clients',
        label: t.dashboard.manageClients,
        count: clients.length,
        barClass: 'bg-sky-500',
        onClick: () => onNavigate('clients'),
      },
      {
        key: 'articles',
        label: t.dashboard.hub.articlesLabel,
        count: libraryItems.length,
        barClass: 'bg-violet-500',
        onClick: () => {
          onSelectDevisSection('articles');
          onNavigate('quote-builder');
        },
      },
      {
        key: 'resumes',
        label: t.dashboard.hub.resumesLabel,
        count: localStudioCounts.resumesCount,
        barClass: 'bg-rose-500',
        onClick: () => onNavigate('cv-builder'),
      },
      {
        key: 'qrs',
        label: t.dashboard.hub.qrCodesLabel,
        count: localStudioCounts.qrCount,
        barClass: 'bg-teal-500',
        onClick: () => onNavigate('qr-studio'),
      },
    ];
    const maxCount = Math.max(1, ...items.map((i) => i.count));
    const totalCount = items.reduce((s, i) => s + i.count, 0);
    return { items, maxCount, totalCount };
  }, [
    t,
    quotes.length,
    activeInvoices.length,
    payments.length,
    clients.length,
    libraryItems.length,
    localStudioCounts,
    onNavigate,
    onSelectDevisSection,
  ]);

  const activeToolsCount = useMemo(
    () => tools.filter((tool) => tool.visible && tool.status === 'active').length,
    [tools]
  );

  // Visible Tools Hub (Admin sees all tools including deactivated/hidden; users only see visible non-deactivated tools)
  const filteredTools = useMemo(() => {
    return tools
      .filter((tool) => (isAdmin ? true : tool.visible && tool.status !== 'deactivated'))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((tool) => {
        if (toolFilter !== 'all' && tool.category !== toolFilter) return false;
        if (offlineOnlyFilter) {
          const meta = TOOL_VISUAL_META[tool.id];
          return Boolean(meta?.offlineCapable && (isAdmin || tool.status === 'active'));
        }
        return true;
      });
  }, [tools, toolFilter, offlineOnlyFilter, isAdmin]);

  const recentQuotes = useMemo(() => quotes.slice(0, 5), [quotes]);
  const recentInvoices = useMemo(
    () => activeInvoices.slice(0, 5),
    [activeInvoices]
  );

  // SVG Chart Geometry
  const chartW = 680;
  const chartH = 232;
  const padLeft = 46;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 30;
  const innerW = chartW - padLeft - padRight;
  const innerH = chartH - padTop - padBottom;
  const baselineY = padTop + innerH;

  const collectedPoints = useMemo(() => {
    const count = monthlySeries.buckets.length;
    if (count === 0) return [];
    const slotW = innerW / count;
    return monthlySeries.buckets.map((bucket, idx) => {
      const x = padLeft + slotW * idx + slotW / 2;
      const ratio = monthlySeries.maxVal > 0 ? bucket.collected / monthlySeries.maxVal : 0;
      const y = baselineY - ratio * innerH;
      return { x, y };
    });
  }, [monthlySeries, innerW, innerH, padLeft, baselineY]);

  const { linePath: collectedLinePath, areaPath: collectedAreaPath } = useMemo(
    () => buildSmoothAreaPath(collectedPoints, baselineY),
    [collectedPoints, baselineY]
  );

  const donutRadius = 56;
  const donutCirc = 2 * Math.PI * donutRadius;

  const getToolLiveStat = (toolId: string): string | null => {
    if (toolId === 'quote-builder') {
      return `${quotes.length} ${t.devisSuite.subNav.quotes} · ${activeInvoices.length} ${t.dashboard.hub.invoicesLabel}`;
    }
    if (toolId === 'cv-builder' && localStudioCounts.resumesCount > 0) {
      return `${localStudioCounts.resumesCount} ${t.dashboard.hub.resumesLabel}`;
    }
    if (toolId === 'qr-generator' && localStudioCounts.qrCount > 0) {
      return `${localStudioCounts.qrCount} ${t.dashboard.hub.qrCodesLabel}`;
    }
    return TOOL_VISUAL_META[toolId]?.highlightBadge ?? null;
  };

  return (
    <div className="space-y-6">
      {/* Offline / Pending Sync Status Banner (only shown when offline or pending ops exist) */}
      {(!isOnline || pendingSyncCount > 0) && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-start"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              {isOnline ? <RefreshCw className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
            </div>
            <div className="min-w-0 text-xs sm:text-sm text-amber-950 dark:text-amber-100">
              <p className="font-semibold">
                {!isOnline ? t.dashboard.hub.offlineVault : t.dashboard.hub.onlineSynced}
              </p>
              {pendingSyncCount > 0 && (
                <p className="text-xs text-amber-800 dark:text-amber-200/90 font-mono tabular-nums">
                  {t.dashboard.hub.pendingSyncPrefix} {pendingSyncCount}
                </p>
              )}
            </div>
          </div>

          {isOnline && pendingSyncCount > 0 && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncingNow}
              className="inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
              <span>{syncingNow ? t.dashboard.hub.syncing : t.dashboard.hub.syncNow}</span>
            </button>
          )}
        </motion.div>
      )}

      {/* Hero Command Header */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#111622] p-5 sm:p-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -end-20 w-72 h-72 rounded-full bg-amber-500/10 dark:bg-amber-500/8 blur-3xl"
        />

        <div className="relative flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5">
          <div className="space-y-1.5 text-start min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                {t.dashboard.hub.commandLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                {isOnline ? (
                  <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
                <span>
                  {isOnline ? t.dashboard.hub.onlineSynced : t.dashboard.hub.offlineVault}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formattedToday}</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50 truncate">
              {t.dashboard.welcomeBack}, {user.displayName?.split(' ')[0] || user.email}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {t.dashboard.overviewSubtitle}
            </p>
          </div>

          {/* Connected Workspace Quick Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onNewQuote}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-xl shadow-2xs transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{t.dashboard.newQuote}</span>
            </motion.button>

            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onNewInvoice}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
            >
              <ReceiptText className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{t.dashboard.hub.newInvoice}</span>
            </motion.button>

            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => onRecordPayment(null)}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200/70 dark:border-emerald-800/60 rounded-xl transition-colors whitespace-nowrap"
            >
              <ArrowDownCircle className="w-4 h-4 shrink-0" />
              <span>{t.dashboard.hub.recordPayment}</span>
            </motion.button>

            <button
              type="button"
              onClick={() => onNavigate('clients')}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400/70 rounded-xl transition-colors whitespace-nowrap"
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>{t.dashboard.manageClients}</span>
            </button>

            {!isElectronRuntime() && (
              <button
                type="button"
                onClick={() => onNavigate('desktop-app')}
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400/70 rounded-xl transition-colors whitespace-nowrap"
              >
                <Monitor className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>{t.desktopDownload.dashboardCtaBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              title={t.nav.settings}
              aria-label={t.nav.settings}
              className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] p-2 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400/70 rounded-xl transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>

            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                title={t.nav.admin}
                aria-label={t.nav.admin}
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] p-2 text-amber-600 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 hover:border-amber-400 rounded-xl transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </motion.section>

      {/* 4-Column Interactive KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.02 }}
          whileHover={{ y: -2 }}
          onClick={() => {
            onSelectDevisSection('quotes');
            onNavigate('quote-builder');
          }}
          className="group bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 hover:border-amber-400/70 dark:hover:border-amber-500/50 rounded-2xl p-5 text-start transition-colors space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.dashboard.stats.pipelineValue} ({activeCurrency})
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-950 dark:text-slate-50 font-mono tabular-nums truncate">
            {loading ? '—' : formatCurrency(quotedTotal, activeCurrency, language)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {currencyQuotes.length} {t.devisSuite.subNav.quotes} · {draftCount} {t.dashboard.stats.drafts}
          </p>
        </motion.button>

        <motion.button
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.06 }}
          whileHover={{ y: -2 }}
          onClick={() => {
            onSelectDevisSection('invoices');
            onNavigate('quote-builder');
          }}
          className="group bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 hover:border-amber-400/70 dark:hover:border-amber-500/50 rounded-2xl p-5 text-start transition-colors space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.dashboard.analytics.outstandingBalance} ({activeCurrency})
            </span>
            <span className="w-8 h-8 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <ReceiptText className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-950 dark:text-slate-50 font-mono tabular-nums truncate">
            {loading ? '—' : formatCurrency(outstandingTotal, activeCurrency, language)}
          </p>
          <p className="text-xs font-mono tabular-nums truncate">
            {overdueCurrencyInvoices.length > 0 ? (
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                {overdueCurrencyInvoices.length} {t.dashboard.analytics.overdueCountLabel}
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400">
                {t.dashboard.analytics.allClear}
              </span>
            )}
          </p>
        </motion.button>

        <motion.button
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.1 }}
          whileHover={{ y: -2 }}
          onClick={() => {
            onSelectDevisSection('payments');
            onNavigate('quote-builder');
          }}
          className="group bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 hover:border-emerald-400/70 dark:hover:border-emerald-500/50 rounded-2xl p-5 text-start transition-colors space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.dashboard.analytics.collectedTotal} ({activeCurrency})
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ArrowDownCircle className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums truncate">
            {loading ? '—' : formatCurrency(collectedPaymentsTotal, activeCurrency, language)}
          </p>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>{t.dashboard.analytics.collectionRate}</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {collectionRate}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${collectionRate}%` }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full bg-emerald-500"
              />
            </div>
          </div>
        </motion.button>

        <motion.button
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.14 }}
          whileHover={{ y: -2 }}
          onClick={() => onNavigate('clients')}
          className="group bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 hover:border-amber-400/70 dark:hover:border-amber-500/50 rounded-2xl p-5 text-start transition-colors space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.dashboard.stats.clientsCount} &amp; {t.dashboard.hub.activeStudiosCount}
            </span>
            <span className="w-8 h-8 rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-950 dark:text-slate-50 font-mono tabular-nums">
            {loading ? '—' : clients.length}
            <span className="text-sm font-normal text-slate-400 dark:text-slate-500 mx-1.5">/</span>
            <span className="text-base font-semibold text-amber-600 dark:text-amber-400">
              {activeToolsCount}
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {libraryItems.length} {t.dashboard.hub.articlesLabel} · {localStudioCounts.resumesCount}{' '}
            {t.dashboard.hub.resumesLabel} · {localStudioCounts.qrCount} QR
          </p>
        </motion.button>
      </section>

      {/* Interactive Analytics & Charts Section */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Chart 1: Revenue & Cash-Flow Dynamics (Grouped Bars + Smooth Trend Line) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.08 }}
          className="xl:col-span-7 bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-5 flex flex-col justify-between gap-4 text-start"
        >
          {/* Chart Header + Controls */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-slate-50">
                {t.dashboard.analytics.revenueTrend} ({activeCurrency})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.dashboard.analytics.revenueTrendSub}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Currency selector (shown when user has docs in >1 currency) */}
              {availableCurrencies.length > 1 && (
                <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  {availableCurrencies.map((code) => {
                    const active = activeCurrency === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setSelectedCurrency(code)}
                        className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-lg transition-colors ${
                          active
                            ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Range Switcher (6M / 12M) */}
              <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                {(
                  [
                    { id: '6m', label: t.dashboard.analytics.range6m },
                    { id: '12m', label: t.dashboard.analytics.range12m },
                  ] as const
                ).map((opt) => {
                  const active = chartRange === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setChartRange(opt.id)}
                      className={`relative px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        active
                          ? 'text-slate-950 dark:text-slate-50'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="dashboardChartRange"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-white dark:bg-slate-800 shadow-2xs"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Series Toggle Legend & Active Month Readout */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  {
                    key: 'quoted',
                    label: t.dashboard.analytics.quotedSeries,
                    dotClass: 'bg-indigo-500',
                    amount: activeMonthDetail?.quoted ?? 0,
                    textClass: 'text-indigo-600 dark:text-indigo-400',
                  },
                  {
                    key: 'invoiced',
                    label: t.dashboard.analytics.invoicedSeries,
                    dotClass: 'bg-amber-500',
                    amount: activeMonthDetail?.invoiced ?? 0,
                    textClass: 'text-amber-600 dark:text-amber-400',
                  },
                  {
                    key: 'collected',
                    label: t.dashboard.analytics.collectedSeries,
                    dotClass: 'bg-emerald-500',
                    amount: activeMonthDetail?.collected ?? 0,
                    textClass: 'text-emerald-600 dark:text-emerald-400',
                  },
                ] as const
              ).map((series) => {
                const enabled = visibleSeries[series.key];
                return (
                  <button
                    key={series.key}
                    type="button"
                    onClick={() =>
                      setVisibleSeries((prev) => ({
                        ...prev,
                        [series.key]: !prev[series.key],
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-opacity border ${
                      enabled
                        ? 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 opacity-100'
                        : 'border-transparent opacity-45 hover:opacity-75'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${series.dotClass}`} />
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {series.label}
                    </span>
                    <span className={`font-mono tabular-nums font-semibold ${series.textClass}`}>
                      {formatCurrency(series.amount, activeCurrency, language)}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeMonthDetail && (
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 font-mono shrink-0">
                {activeMonthDetail.label}
              </span>
            )}
          </div>

          {/* Interactive SVG Chart */}
          <div className="relative w-full overflow-hidden" dir="ltr">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-52 sm:h-56 select-none overflow-visible"
              role="img"
              aria-label={t.dashboard.analytics.revenueTrend}
            >
              <defs>
                <linearGradient id="dashCollectedArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines & Axis Ticks */}
              {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                const y = padTop + innerH * (1 - step);
                const val = monthlySeries.hasAnyValue ? monthlySeries.maxVal * step : 0;
                return (
                  <g key={step}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartW - padRight}
                      y2={y}
                      stroke="currentColor"
                      strokeDasharray={step === 0 ? undefined : '3 4'}
                      className={
                        step === 0
                          ? 'text-slate-200 dark:text-slate-800'
                          : 'text-slate-200/80 dark:text-slate-800/80'
                      }
                      strokeWidth={1}
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                    >
                      {formatCompactAxis(val)}
                    </text>
                  </g>
                );
              })}

              {/* Collected Smooth Trend Area */}
              {visibleSeries.collected && monthlySeries.hasAnyValue && collectedAreaPath && (
                <motion.path
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.4 }}
                  d={collectedAreaPath}
                  fill="url(#dashCollectedArea)"
                />
              )}

              {/* Monthly Bar Groups */}
              {monthlySeries.buckets.map((bucket, idx) => {
                const count = monthlySeries.buckets.length;
                const slotW = innerW / count;
                const slotX = padLeft + slotW * idx;
                const isSelected = activeMonthDetail?.key === bucket.key;

                const enabledBars = [
                  visibleSeries.quoted
                    ? { key: 'q', val: bucket.quoted, fill: '#6366f1' }
                    : null,
                  visibleSeries.invoiced
                    ? { key: 'i', val: bucket.invoiced, fill: '#f59e0b' }
                    : null,
                  visibleSeries.collected
                    ? { key: 'c', val: bucket.collected, fill: '#10b981' }
                    : null,
                ].filter((item): item is { key: string; val: number; fill: string } => Boolean(item));

                const barW = Math.min(14, Math.max(5, (slotW * 0.62) / Math.max(1, enabledBars.length)));
                const barGap = 2.5;
                const totalBarsW =
                  enabledBars.length * barW + Math.max(0, enabledBars.length - 1) * barGap;
                const startX = slotX + (slotW - totalBarsW) / 2;

                return (
                  <g
                    key={bucket.key}
                    onMouseEnter={() => setHoveredMonthKey(bucket.key)}
                    onClick={() => setHoveredMonthKey(bucket.key)}
                    className="cursor-pointer"
                  >
                    {/* Hover Highlight Band */}
                    <rect
                      x={slotX + 2}
                      y={padTop}
                      width={Math.max(0, slotW - 4)}
                      height={innerH}
                      rx={8}
                      className={
                        isSelected
                          ? 'fill-amber-500/8 dark:fill-amber-400/8'
                          : 'fill-transparent hover:fill-slate-100/70 dark:hover:fill-slate-800/40'
                      }
                    />

                    {/* Grouped Bars */}
                    {enabledBars.map((bar, barIdx) => {
                      const ratio =
                        monthlySeries.maxVal > 0 ? bar.val / monthlySeries.maxVal : 0;
                      const h = bar.val > 0 ? Math.max(4, ratio * innerH) : 2;
                      const x = startX + barIdx * (barW + barGap);
                      const y = baselineY - h;
                      return (
                        <motion.rect
                          key={`${bucket.key}-${bar.key}`}
                          x={x}
                          width={barW}
                          rx={Math.min(3, barW / 2)}
                          initial={{ y: baselineY, height: 0 }}
                          animate={{ y, height: h }}
                          transition={{
                            duration: 0.42,
                            delay: idx * 0.025,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          fill={bar.fill}
                          opacity={isSelected ? 1 : 0.84}
                        />
                      );
                    })}

                    {/* X-Axis Month Label */}
                    <text
                      x={slotX + slotW / 2}
                      y={chartH - 8}
                      textAnchor="middle"
                      className={`text-[10.5px] font-medium ${
                        isSelected
                          ? 'fill-slate-950 dark:fill-amber-400 font-semibold'
                          : 'fill-slate-500 dark:fill-slate-400'
                      }`}
                    >
                      {bucket.label}
                    </text>
                  </g>
                );
              })}

              {/* Collected Smooth Trend Stroke */}
              {visibleSeries.collected && monthlySeries.hasAnyValue && collectedLinePath && (
                <motion.path
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                  d={collectedLinePath}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth={2}
                  strokeLinecap="round"
                  className="pointer-events-none"
                />
              )}
            </svg>

            {!monthlySeries.hasAnyValue && !loading && (
              <div className="mt-2 rounded-xl bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-400">
                  {t.dashboard.analytics.noBillingDataSub}
                </span>
                <button
                  type="button"
                  onClick={onNewQuote}
                  className="font-semibold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap"
                >
                  {t.dashboard.createFirstQuote}
                </button>
              </div>
            )}
          </div>
        </motion.div>

        {/* Chart 2: Portfolio Donut & Workspace Assets Breakdown */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.14 }}
          className="xl:col-span-5 bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-5 flex flex-col justify-between gap-4 text-start"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-slate-50">
              {t.dashboard.analytics.distributionTitle}
            </h3>

            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
              {(
                [
                  { id: 'billing', label: t.dashboard.analytics.tabBillingStatus },
                  { id: 'assets', label: t.dashboard.analytics.tabWorkspaceMix },
                ] as const
              ).map((tab) => {
                const active = breakdownTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBreakdownTab(tab.id)}
                    className={`relative px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'text-slate-950 dark:text-slate-50'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="dashboardBreakdownTab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-white dark:bg-slate-800 shadow-2xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {breakdownTab === 'billing' ? (
            <div className="flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center gap-5 flex-1 justify-center">
              {/* Interactive SVG Donut Ring */}
              <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
                  <circle
                    cx="75"
                    cy="75"
                    r={donutRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="16"
                    className="text-slate-100 dark:text-slate-800"
                  />
                  {billingBreakdown.total > 0 &&
                    (() => {
                      let accumulated = 0;
                      return billingBreakdown.slices.map((slice) => {
                        if (slice.value <= 0) return null;
                        const fraction = slice.value / billingBreakdown.total;
                        const dashLength = fraction * donutCirc;
                        const offset = -accumulated * donutCirc;
                        accumulated += fraction;
                        const highlighted =
                          hoveredSliceKey === null || hoveredSliceKey === slice.key;
                        return (
                          <motion.circle
                            key={slice.key}
                            cx="75"
                            cy="75"
                            r={donutRadius}
                            fill="none"
                            stroke={slice.color}
                            strokeWidth={hoveredSliceKey === slice.key ? 19 : 16}
                            strokeDasharray={`${dashLength} ${donutCirc}`}
                            strokeDashoffset={offset}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: highlighted ? 1 : 0.35 }}
                            transition={{ duration: 0.35 }}
                            onMouseEnter={() => setHoveredSliceKey(slice.key)}
                            onMouseLeave={() => setHoveredSliceKey(null)}
                            className="cursor-pointer transition-all"
                          />
                        );
                      });
                    })()}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                  <span className="text-xl font-bold text-slate-950 dark:text-slate-50 font-mono tabular-nums">
                    {collectionRate}%
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                    {t.dashboard.analytics.collectionRate}
                  </span>
                </div>
              </div>

              {/* Donut Breakdown Legend */}
              <div className="w-full space-y-2 flex-1 min-w-0">
                {billingBreakdown.slices.map((slice) => {
                  const pct =
                    billingBreakdown.total > 0
                      ? Math.round((slice.value / billingBreakdown.total) * 100)
                      : 0;
                  return (
                    <div
                      key={slice.key}
                      onMouseEnter={() => setHoveredSliceKey(slice.key)}
                      onMouseLeave={() => setHoveredSliceKey(null)}
                      className={`px-3 py-2 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                        hoveredSliceKey === slice.key
                          ? 'border-amber-400/70 bg-amber-50/40 dark:bg-amber-950/20'
                          : 'border-slate-200/70 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${slice.dotClass}`} />
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                          {slice.label}
                        </span>
                      </div>
                      <div className="text-end shrink-0 font-mono tabular-nums">
                        <span className={`text-xs font-semibold ${slice.textClass}`}>
                          {formatCurrency(slice.value, activeCurrency, language)}
                        </span>
                        <span className="text-[11px] text-slate-400 ms-1.5">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Workspace Assets Horizontal Bar Chart */
            <div className="space-y-2.5 flex-1 flex flex-col justify-between">
              <div className="space-y-2">
                {workspaceAssetsMix.items.map((item) => {
                  const pct =
                    item.count > 0
                      ? Math.max(8, Math.round((item.count / workspaceAssetsMix.maxCount) * 100))
                      : 0;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={item.onClick}
                      className="w-full text-start group rounded-xl px-2.5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-900/70 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                          {item.label}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {item.count}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                          className={`h-full rounded-full ${item.barClass}`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                <span>{t.dashboard.analytics.totalVolume}</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {workspaceAssetsMix.totalCount} {t.dashboard.analytics.recordsTotal}
                </span>
              </div>
            </div>
          )}
        </motion.div>
      </section>

      {/* Connected All-Tools Studio Hub */}
      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div className="space-y-1 text-start">
            <h3 className="text-base sm:text-lg font-semibold text-slate-950 dark:text-slate-50">
              {t.dashboard.toolsCatalog}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.dashboard.toolsCatalogSub}
            </p>
          </div>

          {/* Interactive Tool Category Tabs + Offline Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'all', label: t.dashboard.hub.filterAll },
                  { id: 'documents', label: t.dashboard.categories.documents },
                  { id: 'utilities', label: t.dashboard.categories.utilities },
                  { id: 'media', label: t.dashboard.categories.media },
                  { id: 'finance', label: t.dashboard.categories.finance },
                ] as const
              ).map((tab) => {
                const active = toolFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setToolFilter(tab.id)}
                    className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="dashboardToolCategoryTab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-amber-500 shadow-2xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setOfflineOnlyFilter((prev) => !prev)}
              aria-pressed={offlineOnlyFilter}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                offlineOnlyFilter
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-[#111622] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
              }`}
            >
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>{t.dashboard.hub.filterOfflineOnly}</span>
            </button>
          </div>
        </div>

        {filteredTools.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.dashboard.hub.noToolsMatch}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredTools.map((tool, idx) => {
              const copy =
                t.dashboard.toolItems[tool.key as keyof typeof t.dashboard.toolItems] ?? {
                  title: tool.id,
                  description: '',
                };
              const meta = TOOL_VISUAL_META[tool.id];
              const mappedRoute = TOOL_ID_TO_ROUTE[tool.id];
              const hasWorkspaceRoute = Boolean(mappedRoute);
              const isActive = tool.status === 'active' && hasWorkspaceRoute;
              const canAdminOpen = isAdmin && hasWorkspaceRoute;
              const canOpen = isActive || canAdminOpen;
              const offlineCapable = meta?.offlineCapable ?? true;
              const liveStat = getToolLiveStat(tool.id);
              const nonActiveLabel =
                tool.status === 'deactivated'
                  ? t.admin.statusDeactivated
                  : !tool.visible
                    ? t.admin.hidden
                    : t.dashboard.comingSoon;

              return (
                <motion.div
                  key={tool.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.24) }}
                  whileHover={canOpen ? { y: -2 } : undefined}
                  className={`bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-5 flex flex-col justify-between gap-4 text-start transition-colors ${
                    canOpen
                      ? 'hover:border-amber-400/70 dark:hover:border-amber-500/50'
                      : 'opacity-75'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          meta?.iconBg ??
                          'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {meta?.icon ?? <FileText className="w-5 h-5" />}
                      </div>

                      <div className="text-end space-y-0.5 min-w-0">
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                          {t.dashboard.categories[tool.category]}
                          {liveStat ? (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                                {liveStat}
                              </span>
                            </>
                          ) : null}
                        </p>
                        {tool.status === 'active' ? (
                          <p
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                              offlineCapable
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isOnline
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {offlineCapable ? (
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                            ) : (
                              <Wifi className="w-3 h-3 shrink-0" />
                            )}
                            <span>
                              {offlineCapable
                                ? t.dashboard.hub.offlineReady
                                : t.dashboard.hub.onlineRequired}
                              {isAdmin && !tool.visible ? ` · ${t.admin.hidden}` : ''}
                            </span>
                          </p>
                        ) : (
                          <p
                            className={`text-[11px] font-medium ${
                              tool.status === 'deactivated'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {nonActiveLabel}
                            {isAdmin ? ` · ${t.admin.adminTestModeTag}` : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <h4 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-slate-50">
                        {copy.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {copy.description}
                      </p>
                    </div>

                    {/* Connected Direct Sub-Links for Devis Billing Suite */}
                    {tool.id === 'quote-builder' && (isActive || isAdmin) && (
                      <div className="pt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        {(
                          [
                            { id: 'quotes', label: t.devisSuite.subNav.quotes },
                            { id: 'invoices', label: t.dashboard.hub.invoicesLabel },
                            { id: 'payments', label: t.dashboard.hub.paymentsLabel },
                            { id: 'articles', label: t.devisSuite.subNav.articles },
                          ] as const
                        ).map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              onSelectDevisSection(sub.id);
                              onNavigate('quote-builder');
                            }}
                            className="hover:text-amber-600 dark:hover:text-amber-400 underline-offset-2 hover:underline transition-colors"
                          >
                            {sub.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {canOpen && mappedRoute ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (tool.id === 'quote-builder') {
                          onSelectDevisSection('overview');
                        }
                        onNavigate(mappedRoute);
                      }}
                      className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl transition-colors w-full ${
                        isActive && tool.visible
                          ? 'text-slate-950 bg-amber-500 hover:bg-amber-400'
                          : 'text-amber-900 dark:text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40'
                      }`}
                    >
                      <span>
                        {t.dashboard.openTool}
                        {!isActive || !tool.visible ? ` (${t.admin.adminTestModeTag})` : ''}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 rounded-xl cursor-not-allowed w-full"
                    >
                      {nonActiveLabel}
                    </button>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Two-Column Recent Activity: Quotes & Invoices */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Recent Quotes */}
        <div className="bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-slate-50 truncate">
                {t.dashboard.recentQuotes}
              </h3>
            </div>
            {quotes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSelectDevisSection('quotes');
                  onNavigate('quote-builder');
                }}
                className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
              >
                {t.quote.allQuotes}
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-11 bg-slate-100 dark:bg-slate-800/60 rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : recentQuotes.length === 0 ? (
            <div className="p-8 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <FilePlus2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-950 dark:text-slate-50">
                  {t.dashboard.noRecentQuotes}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  {t.dashboard.noRecentQuotesSub}
                </p>
              </div>
              <button
                type="button"
                onClick={onNewQuote}
                className="inline-flex items-center gap-2 min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-xl transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.dashboard.createFirstQuote}</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {recentQuotes.map((quote) => (
                <button
                  key={quote.id}
                  type="button"
                  onClick={() => onOpenQuote(quote.id)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-start hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <span className="font-mono tabular-nums">{quote.quoteNumber}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="truncate">{quote.clientName}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      <span className={`font-semibold ${QUOTE_STATUS_COLOR[quote.status]}`}>
                        {t.quote.status[quote.status]}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{quote.quoteDate}</span>
                      {quote.projectName ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{quote.projectName}</span>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-sm font-bold text-slate-950 dark:text-slate-50 font-mono tabular-nums">
                      {formatCurrency(quote.grandTotal, quote.currency, language)}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recent Invoices */}
        <div className="bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <Package className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-slate-50 truncate">
                {t.dashboard.hub.recentInvoices}
              </h3>
            </div>
            {activeInvoices.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSelectDevisSection('invoices');
                  onNavigate('quote-builder');
                }}
                className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
              >
                {t.devisSuite.invoices.allInvoices}
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-11 bg-slate-100 dark:bg-slate-800/60 rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : recentInvoices.length === 0 ? (
            <div className="p-8 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <ReceiptText className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-950 dark:text-slate-50">
                  {t.dashboard.hub.noRecentInvoices}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  {t.dashboard.hub.noRecentInvoicesSub}
                </p>
              </div>
              <button
                type="button"
                onClick={onNewInvoice}
                className="inline-flex items-center gap-2 min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.dashboard.hub.createFirstInvoice}</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {recentInvoices.map((inv) => {
                const overdue = isInvoiceOverdue(inv);
                const statusKey = overdue ? 'overdue' : inv.status;
                return (
                  <div
                    key={inv.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenInvoice(inv.id)}
                      className="flex-1 min-w-0 text-start space-y-0.5"
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                        <span className="font-mono tabular-nums">{inv.invoiceNumber}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="truncate">{inv.clientName}</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${INVOICE_STATUS_COLOR[statusKey]}`}
                        >
                          {overdue && <AlertTriangle className="w-3 h-3 shrink-0" />}
                          <span>{t.devisSuite.invoices.status[statusKey]}</span>
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{inv.invoiceDate}</span>
                        {inv.balanceDue > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                              {t.dashboard.hub.dueLabel}:{' '}
                              {formatCurrency(inv.balanceDue, inv.currency, language)}
                            </span>
                          </>
                        )}
                      </p>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {inv.balanceDue > 0 && (
                        <button
                          type="button"
                          onClick={() => onRecordPayment(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Banknote className="w-3 h-3" />
                          <span>{t.dashboard.hub.payNow}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(inv.id)}
                        className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-950 dark:text-slate-50 font-mono tabular-nums"
                      >
                        <span>{formatCurrency(inv.grandTotal, inv.currency, language)}</span>
                        <ArrowRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
