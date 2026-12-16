import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Monitor,
  Power,
  QrCode,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  isWorkspaceAdmin,
  ROUTE_TO_TOOL_ID,
  TOOL_ID_TO_ROUTE,
  type AppRoute,
  type LanguageCode,
  type MaintenanceConfig,
  type MicroTool,
  type ToolCategory,
  type ToolStatus,
  type UserProfile,
} from '../core/types';
import { useI18n } from '../i18n';
import {
  adminSaveMaintenanceConfig,
  adminSaveTool,
  adminUpdateUserAccount,
  fetchAllUsersForAdmin,
  seedDefaultToolsCatalog,
  subscribeAllUsersForAdmin,
} from '../services/firebase/dataService';

interface AdminScreenProps {
  currentUser: UserProfile;
  tools: MicroTool[];
  maintenanceConfig: MaintenanceConfig;
  isOnline: boolean;
  onToolsChanged: () => Promise<void>;
  onMaintenanceUpdated?: (next: MaintenanceConfig) => void;
  onPreviewMaintenance?: (draftPreview: MaintenanceConfig) => void;
}

type UserFilter = 'all' | 'online' | 'desktop' | 'web' | 'blocked' | 'admins';
type ToolCategoryFilter = 'all' | ToolCategory;
type DonutMode = 'platforms' | 'accounts';

const LOCALE_MAP: Record<LanguageCode, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  ar: 'ar-MA',
};

const ROUTE_COLORS: Record<AppRoute, { color: string; barClass: string }> = {
  dashboard: { color: '#f59e0b', barClass: 'bg-amber-500' },
  'quote-builder': { color: '#eab308', barClass: 'bg-amber-600' },
  clients: { color: '#f97316', barClass: 'bg-orange-500' },
  'cv-builder': { color: '#6366f1', barClass: 'bg-indigo-500' },
  'qr-studio': { color: '#10b981', barClass: 'bg-emerald-500' },
  'image-studio': { color: '#f43f5e', barClass: 'bg-rose-500' },
  'media-downloader': { color: '#06b6d4', barClass: 'bg-cyan-500' },
  'pdf-studio': { color: '#ea580c', barClass: 'bg-orange-600' },
  'security-studio': { color: '#8b5cf6', barClass: 'bg-violet-500' },
  'developer-studio': { color: '#0ea5e9', barClass: 'bg-sky-500' },
  'desktop-app': { color: '#d97706', barClass: 'bg-amber-600' },
  settings: { color: '#64748b', barClass: 'bg-slate-500' },
  admin: { color: '#14b8a6', barClass: 'bg-teal-500' },
};

function getRouteIcon(route: AppRoute): React.ReactNode {
  switch (route) {
    case 'dashboard':
      return <LayoutDashboard className="w-4 h-4 shrink-0" />;
    case 'quote-builder':
      return <FileText className="w-4 h-4 shrink-0" />;
    case 'clients':
      return <Users className="w-4 h-4 shrink-0" />;
    case 'cv-builder':
      return <FileCheck2 className="w-4 h-4 shrink-0" />;
    case 'qr-studio':
      return <QrCode className="w-4 h-4 shrink-0" />;
    case 'image-studio':
      return <ImageIcon className="w-4 h-4 shrink-0" />;
    case 'media-downloader':
      return <Download className="w-4 h-4 shrink-0" />;
    case 'pdf-studio':
      return <Scissors className="w-4 h-4 shrink-0" />;
    case 'security-studio':
      return <KeyRound className="w-4 h-4 shrink-0" />;
    case 'developer-studio':
      return <Code2 className="w-4 h-4 shrink-0" />;
    case 'desktop-app':
      return <Monitor className="w-4 h-4 shrink-0" />;
    case 'settings':
      return <Settings className="w-4 h-4 shrink-0" />;
    case 'admin':
      return <ShieldCheck className="w-4 h-4 shrink-0" />;
  }
}

function getToolIcon(toolId: string): React.ReactNode {
  const mappedRoute = TOOL_ID_TO_ROUTE[toolId];
  if (mappedRoute) return getRouteIcon(mappedRoute);
  return <Activity className="w-4 h-4 shrink-0" />;
}

function isoToLocalDatetimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:${min}`;
}

function getDefaultEndsAtInput(minutesAhead = 60): string {
  return isoToLocalDatetimeInput(new Date(Date.now() + minutesAhead * 60_000).toISOString());
}

export function AdminScreen({
  currentUser,
  tools,
  maintenanceConfig,
  isOnline,
  onToolsChanged,
  onMaintenanceUpdated,
  onPreviewMaintenance,
}: AdminScreenProps) {
  const { t, language } = useI18n();
  const locale = LOCALE_MAP[language] ?? 'en-US';

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [refreshingManual, setRefreshingManual] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [maintEnabled, setMaintEnabled] = useState<boolean>(maintenanceConfig.enabled);
  const [maintTitle, setMaintTitle] = useState<string>(maintenanceConfig.title ?? '');
  const [maintMessage, setMaintMessage] = useState<string>(maintenanceConfig.message ?? '');
  const [countdownEnabled, setCountdownEnabled] = useState<boolean>(
    maintenanceConfig.countdownEnabled
  );
  const [endsAtInput, setEndsAtInput] = useState<string>(() =>
    isoToLocalDatetimeInput(maintenanceConfig.endsAt ?? null) || getDefaultEndsAtInput(60)
  );
  const [savingMaint, setSavingMaint] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [toolSearch, setToolSearch] = useState('');
  const [toolCategoryFilter, setToolCategoryFilter] = useState<ToolCategoryFilter>('all');
  const [donutMode, setDonutMode] = useState<DonutMode>('platforms');
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

  const isAuthorized = isWorkspaceAdmin(currentUser);

  useEffect(() => {
    setMaintEnabled(maintenanceConfig.enabled);
    setMaintTitle(maintenanceConfig.title ?? '');
    setMaintMessage(maintenanceConfig.message ?? '');
    setCountdownEnabled(maintenanceConfig.countdownEnabled);
    if (maintenanceConfig.endsAt) {
      setEndsAtInput(isoToLocalDatetimeInput(maintenanceConfig.endsAt));
    }
  }, [maintenanceConfig]);

  // Real-time Firestore user telemetry subscription
  useEffect(() => {
    if (!isAuthorized) return;
    setLoadingUsers(true);
    setError(null);
    const unsubscribe = subscribeAllUsersForAdmin(
      (nextUsers) => {
        setUsers(nextUsers);
        setLastSyncAt(new Date());
        setLoadingUsers(false);
      },
      (err) => {
        setError(err.message || t.common.error);
        setLoadingUsers(false);
      }
    );
    return unsubscribe;
  }, [isAuthorized, t.common.error]);

  const handleManualRefresh = async () => {
    if (!isAuthorized) return;
    setRefreshingManual(true);
    setError(null);
    try {
      const [freshUsers] = await Promise.all([
        fetchAllUsersForAdmin(),
        onToolsChanged().catch(() => undefined),
      ]);
      freshUsers.sort((a, b) => {
        const ta = new Date(a.lastSeenAt || a.lastLoginAt || a.updatedAt || 0).getTime();
        const tb = new Date(b.lastSeenAt || b.lastLoginAt || b.updatedAt || 0).getTime();
        return tb - ta;
      });
      setUsers(freshUsers);
      setLastSyncAt(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setRefreshingManual(false);
    }
  };

  const getRouteLabel = (routeId: string): string => {
    switch (routeId as AppRoute) {
      case 'dashboard':
        return t.nav.dashboard;
      case 'quote-builder':
        return t.nav.quoteBuilder;
      case 'clients':
        return t.clients.title;
      case 'cv-builder':
        return t.resume.studioTitle;
      case 'qr-studio':
        return t.qrStudio.title;
      case 'image-studio':
        return t.imageStudio.title;
      case 'media-downloader':
        return t.mediaDownloader.title;
      case 'pdf-studio':
        return t.pdfStudio.title;
      case 'security-studio':
        return t.securityStudio.title;
      case 'developer-studio':
        return t.developerStudio.title;
      case 'desktop-app':
        return t.nav.desktopApp;
      case 'settings':
        return t.settings.title;
      case 'admin':
        return t.admin.title;
      default:
        return routeId;
    }
  };

  const formatTimestamp = (iso?: string): string => {
    if (!iso) return t.admin.neverLabel;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return t.admin.neverLabel;
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  };

  const formatSyncClock = (date: Date | null): string => {
    if (!date) return '—';
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  };

  // Real aggregated metrics computed purely from Firestore users + tools
  const metrics = useMemo(() => {
    let onlineCount = 0;
    let desktopCount = 0;
    let webCount = 0;
    let unknownPlatformCount = 0;
    let blockedCount = 0;
    let adminCount = 0;
    let totalLogins = 0;
    let totalToolOpens = 0;

    const routeUsageAgg = new Map<
      AppRoute,
      { route: AppRoute; opens: number; usersCount: number }
    >();
    const usageByToolId = new Map<string, number>();

    for (const u of users) {
      if (u.disabled) {
        blockedCount += 1;
      } else if (u.isOnline) {
        onlineCount += 1;
      }
      if (u.role === 'admin') adminCount += 1;
      if (u.lastPlatform === 'desktop') desktopCount += 1;
      else if (u.lastPlatform === 'web') webCount += 1;
      else unknownPlatformCount += 1;

      if (typeof u.loginCount === 'number' && u.loginCount > 0) {
        totalLogins += u.loginCount;
      }

      if (u.toolUsage) {
        for (const [rawRoute, rawCount] of Object.entries(u.toolUsage)) {
          const count = typeof rawCount === 'number' && rawCount > 0 ? rawCount : 0;
          if (count === 0) continue;
          const r = rawRoute as AppRoute;
          totalToolOpens += count;

          const existing = routeUsageAgg.get(r) ?? { route: r, opens: 0, usersCount: 0 };
          existing.opens += count;
          existing.usersCount += 1;
          routeUsageAgg.set(r, existing);

          const mappedToolId = ROUTE_TO_TOOL_ID[r];
          if (mappedToolId) {
            usageByToolId.set(mappedToolId, (usageByToolId.get(mappedToolId) ?? 0) + count);
          }
        }
      }
    }

    const toolUsageList = Array.from(routeUsageAgg.values()).sort((a, b) => b.opens - a.opens);
    const maxRouteOpens = Math.max(1, ...toolUsageList.map((item) => item.opens));
    const activeToolsCount = tools.filter((tool) => tool.status === 'active' && tool.visible).length;
    const offlineActiveCount = Math.max(0, users.length - blockedCount - onlineCount);

    return {
      totalUsers: users.length,
      onlineCount,
      offlineActiveCount,
      desktopCount,
      webCount,
      unknownPlatformCount,
      blockedCount,
      adminCount,
      totalLogins,
      totalToolOpens,
      activeToolsCount,
      toolUsageList,
      maxRouteOpens,
      usageByToolId,
    };
  }, [users, tools]);

  const donutSlices = useMemo(() => {
    if (donutMode === 'platforms') {
      return {
        total: metrics.totalUsers,
        centerValue:
          metrics.totalUsers > 0
            ? `${Math.round((metrics.desktopCount / metrics.totalUsers) * 100)}%`
            : '0%',
        centerLabel: t.admin.desktopAppLabel,
        items: [
          {
            key: 'desktop',
            label: t.admin.desktopAppLabel,
            value: metrics.desktopCount,
            color: '#f59e0b',
            dotClass: 'bg-amber-500',
            textClass: 'text-amber-600 dark:text-amber-400',
          },
          {
            key: 'web',
            label: t.admin.webBrowserLabel,
            value: metrics.webCount,
            color: '#0ea5e9',
            dotClass: 'bg-sky-500',
            textClass: 'text-sky-600 dark:text-sky-400',
          },
          ...(metrics.unknownPlatformCount > 0
            ? [
                {
                  key: 'unknown',
                  label: t.admin.notRecordedLabel,
                  value: metrics.unknownPlatformCount,
                  color: '#64748b',
                  dotClass: 'bg-slate-500',
                  textClass: 'text-slate-600 dark:text-slate-400',
                },
              ]
            : []),
        ],
      };
    }

    return {
      total: metrics.totalUsers,
      centerValue: String(metrics.onlineCount),
      centerLabel: t.admin.onlineBadge,
      items: [
        {
          key: 'online',
          label: t.admin.onlineBadge,
          value: metrics.onlineCount,
          color: '#10b981',
          dotClass: 'bg-emerald-500',
          textClass: 'text-emerald-600 dark:text-emerald-400',
        },
        {
          key: 'offline',
          label: t.admin.offlineBadge,
          value: metrics.offlineActiveCount,
          color: '#64748b',
          dotClass: 'bg-slate-500',
          textClass: 'text-slate-600 dark:text-slate-400',
        },
        {
          key: 'blocked',
          label: t.admin.blockedBadge,
          value: metrics.blockedCount,
          color: '#ef4444',
          dotClass: 'bg-rose-500',
          textClass: 'text-rose-600 dark:text-rose-400',
        },
      ],
    };
  }, [donutMode, metrics, t]);

  const filteredTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    return [...tools]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((tool) => {
        if (toolCategoryFilter !== 'all' && tool.category !== toolCategoryFilter) return false;
        if (!q) return true;
        const copy = t.dashboard.toolItems[tool.key as keyof typeof t.dashboard.toolItems];
        const title = (copy?.title ?? tool.id).toLowerCase();
        return title.includes(q) || tool.id.toLowerCase().includes(q);
      });
  }, [tools, toolSearch, toolCategoryFilter, t]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'online' && (!u.isOnline || u.disabled)) return false;
      if (userFilter === 'desktop' && u.lastPlatform !== 'desktop') return false;
      if (userFilter === 'web' && u.lastPlatform !== 'web') return false;
      if (userFilter === 'blocked' && !u.disabled) return false;
      if (userFilter === 'admins' && u.role !== 'admin') return false;
      if (!q) return true;
      const usedToolsLabels = Object.keys(u.toolUsage ?? {})
        .map((r) => `${r} ${getRouteLabel(r)}`.toLowerCase())
        .join(' ');
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.lastToolId ?? '').toLowerCase().includes(q) ||
        usedToolsLabels.includes(q)
      );
    });
  }, [users, userSearch, userFilter]);

  if (!isAuthorized) {
    return (
      <div className="max-w-lg mx-auto bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-600 dark:text-rose-400 mx-auto" />
        <h2 className="text-lg font-semibold text-slate-950 dark:text-slate-100">
          {t.admin.accessDeniedTitle}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t.admin.accessDeniedBody}</p>
      </div>
    );
  }

  const showNotice = (msg?: string) => {
    setNotice(msg ?? t.admin.savedSuccess);
    window.setTimeout(() => setNotice(null), 2600);
  };

  const persistMaintenanceConfig = async (overrides?: {
    enabled?: boolean;
    countdownEnabled?: boolean;
    endsAtInputVal?: string;
  }) => {
    if (!isOnline) {
      setError(t.admin.maintenanceOfflineDisabled);
      return;
    }
    setSavingMaint(true);
    setError(null);
    try {
      const nextEnabled = overrides?.enabled ?? maintEnabled;
      const nextCountdown = overrides?.countdownEnabled ?? countdownEnabled;
      const rawDateInput = overrides?.endsAtInputVal ?? endsAtInput;
      let endsAtIso: string | null = null;
      if (nextCountdown) {
        const parsed = rawDateInput ? new Date(rawDateInput) : new Date(Date.now() + 3_600_000);
        endsAtIso = Number.isNaN(parsed.getTime())
          ? new Date(Date.now() + 3_600_000).toISOString()
          : parsed.toISOString();
      }
      const saved = await adminSaveMaintenanceConfig(currentUser.uid, {
        enabled: nextEnabled,
        title: maintTitle,
        message: maintMessage,
        countdownEnabled: nextCountdown,
        endsAt: endsAtIso ?? undefined,
      });
      onMaintenanceUpdated?.(saved);
      showNotice(t.admin.maintenanceSavedSuccess);
    } catch (err) {
      if (typeof overrides?.enabled === 'boolean') {
        setMaintEnabled(!overrides.enabled);
      }
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setSavingMaint(false);
    }
  };

  const buildPreviewMaintenanceConfig = (): MaintenanceConfig => {
    let endsAtIso: string | null = null;
    if (countdownEnabled) {
      const parsed = endsAtInput ? new Date(endsAtInput) : new Date(Date.now() + 3_600_000);
      endsAtIso = Number.isNaN(parsed.getTime())
        ? new Date(Date.now() + 3_600_000).toISOString()
        : parsed.toISOString();
    }
    return {
      enabled: maintEnabled,
      title: maintTitle,
      message: maintMessage,
      countdownEnabled,
      endsAt: endsAtIso ?? undefined,
      updatedAt: maintenanceConfig.updatedAt,
      updatedBy: currentUser.uid,
    };
  };

  const applyPresetMinutes = (minutes: number) => {
    setCountdownEnabled(true);
    setEndsAtInput(getDefaultEndsAtInput(minutes));
  };

  const handleToggleUserRole = async (target: UserProfile) => {
    if (
      target.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
      target.uid === currentUser.uid
    ) {
      return;
    }
    setBusyId(target.uid);
    setError(null);
    try {
      const nextRole = target.role === 'admin' ? 'user' : 'admin';
      await adminUpdateUserAccount(currentUser.uid, target, {
        role: nextRole,
        disabled: target.disabled,
      });
      setUsers((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, role: nextRole } : u)));
      showNotice();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUserStatus = async (target: UserProfile) => {
    if (
      target.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
      target.uid === currentUser.uid
    ) {
      return;
    }
    setBusyId(target.uid);
    setError(null);
    try {
      const nextDisabled = !target.disabled;
      await adminUpdateUserAccount(currentUser.uid, target, {
        role: target.role,
        disabled: nextDisabled,
      });
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, disabled: nextDisabled } : u))
      );
      showNotice();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveTool = async (tool: MicroTool) => {
    setBusyId(tool.id);
    setError(null);
    try {
      await adminSaveTool(currentUser.uid, tool);
      await onToolsChanged();
      showNotice();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setBusyId(null);
    }
  };

  const handleSeedTools = async () => {
    setBusyId('seed-tools');
    setError(null);
    try {
      await seedDefaultToolsCatalog(currentUser.uid);
      await onToolsChanged();
      showNotice();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setBusyId(null);
    }
  };

  const donutRadius = 54;
  const donutCirc = 2 * Math.PI * donutRadius;

  return (
    <div className="space-y-6 text-start">
      {/* Command Header + Real-Time Status */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="relative overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#111622] p-5 sm:p-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -end-20 w-72 h-72 rounded-full bg-amber-500/10 dark:bg-amber-500/8 blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span>{t.admin.realtimeActive}</span>
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                <Clock className="w-3 h-3 shrink-0" />
                <span>
                  {t.admin.lastSyncLabel}: {formatSyncClock(lastSyncAt)}
                </span>
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              {t.admin.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {t.admin.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {notice && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/80 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{notice}</span>
              </span>
            )}

            <button
              type="button"
              disabled={refreshingManual}
              onClick={handleManualRefresh}
              className="inline-flex items-center gap-2 min-h-[38px] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700/90 border border-slate-200/80 dark:border-slate-700/80 rounded-xl transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingManual ? 'animate-spin' : ''}`} />
              <span>{t.common.retry}</span>
            </button>

            <button
              type="button"
              disabled={busyId === 'seed-tools'}
              onClick={handleSeedTools}
              className="inline-flex items-center gap-2 min-h-[38px] px-3.5 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{t.admin.seedDefaultTools}</span>
            </button>
          </div>
        </div>
      </motion.section>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-600 dark:text-rose-400 hover:opacity-80"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Real-Data KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            key: 'users',
            label: t.admin.totalUsersKpi,
            value: String(metrics.totalUsers),
            sub: `${metrics.onlineCount} ${t.admin.onlineNowLabel} · ${metrics.blockedCount} ${t.admin.blockedBadge}`,
            icon: <Users className="w-5 h-5" />,
            iconClass: 'bg-amber-500/12 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
          },
          {
            key: 'desktop',
            label: t.admin.desktopUsersKpi,
            value: String(metrics.desktopCount),
            sub: `${metrics.webCount} ${t.admin.webBrowserLabel}`,
            icon: <Monitor className="w-5 h-5" />,
            iconClass: 'bg-sky-500/12 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
          },
          {
            key: 'tools',
            label: t.admin.activeToolsKpi,
            value: `${metrics.activeToolsCount} / ${tools.length}`,
            sub: `${tools.length} ${t.admin.totalToolsLabel}`,
            icon: <Power className="w-5 h-5" />,
            iconClass: 'bg-emerald-500/12 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
          },
          {
            key: 'sessions',
            label: t.admin.toolSessionsKpi,
            value: String(metrics.totalToolOpens),
            sub: `${metrics.totalLogins} ${t.admin.totalLoginsLabel}`,
            icon: <Activity className="w-5 h-5" />,
            iconClass: 'bg-indigo-500/12 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
          },
        ].map((card, idx) => (
          <motion.div
            key={card.key}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: idx * 0.04 }}
            className="bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-5 flex items-start justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {card.label}
              </p>
              <p className="font-display text-2xl font-bold text-slate-950 dark:text-white font-mono tabular-nums">
                {loadingUsers && card.key !== 'tools' ? '—' : card.value}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                {card.sub}
              </p>
            </div>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}>
              {card.icon}
            </div>
          </motion.div>
        ))}
      </section>

      {/* Global Maintenance Page & Admin Bypass Controls */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className={`rounded-2xl border p-5 sm:p-6 space-y-5 transition-colors ${
          maintEnabled
            ? 'bg-amber-50/45 dark:bg-amber-950/15 border-amber-300/90 dark:border-amber-700/70'
            : 'bg-white dark:bg-[#111622] border-slate-200/90 dark:border-slate-800/90'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                maintEnabled
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-amber-400'
              }`}
            >
              <Wrench className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                  {t.admin.maintenanceSection}
                </h3>
                <span
                  className={`text-xs font-semibold ${
                    maintEnabled
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  · {maintEnabled ? t.admin.maintenanceActiveStatus : t.admin.maintenanceInactiveStatus}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                {t.admin.maintenanceDesc}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onPreviewMaintenance && (
              <button
                type="button"
                onClick={() => onPreviewMaintenance(buildPreviewMaintenanceConfig())}
                className="inline-flex items-center gap-2 min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-amber-400 dark:hover:border-amber-500 transition-colors whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{t.admin.previewMaintenanceBtn}</span>
              </button>
            )}

            <button
              type="button"
              disabled={!isOnline || savingMaint}
              aria-pressed={maintEnabled}
              onClick={() => {
                const next = !maintEnabled;
                setMaintEnabled(next);
                void persistMaintenanceConfig({ enabled: next });
              }}
              className={`inline-flex items-center gap-2 min-h-[38px] px-4 py-2 text-xs font-semibold rounded-xl border transition-colors disabled:opacity-50 whitespace-nowrap ${
                maintEnabled
                  ? 'bg-rose-600 text-white border-rose-600 hover:bg-rose-500'
                  : 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400'
              }`}
            >
              <Power className="w-3.5 h-3.5 shrink-0" />
              <span>
                {maintEnabled
                  ? t.admin.maintenanceDisableToggle
                  : t.admin.maintenanceEnableToggle}
              </span>
            </button>
          </div>
        </div>

        {!isOnline && (
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{t.admin.maintenanceOfflineDisabled}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1 border-t border-slate-200/70 dark:border-slate-800/80">
          <div className="lg:col-span-5 space-y-1.5">
            <label
              htmlFor="admin-maint-title"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {t.admin.maintenanceTitleLabel}
            </label>
            <input
              id="admin-maint-title"
              type="text"
              maxLength={140}
              value={maintTitle}
              onChange={(e) => setMaintTitle(e.target.value)}
              placeholder={t.admin.maintenanceTitlePlaceholder}
              className="w-full min-h-[38px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="lg:col-span-7 space-y-1.5">
            <label
              htmlFor="admin-maint-msg"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {t.admin.maintenanceMessageLabel}
            </label>
            <input
              id="admin-maint-msg"
              type="text"
              maxLength={400}
              value={maintMessage}
              onChange={(e) => setMaintMessage(e.target.value)}
              placeholder={t.admin.maintenanceMessagePlaceholder}
              className="w-full min-h-[38px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-1">
          <div className="space-y-3 flex-1 min-w-0">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={countdownEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  setCountdownEnabled(next);
                  if (next && !endsAtInput) {
                    setEndsAtInput(getDefaultEndsAtInput(60));
                  }
                }}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-amber-500 focus:ring-amber-500"
              />
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t.admin.countdownToggleLabel}
              </span>
            </label>

            {countdownEnabled && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-wrap">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="admin-maint-endsat"
                    className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
                  >
                    {t.admin.countdownEndsAtLabel}:
                  </label>
                  <input
                    id="admin-maint-endsat"
                    type="datetime-local"
                    value={endsAtInput}
                    onChange={(e) => setEndsAtInput(e.target.value)}
                    className="min-h-[36px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { label: '+15m', mins: 15 },
                    { label: '+1h', mins: 60 },
                    { label: '+4h', mins: 240 },
                    { label: '+24h', mins: 1440 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPresetMinutes(preset.mins)}
                      className="px-2.5 py-1.5 text-[11px] font-mono font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/20 hover:text-amber-700 dark:hover:text-amber-300 text-slate-700 dark:text-slate-300 transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!isOnline || savingMaint}
            onClick={() => void persistMaintenanceConfig()}
            className="inline-flex items-center justify-center gap-2 min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.saveMaintenanceBtn}</span>
          </button>
        </div>
      </motion.section>

      {/* Real-Data Interactive Analytics Row */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Chart 1: Real Tool Usage Breakdown */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.08 }}
          className="xl:col-span-7 bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                {t.admin.toolUsageChartTitle}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.admin.toolUsageChartSub}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400 self-start sm:self-center">
              {metrics.totalToolOpens} {t.admin.opensLabel}
            </span>
          </div>

          {metrics.toolUsageList.length === 0 ? (
            <div className="py-10 text-center rounded-xl bg-slate-50/70 dark:bg-slate-900/50 border border-dashed border-slate-200 dark:border-slate-800 px-4">
              <Activity className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {t.admin.noToolUsageYet}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {metrics.toolUsageList.slice(0, 8).map((item, idx) => {
                const pct = Math.max(6, Math.round((item.opens / metrics.maxRouteOpens) * 100));
                const style = ROUTE_COLORS[item.route] ?? ROUTE_COLORS.dashboard;
                return (
                  <div key={item.route} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200 min-w-0">
                        <span style={{ color: style.color }}>{getRouteIcon(item.route)}</span>
                        <span className="truncate">{getRouteLabel(item.route)}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                        <strong className="text-slate-950 dark:text-white">{item.opens}</strong>{' '}
                        {t.admin.opensLabel} · {item.usersCount} {t.admin.usersUsingLabel}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.45, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                        className={`h-full rounded-full ${style.barClass}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>

        {/* Chart 2: Interactive SVG Donut (Desktop vs Web / Online vs Blocked) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.12 }}
          className="xl:col-span-5 bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
              {t.admin.platformChartTitle}
            </h3>

            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
              {(
                [
                  { id: 'platforms', label: t.admin.tabPlatforms },
                  { id: 'accounts', label: t.admin.tabAccounts },
                ] as const
              ).map((tab) => {
                const active = donutMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDonutMode(tab.id)}
                    className={`relative px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'text-slate-950 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="adminDonutModeTab"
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

          <div className="flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center gap-5 flex-1 justify-center">
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 144 144" className="w-full h-full -rotate-90">
                <circle
                  cx="72"
                  cy="72"
                  r={donutRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="15"
                  className="text-slate-100 dark:text-slate-800"
                />
                {donutSlices.total > 0 &&
                  (() => {
                    let accumulated = 0;
                    return donutSlices.items.map((slice) => {
                      if (slice.value <= 0) return null;
                      const fraction = slice.value / donutSlices.total;
                      const dashLength = fraction * donutCirc;
                      const offset = -accumulated * donutCirc;
                      accumulated += fraction;
                      const highlighted = hoveredSlice === null || hoveredSlice === slice.key;
                      return (
                        <motion.circle
                          key={slice.key}
                          cx="72"
                          cy="72"
                          r={donutRadius}
                          fill="none"
                          stroke={slice.color}
                          strokeWidth={hoveredSlice === slice.key ? 18 : 15}
                          strokeDasharray={`${dashLength} ${donutCirc}`}
                          strokeDashoffset={offset}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: highlighted ? 1 : 0.35 }}
                          transition={{ duration: 0.3 }}
                          onMouseEnter={() => setHoveredSlice(slice.key)}
                          onMouseLeave={() => setHoveredSlice(null)}
                          className="cursor-pointer transition-all"
                        />
                      );
                    });
                  })()}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                <span className="text-xl font-bold text-slate-950 dark:text-white font-mono tabular-nums">
                  {donutSlices.centerValue}
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                  {donutSlices.centerLabel}
                </span>
              </div>
            </div>

            <div className="w-full space-y-2 flex-1 min-w-0">
              {donutSlices.items.map((slice) => {
                const pct =
                  donutSlices.total > 0 ? Math.round((slice.value / donutSlices.total) * 100) : 0;
                return (
                  <div
                    key={slice.key}
                    onMouseEnter={() => setHoveredSlice(slice.key)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    className={`px-3 py-2 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                      hoveredSlice === slice.key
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
                        {slice.value}
                      </span>
                      <span className="text-[11px] text-slate-400 ms-1.5">{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </section>

      {/* Micro-Tools Activation & Control Section */}
      <section className="bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
              {t.admin.toolsSection}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {metrics.activeToolsCount} / {tools.length} {t.admin.activeToolsKpi}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={toolSearch}
                onChange={(e) => setToolSearch(e.target.value)}
                placeholder={t.admin.filterToolsPlaceholder}
                className="w-full sm:w-48 min-h-[36px] ps-8 pe-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: t.admin.allCategories },
                  { id: 'documents', label: t.dashboard.categories.documents },
                  { id: 'finance', label: t.dashboard.categories.finance },
                  { id: 'media', label: t.dashboard.categories.media },
                  { id: 'utilities', label: t.dashboard.categories.utilities },
                ] as const
              ).map((cat) => {
                const active = toolCategoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setToolCategoryFilter(cat.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950 font-semibold'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Desktop Tools Table */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-sm border-collapse text-start">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3 text-start">{t.admin.toolsSection}</th>
                <th className="px-4 py-3 text-start">{t.admin.usageCount}</th>
                <th className="px-4 py-3 text-start">{t.admin.toolStatus}</th>
                <th className="px-4 py-3 text-start">{t.admin.toolVisibility}</th>
                <th className="px-5 py-3 text-end">{t.admin.toolOrder}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {filteredTools.map((tool) => {
                const copy = t.dashboard.toolItems[tool.key as keyof typeof t.dashboard.toolItems];
                const opens = metrics.usageByToolId.get(tool.id) ?? 0;
                const isBusy = busyId === tool.id;
                return (
                  <tr
                    key={tool.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                          {getToolIcon(tool.id)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-950 dark:text-white truncate">
                            {copy?.title ?? tool.id}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                            {tool.id} · {t.dashboard.categories[tool.category]}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-slate-950 dark:text-white">{opens}</span>{' '}
                      {t.admin.opensLabel}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        {(
                          [
                            {
                              id: 'active' as ToolStatus,
                              label: t.admin.statusActive,
                              activeClass:
                                'bg-emerald-600 text-white shadow-2xs',
                            },
                            {
                              id: 'coming_soon' as ToolStatus,
                              label: t.admin.statusComingSoon,
                              activeClass:
                                'bg-amber-500 text-slate-950 shadow-2xs',
                            },
                            {
                              id: 'deactivated' as ToolStatus,
                              label: t.admin.statusDeactivated,
                              activeClass:
                                'bg-rose-600 text-white shadow-2xs',
                            },
                          ] as const
                        ).map((opt) => {
                          const selected = tool.status === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                if (!selected) {
                                  void handleSaveTool({ ...tool, status: opt.id });
                                }
                              }}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 ${
                                selected
                                  ? opt.activeClass
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSaveTool({ ...tool, visible: !tool.visible })}
                        className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap disabled:opacity-50 ${
                          tool.visible
                            ? 'bg-slate-50 text-slate-700 border-slate-200 hover:border-amber-400 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700'
                            : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800/80 dark:text-slate-400 dark:border-slate-700'
                        }`}
                      >
                        {tool.visible ? (
                          <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{tool.visible ? t.admin.visible : t.admin.hidden}</span>
                      </button>
                    </td>

                    <td className="px-5 py-3.5 text-end">
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        defaultValue={tool.sortOrder}
                        key={`${tool.id}-${tool.sortOrder}`}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val) && val >= 0 && val <= 1000 && val !== tool.sortOrder) {
                            void handleSaveTool({ ...tool, sortOrder: val });
                          }
                        }}
                        className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums text-end bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Tablet & Mobile Tools Cards */}
        <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-3 p-4">
          {filteredTools.map((tool) => {
            const copy = t.dashboard.toolItems[tool.key as keyof typeof t.dashboard.toolItems];
            const opens = metrics.usageByToolId.get(tool.id) ?? 0;
            const isBusy = busyId === tool.id;
            return (
              <div
                key={tool.id}
                className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-slate-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                      {getToolIcon(tool.id)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                        {copy?.title ?? tool.id}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {t.dashboard.categories[tool.category]} ·{' '}
                        <span className="font-mono tabular-nums">
                          {opens} {t.admin.opensLabel}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    {(
                      [
                        {
                          id: 'active' as ToolStatus,
                          label: t.admin.statusActive,
                          activeClass: 'bg-emerald-600 text-white',
                        },
                        {
                          id: 'coming_soon' as ToolStatus,
                          label: t.admin.statusComingSoon,
                          activeClass: 'bg-amber-500 text-slate-950',
                        },
                        {
                          id: 'deactivated' as ToolStatus,
                          label: t.admin.statusDeactivated,
                          activeClass: 'bg-rose-600 text-white',
                        },
                      ] as const
                    ).map((opt) => {
                      const selected = tool.status === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (!selected) {
                              void handleSaveTool({ ...tool, status: opt.id });
                            }
                          }}
                          className={`min-h-[32px] px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors truncate disabled:opacity-50 ${
                            selected
                              ? opt.activeClass
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSaveTool({ ...tool, visible: !tool.visible })}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    >
                      {tool.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{tool.visible ? t.admin.visible : t.admin.hidden}</span>
                    </button>

                    <input
                      type="number"
                      min={0}
                      max={1000}
                      defaultValue={tool.sortOrder}
                      key={`m-${tool.id}-${tool.sortOrder}`}
                      aria-label={t.admin.toolOrder}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val) && val >= 0 && val <= 1000 && val !== tool.sortOrder) {
                          void handleSaveTool({ ...tool, sortOrder: val });
                        }
                      }}
                      className="w-20 min-h-[36px] px-2 py-1 text-xs font-mono tabular-nums text-center bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Real-Time Users, Logins, Desktop Presence, Tools Used & Blocking */}
      <section className="bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                {t.admin.usersSection}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {filteredUsers.length} / {users.length} {t.admin.totalUsersKpi}
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={t.admin.searchUsersPlaceholder}
                className="w-full min-h-[38px] ps-8 pe-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: t.admin.filterAll, count: metrics.totalUsers },
                { id: 'online', label: t.admin.filterOnline, count: metrics.onlineCount },
                { id: 'desktop', label: t.admin.filterDesktop, count: metrics.desktopCount },
                { id: 'web', label: t.admin.filterWeb, count: metrics.webCount },
                { id: 'blocked', label: t.admin.filterBlocked, count: metrics.blockedCount },
                { id: 'admins', label: t.admin.filterAdmins, count: metrics.adminCount },
              ] as const
            ).map((tab) => {
              const active = userFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setUserFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950 font-semibold'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">{tab.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {loadingUsers ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-14 bg-slate-100 dark:bg-slate-800/60 rounded-xl animate-pulse"
              />
            ))}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Users className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.admin.noUsersMatch}</p>
            {(userSearch || userFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setUserSearch('');
                  setUserFilter('all');
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
              >
                {t.admin.clearFilters}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Users Table */}
            <div className="hidden xl:block overflow-x-auto">
              <table className="w-full text-sm border-collapse text-start">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="px-5 py-3 text-start">{t.admin.userName}</th>
                    <th className="px-4 py-3 text-start">{t.admin.platformCol}</th>
                    <th className="px-4 py-3 text-start">{t.admin.lastLoginCol}</th>
                    <th className="px-4 py-3 text-start">{t.admin.toolsUsedCol}</th>
                    <th className="px-4 py-3 text-start">{t.admin.userStatus}</th>
                    <th className="px-5 py-3 text-end">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                  {filteredUsers.map((u) => {
                    const isPrimaryAdmin = u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
                    const isSelf = u.uid === currentUser.uid;
                    const lockedActions = isPrimaryAdmin || isSelf || busyId === u.uid;
                    const topTools = Object.entries(u.toolUsage ?? {})
                      .filter(([, count]) => typeof count === 'number' && count > 0)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 3);

                    return (
                      <tr
                        key={u.uid}
                        className={`hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors ${
                          u.disabled ? 'bg-rose-50/30 dark:bg-rose-950/10' : ''
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3 min-w-0">
                            {u.photoURL ? (
                              <img
                                src={u.photoURL}
                                alt={u.displayName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 flex items-center justify-center text-xs font-bold shrink-0">
                                {(u.displayName || u.email || 'U').slice(0, 1).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-slate-950 dark:text-white truncate">
                                  {u.displayName || '—'}
                                </span>
                                {u.role === 'admin' && (
                                  <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                    · {isPrimaryAdmin ? t.admin.primaryAdminTag : t.admin.adminRole}
                                  </span>
                                )}
                                {isSelf && (
                                  <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                                    ({t.admin.selfAccountTag})
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                                {u.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="space-y-0.5 text-xs">
                            <div className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                              {u.lastPlatform === 'desktop' ? (
                                <Monitor className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              ) : (
                                <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              <span>
                                {u.lastPlatform === 'desktop'
                                  ? t.admin.desktopAppLabel
                                  : u.lastPlatform === 'web'
                                    ? t.admin.webBrowserLabel
                                    : t.admin.notRecordedLabel}
                              </span>
                            </div>
                            <div
                              className={`flex items-center gap-1 text-[11px] ${
                                u.disabled
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : u.isOnline
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {u.isOnline && !u.disabled ? (
                                <Wifi className="w-3 h-3 shrink-0" />
                              ) : (
                                <WifiOff className="w-3 h-3 shrink-0" />
                              )}
                              <span>
                                {u.disabled
                                  ? t.admin.blockedBadge
                                  : u.isOnline
                                    ? t.admin.onlineBadge
                                    : t.admin.offlineBadge}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="space-y-0.5 text-xs font-mono tabular-nums">
                            <p className="text-slate-800 dark:text-slate-200">
                              {formatTimestamp(u.lastLoginAt || u.lastSeenAt || u.updatedAt)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {u.loginCount ?? 0} {t.admin.loginsCountCol}
                            </p>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="space-y-1 text-xs max-w-[260px]">
                            {u.lastToolId && (
                              <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                <span className="text-slate-400 font-normal">
                                  {t.admin.lastToolLabel}:{' '}
                                </span>
                                {getRouteLabel(u.lastToolId)}
                              </p>
                            )}
                            {topTools.length > 0 ? (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                                {topTools
                                  .map(([routeId, count]) => `${getRouteLabel(routeId)} (${count})`)
                                  .join(' · ')}
                              </p>
                            ) : (
                              !u.lastToolId && (
                                <span className="text-[11px] text-slate-400">
                                  {t.admin.notRecordedLabel}
                                </span>
                              )
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              u.disabled
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {u.disabled ? (
                              <Ban className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{u.disabled ? t.admin.disabled : t.admin.active}</span>
                          </span>
                        </td>

                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={lockedActions}
                              onClick={() => handleToggleUserRole(u)}
                              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 rounded-xl transition-colors whitespace-nowrap"
                            >
                              <UserCog className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.admin.toggleRole}</span>
                            </button>

                            <button
                              type="button"
                              disabled={lockedActions}
                              onClick={() => handleToggleUserStatus(u)}
                              className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-xl border disabled:opacity-40 transition-colors whitespace-nowrap ${
                                u.disabled
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/45 dark:text-emerald-300 dark:border-emerald-800/80'
                                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/80'
                              }`}
                            >
                              {u.disabled ? (
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <Ban className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{u.disabled ? t.admin.unblockUser : t.admin.blockUser}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Laptop / Tablet / Mobile User Cards */}
            <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-3.5 p-4">
              {filteredUsers.map((u) => {
                const isPrimaryAdmin = u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
                const isSelf = u.uid === currentUser.uid;
                const lockedActions = isPrimaryAdmin || isSelf || busyId === u.uid;
                const topTools = Object.entries(u.toolUsage ?? {})
                  .filter(([, count]) => typeof count === 'number' && count > 0)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 3);

                return (
                  <div
                    key={u.uid}
                    className={`p-4 rounded-xl border space-y-3 ${
                      u.disabled
                        ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/30 dark:bg-rose-950/15'
                        : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {u.photoURL ? (
                          <img
                            src={u.photoURL}
                            alt={u.displayName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 flex items-center justify-center text-xs font-bold shrink-0">
                            {(u.displayName || u.email || 'U').slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                              {u.displayName || '—'}
                            </p>
                            {u.role === 'admin' && (
                              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                · {isPrimaryAdmin ? t.admin.primaryAdminTag : t.admin.adminRole}
                              </span>
                            )}
                            {isSelf && (
                              <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                                ({t.admin.selfAccountTag})
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                            {u.email}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                          u.disabled
                            ? 'text-rose-600 dark:text-rose-400'
                            : u.isOnline
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {u.disabled ? (
                          <Ban className="w-3.5 h-3.5" />
                        ) : u.isOnline ? (
                          <Wifi className="w-3.5 h-3.5" />
                        ) : (
                          <WifiOff className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {u.disabled
                            ? t.admin.blockedBadge
                            : u.isOnline
                              ? t.admin.onlineBadge
                              : t.admin.offlineBadge}
                        </span>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
                      <div>
                        <p className="text-[11px] text-slate-400">{t.admin.platformCol}</p>
                        <p className="font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 mt-0.5">
                          {u.lastPlatform === 'desktop' ? (
                            <Monitor className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          ) : (
                            <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          )}
                          <span>
                            {u.lastPlatform === 'desktop'
                              ? t.admin.desktopAppLabel
                              : u.lastPlatform === 'web'
                                ? t.admin.webBrowserLabel
                                : t.admin.notRecordedLabel}
                          </span>
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-slate-400">{t.admin.lastLoginCol}</p>
                        <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                          {formatTimestamp(u.lastLoginAt || u.lastSeenAt || u.updatedAt)} (
                          {u.loginCount ?? 0})
                        </p>
                      </div>
                    </div>

                    <div className="text-xs">
                      <p className="text-[11px] text-slate-400">{t.admin.toolsUsedCol}</p>
                      {topTools.length > 0 || u.lastToolId ? (
                        <p className="text-slate-700 dark:text-slate-300 mt-0.5 font-mono text-[11px] leading-relaxed">
                          {u.lastToolId ? `${t.admin.lastToolLabel}: ${getRouteLabel(u.lastToolId)}` : ''}
                          {u.lastToolId && topTools.length > 0 ? ' · ' : ''}
                          {topTools
                            .map(([routeId, count]) => `${getRouteLabel(routeId)} (${count})`)
                            .join(', ')}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {t.admin.notRecordedLabel}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={lockedActions}
                        onClick={() => handleToggleUserRole(u)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-40 rounded-xl transition-colors"
                      >
                        <UserCog className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.admin.toggleRole}</span>
                      </button>

                      <button
                        type="button"
                        disabled={lockedActions}
                        onClick={() => handleToggleUserStatus(u)}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl border disabled:opacity-40 transition-colors ${
                          u.disabled
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/45 dark:text-emerald-300 dark:border-emerald-800/80'
                            : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/80'
                        }`}
                      >
                        {u.disabled ? (
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Ban className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{u.disabled ? t.admin.unblockUser : t.admin.blockUser}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
