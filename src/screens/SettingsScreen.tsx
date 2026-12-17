import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Briefcase,
  Check,
  ChevronDown,
  Command,
  Database,
  Download,
  Eye,
  EyeOff,
  FileText,
  Globe,
  HardDrive,
  KeyRound,
  LayoutGrid,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  clearAllStudioCaches,
  clearStudioCache,
  getSidebarCollapsedPreference,
  getStudioCacheByteSize,
  loadWorkspaceAppSettings,
  OPEN_COMMAND_PALETTE_EVENT,
  resetWorkspaceAppSettings,
  saveWorkspaceAppSettings,
  setSidebarCollapsedPreference,
  SIDEBAR_SYNC_EVENT,
  type MotionPreference,
  type StartRouteOption,
  type StudioCacheId,
  type WorkspaceAppSettings,
} from '../core/appSettings';
import {
  isBootSoundMuted,
  setBootSoundMuted,
  triggerDesktopReload,
  unlockBootAudio,
} from '../core/bootReload';
import {
  applyAppUpdate,
  checkForAppUpdates,
  downloadAppUpdate,
  openWhatsNewGuide,
  setAppAutoDownloadEnabled,
  useAppUpdater,
} from '../core/appUpdater';
import { CURRENCIES } from '../core/money';
import { isElectronRuntime } from '../core/platform';
import {
  isResumeAutosaveNoticeHidden,
  setResumeAutosaveNoticeHidden,
} from '../core/resumeStorage';
import { useTheme } from '../core/theme';
import {
  DEFAULT_TOOLS,
  FIELD_LIMITS,
  isRouteToolEnabled,
  isWorkspaceAdmin,
  type CurrencyCode,
  type DevisSubSection,
  type LanguageCode,
  type MicroTool,
  type ThemeMode,
  type UserPreferences,
  type UserProfile,
} from '../core/types';
import { useI18n } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import { userHasPasswordProvider } from '../services/firebase/authService';
import { FIREBASE_METADATA } from '../services/firebase/config';
import { getFirebaseAuthErrorCode } from '../services/firebase/errors';

export interface SettingsWorkspaceStats {
  quotesCount: number;
  invoicesCount: number;
  paymentsCount: number;
  clientsCount: number;
  articlesCount: number;
  resumesCount: number;
  qrCodesCount: number;
}

interface SettingsScreenProps {
  user: UserProfile;
  tools?: MicroTool[];
  isOnline?: boolean;
  pendingSyncCount?: number;
  syncingNow?: boolean;
  workspaceStats?: SettingsWorkspaceStats;
  onSyncNow?: () => Promise<void> | void;
  onRefreshCloudData?: () => Promise<void>;
  onExportWorkspaceBackup?: () => void;
  onSendPasswordReset?: () => Promise<void>;
  onSignOut?: () => Promise<void> | void;
  onSavePreferences: (prefs: UserPreferences) => Promise<void>;
  onDeleteAccount?: (password?: string) => Promise<void>;
}

type SettingsSectionId =
  | 'general'
  | 'billing'
  | 'workspace'
  | 'studios'
  | 'data'
  | 'account';

const BRAND_ASSET_PATHS = [
  'public/images/light-logo.png',
  'public/images/dark-logo.png',
  'public/images/appicon.png',
  'public/images/favicon.ico',
];

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return `${kb.toFixed(kb >= 10 ? 0 : 1)} KB`;
}

function ToggleSwitch({
  id,
  checked,
  onToggle,
  disabled = false,
  labelledBy,
}: {
  id: string;
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  labelledBy?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 disabled:opacity-50 ${
        checked ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
          checked
            ? 'translate-x-5 rtl:-translate-x-5'
            : 'translate-x-0.5 rtl:-translate-x-0.5'
        }`}
      />
    </button>
  );
}

export function SettingsScreen({
  user,
  tools = DEFAULT_TOOLS,
  isOnline = true,
  pendingSyncCount = 0,
  syncingNow = false,
  workspaceStats,
  onSyncNow,
  onRefreshCloudData,
  onExportWorkspaceBackup,
  onSendPasswordReset,
  onSignOut,
  onSavePreferences,
  onDeleteAccount,
}: SettingsScreenProps) {
  const { t, language, setLanguage } = useI18n();
  const { theme, setTheme } = useTheme();
  const updater = useAppUpdater();
  const isElectron = isElectronRuntime();
  const isAdmin = isWorkspaceAdmin(user);

  const [activeSection, setActiveSection] = useState<SettingsSectionId>('general');
  const [searchQuery, setSearchQuery] = useState('');

  // Cloud-synced Business & Quote defaults
  const [currency, setCurrency] = useState<CurrencyCode>(user.preferences.currency || 'MAD');
  const [defaultSellerName, setDefaultSellerName] = useState(
    user.preferences.defaultSellerName || ''
  );
  const [defaultSellerDetails, setDefaultSellerDetails] = useState(
    user.preferences.defaultSellerDetails || ''
  );
  const [defaultTaxRate, setDefaultTaxRate] = useState<number>(
    user.preferences.defaultTaxRate ?? 20
  );
  const [defaultTerms, setDefaultTerms] = useState(user.preferences.defaultTerms || '');
  const [savingBilling, setSavingBilling] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Device & Project Controls
  const [appSettings, setAppSettings] = useState<WorkspaceAppSettings>(() =>
    loadWorkspaceAppSettings(user.uid)
  );
  const [bootSoundEnabled, setBootSoundEnabled] = useState<boolean>(() => !isBootSoundMuted());
  const [sidebarCompact, setSidebarCompact] = useState<boolean>(() =>
    getSidebarCollapsedPreference()
  );
  const [hideResumeAutosaveNotice, setHideResumeAutosaveNotice] = useState<boolean>(() =>
    isResumeAutosaveNoticeHidden(user.uid)
  );
  const [instantSavedToast, setInstantSavedToast] = useState<string | null>(null);

  // Studio Caches Inspection
  const [cacheSizes, setCacheSizes] = useState<Record<StudioCacheId, number>>(() => ({
    mediaHistory: getStudioCacheByteSize('mediaHistory'),
    pdfWorkflows: getStudioCacheByteSize('pdfWorkflows'),
    devScratchpad: getStudioCacheByteSize('devScratchpad'),
    securityState: getStudioCacheByteSize('securityState'),
    securityWordlist: getStudioCacheByteSize('securityWordlist'),
  }));
  const [clearedCacheId, setClearedCacheId] = useState<string | null>(null);

  // Sync, Refresh, Backup & Password Reset states
  const [refreshingCloud, setRefreshingCloud] = useState(false);
  const [cloudRefreshedToast, setCloudRefreshedToast] = useState(false);
  const [backupToast, setBackupToast] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetSentStatus, setResetSentStatus] = useState<'idle' | 'sent' | 'error'>('idle');
  const [techDetailsOpen, setTechDetailsOpen] = useState(false);

  // Delete Account Modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmKeywordInput, setConfirmKeywordInput] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const requiresPassword = userHasPasswordProvider();
  const expectedKeyword = t.settings.deleteConfirmKeyword.trim().toUpperCase();
  const normalizedConfirmInput = confirmKeywordInput.trim().toUpperCase();
  const keywordMatches =
    normalizedConfirmInput.length > 0 &&
    (normalizedConfirmInput === expectedKeyword || normalizedConfirmInput === 'DELETE');
  const canConfirmDelete =
    Boolean(onDeleteAccount) &&
    isOnline &&
    !deletingAccount &&
    keywordMatches &&
    (!requiresPassword || deletePassword.length > 0);

  const isBillingDirty =
    currency !== (user.preferences.currency || 'MAD') ||
    defaultSellerName !== (user.preferences.defaultSellerName || '') ||
    defaultSellerDetails !== (user.preferences.defaultSellerDetails || '') ||
    (Number(defaultTaxRate) || 0) !== (user.preferences.defaultTaxRate ?? 20) ||
    defaultTerms !== (user.preferences.defaultTerms || '');

  useEffect(() => {
    setCurrency(user.preferences.currency || 'MAD');
    setDefaultSellerName(user.preferences.defaultSellerName || '');
    setDefaultSellerDetails(user.preferences.defaultSellerDetails || '');
    setDefaultTaxRate(user.preferences.defaultTaxRate ?? 20);
    setDefaultTerms(user.preferences.defaultTerms || '');
    setAppSettings(loadWorkspaceAppSettings(user.uid));
    setHideResumeAutosaveNotice(isResumeAutosaveNoticeHidden(user.uid));
  }, [user.uid, user.preferences]);

  useEffect(() => {
    const syncSidebarFromShell = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') {
        setSidebarCompact(detail);
      }
    };
    window.addEventListener(SIDEBAR_SYNC_EVENT, syncSidebarFromShell);
    return () => window.removeEventListener(SIDEBAR_SYNC_EVENT, syncSidebarFromShell);
  }, []);

  useEffect(() => {
    if (!deleteModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingAccount) {
        setDeleteModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteModalOpen, deletingAccount]);

  const flashInstantSaved = (label = t.settings.autoSavedBadge) => {
    setInstantSavedToast(label);
    window.setTimeout(() => {
      setInstantSavedToast((prev) => (prev === label ? null : prev));
    }, 2200);
  };

  const refreshCacheSizes = () => {
    setCacheSizes({
      mediaHistory: getStudioCacheByteSize('mediaHistory'),
      pdfWorkflows: getStudioCacheByteSize('pdfWorkflows'),
      devScratchpad: getStudioCacheByteSize('devScratchpad'),
      securityState: getStudioCacheByteSize('securityState'),
      securityWordlist: getStudioCacheByteSize('securityWordlist'),
    });
  };

  const handleLanguageChange = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    flashInstantSaved();
    void onSavePreferences({
      ...user.preferences,
      language: nextLang,
      theme,
    }).catch(() => {});
  };

  const handleThemeChange = (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    flashInstantSaved();
    void onSavePreferences({
      ...user.preferences,
      language,
      theme: nextTheme,
    }).catch(() => {});
  };

  const handleAppSettingChange = <K extends keyof WorkspaceAppSettings>(
    key: K,
    value: WorkspaceAppSettings[K]
  ) => {
    const updated = saveWorkspaceAppSettings(user.uid, { [key]: value });
    setAppSettings(updated);
    flashInstantSaved();
  };

  const handleToggleBootSound = () => {
    const nextEnabled = !bootSoundEnabled;
    setBootSoundEnabled(nextEnabled);
    setBootSoundMuted(!nextEnabled);
    if (nextEnabled) {
      unlockBootAudio();
    }
    flashInstantSaved();
  };

  const handleSidebarLayoutChange = (compact: boolean) => {
    setSidebarCompact(compact);
    setSidebarCollapsedPreference(compact);
    flashInstantSaved();
  };

  const handleToggleHideAutosaveNotice = () => {
    const next = !hideResumeAutosaveNotice;
    setHideResumeAutosaveNotice(next);
    setResumeAutosaveNoticeHidden(user.uid, next);
    flashInstantSaved();
  };

  const handleSaveBilling = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBilling(true);
    setSavedNotice(false);
    try {
      await onSavePreferences({
        language,
        theme,
        currency,
        defaultSellerName: defaultSellerName.trim(),
        defaultSellerDetails: defaultSellerDetails.trim(),
        defaultTaxRate: Math.min(100, Math.max(0, Number(defaultTaxRate) || 0)),
        defaultTerms: defaultTerms.trim(),
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSavingBilling(false);
    }
  };

  const handleDiscardBilling = () => {
    setCurrency(user.preferences.currency || 'MAD');
    setDefaultSellerName(user.preferences.defaultSellerName || '');
    setDefaultSellerDetails(user.preferences.defaultSellerDetails || '');
    setDefaultTaxRate(user.preferences.defaultTaxRate ?? 20);
    setDefaultTerms(user.preferences.defaultTerms || '');
  };

  const handleClearBillingFields = () => {
    setDefaultSellerName('');
    setDefaultSellerDetails('');
    setDefaultTaxRate(20);
    setDefaultTerms('');
  };

  const handleClearSingleCache = (cacheId: StudioCacheId) => {
    clearStudioCache(cacheId);
    refreshCacheSizes();
    setClearedCacheId(cacheId);
    window.setTimeout(() => {
      setClearedCacheId((prev) => (prev === cacheId ? null : prev));
    }, 1800);
  };

  const handleClearAllCaches = () => {
    clearAllStudioCaches();
    refreshCacheSizes();
    setClearedCacheId('all');
    window.setTimeout(() => {
      setClearedCacheId((prev) => (prev === 'all' ? null : prev));
    }, 1800);
  };

  const handleRefreshCloud = async () => {
    if (!onRefreshCloudData || !isOnline || refreshingCloud) return;
    setRefreshingCloud(true);
    setCloudRefreshedToast(false);
    try {
      await onRefreshCloudData();
      setCloudRefreshedToast(true);
      window.setTimeout(() => setCloudRefreshedToast(false), 2500);
    } finally {
      setRefreshingCloud(false);
    }
  };

  const handleExportBackup = () => {
    if (!onExportWorkspaceBackup) return;
    onExportWorkspaceBackup();
    setBackupToast(true);
    window.setTimeout(() => setBackupToast(false), 2400);
  };

  const handleResetAppDefaults = () => {
    const reset = resetWorkspaceAppSettings(user.uid);
    setAppSettings(reset);
    setBootSoundEnabled(true);
    setBootSoundMuted(false);
    setSidebarCompact(false);
    setSidebarCollapsedPreference(false);
    flashInstantSaved();
  };

  const handleSendPasswordReset = async () => {
    if (!onSendPasswordReset || !isOnline || sendingReset) return;
    setSendingReset(true);
    setResetSentStatus('idle');
    try {
      await onSendPasswordReset();
      setResetSentStatus('sent');
    } catch {
      setResetSentStatus('error');
    } finally {
      setSendingReset(false);
    }
  };

  const openDeleteModal = () => {
    setConfirmKeywordInput('');
    setDeletePassword('');
    setShowDeletePassword(false);
    setDeleteError(null);
    setDeleteModalOpen(true);
  };

  const closeDeleteModal = () => {
    if (deletingAccount) return;
    setDeleteModalOpen(false);
  };

  const mapDeleteError = (err: unknown): string => {
    const code = getFirebaseAuthErrorCode(err);
    if (code === 'auth/network-request-failed') {
      return t.settings.deleteOfflineError;
    }
    if (code === 'auth/desktop-oauth-unconfigured') {
      return t.auth.desktopOauthUnconfiguredHint;
    }
    if (code === 'auth/desktop-oauth-invalid-config') {
      return t.auth.desktopOauthInvalidConfigHint;
    }
    if (code === 'auth/desktop-oauth-canceled') {
      return t.auth.desktopOauthCanceledHint;
    }
    if (code === 'auth/desktop-oauth-timeout') {
      return t.auth.desktopOauthTimeoutHint;
    }
    if (code === 'auth/desktop-oauth-in-progress') {
      return t.auth.desktopOauthInProgressHint;
    }
    if (code === 'auth/desktop-oauth-blocked') {
      return t.auth.desktopOauthBlockedHint;
    }
    if (code === 'auth/desktop-oauth-failed') {
      return t.auth.desktopOauthFailedHint;
    }
    if (
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/missing-password'
    ) {
      return t.settings.deleteWrongPasswordError;
    }
    if (code === 'auth/requires-recent-login') {
      return t.settings.deleteRequiresRecentLoginError;
    }
    if (code === 'auth/popup-blocked' || code === 'auth/popup-closed-by-user') {
      return t.settings.deletePopupBlockedError;
    }
    return t.settings.deleteGenericError;
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onDeleteAccount || !canConfirmDelete) return;

    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await onDeleteAccount(requiresPassword ? deletePassword : undefined);
      setDeleteModalOpen(false);
    } catch (err) {
      setDeleteError(mapDeleteError(err));
    } finally {
      setDeletingAccount(false);
    }
  };

  const startRouteOptions = useMemo<{ value: StartRouteOption; label: string }[]>(() => {
    const candidates: { value: StartRouteOption; label: string }[] = [
      { value: 'dashboard', label: t.nav.dashboard },
      { value: 'quote-builder', label: t.nav.quoteBuilder },
      { value: 'cv-builder', label: t.resume.studioTitle },
      { value: 'qr-studio', label: t.qrStudio.title },
      { value: 'image-studio', label: t.imageStudio.title },
      { value: 'pdf-studio', label: t.pdfStudio.title },
      { value: 'media-downloader', label: t.mediaDownloader.title },
      { value: 'security-studio', label: t.securityStudio.title },
      { value: 'developer-studio', label: t.developerStudio.title },
    ];
    return candidates.filter((opt) => isRouteToolEnabled(opt.value, tools, isAdmin));
  }, [isAdmin, t, tools]);

  const devisSectionOptions: { value: DevisSubSection; label: string }[] = [
    { value: 'overview', label: t.devisSuite.subNav.overview },
    { value: 'quotes', label: t.devisSuite.subNav.quotes },
    { value: 'invoices', label: t.devisSuite.subNav.invoices },
    { value: 'payments', label: t.devisSuite.subNav.payments },
    { value: 'articles', label: t.devisSuite.subNav.articles },
    { value: 'clients', label: t.devisSuite.subNav.clients },
  ];

  const studioCacheItems: { id: StudioCacheId; label: string }[] = [
    { id: 'mediaHistory', label: t.settings.cacheMediaHistory },
    { id: 'pdfWorkflows', label: t.settings.cachePdfWorkflows },
    { id: 'devScratchpad', label: t.settings.cacheDevScratchpad },
    { id: 'securityState', label: t.settings.cacheSecurityState },
    { id: 'securityWordlist', label: t.settings.cacheSecurityWordlist },
  ];

  const totalCacheBytes = (Object.values(cacheSizes) as number[]).reduce((a, b) => a + b, 0);

  const sectionsMeta = useMemo(
    () => [
      {
        id: 'general' as const,
        label: t.settings.navGeneral,
        icon: Palette,
        keywords: `${t.settings.navGeneral} ${t.settings.appearanceSection} ${t.settings.languageLabel} ${t.settings.themeLabel} ${t.settings.startupSplashTitle} ${t.settings.bootSoundTitle} ${t.settings.motionTitle} ${t.updates.sectionTitle} ${t.updates.checkNowBtn} auto update version english french spanish arabic dark light`,
      },
      {
        id: 'billing' as const,
        label: t.settings.navBilling,
        icon: Briefcase,
        keywords: `${t.settings.navBilling} ${t.settings.defaultsSection} ${t.settings.defaultCurrency} ${t.settings.defaultSellerName} ${t.settings.defaultSellerDetails} ${t.settings.defaultTaxRate} ${t.settings.defaultTerms} mad usd eur tax vat`,
      },
      {
        id: 'workspace' as const,
        label: t.settings.navWorkspace,
        icon: LayoutGrid,
        keywords: `${t.settings.navWorkspace} ${t.settings.defaultStartRouteLabel} ${t.settings.defaultDevisSectionLabel} ${t.settings.sidebarLayoutLabel} ${t.settings.shortcutsTitle} command palette reload`,
      },
      {
        id: 'studios' as const,
        label: t.settings.navStudios,
        icon: Sliders,
        keywords: `${t.settings.navStudios} ${t.settings.resumeSection} ${t.settings.hideResumeAutosaveNoticeTitle} ${t.settings.studioCachesTitle} pdf developer security media`,
      },
      {
        id: 'data' as const,
        label: t.settings.navData,
        icon: Database,
        keywords: `${t.settings.navData} ${t.settings.syncStatusTitle} ${t.settings.backupTitle} ${t.settings.resetAppSettingsTitle} export json offline firestore`,
      },
      {
        id: 'account' as const,
        label: t.settings.navAccount,
        icon: Shield,
        keywords: `${t.settings.navAccount} ${t.settings.accountSection} ${t.settings.passwordResetTitle} ${t.settings.dangerZoneTitle} ${t.settings.deleteAccountBtn} firebase sign out`,
      },
    ],
    [t.settings]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleSections = useMemo(() => {
    if (!normalizedQuery) return sectionsMeta;
    return sectionsMeta.filter((s) => s.keywords.toLowerCase().includes(normalizedQuery));
  }, [normalizedQuery, sectionsMeta]);

  const showSection = (id: SettingsSectionId) => {
    if (normalizedQuery) {
      return visibleSections.some((s) => s.id === id);
    }
    return activeSection === id;
  };

  const userInitial =
    (user.displayName || user.email || 'U').trim().charAt(0).toUpperCase() || 'U';

  const statsList = [
    { label: t.settings.inventoryQuotes, value: workspaceStats?.quotesCount ?? 0 },
    { label: t.settings.inventoryInvoices, value: workspaceStats?.invoicesCount ?? 0 },
    { label: t.settings.inventoryPayments, value: workspaceStats?.paymentsCount ?? 0 },
    { label: t.settings.inventoryClients, value: workspaceStats?.clientsCount ?? 0 },
    { label: t.settings.inventoryArticles, value: workspaceStats?.articlesCount ?? 0 },
    { label: t.settings.inventoryResumes, value: workspaceStats?.resumesCount ?? 0 },
    { label: t.settings.inventoryQrCodes, value: workspaceStats?.qrCodesCount ?? 0 },
  ];

  return (
    <div className="max-w-6xl mx-auto text-start space-y-6 pb-8">
      {/* Top Control Header + Live Search */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/90">
        <div className="space-y-1 min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {t.settings.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {t.settings.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <AnimatePresence>
            {instantSavedToast && (
              <motion.span
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{instantSavedToast}</span>
              </motion.span>
            )}
          </AnimatePresence>

          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.settings.searchPlaceholder}
              aria-label={t.settings.searchPlaceholder}
              className="w-full min-h-[42px] ps-9 pe-9 py-2 text-sm bg-white dark:bg-[#0D111A] border border-slate-200/90 dark:border-slate-800 rounded-xl text-slate-950 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.settings.clearSearch}
                className="absolute end-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Responsive Split Layout: Mobile/Tablet Horizontal Strip + Desktop Left Rail */}
      <div className="flex flex-col lg:grid lg:grid-cols-[248px_minmax(0,1fr)] gap-6 lg:gap-8 items-start">
        {!normalizedQuery && (
          <nav
            aria-label={t.settings.title}
            className="w-full lg:sticky lg:top-[calc(var(--window-header-height,0px)+5.5rem)]"
          >
            {/* Mobile & Tablet Horizontal Scroll Strip */}
            <div className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0 sidebar-scroll">
              {sectionsMeta.map((sec) => {
                const Icon = sec.icon;
                const isActive = activeSection === sec.id;
                const showDirty = sec.id === 'billing' && isBillingDirty;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center justify-between gap-2.5 min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 lg:w-full text-start ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/75 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-amber-400 dark:text-slate-950'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <span className="truncate">{sec.label}</span>
                    </span>
                    {showDirty && (
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        {/* Settings Main Content Canvas */}
        <div className="w-full min-w-0 space-y-6">
          {normalizedQuery && visibleSections.length === 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D111A] p-10 text-center space-y-3">
              <Search className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.settings.noSearchResults}
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-500 transition-colors"
              >
                {t.settings.clearSearch}
              </button>
            </div>
          )}

          {/* 1. APPEARANCE & STARTUP */}
          {showSection('general') && (
            <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D111A] overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              <div className="p-5 sm:p-6">
                <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  {t.settings.appearanceSection}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {t.settings.languageRestartHint}
                </p>
              </div>

              {/* Language Picker */}
              <div className="p-5 sm:p-6 space-y-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Globe className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{t.settings.languageLabel}</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {SUPPORTED_LANGUAGES.map((lang) => {
                    const selected = language === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => handleLanguageChange(lang.code)}
                        aria-pressed={selected}
                        className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-start transition-colors flex items-center justify-between gap-2 ${
                          selected
                            ? 'border-amber-500 bg-amber-50/75 dark:bg-amber-950/35 text-slate-950 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-xs sm:text-sm font-semibold truncate">
                            {lang.nativeLabel}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {lang.label}
                          </span>
                        </div>
                        {selected && (
                          <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Light / Dark Theme Surface Cards */}
              <div className="p-5 sm:p-6 space-y-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Sun className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{t.settings.themeLabel}</span>
                </div>

                <div
                  role="radiogroup"
                  aria-label={t.settings.themeLabel}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
                >
                  {/* Light Mode Preview Card */}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={theme === 'light'}
                    onClick={() => handleThemeChange('light')}
                    className={`group p-3.5 rounded-xl border text-start transition-colors space-y-3 ${
                      theme === 'light'
                        ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="h-20 rounded-lg border border-slate-200 bg-[#FAF9F6] p-2.5 flex flex-col justify-between overflow-hidden"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                          <span className="w-12 h-2 rounded-full bg-slate-800" />
                        </div>
                        <span className="w-6 h-2 rounded-full bg-slate-300" />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <span className="h-6 rounded bg-white border border-slate-200" />
                        <span className="h-6 rounded bg-white border border-slate-200 col-span-2" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                          <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>{t.settings.themeLight}</span>
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {t.settings.themeLightDesc}
                        </span>
                      </div>
                      {theme === 'light' && (
                        <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                    </div>
                  </button>

                  {/* Dark Mode Preview Card */}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={theme === 'dark'}
                    onClick={() => handleThemeChange('dark')}
                    className={`group p-3.5 rounded-xl border text-start transition-colors space-y-3 ${
                      theme === 'dark'
                        ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="h-20 rounded-lg border border-slate-800 bg-[#090C12] p-2.5 flex flex-col justify-between overflow-hidden"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                          <span className="w-12 h-2 rounded-full bg-slate-200" />
                        </div>
                        <span className="w-6 h-2 rounded-full bg-slate-700" />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <span className="h-6 rounded bg-[#0D111A] border border-slate-800" />
                        <span className="h-6 rounded bg-[#0D111A] border border-slate-800 col-span-2" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                          <Moon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>{t.settings.themeDark}</span>
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {t.settings.themeDarkDesc}
                        </span>
                      </div>
                      {theme === 'dark' && (
                        <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                    </div>
                  </button>
                </div>
              </div>

              {/* Signature Startup Screen */}
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <label
                      htmlFor="toggle-boot-splash"
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
                    >
                      {t.settings.startupSplashTitle}
                    </label>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.settings.startupSplashDesc}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => triggerDesktopReload()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-amber-500 transition-colors whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.settings.replaySplashBtn}</span>
                  </button>
                  <ToggleSwitch
                    id="toggle-boot-splash"
                    checked={appSettings.showBootSplash}
                    onToggle={() =>
                      handleAppSettingChange('showBootSplash', !appSettings.showBootSplash)
                    }
                  />
                </div>
              </div>

              {/* Boot & Reload Sound Chime */}
              <div className="p-5 sm:p-6 flex items-start sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <label
                      htmlFor="toggle-boot-sound"
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
                    >
                      {t.settings.bootSoundTitle}
                    </label>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.settings.bootSoundDesc}
                  </p>
                </div>

                <ToggleSwitch
                  id="toggle-boot-sound"
                  checked={bootSoundEnabled}
                  onToggle={handleToggleBootSound}
                />
              </div>

              {/* Interface Motion Preference */}
              <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.settings.motionTitle}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.settings.motionDesc}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-xl shrink-0">
                  {(
                    [
                      { id: 'system', label: t.settings.motionSystem },
                      { id: 'full', label: t.settings.motionFull },
                      { id: 'reduced', label: t.settings.motionReduced },
                    ] as { id: MotionPreference; label: string }[]
                  ).map((opt) => {
                    const active = appSettings.motionPreference === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleAppSettingChange('motionPreference', opt.id)}
                        className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* APP UPDATES & VERSION (ALL PLATFORMS) */}
          {showSection('general') && (
            <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D111A] overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    {t.updates.sectionTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {t.updates.sectionSubtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => openWhatsNewGuide()}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.updates.whatsNewBtn}</span>
                  </button>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                    v{updater.currentVersion}
                  </span>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
                    <span className="block text-slate-500 dark:text-slate-400">
                      {t.updates.channelLabel}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 block">
                      {updater.channel === 'win-nsis'
                        ? t.updates.channelWinNsis
                        : updater.channel === 'win-portable'
                          ? t.updates.channelWinPortable
                          : updater.channel === 'linux-appimage'
                            ? t.updates.channelLinuxAppImage
                            : updater.channel === 'linux-deb'
                              ? t.updates.channelLinuxDeb
                              : updater.channel === 'macos'
                                ? t.updates.channelMac
                                : updater.channel === 'pwa'
                                  ? t.updates.channelPwa
                                  : t.updates.channelWeb}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
                    <span className="block text-slate-500 dark:text-slate-400">
                      {t.updates.versionLabel}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>
                        v{updater.currentVersion}
                        {updater.latestVersion && updater.latestVersion !== updater.currentVersion
                          ? ` -> v${updater.latestVersion}`
                          : ''}
                      </span>
                      {updater.isSameVersionUpdate && (
                        <span className="font-sans text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          {t.updates.sameVersionBadge}
                        </span>
                      )}
                    </span>
                    {updater.currentBuildId && updater.currentBuildId !== updater.currentVersion && (
                      <span className="block font-mono text-[10px] text-slate-400 dark:text-slate-500 mt-1 truncate">
                        {t.whatsNew.buildLabel}: {updater.currentBuildId}
                        {updater.latestBuildId && updater.latestBuildId !== updater.currentBuildId
                          ? ` -> ${updater.latestBuildId}`
                          : ''}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <p
                      className={`text-xs sm:text-sm font-medium ${
                        updater.status === 'ready'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : updater.status === 'available'
                            ? 'text-amber-700 dark:text-amber-400'
                            : updater.status === 'error'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {updater.status === 'checking'
                        ? t.updates.statusChecking
                        : updater.status === 'downloading'
                          ? `${t.updates.statusDownloading}${
                              typeof updater.downloadProgress === 'number'
                                ? ` (${updater.downloadProgress}%)`
                                : '...'
                            }`
                          : updater.status === 'ready'
                            ? isElectron && !updater.supportsNativeAutoUpdate && updater.supportsInAppUpdate
                              ? t.updates.statusReadyInstallerDesc
                              : isElectron
                                ? t.updates.statusReadyDesktop
                                : t.updates.statusReadyWeb
                            : updater.status === 'available'
                              ? updater.isSameVersionUpdate
                                ? t.updates.newBuildAvailable
                                : `${t.updates.statusAvailable}${
                                    updater.latestVersion ? ` (v${updater.latestVersion})` : ''
                                  }`
                              : updater.status === 'error'
                                ? updater.error || t.updates.statusError
                                : t.updates.statusUpToDate}
                    </p>

                    {updater.status === 'downloading' && (
                      <div className="w-full max-w-xs h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-amber-500 transition-all duration-200"
                          style={{ width: `${Math.max(5, updater.downloadProgress ?? 0)}%` }}
                        />
                      </div>
                    )}

                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {!isElectron
                        ? t.updates.pwaAutoHint
                        : updater.channel === 'win-portable' || updater.channel === 'linux-deb'
                          ? t.updates.portableDebHint
                          : t.updates.autoDownloadDesc}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={
                        updater.status === 'checking' || updater.status === 'downloading'
                      }
                      onClick={() => void checkForAppUpdates()}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-amber-500 disabled:opacity-55 transition-colors whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 shrink-0 ${
                          updater.status === 'checking' ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {updater.status === 'checking'
                          ? t.updates.checkingBtn
                          : t.updates.checkNowBtn}
                      </span>
                    </button>

                    {updater.status === 'available' && (
                      <button
                        type="button"
                        onClick={() => void downloadAppUpdate()}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors whitespace-nowrap"
                      >
                        <ArrowDownToLine className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.updates.downloadNowBtn}</span>
                      </button>
                    )}

                    {updater.status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => void applyAppUpdate()}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isElectron && !updater.supportsNativeAutoUpdate && updater.supportsInAppUpdate
                            ? t.updates.installInstallerBtn
                            : isElectron
                              ? t.updates.restartInstallBtn
                              : t.updates.reloadNowBtn}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {isElectron && updater.supportsInAppUpdate && (
                <div className="p-5 sm:p-6 flex items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <label
                      htmlFor="toggle-auto-download-updates"
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
                    >
                      {t.updates.autoDownloadTitle}
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {t.updates.autoDownloadDesc}
                    </p>
                  </div>

                  <ToggleSwitch
                    id="toggle-auto-download-updates"
                    checked={updater.autoDownload}
                    onToggle={() => {
                      void setAppAutoDownloadEnabled(!updater.autoDownload);
                      flashInstantSaved();
                    }}
                  />
                </div>
              )}
            </section>
          )}

          {/* 2. BUSINESS & BILLING DEFAULTS */}
          {showSection('billing') && (
            <form
              onSubmit={handleSaveBilling}
              className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D111A] overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80"
            >
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    {t.settings.defaultsSection}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                    {t.settings.billingSubtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleClearBillingFields}
                  className="inline-flex items-center gap-1.5 self-start sm:self-auto min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.settings.resetBillingDefaultsBtn}</span>
                </button>
              </div>

              <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label
                    htmlFor="settings-default-currency"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {t.settings.defaultCurrency}
                  </label>
                  <select
                    id="settings-default-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-slate-100 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="settings-default-tax"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {t.settings.defaultTaxRate}
                  </label>
                  <input
                    id="settings-default-tax"
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={defaultTaxRate}
                    onChange={(e) => setDefaultTaxRate(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-slate-100 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="settings-seller-name"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {t.settings.defaultSellerName}
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {defaultSellerName.length}/{FIELD_LIMITS.sellerName}
                    </span>
                  </div>
                  <input
                    id="settings-seller-name"
                    type="text"
                    maxLength={FIELD_LIMITS.sellerName}
                    value={defaultSellerName}
                    onChange={(e) => setDefaultSellerName(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-slate-100 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="settings-seller-details"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {t.settings.defaultSellerDetails}
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {defaultSellerDetails.length}/{FIELD_LIMITS.sellerDetails}
                    </span>
                  </div>
                  <textarea
                    id="settings-seller-details"
                    rows={2}
                    maxLength={FIELD_LIMITS.sellerDetails}
                    value={defaultSellerDetails}
                    onChange={(e) => setDefaultSellerDetails(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-slate-100 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="settings-default-terms"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {t.settings.defaultTerms}
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {defaultTerms.length}/{FIELD_LIMITS.terms}
                    </span>
                  </div>
                  <textarea
                    id="settings-default-terms"
                    rows={4}
                    maxLength={FIELD_LIMITS.terms}
                    value={defaultTerms}
                    onChange={(e) => setDefaultTerms(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-slate-100 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              {/* Save / Discard Footer Bar */}
              <div className="px-5 py-4 sm:px-6 bg-slate-50/75 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs min-h-[20px]">
                  {savedNotice ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{t.settings.savedSuccess}</span>
                    </span>
                  ) : isBillingDirty ? (
                    <span className="font-medium text-amber-700 dark:text-amber-400">
                      {t.settings.unsavedChanges}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-2.5 ms-auto">
                  {isBillingDirty && (
                    <button
                      type="button"
                      disabled={savingBilling}
                      onClick={handleDiscardBilling}
                      className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      {t.settings.discardChanges}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingBilling}
                    aria-busy={savingBilling}
                    className="inline-flex items-center gap-2 min-h-[40px] px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-xl shadow-xs transition-colors whitespace-nowrap"
                  >
                    {savingBilling ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Save className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {savingBilling ? t.quote.actions.saving : t.settings.savePreferences}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* 3. WORKSPACE & NAVIGATION */}
          {showSection('workspace') && (
            <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D111A] overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              <div className="p-5 sm:p-6">
                <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  {t.settings.navWorkspace}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {t.settings.workspaceSubtitle}
                </p>
              </div>

              {/* Default Landing Page */}
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <label
                    htmlFor="settings-default-route"
                    className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {t.settings.defaultStartRouteLabel}
                  </label>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.settings.defaultStartRouteDesc}
                  </p>
                </div>

                <select
                  id="settings-default-route"
                  value={appSettings.defaultStartRoute}
                  onChange={(e) =>
                    handleAppSettingChange('defaultStartRoute', e.target.value as StartRouteOption)
                  }
                  className="w-full sm:w-64 min-h-[42px] px-3 py-2 text-sm bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-slate-100 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shrink-0"
                >
                  {startRouteOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Default Devis Sub-Section */}
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <label
                    htmlFor="settings-default-devis-tab"
                    className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {t.settings.defaultDevisSectionLabel}
                  </label>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.settings.defaultDevisSectionDesc}
                  </p>
                </div>

                <select
                  id="settings-default-devis-tab"
                  value={appSettings.defaultDevisSection}
                  onChange={(e) =>
                    handleAppSettingChange(
                      'defaultDevisSection',
                      e.target.value as DevisSubSection
                    )
                  }
                  className="w-full sm:w-64 min-h-[42px] px-3 py-2 text-sm bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-950 dark:text-slate-100 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shrink-0"
                >
                  {devisSectionOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Desktop Sidebar Density */}
              <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <PanelLeft className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.settings.sidebarLayoutLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.settings.sidebarLayoutDesc}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSidebarLayoutChange(false)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      !sidebarCompact
                        ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {t.settings.sidebarExpanded}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSidebarLayoutChange(true)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      sidebarCompact
                        ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {t.settings.sidebarCompact}
                  </button>
                </div>
              </div>

              {/* Keyboard Shortcuts & Quick Actions */}
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Command className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{t.settings.shortcutsTitle}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {t.settings.shortcutCommandLabel}
                      </p>
                      <kbd className="inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md">
                        Ctrl / ⌘ + K
                      </kbd>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-amber-500 transition-colors whitespace-nowrap shrink-0"
                    >
                      {t.settings.openCommandPaletteBtn}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {t.settings.shortcutReloadLabel}
                      </p>
                      <kbd className="inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md">
                        Ctrl / ⌘ + R
                      </kbd>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerDesktopReload()}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-amber-500 transition-colors whitespace-nowrap shrink-0"
                    >
                      {t.settings.triggerReloadBtn}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 4. STUDIOS & PRODUCTIVITY */}
          {showSection('studios') && (
            <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D111A] overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              <div className="p-5 sm:p-6">
                <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  {t.settings.navStudios}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {t.settings.studiosSubtitle}
                </p>
              </div>

              {/* Resume Studio Autosave Notification */}
              <div className="p-5 sm:p-6 flex items-start sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <label
                      htmlFor="toggle-hide-resume-autosave"
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
                    >
                      {t.settings.hideResumeAutosaveNoticeTitle}
                    </label>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.settings.hideResumeAutosaveNoticeDesc}
                  </p>
                </div>

                <ToggleSwitch
                  id="toggle-hide-resume-autosave"
                  checked={hideResumeAutosaveNotice}
                  onToggle={handleToggleHideAutosaveNotice}
                />
              </div>

              {/* Local Scratchpads & Caches Management */}
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.settings.studioCachesTitle}
                      </h4>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.settings.studioCachesDesc}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={totalCacheBytes === 0}
                    onClick={handleClearAllCaches}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {clearedCacheId === 'all'
                        ? t.settings.cacheClearedMsg
                        : t.settings.clearAllCachesBtn}
                    </span>
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {studioCacheItems.map((item) => {
                    const bytes = cacheSizes[item.id];
                    const wasCleared = clearedCacheId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {item.label}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {bytes > 0 ? formatBytes(bytes) : t.settings.cacheEmptyLabel}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={bytes === 0}
                          onClick={() => handleClearSingleCache(item.id)}
                          className="min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-lg text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                        >
                          {wasCleared ? t.settings.cacheClearedMsg : t.settings.clearCacheBtn}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* 5. SYNC, BACKUP & CACHE */}
          {showSection('data') && (
            <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D111A] overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              <div className="p-5 sm:p-6">
                <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  {t.settings.navData}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {t.settings.dataSubtitle}
                </p>
              </div>

              {/* Workspace Record Inventory Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80">
                {statsList.map((stat) => (
                  <div key={stat.label} className="p-4 text-start">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {stat.label}
                    </p>
                    <p className="font-display text-xl font-bold font-mono tabular-nums text-slate-950 dark:text-white mt-1">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Cloud Sync & Refresh */}
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {isOnline ? (
                      <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.settings.syncStatusTitle}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isOnline ? t.settings.syncStatusOnline : t.settings.syncStatusOffline}
                    {pendingSyncCount > 0 && (
                      <>
                        {' · '}
                        <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                          {pendingSyncCount} {t.settings.syncPendingLabel}
                        </span>
                      </>
                    )}
                  </p>
                  {cloudRefreshedToast && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1 pt-0.5">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.settings.cloudRefreshedMsg}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {isOnline && pendingSyncCount > 0 && onSyncNow && (
                    <button
                      type="button"
                      disabled={syncingNow}
                      onClick={() => void onSyncNow()}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-60 transition-colors whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncingNow ? 'animate-spin' : ''}`} />
                      <span>{t.settings.syncNowBtn}</span>
                    </button>
                  )}

                  {onRefreshCloudData && (
                    <button
                      type="button"
                      disabled={!isOnline || refreshingCloud}
                      onClick={() => void handleRefreshCloud()}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-amber-500 disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 shrink-0 ${refreshingCloud ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {refreshingCloud
                          ? t.settings.refreshingCloudBtn
                          : t.settings.refreshCloudBtn}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Export Full Backup */}
              {onExportWorkspaceBackup && (
                <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Download className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.settings.backupTitle}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {t.settings.backupDesc}
                    </p>
                    {backupToast && (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1 pt-0.5">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.settings.backupExportedMsg}</span>
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-amber-500 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.settings.exportBackupBtn}</span>
                  </button>
                </div>
              )}

              {/* Reset Device Preferences */}
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.settings.resetAppSettingsTitle}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.settings.resetAppSettingsDesc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetAppDefaults}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.settings.resetAppSettingsBtn}</span>
                </button>
              </div>
            </section>
          )}

          {/* 6. ACCOUNT & SECURITY */}
          {showSection('account') && (
            <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D111A] overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              <div className="p-5 sm:p-6">
                <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  {t.settings.accountSection}
                </h3>
              </div>

              {/* Identity Overview */}
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-4 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || user.email}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <span className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-display text-lg font-bold flex items-center justify-center shrink-0">
                      {userInitial}
                    </span>
                  )}

                  <div className="min-w-0 space-y-0.5">
                    <p className="text-base font-bold text-slate-950 dark:text-white truncate">
                      {user.displayName || user.email}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">{user.email}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {user.role === 'admin' ? t.admin.adminRole : t.admin.memberRole}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {isElectron ? t.settings.platformDesktop : t.settings.platformWeb}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">{t.settings.authMethodLabel}</p>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {requiresPassword
                        ? t.settings.authMethodPassword
                        : t.settings.authMethodGoogle}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">{t.settings.roleLabel}</p>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {user.role === 'admin' ? t.admin.adminRole : t.admin.memberRole}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">{t.settings.platformLabel}</p>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {isElectron ? t.settings.platformDesktop : t.settings.platformWeb}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Password Recovery (Email/Password Accounts Only) */}
              {requiresPassword && onSendPasswordReset && (
                <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.settings.passwordResetTitle}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.settings.passwordResetDesc}
                    </p>
                    {resetSentStatus === 'sent' && (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1 pt-0.5">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.settings.passwordResetSentMsg}</span>
                      </p>
                    )}
                    {resetSentStatus === 'error' && (
                      <p className="text-xs font-medium text-rose-600 dark:text-rose-400 pt-0.5">
                        {t.settings.passwordResetErrorMsg}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!isOnline || sendingReset}
                    onClick={() => void handleSendPasswordReset()}
                    className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-amber-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    {sendingReset ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {sendingReset
                        ? t.settings.sendingPasswordResetBtn
                        : t.settings.sendPasswordResetBtn}
                    </span>
                  </button>
                </div>
              )}

              {/* Active Session / Sign Out */}
              {onSignOut && (
                <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.settings.sessionActionsTitle}
                    </span>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {t.settings.signedInAs}: {user.email}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.settings.signOutBtn}</span>
                  </button>
                </div>
              )}

              {/* Collapsible Technical & Environment Details */}
              <div>
                <button
                  type="button"
                  aria-expanded={techDetailsOpen}
                  onClick={() => setTechDetailsOpen((prev) => !prev)}
                  className="w-full px-5 py-4 sm:px-6 flex items-center justify-between gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors"
                >
                  <span>{t.settings.technicalDetailsToggle}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                      techDetailsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {techDetailsOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden"
                    >
                      <div className="px-5 pb-5 sm:px-6 sm:pb-6 space-y-4 text-xs">
                        <div className="space-y-2">
                          <p className="font-semibold text-slate-700 dark:text-slate-300">
                            {t.settings.firebaseConnectionTitle}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                              <span className="block text-slate-500 dark:text-slate-400">
                                {t.settings.projectLabel}
                              </span>
                              <span className="font-mono text-slate-900 dark:text-slate-100 break-all">
                                {FIREBASE_METADATA.projectId}
                              </span>
                            </div>
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                              <span className="block text-slate-500 dark:text-slate-400">
                                {t.settings.databaseLabel}
                              </span>
                              <span className="font-mono text-slate-900 dark:text-slate-100 break-all">
                                {FIREBASE_METADATA.firestoreDatabaseId}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <p className="font-semibold text-slate-700 dark:text-slate-300">
                            {t.settings.brandAssetsTitle}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {t.settings.brandAssetsSubtitle}
                          </p>
                          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-slate-600 dark:text-slate-300 pt-1">
                            {BRAND_ASSET_PATHS.map((p) => (
                              <li key={p}>{p}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Danger Zone — Permanent Account Deletion */}
              {onDeleteAccount && (
                <div className="p-5 sm:p-6 bg-rose-50/45 dark:bg-rose-950/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <h4 className="text-sm font-bold">{t.settings.dangerZoneTitle}</h4>
                    </div>
                    <p className="text-xs text-rose-800/80 dark:text-rose-200/80 leading-relaxed max-w-xl">
                      {t.settings.dangerZoneDesc}
                    </p>
                    {!isOnline && (
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-300 pt-1">
                        {t.settings.deleteOfflineError}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={openDeleteModal}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 active:bg-rose-800 disabled:opacity-50 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.settings.deleteAccountBtn}</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Account Deletion Confirmation Modal */}
      <AnimatePresence>
        {deleteModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-modal-title"
            className="fixed inset-x-0 bottom-0 top-[var(--window-header-height,0px)] z-[85] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={closeDeleteModal}
              className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
              aria-hidden="true"
            />

            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3
                      id="delete-account-modal-title"
                      className="text-sm font-bold text-slate-950 dark:text-white truncate"
                    >
                      {t.settings.deleteModalTitle}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {user.email}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={closeDeleteModal}
                  aria-label={t.common.close}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmDeleteAccount} className="p-5 space-y-4">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {t.settings.deleteModalSubtitle}
                </p>

                <div className="p-3.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                  {t.settings.deleteModalImpact}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="delete-confirm-keyword"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {t.settings.deleteConfirmLabel}{' '}
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                      {t.settings.deleteConfirmKeyword}
                    </span>
                  </label>
                  <input
                    id="delete-confirm-keyword"
                    type="text"
                    autoComplete="off"
                    autoFocus
                    disabled={deletingAccount}
                    value={confirmKeywordInput}
                    onChange={(e) => {
                      setConfirmKeywordInput(e.target.value);
                      if (deleteError) setDeleteError(null);
                    }}
                    placeholder={t.settings.deleteConfirmPlaceholder}
                    className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 text-slate-950 dark:text-white"
                  />
                </div>

                {requiresPassword ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="delete-confirm-password"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {t.settings.deletePasswordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="delete-confirm-password"
                        type={showDeletePassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        disabled={deletingAccount}
                        value={deletePassword}
                        onChange={(e) => {
                          setDeletePassword(e.target.value);
                          if (deleteError) setDeleteError(null);
                        }}
                        placeholder={t.settings.deletePasswordPlaceholder}
                        className="w-full min-h-[40px] ps-3 pe-10 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 text-slate-950 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDeletePassword((v) => !v)}
                        aria-label={showDeletePassword ? t.auth.hidePassword : t.auth.showPassword}
                        className="absolute end-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                      >
                        {showDeletePassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.settings.deleteGoogleReauthNote}
                  </p>
                )}

                {deleteError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs font-medium text-rose-700 dark:text-rose-300"
                  >
                    {deleteError}
                  </div>
                )}

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={deletingAccount}
                    onClick={closeDeleteModal}
                    className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={!canConfirmDelete}
                    aria-busy={deletingAccount}
                    className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-45 transition-colors"
                  >
                    {deletingAccount ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>{t.settings.deleteDeletingBtn}</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.settings.deleteConfirmBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
