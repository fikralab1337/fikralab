import { useEffect, useState, type CSSProperties } from 'react';
import {
  ArrowDownToLine,
  Cloud,
  Copy,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  RefreshCw,
  Search,
  Square,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { OPEN_COMMAND_PALETTE_EVENT } from '../core/appSettings';
import { applyAppUpdate, downloadAppUpdate, useAppUpdater } from '../core/appUpdater';
import { getDesktopBridge, isElectronRuntime } from '../core/platform';
import { useTheme } from '../core/theme';
import { useI18n } from '../i18n';

interface WindowControlsOverlayLike extends EventTarget {
  visible?: boolean;
  getTitlebarAreaRect?: () => DOMRect;
}

interface WindowTitlebarProps {
  contextLabel?: string;
  isOnline?: boolean;
  pendingSyncCount?: number;
  syncingNow?: boolean;
  onSyncNow?: () => void;
  showCommandBar?: boolean;
  onThemeToggle?: () => void;
}

interface WcoGeometry {
  height: number;
  paddingLeft: number;
  paddingRight: number;
}

function getWco(): WindowControlsOverlayLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { windowControlsOverlay?: WindowControlsOverlayLike };
  return nav.windowControlsOverlay ?? null;
}

export function useWindowTitlebarActive(): boolean {
  const isElectron = isElectronRuntime();
  const [wcoVisible, setWcoVisible] = useState<boolean>(() => Boolean(getWco()?.visible));

  useEffect(() => {
    if (isElectron) return;
    const wco = getWco();
    if (!wco) return;

    const sync = () => setWcoVisible(Boolean(wco.visible));
    sync();
    wco.addEventListener?.('geometrychange', sync);
    window.addEventListener('resize', sync);
    return () => {
      wco.removeEventListener?.('geometrychange', sync);
      window.removeEventListener('resize', sync);
    };
  }, [isElectron]);

  return isElectron || wcoVisible;
}

export function WindowTitlebar({
  contextLabel,
  isOnline = true,
  pendingSyncCount = 0,
  syncingNow = false,
  onSyncNow,
  showCommandBar = false,
  onThemeToggle,
}: WindowTitlebarProps) {
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const updater = useAppUpdater();
  const bridge = getDesktopBridge();
  const isElectron = isElectronRuntime();
  const isMac = bridge?.platform === 'darwin';

  const [wcoVisible, setWcoVisible] = useState<boolean>(() => {
    const wco = getWco();
    return Boolean(wco?.visible);
  });
  const [wcoGeometry, setWcoGeometry] = useState<WcoGeometry | null>(null);
  const [maximized, setMaximized] = useState(false);
  const [fullscreen, setFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  const visible = isElectron || wcoVisible;

  useEffect(() => {
    const wco = getWco();
    if (!wco) return;

    const syncWco = () => {
      const nextVisible = Boolean(wco.visible);
      setWcoVisible(nextVisible);
      if (!isElectron && nextVisible && typeof wco.getTitlebarAreaRect === 'function') {
        const rect = wco.getTitlebarAreaRect();
        const height = Math.max(38, Math.round(rect.height || 42));
        const paddingLeft = Math.max(0, Math.round(rect.left || 0));
        const paddingRight = Math.max(0, Math.round(window.innerWidth - (rect.left + rect.width)));
        setWcoGeometry({ height, paddingLeft, paddingRight });
        document.documentElement.style.setProperty('--window-header-height', `${height}px`);
      } else if (!isElectron && !nextVisible) {
        setWcoGeometry(null);
      }
    };

    syncWco();
    wco.addEventListener?.('geometrychange', syncWco);
    window.addEventListener('resize', syncWco);
    return () => {
      wco.removeEventListener?.('geometrychange', syncWco);
      window.removeEventListener('resize', syncWco);
    };
  }, [isElectron]);

  useEffect(() => {
    if (visible) {
      if (isElectron) {
        document.documentElement.style.setProperty('--window-header-height', '42px');
      }
    } else {
      document.documentElement.style.setProperty('--window-header-height', '0px');
    }
    return () => {
      document.documentElement.style.setProperty('--window-header-height', '0px');
    };
  }, [visible, isElectron]);

  useEffect(() => {
    if (isElectron && bridge) {
      let mounted = true;
      void bridge.windowIsMaximized?.().then((val) => {
        if (mounted) setMaximized(Boolean(val));
      });
      void bridge.windowIsFullscreen?.().then((val) => {
        if (mounted) setFullscreen(Boolean(val));
      });
      const unsubscribeMax = bridge.onWindowMaximizedChange?.((next) => {
        if (mounted) setMaximized(next);
      });
      const unsubscribeFull = bridge.onWindowFullscreenChange?.((next) => {
        if (mounted) setFullscreen(next);
      });
      return () => {
        mounted = false;
        unsubscribeMax?.();
        unsubscribeFull?.();
      };
    }

    const syncWebFullscreen = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };
    syncWebFullscreen();
    document.addEventListener('fullscreenchange', syncWebFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncWebFullscreen);
    };
  }, [isElectron, bridge]);

  if (!visible) return null;

  const handleMinimize = () => {
    void bridge?.windowMinimize?.();
  };

  const handleToggleMaximize = () => {
    void bridge?.windowToggleMaximize?.().then((next) => {
      if (typeof next === 'boolean') setMaximized(next);
    });
  };

  const handleToggleFullscreen = () => {
    if (isElectron && bridge?.windowToggleFullscreen) {
      void bridge.windowToggleFullscreen().then((next) => {
        if (typeof next === 'boolean') setFullscreen(next);
      });
      return;
    }

    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const handleClose = () => {
    void bridge?.windowClose?.();
  };

  const handleThemeClick = () => {
    if (onThemeToggle) {
      onThemeToggle();
    } else {
      toggleTheme();
    }
  };

  const handleOpenCommandPalette = () => {
    window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
  };

  const wcoStyle: CSSProperties | undefined =
    !isElectron && wcoGeometry
      ? {
          height: `${wcoGeometry.height}px`,
          paddingLeft: `${wcoGeometry.paddingLeft}px`,
          paddingRight: `${wcoGeometry.paddingRight}px`,
        }
      : undefined;

  return (
    <div
      style={wcoStyle}
      className={`no-print sticky top-0 inset-x-0 z-[90] w-full app-drag-region select-none bg-white/95 dark:bg-[#0D111A]/95 backdrop-blur-xl border-b border-slate-200/85 dark:border-slate-800/90 text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2 transition-colors ${
        isElectron ? 'h-[42px]' : 'pwa-wco-bar'
      }`}
    >
      {/* Start Zone: Modern Brand Identity + Active Workspace Pill */}
      <div
        className={`flex items-center gap-2 min-w-0 h-full ${
          isElectron && isMac ? 'ps-[78px] pe-2' : 'ps-3 pe-2'
        }`}
      >
        <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center shrink-0">
          <img
            src="/images/appicon.png"
            alt="FikraLab"
            className="w-4 h-4 rounded-xs object-contain"
            draggable={false}
          />
        </div>

        <span className="font-display text-[13px] font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
          FikraLab
        </span>

        <span className="inline-flex items-center px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] leading-none rounded-md border border-amber-500/35 bg-amber-500/12 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300 shrink-0">
          BETA
        </span>

        {contextLabel && (
          <div className="hidden md:flex items-center gap-1.5 min-w-0">
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 text-xs">
              /
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
              {contextLabel}
            </span>
          </div>
        )}
      </div>

      {/* Center Zone: Modern Desktop Quick-Jump Command Bar */}
      {showCommandBar && (
        <div className="flex-1 flex items-center justify-center min-w-0 px-2">
          <button
            type="button"
            onClick={handleOpenCommandPalette}
            title={`${t.nav.commandHint} (Ctrl+K)`}
            className="app-no-drag w-full max-w-[360px] h-7 px-2.5 rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-slate-100/75 dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800/90 hover:border-amber-400/70 dark:hover:border-amber-500/60 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 transition-colors"
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <Search className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
              <span className="truncate">{t.nav.commandHint}</span>
            </span>
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded leading-none shrink-0">
              {isMac ? '⌘K' : 'Ctrl K'}
            </kbd>
          </button>
        </div>
      )}

      {/* End Zone: Update Action + Sync Status + Theme Toggle + Native-Styled Window Controls */}
      <div className="flex items-center h-full shrink-0 app-no-drag">
        {(updater.status === 'ready' || updater.status === 'available') && (
          <button
            type="button"
            onClick={() =>
              void (updater.status === 'ready' ? applyAppUpdate() : downloadAppUpdate())
            }
            title={
              updater.status === 'ready'
                ? isElectron
                  ? t.updates.restartInstallBtn
                  : t.updates.reloadNowBtn
                : t.updates.downloadNowBtn
            }
            className="me-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold whitespace-nowrap transition-colors"
          >
            {updater.status === 'ready' ? (
              <RefreshCw className="w-3 h-3 shrink-0" />
            ) : (
              <ArrowDownToLine className="w-3 h-3 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {updater.status === 'ready'
                ? t.updates.titlebarReadyBadge
                : t.updates.titlebarDownloadBadge}
            </span>
          </button>
        )}

        {!isOnline ? (
          <span
            title={t.app.offlineSavedLocally}
            className="me-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 text-[10px] font-semibold whitespace-nowrap"
          >
            <WifiOff className="w-3 h-3 shrink-0" />
            <span className="hidden sm:inline">{t.app.offlineModeLabel}</span>
          </span>
        ) : pendingSyncCount > 0 ? (
          <button
            type="button"
            disabled={syncingNow}
            onClick={onSyncNow}
            title={t.app.syncNow}
            className="me-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:border-amber-400 text-[10px] font-semibold whitespace-nowrap transition-colors"
          >
            <RefreshCw className={`w-3 h-3 shrink-0 ${syncingNow ? 'animate-spin' : ''}`} />
            <span className="font-mono tabular-nums">{pendingSyncCount}</span>
          </button>
        ) : showCommandBar ? (
          <span
            aria-hidden="true"
            className="me-1.5 hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[10px] font-medium whitespace-nowrap"
          >
            <Cloud className="w-3 h-3 shrink-0" />
          </span>
        ) : null}

        <button
          type="button"
          onClick={handleThemeClick}
          title={theme === 'dark' ? t.settings.themeLight : t.settings.themeDark}
          aria-label={theme === 'dark' ? t.settings.themeLight : t.settings.themeDark}
          className="h-full px-2.5 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-amber-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/75 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={handleToggleFullscreen}
          title={fullscreen ? t.windowControls.exitFullscreen : t.windowControls.fullscreen}
          aria-label={fullscreen ? t.windowControls.exitFullscreen : t.windowControls.fullscreen}
          className="h-full px-2.5 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-amber-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/75 transition-colors"
        >
          {fullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>

        {isElectron && !isMac && (
          <div dir="ltr" className="flex items-center h-full border-s border-slate-200/70 dark:border-slate-800/80">
            <button
              type="button"
              onClick={handleMinimize}
              title={t.windowControls.minimize}
              aria-label={t.windowControls.minimize}
              className="w-11 h-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/75 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleToggleMaximize}
              title={maximized ? t.windowControls.restore : t.windowControls.maximize}
              aria-label={maximized ? t.windowControls.restore : t.windowControls.maximize}
              className="w-11 h-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/75 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              {maximized ? (
                <Copy className="w-3 h-3 rotate-90" />
              ) : (
                <Square className="w-3 h-3" />
              )}
            </button>

            <button
              type="button"
              onClick={handleClose}
              title={t.windowControls.close}
              aria-label={t.windowControls.close}
              className="w-11 h-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-rose-600 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
