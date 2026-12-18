import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownToLine, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  applyAppUpdate,
  downloadAppUpdate,
  openWhatsNewGuide,
  useAppUpdater,
} from '../core/appUpdater';
import { isElectronRuntime } from '../core/platform';
import { getReleaseNoteSummaryLine } from '../core/whatsNew';
import { useI18n } from '../i18n';

export function UpdatePromptBanner() {
  const { t } = useI18n();
  const updater = useAppUpdater();
  const isElectron = isElectronRuntime();
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  if (!isElectron) {
    return null;
  }

  const activeKey = `${updater.status}:${updater.latestVersion || ''}:${updater.latestBuildId || ''}`;
  const isVisibleStatus =
    updater.status === 'ready' ||
    updater.status === 'available' ||
    updater.status === 'downloading';

  useEffect(() => {
    // Re-open automatically if status transitions to 'ready'
    if (updater.status === 'ready' && dismissedKey && !dismissedKey.startsWith('ready:')) {
      setDismissedKey(null);
    }
  }, [dismissedKey, updater.status]);

  const showBanner = isVisibleStatus && dismissedKey !== activeKey;

  const versionTag = updater.latestVersion ? `v${updater.latestVersion}` : '';
  const isDownloading = updater.status === 'downloading';
  const isReady = updater.status === 'ready';
  const isInstallerPackage =
    isElectron && !updater.supportsNativeAutoUpdate && updater.supportsInAppUpdate;
  const noteSnippet = getReleaseNoteSummaryLine(updater.releaseNotes);

  const title = isReady
    ? t.updates.bannerReadyTitle
    : isDownloading
      ? t.updates.bannerDownloadingTitle
      : t.updates.bannerAvailableTitle;

  const description = isReady
    ? isInstallerPackage
      ? t.updates.statusReadyInstallerDesc
      : isElectron
        ? t.updates.bannerReadyDesktopDesc
        : t.updates.bannerReadyWebDesc
    : updater.isSameVersionUpdate
      ? t.updates.newBuildAvailable
      : t.updates.bannerAvailableDesc;

  const handlePrimaryAction = () => {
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
      {showBanner && (
        <motion.aside
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="no-print fixed bottom-20 md:bottom-5 end-4 z-[80] w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-slate-200/95 dark:border-slate-700/90 bg-white/96 dark:bg-[#111622]/96 backdrop-blur-xl shadow-2xl p-4 space-y-3 text-start"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isReady
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                }`}
              >
                {isDownloading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
              </div>

              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white truncate">
                    {title}
                  </h4>
                  {versionTag && (
                    <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {versionTag}
                    </span>
                  )}
                  {updater.isSameVersionUpdate && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                      {t.updates.sameVersionBadge}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {description}
                </p>
                {noteSnippet && !isDownloading && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate pt-0.5">
                    • {noteSnippet}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDismissedKey(activeKey)}
              aria-label={t.common.close}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {isDownloading && (
            <div className="space-y-1.5">
              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-200"
                  style={{ width: `${Math.max(4, updater.downloadProgress ?? 0)}%` }}
                />
              </div>
              {typeof updater.downloadProgress === 'number' && (
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-end">
                  {updater.downloadProgress}%
                </p>
              )}
            </div>
          )}

          {!isDownloading && (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => openWhatsNewGuide()}
                className="me-auto inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{t.updates.whatsNewBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => setDismissedKey(activeKey)}
                className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {t.updates.laterBtn}
              </button>

              <button
                type="button"
                onClick={handlePrimaryAction}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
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
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
