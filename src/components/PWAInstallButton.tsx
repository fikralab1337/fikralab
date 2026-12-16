import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { isElectronRuntime } from '../core/platform';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../i18n';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { t } = useI18n();
  const { canInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [iosModalOpen, setIosModalOpen] = useState(false);

  if (isInstalled || isElectronRuntime()) return null;
  if (!canInstall && !isIOS) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (canInstall) {
            void install();
          } else if (isIOS) {
            setIosModalOpen(true);
          }
        }}
        title={isIOS ? t.app.installOnIos : t.app.installApp}
        className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-amber-400 dark:hover:border-amber-500 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${className}`}
      >
        <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
        <span className={compact ? 'hidden md:inline' : ''}>
          {isIOS ? t.app.installOnIos : t.app.installApp}
        </span>
      </button>

      {iosModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl text-start">
            <div className="flex items-center justify-between gap-3">
              <h3
                id="ios-install-title"
                className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2"
              >
                <Share className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{t.app.installIosTitle}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIosModalOpen(false)}
                aria-label={t.common.close}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-decimal ps-4">
              <li>{t.app.installIosStep1}</li>
              <li>{t.app.installIosStep2}</li>
            </ol>

            <button
              type="button"
              onClick={() => setIosModalOpen(false)}
              className="w-full py-2.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
