import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownCircle,
  Check,
  ChevronDown,
  Code2,
  CornerDownLeft,
  Download,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Globe,
  Home,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  QrCode,
  ReceiptText,
  RefreshCw,
  RotateCw,
  Scissors,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  OPEN_COMMAND_PALETTE_EVENT,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  SIDEBAR_SYNC_EVENT,
} from '../core/appSettings';
import { triggerDesktopReload } from '../core/bootReload';
import { isElectronRuntime } from '../core/platform';
import { useTheme } from '../core/theme';
import {
  DEFAULT_TOOLS,
  isRouteToolEnabled,
  isWorkspaceAdmin,
  ROUTE_TO_TOOL_ID,
  type AppRoute,
  type DevisSubSection,
  type LanguageCode,
  type MicroTool,
  type ThemeMode,
  type UserProfile,
} from '../core/types';
import { useI18n } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { useWindowTitlebarActive } from './WindowTitlebar';

export interface SidebarMetrics {
  clientsCount: number;
  articlesCount: number;
  quotesCount: number;
  invoicesCount: number;
  paymentsCount: number;
  overdueInvoicesCount: number;
  readyQuotesCount: number;
}

interface AppShellProps {
  user: UserProfile;
  activeRoute: AppRoute;
  devisSection: DevisSubSection;
  tools?: MicroTool[];
  sidebarMetrics?: SidebarMetrics;
  onNavigate: (route: AppRoute) => void;
  onSelectDevisSection: (section: DevisSubSection) => void;
  onQuickNewQuote: () => void;
  onQuickNewInvoice: () => void;
  onLanguageChange?: (language: LanguageCode) => void;
  onThemeChange?: (theme: ThemeMode) => void;
  onSignOut: () => void;
  pageTitle: string;
  primaryAction?: React.ReactNode;
  fullBleed?: boolean;
  isOnline?: boolean;
  pendingSyncCount?: number;
  syncingNow?: boolean;
  onSyncNow?: () => void;
  maintenanceBypassActive?: boolean;
  onPreviewMaintenance?: () => void;
  children: React.ReactNode;
}

interface StudioNavItem {
  id: AppRoute;
  label: string;
  keywords: string;
  icon: React.ReactNode;
  statusTag?: string;
}

interface QuickCommandItem {
  id: string;
  label: string;
  group: string;
  keywords: string;
  icon: React.ReactNode;
  active?: boolean;
  statusTag?: string;
  onSelect: () => void;
}

export function AppShell({
  user,
  activeRoute,
  devisSection,
  tools = DEFAULT_TOOLS,
  sidebarMetrics,
  onNavigate,
  onSelectDevisSection,
  onQuickNewQuote,
  onQuickNewInvoice,
  onLanguageChange,
  onThemeChange,
  onSignOut,
  pageTitle,
  primaryAction,
  fullBleed = false,
  isOnline = true,
  pendingSyncCount = 0,
  syncingNow = false,
  onSyncNow,
  maintenanceBypassActive = false,
  onPreviewMaintenance,
  children,
}: AppShellProps) {
  const { t, language, dir, setLanguage } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const isAdmin = isWorkspaceAdmin(user);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [commandIndex, setCommandIndex] = useState(0);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const commandInputRef = useRef<HTMLInputElement | null>(null);

  const [desktopCollapsed, setDesktopCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [devisExpanded, setDevisExpanded] = useState<boolean>(
    () => activeRoute === 'quote-builder'
  );
  const isElectron = isElectronRuntime();
  const titlebarActive = useWindowTitlebarActive();

  useEffect(() => {
    setDevisExpanded(activeRoute === 'quote-builder');
  }, [activeRoute]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, desktopCollapsed ? '1' : '0');
    } catch {
      // ignore storage failure
    }
  }, [desktopCollapsed]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setLangMenuOpen(false);
      }
    };
    const onSidebarSync = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') {
        setDesktopCollapsed(detail);
      }
    };
    const onOpenCommandPalette = () => {
      setCommandOpen(true);
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    window.addEventListener(SIDEBAR_SYNC_EVENT, onSidebarSync);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenCommandPalette);
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown);
      window.removeEventListener(SIDEBAR_SYNC_EVENT, onSidebarSync);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenCommandPalette);
    };
  }, []);

  useEffect(() => {
    if (commandOpen) {
      setCommandQuery('');
      setCommandIndex(0);
      const timer = window.setTimeout(() => commandInputRef.current?.focus(), 40);
      return () => window.clearTimeout(timer);
    }
  }, [commandOpen]);

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [langMenuOpen]);

  const metrics: SidebarMetrics = sidebarMetrics ?? {
    clientsCount: 0,
    articlesCount: 0,
    quotesCount: 0,
    invoicesCount: 0,
    paymentsCount: 0,
    overdueInvoicesCount: 0,
    readyQuotesCount: 0,
  };

  const attentionCount = metrics.overdueInvoicesCount + metrics.readyQuotesCount;

  const devisSubItems: {
    id: DevisSubSection;
    label: string;
    icon: React.ReactNode;
    count?: number;
    hasAlert?: boolean;
    quickAdd?: () => void;
    quickAddTitle?: string;
  }[] = useMemo(
    () => [
      {
        id: 'overview',
        label: t.devisSuite.subNav.overview,
        icon: <Home className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'clients',
        label: t.devisSuite.subNav.clients,
        icon: <Users className="w-4 h-4 shrink-0" />,
        count: metrics.clientsCount,
      },
      {
        id: 'articles',
        label: t.devisSuite.subNav.articles,
        icon: <Package className="w-4 h-4 shrink-0" />,
        count: metrics.articlesCount,
      },
      {
        id: 'quotes',
        label: t.devisSuite.subNav.quotes,
        icon: <FileText className="w-4 h-4 shrink-0" />,
        count: metrics.quotesCount,
        quickAdd: () => {
          onQuickNewQuote();
          setMobileMenuOpen(false);
        },
        quickAddTitle: t.quote.actions.newQuote,
      },
      {
        id: 'invoices',
        label: t.devisSuite.subNav.invoices,
        icon: <ReceiptText className="w-4 h-4 shrink-0" />,
        count: metrics.invoicesCount,
        hasAlert: metrics.overdueInvoicesCount > 0,
        quickAdd: () => {
          onQuickNewInvoice();
          setMobileMenuOpen(false);
        },
        quickAddTitle: t.devisSuite.invoices.newInvoice,
      },
      {
        id: 'payments',
        label: t.devisSuite.subNav.payments,
        icon: <ArrowDownCircle className="w-4 h-4 shrink-0" />,
        count: metrics.paymentsCount,
      },
    ],
    [
      t,
      metrics.clientsCount,
      metrics.articlesCount,
      metrics.quotesCount,
      metrics.invoicesCount,
      metrics.overdueInvoicesCount,
      metrics.paymentsCount,
      onQuickNewQuote,
      onQuickNewInvoice,
    ]
  );

  const primaryRoutes: {
    id: AppRoute;
    label: string;
    icon: React.ReactNode;
  }[] = useMemo(
    () => [
      {
        id: 'dashboard',
        label: t.nav.dashboard,
        icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
      },
    ],
    [t]
  );

  const quoteBuilderEnabled = useMemo(
    () => isRouteToolEnabled('quote-builder', tools, isAdmin),
    [tools, isAdmin]
  );

  const quoteBuilderStatusTag = useMemo(() => {
    if (!isAdmin) return undefined;
    const toolObj = tools.find((entry) => entry.id === 'quote-builder');
    if (!toolObj) return undefined;
    if (toolObj.status === 'deactivated') return t.admin.statusDeactivated;
    if (toolObj.status === 'coming_soon') return t.admin.statusComingSoon;
    if (!toolObj.visible) return t.admin.hidden;
    return undefined;
  }, [isAdmin, t, tools]);

  const studioTools: StudioNavItem[] = useMemo(() => {
    const base: Omit<StudioNavItem, 'statusTag'>[] = [
      {
        id: 'cv-builder',
        label: t.resume.studioTitle,
        keywords: 'resume cv cover letter portfolio',
        icon: <FileCheck2 className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'qr-studio',
        label: t.qrStudio.title,
        keywords: 'qr code studio dynamic vcard wifi',
        icon: <QrCode className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'image-studio',
        label: t.imageStudio.title,
        keywords: 'image studio compress resize crop blur meme collage',
        icon: <ImageIcon className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'media-downloader',
        label: t.mediaDownloader.title,
        keywords: 'media video downloader mp3 mp4 tiktok youtube instagram',
        icon: <Download className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'pdf-studio',
        label: t.pdfStudio.title,
        keywords:
          'pdf merge split compress word powerpoint excel jpg sign watermark rotate html unlock protect organize ocr compare redact crop forms summarizer translate markdown workflow',
        icon: <Scissors className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'security-studio',
        label: t.securityStudio.title,
        keywords:
          'security studio hash sha md5 aes des blowfish pgp jwt base64 url hex binary morse ctf jasypt ansible vault sops pfx p12 hmac kubernetes x509 ssh htpasswd csv email steganography',
        icon: <KeyRound className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'developer-studio',
        label: t.developerStudio.title,
        keywords:
          'developer studio transform svg jsx html pug json typescript flow go rust zod graphql json-ld yaml toml xml markdown docker compose cron regex ipv4 subnet mac iban bcrypt uuid ulid sql chmod',
        icon: <Code2 className="w-4 h-4 shrink-0" />,
      },
    ];
    const toolMap = new Map(tools.map((item) => [item.id, item]));
    return base
      .filter((item) => isRouteToolEnabled(item.id, tools, isAdmin))
      .map((item) => {
        const toolObj = toolMap.get(ROUTE_TO_TOOL_ID[item.id] ?? '');
        let statusTag: string | undefined;
        if (isAdmin && toolObj) {
          if (toolObj.status === 'deactivated') statusTag = t.admin.statusDeactivated;
          else if (toolObj.status === 'coming_soon') statusTag = t.admin.statusComingSoon;
          else if (!toolObj.visible) statusTag = t.admin.hidden;
        }
        return { ...item, statusTag };
      })
      .sort((a, b) => {
        const orderA = toolMap.get(ROUTE_TO_TOOL_ID[a.id] ?? '')?.sortOrder ?? 100;
        const orderB = toolMap.get(ROUTE_TO_TOOL_ID[b.id] ?? '')?.sortOrder ?? 100;
        return orderA - orderB;
      });
  }, [t, tools, isAdmin]);

  const systemRoutes: {
    id: AppRoute;
    label: string;
    icon: React.ReactNode;
  }[] = useMemo(() => {
    const list: { id: AppRoute; label: string; icon: React.ReactNode }[] = [
      { id: 'settings', label: t.nav.settings, icon: <Settings className="w-4 h-4 shrink-0" /> },
    ];
    if (!isElectron) {
      list.push({
        id: 'desktop-app',
        label: t.nav.desktopApp,
        icon: <Monitor className="w-4 h-4 shrink-0" />,
      });
    }
    if (isAdmin) {
      list.push({
        id: 'admin',
        label: t.nav.admin,
        icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
      });
    }
    return list;
  }, [t, isAdmin, isElectron]);

  const handleSelectRoute = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
    setCommandOpen(false);
  };

  const handlePickSubSection = (section: DevisSubSection) => {
    onSelectDevisSection(section);
    onNavigate('quote-builder');
    setMobileMenuOpen(false);
    setCommandOpen(false);
  };

  const handleToggleTheme = () => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    if (onThemeChange) {
      onThemeChange(nextTheme);
    } else {
      toggleTheme();
    }
  };

  const handleLanguageSelect = (nextLang: LanguageCode) => {
    if (onLanguageChange) {
      onLanguageChange(nextLang);
    } else {
      setLanguage(nextLang);
    }
    setLangMenuOpen(false);
  };

  const commandItems: QuickCommandItem[] = useMemo(() => {
    const items: QuickCommandItem[] = [
      {
        id: 'route-dashboard',
        label: t.nav.dashboard,
        group: t.nav.workspaceGroup,
        keywords: 'home overview dashboard kpi',
        icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
        active: activeRoute === 'dashboard',
        onSelect: () => handleSelectRoute('dashboard'),
      },
      ...(quoteBuilderEnabled
        ? devisSubItems.map((sub) => ({
            id: `devis-${sub.id}`,
            label: `${t.nav.quoteBuilder} / ${sub.label}`,
            group: t.nav.devisGroup,
            keywords: `devis quote invoice facture client ${sub.label.toLowerCase()}`,
            icon: sub.icon,
            active: activeRoute === 'quote-builder' && devisSection === sub.id,
            onSelect: () => handlePickSubSection(sub.id),
          }))
        : []),
      ...studioTools.map((tool) => ({
        id: `studio-${tool.id}`,
        label: tool.label,
        group: t.nav.toolsGroup,
        keywords: tool.keywords,
        icon: tool.icon,
        active: activeRoute === tool.id,
        statusTag: tool.statusTag,
        onSelect: () => handleSelectRoute(tool.id),
      })),
      ...systemRoutes.map((sys) => ({
        id: `sys-${sys.id}`,
        label: sys.label,
        group: t.nav.systemGroup,
        keywords: sys.label.toLowerCase(),
        icon: sys.icon,
        active: activeRoute === sys.id,
        onSelect: () => handleSelectRoute(sys.id),
      })),
      ...(quoteBuilderEnabled
        ? [
            {
              id: 'action-new-quote',
              label: t.dashboard.newQuote,
              group: t.nav.quickActionsGroup,
              keywords: 'create add new quote devis',
              icon: <FilePlus2 className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />,
              onSelect: () => {
                onQuickNewQuote();
                setCommandOpen(false);
              },
            },
            {
              id: 'action-new-invoice',
              label: t.devisSuite.invoices.newInvoice,
              group: t.nav.quickActionsGroup,
              keywords: 'create add new invoice facture',
              icon: <Plus className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />,
              onSelect: () => {
                onQuickNewInvoice();
                setCommandOpen(false);
              },
            },
          ]
        : []),
      {
        id: 'action-toggle-theme',
        label: theme === 'dark' ? t.settings.themeLight : t.settings.themeDark,
        group: t.nav.quickActionsGroup,
        keywords: 'dark light mode theme appearance',
        icon:
          theme === 'dark' ? (
            <Sun className="w-4 h-4 shrink-0 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 shrink-0" />
          ),
        onSelect: () => {
          handleToggleTheme();
          setCommandOpen(false);
        },
      },
      {
        id: 'action-reload-workspace',
        label: t.app.reloadWorkspace,
        group: t.nav.quickActionsGroup,
        keywords: 'reload refresh restart reboot',
        icon: <RotateCw className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />,
        onSelect: () => {
          setCommandOpen(false);
          triggerDesktopReload();
        },
      },
    ];
    return items;
  }, [
    t,
    activeRoute,
    devisSection,
    quoteBuilderEnabled,
    devisSubItems,
    studioTools,
    systemRoutes,
    theme,
    onQuickNewQuote,
    onQuickNewInvoice,
  ]);

  const filteredCommandItems = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    if (!q) return commandItems;
    return commandItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [commandItems, commandQuery]);

  useEffect(() => {
    setCommandIndex(0);
  }, [commandQuery]);

  const handleCommandKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filteredCommandItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCommandIndex((idx) => (idx + 1) % filteredCommandItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCommandIndex((idx) => (idx - 1 + filteredCommandItems.length) % filteredCommandItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      filteredCommandItems[commandIndex]?.onSelect();
    }
  };

  // Determine contextual section label for the header breadcrumb
  const breadcrumbGroupLabel = useMemo(() => {
    if (activeRoute === 'dashboard') return t.nav.workspaceGroup;
    if (activeRoute === 'quote-builder' || activeRoute === 'clients') return t.nav.devisGroup;
    if (activeRoute === 'settings' || activeRoute === 'admin' || activeRoute === 'desktop-app') {
      return t.nav.systemGroup;
    }
    return t.nav.toolsGroup;
  }, [activeRoute, t]);

  const activeLanguageObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];

  const renderSidebar = (compact: boolean, isDrawer: boolean) => {
    const showDevisTree = !compact && devisExpanded;
    const activePillLayoutId = isDrawer ? 'sidebar-active-drawer' : 'sidebar-active-desktop';
    const subNavLayoutId = isDrawer ? 'devis-subnav-drawer' : 'devis-subnav-desktop';

    return (
      <div className="flex flex-col h-full bg-white dark:bg-[#0D111A] border-e border-slate-200/90 dark:border-slate-800/85 select-none">
        {/* Top Brand + Collapse / Close Bar */}
        <div
          className={`h-14 sm:h-16 flex items-center border-b border-slate-200/80 dark:border-slate-800/80 shrink-0 ${
            compact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelectRoute('dashboard')}
            title={t.nav.dashboard}
            className="flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-lg p-1"
          >
            <BrandLogo variant={compact ? 'icon' : 'wordmark'} size="sm" />
          </button>

          {!isDrawer ? (
            !compact ? (
              <button
                type="button"
                onClick={() => setDesktopCollapsed(true)}
                title={t.nav.collapseSidebar}
                aria-label={t.nav.collapseSidebar}
                className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 rounded-lg transition-colors"
              >
                <PanelLeftClose className="w-4 h-4 rtl:rotate-180" />
              </button>
            ) : null
          ) : (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="w-9 h-9 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              aria-label={t.common.close}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Compact Rail Expand Trigger */}
        {compact && !isDrawer && (
          <div className="px-2 pt-2.5 pb-1 flex justify-center border-b border-slate-100 dark:border-slate-800/70">
            <button
              type="button"
              onClick={() => setDesktopCollapsed(false)}
              title={t.nav.expandSidebar}
              aria-label={t.nav.expandSidebar}
              className="w-10 h-9 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        )}

        {/* Main Scrollable Navigation */}
        <nav
          className={`flex-1 overflow-y-auto sidebar-scroll ${compact ? 'p-2 space-y-2' : 'p-3 space-y-5'}`}
          aria-label="Main navigation"
        >
          {compact ? (
            /* Compact Desktop Icon Rail */
            <>
              <div className="space-y-1 flex flex-col items-center">
                {primaryRoutes.map((item) => {
                  const active = activeRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectRoute(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      className={`relative w-10 h-10 flex items-center justify-center rounded-xl transition-colors ${
                        active
                          ? 'bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {item.icon}
                    </button>
                  );
                })}
              </div>

              {quoteBuilderEnabled && (
                <div className="border-t border-slate-200/80 dark:border-slate-800/80 pt-2 space-y-1 flex flex-col items-center">
                  {devisSubItems.map((sub) => {
                    const subActive = activeRoute === 'quote-builder' && devisSection === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => handlePickSubSection(sub.id)}
                        title={sub.label}
                        aria-label={sub.label}
                        className={`relative w-10 h-9 flex items-center justify-center rounded-xl transition-colors ${
                          subActive
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 ring-1 ring-amber-200 dark:ring-amber-800/70'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {sub.icon}
                        {sub.hasAlert && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1.5 end-1.5 w-1.5 h-1.5 rounded-full bg-rose-600"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {studioTools.length > 0 && (
                <div className="border-t border-slate-200/80 dark:border-slate-800/80 pt-2 space-y-1 flex flex-col items-center">
                  {studioTools.map((tool) => {
                    const active = activeRoute === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => handleSelectRoute(tool.id)}
                        title={tool.label}
                        aria-label={tool.label}
                        className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors ${
                          active
                            ? 'bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {tool.icon}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="border-t border-slate-200/80 dark:border-slate-800/80 pt-2 space-y-1 flex flex-col items-center">
                {systemRoutes.map((item) => {
                  const active = activeRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectRoute(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors ${
                        active
                          ? 'bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {item.icon}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            /* Expanded Modern Categorized Navigation */
            <>
              {/* Group 1: Workspace */}
              <div className="space-y-1">
                <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 text-start">
                  {t.nav.workspaceGroup}
                </p>
                {primaryRoutes.map((item) => {
                  const active = activeRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectRoute(item.id)}
                      className={`relative z-10 w-full min-h-[38px] flex items-center gap-2.5 px-3 py-2 text-[13px] font-semibold rounded-xl transition-colors whitespace-nowrap ${
                        active
                          ? 'text-white dark:text-slate-950'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={activePillLayoutId}
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-slate-900 dark:bg-amber-500 shadow-xs"
                        />
                      )}
                      <span className={active ? 'text-amber-400 dark:text-slate-950' : 'text-slate-400 dark:text-slate-500'}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Group 2: Quotes & Billing Suite */}
              {quoteBuilderEnabled && (
                <div className="space-y-1">
                  <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 text-start">
                    {t.nav.devisGroup}
                  </p>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDevisExpanded(true);
                          handleSelectRoute('quote-builder');
                        }}
                        className={`relative z-10 flex-1 min-h-[38px] flex items-center justify-between gap-2 px-3 py-2 text-[13px] font-semibold rounded-xl transition-colors whitespace-nowrap min-w-0 ${
                          activeRoute === 'quote-builder'
                            ? 'text-white dark:text-slate-950'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {activeRoute === 'quote-builder' && (
                          <motion.span
                            layoutId={activePillLayoutId}
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className="absolute inset-0 -z-10 rounded-xl bg-slate-900 dark:bg-amber-500 shadow-xs"
                          />
                        )}
                        <span className="flex items-center gap-2.5 min-w-0">
                          <FileText
                            className={`w-4 h-4 shrink-0 ${
                              activeRoute === 'quote-builder'
                                ? 'text-amber-400 dark:text-slate-950'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          />
                          <span className="truncate">{t.nav.quoteBuilder}</span>
                          {quoteBuilderStatusTag && (
                            <span
                              className={`text-[10px] font-medium shrink-0 ${
                                activeRoute === 'quote-builder'
                                  ? 'text-amber-300 dark:text-slate-900/80'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              · {quoteBuilderStatusTag}
                            </span>
                          )}
                        </span>
                        {attentionCount > 0 && activeRoute !== 'quote-builder' && (
                          <span className="text-[11px] font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                            {attentionCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDevisExpanded((prev) => !prev)}
                        aria-expanded={showDevisTree}
                        aria-label={t.nav.quoteBuilder}
                        className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors shrink-0"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            showDevisTree ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {showDevisTree && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className="ms-3 ps-2.5 border-s border-slate-200/90 dark:border-slate-800 space-y-0.5 py-0.5"
                        >
                          {devisSubItems.map((sub) => {
                            const subActive =
                              activeRoute === 'quote-builder' && devisSection === sub.id;
                            return (
                              <div key={sub.id} className="flex items-center gap-1 group">
                                <button
                                  type="button"
                                  onClick={() => handlePickSubSection(sub.id)}
                                  className={`relative flex-1 min-h-[34px] flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-w-0 ${
                                    subActive
                                      ? 'bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 font-semibold'
                                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                                  }`}
                                >
                                  {subActive && (
                                    <motion.span
                                      layoutId={subNavLayoutId}
                                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                      className="absolute inset-y-1.5 start-0 w-0.5 bg-amber-500 rounded-full"
                                    />
                                  )}
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={
                                        subActive
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                                      }
                                    >
                                      {sub.icon}
                                    </span>
                                    <span className="truncate">{sub.label}</span>
                                  </span>

                                  {typeof sub.count === 'number' && (
                                    <span
                                      className={`text-[11px] font-mono tabular-nums shrink-0 ${
                                        sub.hasAlert
                                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                          : subActive
                                            ? 'text-amber-700 dark:text-amber-300'
                                            : 'text-slate-400 dark:text-slate-500'
                                      }`}
                                    >
                                      {sub.count}
                                    </span>
                                  )}
                                </button>

                                {sub.quickAdd && (
                                  <motion.button
                                    whileTap={{ scale: 0.94 }}
                                    type="button"
                                    onClick={sub.quickAdd}
                                    title={sub.quickAddTitle}
                                    aria-label={sub.quickAddTitle}
                                    className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors shrink-0"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </motion.button>
                                )}
                              </div>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              )}

              {/* Group 3: Studios & Tools */}
              {studioTools.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 text-start">
                    {t.nav.toolsGroup}
                  </p>
                  {studioTools.map((tool) => {
                    const active = activeRoute === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => handleSelectRoute(tool.id)}
                        className={`relative z-10 w-full min-h-[38px] flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium rounded-xl transition-colors whitespace-nowrap min-w-0 ${
                          active
                            ? 'text-white dark:text-slate-950 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={activePillLayoutId}
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className="absolute inset-0 -z-10 rounded-xl bg-slate-900 dark:bg-amber-500 shadow-xs"
                          />
                        )}
                        <span className={active ? 'text-amber-400 dark:text-slate-950' : 'text-slate-400 dark:text-slate-500'}>
                          {tool.icon}
                        </span>
                        <span className="truncate flex-1 text-start">{tool.label}</span>
                        {tool.statusTag && (
                          <span
                            className={`text-[10px] font-medium shrink-0 ${
                              active
                                ? 'text-amber-300 dark:text-slate-900/80'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {tool.statusTag}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Group 4: Account & Admin */}
              <div className="space-y-1">
                <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 text-start">
                  {t.nav.systemGroup}
                </p>
                {systemRoutes.map((item) => {
                  const active = activeRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectRoute(item.id)}
                      className={`relative z-10 w-full min-h-[38px] flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium rounded-xl transition-colors whitespace-nowrap ${
                        active
                          ? 'text-white dark:text-slate-950 font-semibold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={activePillLayoutId}
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-slate-900 dark:bg-amber-500 shadow-xs"
                        />
                      )}
                      <span className={active ? 'text-amber-400 dark:text-slate-950' : 'text-slate-400 dark:text-slate-500'}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </nav>

        {/* Actionable Attention Strip (only when overdue invoices / ready quotes exist) */}
        {!compact && attentionCount > 0 && (
          <div className="px-3 pb-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handlePickSubSection(metrics.overdueInvoicesCount > 0 ? 'invoices' : 'overview')
              }
              className="w-full px-3 py-2 rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/35 hover:border-amber-400 dark:hover:border-amber-600 flex items-center justify-between gap-2 text-xs text-start transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0 text-amber-800 dark:text-amber-300 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="truncate">
                  <span className="font-mono tabular-nums font-semibold">{attentionCount}</span>{' '}
                  {t.nav.attentionItems}
                </span>
              </span>
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                {metrics.overdueInvoicesCount > 0
                  ? t.devisSuite.subNav.invoices
                  : t.devisSuite.subNav.overview}
              </span>
            </button>
          </div>
        )}

        {/* Sidebar Footer: Account Card + Drawer Quick Controls */}
        <div
          className={`border-t border-slate-200/80 dark:border-slate-800/80 shrink-0 ${
            compact ? 'p-2 space-y-2 flex flex-col items-center' : 'p-3 space-y-2.5'
          }`}
        >
          {compact ? (
            <>
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  title={user.displayName || user.email}
                  className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div
                  title={user.displayName || user.email}
                  className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs font-bold text-slate-800 dark:text-amber-400"
                >
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}

              <button
                type="button"
                onClick={onSignOut}
                title={t.nav.signOut}
                aria-label={t.nav.signOut}
                className="w-10 h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-300 rounded-xl transition-colors"
              >
                <LogOut className="w-4 h-4 rtl:rotate-180" />
              </button>
            </>
          ) : (
            <>
              {/* Account Row */}
              <div className="px-2 py-1.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800/80 flex items-center gap-2.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-amber-500 flex items-center justify-center text-xs font-bold text-amber-400 dark:text-slate-950 shrink-0">
                    {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1 text-start">
                  <p className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                    {user.displayName || user.email}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {isElectron ? t.app.desktopMode : t.app.webMode}
                    <span aria-hidden="true"> · </span>
                    {isAdmin ? t.admin.adminRole : t.admin.memberRole}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  title={t.nav.signOut}
                  aria-label={t.nav.signOut}
                  className="w-8 h-8 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-300 rounded-lg transition-colors shrink-0"
                >
                  <LogOut className="w-4 h-4 rtl:rotate-180" />
                </button>
              </div>

              {/* Mobile / Tablet Drawer also provides direct Language & Theme switches */}
              {isDrawer && (
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Globe className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
                    <select
                      value={language}
                      onChange={(e) => handleLanguageSelect(e.target.value as LanguageCode)}
                      aria-label={t.nav.languageLabel}
                      className="w-full min-h-[38px] ps-8 pe-2 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors truncate"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.nativeLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!titlebarActive && (
                    <button
                      type="button"
                      onClick={handleToggleTheme}
                      title={theme === 'dark' ? t.settings.themeLight : t.settings.themeDark}
                      aria-label={theme === 'dark' ? t.settings.themeLight : t.settings.themeDark}
                      className="min-h-[38px] min-w-[38px] p-2 text-slate-700 dark:text-amber-400 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 rounded-xl flex items-center justify-center transition-colors shrink-0"
                    >
                      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-[calc(100vh-var(--window-header-height,0px))] flex bg-[#FAF9F6] dark:bg-[#090C12] text-slate-900 dark:text-slate-100 print:block print:bg-white transition-colors duration-200">
      {/* Desktop / Laptop Collapsible Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 sticky top-[var(--window-header-height,0px)] h-[calc(100vh-var(--window-header-height,0px))] transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] z-20 ${
          desktopCollapsed ? 'w-[72px]' : 'w-[268px]'
        }`}
      >
        {renderSidebar(desktopCollapsed, false)}
      </aside>

      {/* Tablet & Mobile Slide-Over Drawer (RTL-aware) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="no-print fixed inset-x-0 bottom-0 top-[var(--window-header-height,0px)] z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: dir === 'rtl' ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: dir === 'rtl' ? '100%' : '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-[300px] max-w-[86vw] h-full z-10 shadow-2xl"
            >
              {renderSidebar(false, true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area + Top Header */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print h-14 sm:h-16 px-3.5 sm:px-6 lg:px-8 bg-white/88 dark:bg-[#0D111A]/88 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/85 flex items-center justify-between gap-2.5 sm:gap-4 sticky top-[var(--window-header-height,0px)] z-30">
          {/* Left / Start Zone: Mobile/Tablet Menu Trigger + Contextual Breadcrumb */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] p-2 -ms-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 rounded-xl transition-colors flex items-center justify-center shrink-0"
              aria-label={t.nav.menu}
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => handleSelectRoute('dashboard')}
              title={t.nav.dashboard}
              className="sm:hidden shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <BrandLogo variant="icon" size="sm" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden md:inline text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {breadcrumbGroupLabel}
              </span>
              <span
                className="hidden md:inline text-slate-300 dark:text-slate-700 shrink-0"
                aria-hidden="true"
              >
                /
              </span>
              <h1 className="font-display text-sm sm:text-base lg:text-[17px] font-semibold tracking-tight text-slate-950 dark:text-white truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          {/* Right / End Zone: Quick Jump + Sync/Offline + Language + Theme + Primary CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Global Quick Jump Command Trigger */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title={`${t.nav.commandHint} (⌘K)`}
              aria-label={t.nav.commandHint}
              className="inline-flex items-center justify-center gap-2 min-h-[36px] min-w-[36px] md:px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-50/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-700/85 hover:border-amber-400 dark:hover:border-amber-500/80 hover:text-slate-950 dark:hover:text-white rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
              <span className="hidden xl:inline text-slate-500 dark:text-slate-400">
                {t.nav.commandHint}
              </span>
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
                ⌘K
              </kbd>
            </button>

            {/* Offline Indicator */}
            {!isOnline && (
              <span
                title={t.app.offlineSavedLocally}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">{t.app.offlineModeLabel}</span>
                {pendingSyncCount > 0 && (
                  <span className="font-mono tabular-nums text-[11px] opacity-90">
                    ({pendingSyncCount})
                  </span>
                )}
              </span>
            )}

            {/* Pending Sync Trigger */}
            {isOnline && pendingSyncCount > 0 && (
              <button
                type="button"
                disabled={syncingNow}
                onClick={onSyncNow}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-60 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncingNow ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {syncingNow ? t.app.syncingNow : `${t.app.syncNow} (${pendingSyncCount})`}
                </span>
              </button>
            )}

            {/* Accessible Language Popover Switcher (Laptop, Tablet & Mobile) */}
            <div ref={langMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setLangMenuOpen((prev) => !prev)}
                aria-expanded={langMenuOpen}
                aria-haspopup="listbox"
                aria-label={t.nav.languageLabel}
                title={activeLanguageObj.nativeLabel}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2 sm:px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-700/85 hover:border-amber-400 dark:hover:border-amber-500/80 rounded-xl transition-colors whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="uppercase xl:hidden">{activeLanguageObj.code}</span>
                <span className="hidden xl:inline">{activeLanguageObj.nativeLabel}</span>
                <ChevronDown
                  className={`w-3 h-3 text-slate-400 transition-transform duration-150 ${
                    langMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {langMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    role="listbox"
                    aria-label={t.nav.languageLabel}
                    className="absolute end-0 mt-1.5 w-40 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] shadow-xl z-50"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => {
                      const selected = lang.code === language;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => handleLanguageSelect(lang.code)}
                          className={`w-full min-h-[36px] px-2.5 py-1.5 text-xs rounded-lg flex items-center justify-between gap-2 transition-colors text-start ${
                            selected
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 font-medium'
                          }`}
                        >
                          <span className="truncate">{lang.nativeLabel}</span>
                          {selected && (
                            <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Light / Dark Theme Toggle */}
            {!titlebarActive && (
              <button
                type="button"
                onClick={handleToggleTheme}
                title={theme === 'dark' ? t.settings.themeLight : t.settings.themeDark}
                aria-label={theme === 'dark' ? t.settings.themeLight : t.settings.themeDark}
                className="min-h-[36px] min-w-[36px] p-2 rounded-xl border border-slate-200/90 dark:border-slate-700/85 bg-slate-50/90 dark:bg-slate-900/90 hover:border-amber-400 dark:hover:border-amber-500/80 text-slate-700 dark:text-amber-400 flex items-center justify-center transition-colors shrink-0"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}

            <PWAInstallButton compact />

            {primaryAction && <div className="shrink-0">{primaryAction}</div>}
          </div>
        </header>

        {!isOnline && (
          <div className="no-print px-4 sm:px-6 lg:px-8 py-2 bg-amber-50/90 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 min-w-0">
              <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="truncate">{t.app.offlineSavedLocally}</span>
            </span>
            {pendingSyncCount > 0 && (
              <span className="shrink-0 font-mono text-[11px] font-semibold">
                {pendingSyncCount} {t.app.pendingSyncLabel}
              </span>
            )}
          </div>
        )}

        {isAdmin && maintenanceBypassActive && (
          <div className="no-print px-4 sm:px-6 lg:px-8 py-2 bg-slate-900 dark:bg-amber-500/15 border-b border-slate-800 dark:border-amber-500/30 text-xs text-amber-300 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <span className="truncate font-medium">{t.admin.bypassBannerLabel}</span>
            </span>
            <div className="flex items-center gap-3 shrink-0">
              {onPreviewMaintenance && (
                <button
                  type="button"
                  onClick={onPreviewMaintenance}
                  className="inline-flex items-center gap-1.5 font-semibold text-white dark:text-amber-200 hover:underline whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{t.admin.previewMaintenanceBtn}</span>
                </button>
              )}
              {activeRoute !== 'admin' && (
                <button
                  type="button"
                  onClick={() => handleSelectRoute('admin')}
                  className="shrink-0 font-semibold text-amber-400 dark:text-amber-300 hover:underline whitespace-nowrap"
                >
                  {t.admin.openAdminConsole}
                </button>
              )}
            </div>
          </div>
        )}

        <main
          className={
            fullBleed
              ? 'flex-1 pb-16 md:pb-0 print:pb-0 print:p-0 w-full min-w-0'
              : 'flex-1 p-4 sm:p-6 lg:p-8 pb-20 md:pb-6 lg:pb-8 print:pb-0 print:p-0 max-w-[1360px] print:max-w-none w-full mx-auto'
          }
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeRoute}:${activeRoute === 'quote-builder' ? devisSection : ''}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="print:transform-none"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Global Quick Jump Command Palette (⌘K) */}
      <AnimatePresence>
        {commandOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.nav.commandHint}
            className="no-print fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setCommandOpen(false)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
              aria-hidden="true"
            />

            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200/80 dark:border-slate-800/80">
                <Search className="w-4 h-4 text-amber-500 shrink-0" />
                <input
                  ref={commandInputRef}
                  type="search"
                  value={commandQuery}
                  onChange={(e) => setCommandQuery(e.target.value)}
                  onKeyDown={handleCommandKeyDown}
                  placeholder={t.nav.searchMenu}
                  aria-label={t.nav.searchMenu}
                  className="flex-1 bg-transparent text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCommandOpen(false)}
                  aria-label={t.common.close}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-[55vh] overflow-y-auto sidebar-scroll p-2 space-y-1">
                {filteredCommandItems.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t.nav.noMenuMatches}
                  </p>
                ) : (
                  filteredCommandItems.map((item, idx) => {
                    const focused = idx === commandIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setCommandIndex(idx)}
                        onClick={item.onSelect}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-start transition-colors ${
                          focused
                            ? 'bg-amber-50 dark:bg-amber-950/45 text-slate-950 dark:text-white'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={
                              focused || item.active
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }
                          >
                            {item.icon}
                          </span>
                          <span className="text-sm font-medium truncate">{item.label}</span>
                          {item.statusTag && (
                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0">
                              · {item.statusTag}
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
                            {item.group}
                          </span>
                          {focused && (
                            <CornerDownLeft className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Fixed Bottom Navbar (<md) */}
      <nav
        aria-label="Mobile workspace navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 dark:border-slate-800/90 bg-white/94 dark:bg-[#0D111A]/94 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-14 px-1.5">
          {[
            {
              key: 'dashboard',
              label: t.nav.dashboard,
              icon: <LayoutDashboard className="w-[18px] h-[18px]" />,
              active: activeRoute === 'dashboard',
              onClick: () => handleSelectRoute('dashboard'),
            },
            {
              key: 'quotes',
              label: t.devisSuite.subNav.quotes,
              icon: <FileText className="w-[18px] h-[18px]" />,
              active: activeRoute === 'quote-builder' && devisSection === 'quotes',
              onClick: () => handlePickSubSection('quotes'),
            },
            {
              key: 'invoices',
              label: t.devisSuite.subNav.invoices,
              icon: <ReceiptText className="w-[18px] h-[18px]" />,
              active: activeRoute === 'quote-builder' && devisSection === 'invoices',
              onClick: () => handlePickSubSection('invoices'),
            },
            {
              key: 'menu',
              label: t.nav.menu,
              icon: <Menu className="w-[18px] h-[18px]" />,
              active: mobileMenuOpen,
              onClick: () => setMobileMenuOpen((prev) => !prev),
            },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 rounded-xl transition-colors ${
                item.active
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {item.active && (
                <motion.span
                  layoutId="workspace-bottom-nav-indicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className="absolute top-0 w-7 h-0.5 rounded-full bg-amber-500"
                />
              )}
              {item.icon}
              <span className="text-[10px] font-semibold leading-tight max-w-full truncate">
                {item.label}
              </span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
