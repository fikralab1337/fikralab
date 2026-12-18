import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownToLine,
  ExternalLink,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  applyAppUpdate,
  checkAndMarkWhatsNewOnUpdate,
  downloadAppUpdate,
  OPEN_WHATS_NEW_EVENT,
  useAppUpdater,
} from '../core/appUpdater';
import { getDesktopBridge, isElectronRuntime } from '../core/platform';
import { parseReleaseNotes } from '../core/whatsNew';
import { useI18n } from '../i18n';

function isSafeHttpsUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function WhatsNewModal() {
  const { t, language } = useI18n();
  const updater = useAppUpdater();
  const bridge = getDesktopBridge();
  const isElectron = isElectronRuntime();

  const [open, setOpen] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const upgradeCheckedRef = useRef(false);

  // Listen for manual open events (from Update banner, Settings, etc.)
  useEffect(() => {
    const handleOpen = () => {
      setOpen(true);
    };
    window.addEventListener(OPEN_WHATS_NEW_EVENT, handleOpen);
    return () => {
      window.removeEventListener(OPEN_WHATS_NEW_EVENT, handleOpen);
    };
  }, []);

  // Open automatically once after the desktop app upgrades to a newer version or build
  useEffect(() => {
    if (!isElectron || upgradeCheckedRef.current) return;
    if (!updater.currentBuildId) {
      return;
    }
    upgradeCheckedRef.current = true;
    const upgraded = checkAndMarkWhatsNewOnUpdate(
      updater.currentVersion,
      updater.currentBuildId
    );
    if (upgraded) {
      setJustUpdated(true);
      setOpen(true);
    }
  }, [isElectron, updater.currentBuildId, updater.currentVersion]);

  // Fallback for pre-buildId environments in Electron
  useEffect(() => {
    if (!isElectron || upgradeCheckedRef.current) return;
    const timer = window.setTimeout(() => {
      if (upgradeCheckedRef.current) return;
      upgradeCheckedRef.current = true;
      const upgraded = checkAndMarkWhatsNewOnUpdate(
        updater.currentVersion,
        updater.currentBuildId
      );
      if (upgraded) {
        setJustUpdated(true);
        setOpen(true);
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [isElectron, updater.currentBuildId, updater.currentVersion]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const parsedRemoteNotes = useMemo(
    () => parseReleaseNotes(updater.releaseNotes),
    [updater.releaseNotes]
  );

  const formattedPublishedAt = useMemo(() => {
    if (!updater.publishedAt) return null;
    const date = new Date(updater.publishedAt);
    if (Number.isNaN(date.getTime())) return null;
    try {
      return new Intl.DateTimeFormat(language, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
    } catch {
      return date.toLocaleDateString();
    }
  }, [language, updater.publishedAt]);

  const hasIncomingUpdate =
    updater.status === 'available' ||
    updater.status === 'downloading' ||
    updater.status === 'ready';

  const isDownloading = updater.status === 'downloading';
  const isReady = updater.status === 'ready';
  const isInstallerPackage =
    isElectron && !updater.supportsNativeAutoUpdate && updater.supportsInAppUpdate;

  const safeReleaseUrl =
    isSafeHttpsUrl(updater.releaseUrl) ||
    'https://github.com/fikralab1337/fikralab/releases/latest';

  const handleOpenExternalRelease = () => {
    if (bridge?.openExternal) {
      void bridge.openExternal(safeReleaseUrl);
      return;
    }
    window.open(safeReleaseUrl, '_blank', 'noopener,noreferrer');
  };

  const handlePrimaryUpdateAction = () => {
    if (isReady) {
      void applyAppUpdate();
      return;
    }
    if (updater.status === 'available') {
      void downloadAppUpdate();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => setOpen(false)}
          className="no-print fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="whats-new-title"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D111A] shadow-2xl overflow-hidden text-start"
          >
            {/* Header */}
            <header className="px-5 py-4 sm:px-6 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2
                      id="whats-new-title"
                      className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white"
                    >
                      {t.whatsNew.title}
                    </h2>
                    <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                      v{updater.currentVersion}
                    </span>
                    {justUpdated && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        {t.whatsNew.justUpdatedBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.whatsNew.subtitle}
                  </p>
                  {updater.currentBuildId && updater.currentBuildId !== updater.currentVersion && (
                    <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                      {t.whatsNew.buildLabel}: {updater.currentBuildId}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t.common.close}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
              {(hasIncomingUpdate || parsedRemoteNotes.length > 0) && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
                        {t.whatsNew.incomingHeading}
                      </h3>
                      {(updater.latestVersion || updater.currentVersion) && (
                        <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                          v{updater.latestVersion || updater.currentVersion}
                        </span>
                      )}
                      {updater.isSameVersionUpdate && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/35">
                          {t.updates.sameVersionBadge}
                        </span>
                      )}
                    </div>

                    {formattedPublishedAt && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.whatsNew.publishedLabel}: {formattedPublishedAt}
                      </span>
                    )}
                  </div>

                  {updater.latestBuildId && (
                    <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      {t.whatsNew.buildLabel}: {updater.latestBuildId}
                    </p>
                  )}

                  {parsedRemoteNotes.length > 0 ? (
                    <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                      {parsedRemoteNotes.map((section, idx) => (
                        <div key={idx} className="space-y-1">
                          {section.heading && (
                            <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                              {section.heading}
                            </h4>
                          )}
                          {section.items.length > 0 && (
                            <ul className="space-y-1 ps-4 list-disc">
                              {section.items.map((item, itemIdx) => (
                                <li key={itemIdx} className="leading-relaxed">
                                  {item}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {t.whatsNew.noRemoteNotes}
                    </p>
                  )}

                  {isDownloading && (
                    <div className="space-y-1 pt-1">
                      <div className="w-full h-1.5 rounded-full bg-white/90 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-amber-500 transition-all duration-200"
                          style={{ width: `${Math.max(4, updater.downloadProgress ?? 0)}%` }}
                        />
                      </div>
                      {typeof updater.downloadProgress === 'number' && (
                        <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 text-end">
                          {updater.downloadProgress}%
                        </p>
                      )}
                    </div>
                  )}

                  {hasIncomingUpdate && !isDownloading && (
                    <div className="flex items-center justify-end pt-1">
                      <button
                        type="button"
                        onClick={handlePrimaryUpdateAction}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        {isReady ? (
                          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ArrowDownToLine className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {isReady
                            ? isInstallerPackage
                              ? t.updates.installInstallerBtn
                              : isElectron
                                ? t.updates.restartInstallBtn
                                : t.updates.reloadNowBtn
                            : t.updates.downloadNowBtn}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Current Version Structured Highlights */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.whatsNew.installedHeading}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {t.whatsNew.highlights.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/55 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-950 dark:text-white">
                          {item.title}
                        </h4>
                        <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                          {item.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <footer className="px-5 py-3.5 sm:px-6 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={handleOpenExternalRelease}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>{t.whatsNew.viewOnGithub}</span>
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-[36px] px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                {t.whatsNew.gotItBtn}
              </button>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
