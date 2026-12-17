import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Clock,
  Eye,
  Globe,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useWindowTitlebarActive } from '../components/WindowTitlebar';
import { useTheme } from '../core/theme';
import type { LanguageCode, MaintenanceConfig, UserProfile } from '../core/types';
import { useI18n } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../i18n/types';

interface MaintenanceScreenProps {
  config: MaintenanceConfig;
  isOnline: boolean;
  user?: UserProfile | null;
  isAdminPreview?: boolean;
  onExitPreview?: () => void;
  onCheckStatus: () => Promise<void>;
  onSignOut?: () => void;
  onRequestAdminSignIn?: () => void;
}

interface CountdownParts {
  valid: boolean;
  elapsed: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function computeCountdownParts(endsAt: string | null, nowMs: number): CountdownParts {
  if (!endsAt) {
    return { valid: false, elapsed: false, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const targetMs = new Date(endsAt).getTime();
  if (!Number.isFinite(targetMs)) {
    return { valid: false, elapsed: false, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { valid: true, elapsed: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { valid: true, elapsed: false, days, hours, minutes, seconds };
}

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

export function MaintenanceScreen({
  config,
  isOnline,
  user,
  isAdminPreview = false,
  onExitPreview,
  onCheckStatus,
  onSignOut,
  onRequestAdminSignIn,
}: MaintenanceScreenProps) {
  const { t, language, setLanguage } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const titlebarActive = useWindowTitlebarActive();
  const [checking, setChecking] = useState(false);
  const [checkedFeedback, setCheckedFeedback] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const showCountdown = Boolean(
    config.countdownEnabled &&
      config.endsAt &&
      Number.isFinite(new Date(config.endsAt).getTime())
  );

  useEffect(() => {
    if (!showCountdown) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [showCountdown, config.endsAt]);

  const countdown = useMemo(
    () => (showCountdown ? computeCountdownParts(config.endsAt ?? null, nowMs) : null),
    [showCountdown, config.endsAt, nowMs]
  );

  const displayTitle = (config.title ?? '').trim() || t.maintenance.defaultTitle;
  const displayMessage = (config.message ?? '').trim() || t.maintenance.defaultMessage;

  const handleRefreshClick = async () => {
    if (checking) return;
    setChecking(true);
    setCheckedFeedback(false);
    try {
      await onCheckStatus();
      setCheckedFeedback(true);
      window.setTimeout(() => setCheckedFeedback(false), 2000);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-var(--window-header-height,0px))] flex flex-col overflow-hidden bg-[#FAF9F6] dark:bg-[#090B10] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Subtle Animated Ambient Glows */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <motion.div
          animate={{
            scale: [1, 1.07, 1],
            opacity: [0.35, 0.55, 0.35],
          }}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-32 start-1/2 -translate-x-1/2 w-[560px] h-[560px] rounded-full bg-amber-500/14 dark:bg-amber-500/10 blur-3xl"
        />
        <motion.div
          animate={{
            scale: [1, 1.09, 1],
            opacity: [0.22, 0.38, 0.22],
          }}
          transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
          className="absolute -bottom-36 end-0 w-[440px] h-[440px] rounded-full bg-sky-500/10 dark:bg-sky-500/8 blur-3xl"
        />
      </div>

      {/* Admin Preview Top Strip */}
      {isAdminPreview && (
        <div className="relative z-10 px-4 sm:px-6 lg:px-8 py-2.5 bg-slate-900 dark:bg-amber-500/15 border-b border-slate-800 dark:border-amber-500/30 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 min-w-0 font-medium">
            <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{t.maintenance.adminPreviewNotice}</span>
          </span>
          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
              <span>{t.admin.exitMaintenancePreview}</span>
            </button>
          )}
        </div>
      )}

      {/* Top Responsive Header */}
      <header className="relative z-10 h-14 sm:h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200/75 dark:border-slate-800/80 bg-white/80 dark:bg-[#0D111A]/80 backdrop-blur-xl flex items-center justify-between gap-3">
        <BrandLogo variant="wordmark" size="sm" />

        <div className="flex items-center gap-2 shrink-0">
          {!isOnline && (
            <span className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 text-xs font-medium whitespace-nowrap">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.app.offlineModeLabel}</span>
            </span>
          )}

          <div className="relative inline-flex items-center">
            <Globe className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 absolute start-2.5 pointer-events-none" />
            <select
              aria-label={t.nav.languageLabel}
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="min-h-[36px] ps-7 pe-2 py-1 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-slate-700/85 bg-slate-50/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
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
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.settings.themeLight : t.settings.themeDark}
              className="min-h-[36px] min-w-[36px] p-2 rounded-xl border border-slate-200/90 dark:border-slate-700/85 bg-slate-50/90 dark:bg-slate-900/90 hover:border-amber-400 text-slate-700 dark:text-amber-400 flex items-center justify-center transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
        </div>
      </header>

      {/* Main Centered Responsive Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-10">
        <motion.section
          initial={{ opacity: 0, y: 14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-2xl rounded-3xl border border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#111622]/95 backdrop-blur-xl shadow-2xl shadow-slate-900/5 dark:shadow-black/40 p-6 sm:p-9 lg:p-10 text-center space-y-6"
        >
          {/* Animated Mechanical Emblem */}
          <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
              className="absolute inset-0 rounded-full border border-dashed border-amber-500/45 dark:border-amber-400/35"
            />
            <motion.div
              animate={{ rotate: -360 }}
              transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
              className="absolute inset-2.5 rounded-full border border-slate-200 dark:border-slate-700/80"
            />
            <div className="relative w-14 h-14 rounded-2xl bg-amber-500/15 dark:bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <motion.div
                animate={{ rotate: [0, -14, 14, 0] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              >
                <Wrench className="w-6 h-6" />
              </motion.div>
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 10, repeat: Infinity, ease: 'linear' }}
                className="absolute -bottom-1.5 -end-1.5 w-6 h-6 rounded-lg bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-amber-300 shadow-xs"
              >
                <Settings className="w-3.5 h-3.5" />
              </motion.div>
            </div>
          </div>

          {/* Headline & Status Copy */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400">
              {t.maintenance.kicker}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              {displayTitle}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
              {displayMessage}
            </p>
          </div>

          {/* Conditional Countdown (rendered ONLY when Admin enabled it) */}
          {showCountdown && countdown?.valid && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.08 }}
              className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{t.maintenance.countdownHeading}</span>
              </div>

              {countdown.elapsed ? (
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  {t.maintenance.wrappingUp}
                </p>
              ) : (
                <div className="grid grid-cols-4 gap-2 sm:gap-3 max-w-md mx-auto">
                  {[
                    { key: 'days', value: padTwo(countdown.days), label: t.maintenance.days },
                    { key: 'hours', value: padTwo(countdown.hours), label: t.maintenance.hours },
                    { key: 'minutes', value: padTwo(countdown.minutes), label: t.maintenance.minutes },
                    { key: 'seconds', value: padTwo(countdown.seconds), label: t.maintenance.seconds },
                  ].map((unit) => (
                    <div
                      key={unit.key}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D111A] py-2.5 px-2 flex flex-col items-center justify-center"
                    >
                      <span className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                        {unit.value}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                        {unit.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Offline Mode Notice */}
          {!isOnline && (
            <div className="rounded-2xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 p-3.5 sm:p-4 text-start flex items-start gap-3">
              <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  {t.maintenance.offlineModeTitle}
                </p>
                <p className="text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                  {t.maintenance.offlineModeSub}
                </p>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
            {isAdminPreview && onExitPreview ? (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-xl transition-colors"
              >
                <ArrowLeft className="w-4 h-4 rtl:rotate-180 shrink-0" />
                <span>{t.admin.exitMaintenancePreview}</span>
              </button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                disabled={checking}
                onClick={handleRefreshClick}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-xl transition-colors"
              >
                {checkedFeedback ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <RefreshCw className={`w-4 h-4 shrink-0 ${checking ? 'animate-spin' : ''}`} />
                )}
                <span>{checking ? t.maintenance.checkingStatus : t.maintenance.checkStatus}</span>
              </motion.button>
            )}

            {isAdminPreview && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                disabled={checking}
                onClick={handleRefreshClick}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700/90 border border-slate-200 dark:border-slate-700 disabled:opacity-60 rounded-xl transition-colors"
              >
                {checkedFeedback ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <RefreshCw className={`w-4 h-4 shrink-0 ${checking ? 'animate-spin' : ''}`} />
                )}
                <span>{checking ? t.maintenance.checkingStatus : t.maintenance.checkStatus}</span>
              </motion.button>
            )}

            {!isAdminPreview && user && onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700/90 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors"
              >
                <LogOut className="w-4 h-4 rtl:rotate-180 shrink-0" />
                <span>{t.maintenance.signOutSwitch}</span>
              </button>
            ) : !isAdminPreview && onRequestAdminSignIn ? (
              <button
                type="button"
                onClick={onRequestAdminSignIn}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700/90 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>{t.maintenance.adminSignIn}</span>
              </button>
            ) : null}
          </div>

          {/* Signed-in context + Admin bypass footnote */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1.5">
            {user && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.maintenance.signedInAsLabel}{' '}
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {user.email}
                </span>
              </p>
            )}
            <p className="inline-flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{t.maintenance.adminOnlyNote}</span>
            </p>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
