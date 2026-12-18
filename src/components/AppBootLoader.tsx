import { useEffect, useId, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Code2,
  FileText,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { useTheme } from '../core/theme';
import {
  BOOT_MIN_DURATION_MS,
  playBootSound,
  unlockBootAudio,
  useSmoothReloadProgress,
} from '../core/bootReload';
import { useI18n } from '../i18n';

interface AppleSignatureMarkProps {
  signatureText?: string;
}

export function AppleSignatureMark({ signatureText = 'Internet For EveryOne' }: AppleSignatureMarkProps) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const uid = useId().replace(/:/g, '');
  const clipId = `sig-clip-${uid}`;
  const blueGradId = `sig-blue-${uid}`;
  const inkGradId = `sig-ink-${uid}`;

  return (
    <div dir="ltr" className="relative w-full max-w-[660px] mx-auto px-2">
      <svg
        viewBox="0 0 760 156"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={signatureText}
      >
        <defs>
          <clipPath id={clipId}>
            <motion.rect
              x="-40"
              y="0"
              width="840"
              height="156"
              style={{ transformOrigin: '0px 78px' }}
              initial={{ scaleX: shouldReduceMotion ? 1 : 0 }}
              animate={{ scaleX: 1 }}
              transition={{
                duration: shouldReduceMotion ? 0.01 : 1.55,
                delay: shouldReduceMotion ? 0 : 0.16,
                ease: [0.19, 1, 0.22, 1],
              }}
            />
          </clipPath>

          <linearGradient id={blueGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="50%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>

          <linearGradient id={inkGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="currentColor" />
            <stop offset="56%" stopColor="currentColor" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
        </defs>

        <g clipPath={`url(#${clipId})`} className="text-slate-900 dark:text-slate-50">
          {/* Main Ink Fill */}
          <text
            x="380"
            y="94"
            textAnchor="middle"
            fill={`url(#${inkGradId})`}
            style={{
              fontFamily: "'Great Vibes', 'Brush Script MT', cursive",
              fontSize: '68px',
              letterSpacing: '0.015em',
            }}
          >
            {signatureText}
          </text>

          {/* Luminous Stroke Outline */}
          <motion.text
            x="380"
            y="94"
            textAnchor="middle"
            fill="none"
            stroke={`url(#${blueGradId})`}
            strokeWidth="1.5"
            style={{
              fontFamily: "'Great Vibes', 'Brush Script MT', cursive",
              fontSize: '68px',
              letterSpacing: '0.015em',
            }}
            initial={{ opacity: shouldReduceMotion ? 0.2 : 0.8 }}
            animate={{ opacity: 0.2 }}
            transition={{
              duration: shouldReduceMotion ? 0.01 : 1.75,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            {signatureText}
          </motion.text>
        </g>

        {/* Curved Calligraphic Underline */}
        <motion.path
          d="M 142 124 C 248 106, 472 138, 618 112"
          fill="none"
          stroke={`url(#${blueGradId})`}
          strokeWidth="2.8"
          strokeLinecap="round"
          initial={{ pathLength: shouldReduceMotion ? 1 : 0 }}
          animate={{ pathLength: 1 }}
          transition={{
            duration: shouldReduceMotion ? 0.01 : 0.85,
            delay: shouldReduceMotion ? 0 : 0.9,
            ease: [0.19, 1, 0.22, 1],
          }}
        />
      </svg>
    </div>
  );
}

interface AppBootLoaderProps {
  open: boolean;
  onComplete?: () => void;
  signatureText?: string;
}

const ORBIT_BADGES = [
  {
    id: 'quotes',
    Icon: FileText,
    positionClass: '-translate-x-28 sm:-translate-x-40 -translate-y-8 sm:-translate-y-10',
  },
  {
    id: 'qr',
    Icon: QrCode,
    positionClass: 'translate-x-28 sm:translate-x-40 -translate-y-8 sm:-translate-y-10',
  },
  {
    id: 'security',
    Icon: ShieldCheck,
    positionClass: '-translate-x-28 sm:-translate-x-40 translate-y-12 sm:translate-y-14',
  },
  {
    id: 'developer',
    Icon: Code2,
    positionClass: 'translate-x-28 sm:translate-x-40 translate-y-12 sm:translate-y-14',
  },
] as const;

export function AppBootLoader({
  open,
  onComplete,
  signatureText = 'Internet For EveryOne',
}: AppBootLoaderProps) {
  const { t } = useI18n();
  const { theme } = useTheme();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [activeStage, setActiveStage] = useState<0 | 1 | 2>(0);
  const [logoFailed, setLogoFailed] = useState(false);

  const activeProgress = useSmoothReloadProgress(open, shouldReduceMotion);

  useEffect(() => {
    if (!open) {
      setActiveStage(0);
      return;
    }

    unlockBootAudio();
    setActiveStage(0);
    playBootSound('start');

    const stage1Timer = window.setTimeout(() => {
      setActiveStage(1);
      playBootSound('stage');
    }, 780);

    const stage2Timer = window.setTimeout(() => {
      setActiveStage(2);
      playBootSound('complete');
    }, 1680);

    const doneTimer = window.setTimeout(() => {
      onComplete?.();
    }, BOOT_MIN_DURATION_MS);

    return () => {
      window.clearTimeout(stage1Timer);
      window.clearTimeout(stage2Timer);
      window.clearTimeout(doneTimer);
    };
  }, [open, onComplete]);

  const logoSrc = theme === 'dark' ? '/images/dark-logo.png' : '/images/light-logo.png';

  const stageMeta = [
    {
      key: 'connecting',
      label: t.app.bootStageConnecting,
      icon: <Wifi className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />,
    },
    {
      key: 'syncing',
      label: t.app.bootStageSyncing,
      icon: (
        <RefreshCw
          className={`w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 ${
            shouldReduceMotion ? '' : 'animate-spin'
          }`}
        />
      ),
    },
    {
      key: 'ready',
      label: t.app.bootStageReady,
      icon: (
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
      ),
    },
  ][activeStage];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="app-boot-loader"
          role="status"
          aria-live="polite"
          aria-label={stageMeta.label}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, filter: 'blur(6px)' }}
          transition={{ duration: shouldReduceMotion ? 0.15 : 0.45, ease: [0.19, 1, 0.22, 1] }}
          className="fixed inset-0 z-[120] min-h-[100dvh] w-full overflow-hidden bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col justify-between select-none"
        >
          {/* Soft Radial Spotlight Layer Behind Everything */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_72%_58%_at_50%_46%,rgba(37,99,235,0.11),transparent_70%)] dark:bg-[radial-gradient(ellipse_72%_58%_at_50%_46%,rgba(59,130,246,0.22),transparent_70%)]"
          />

          {/* Quiet Top Spacer */}
          <div aria-hidden="true" className="relative z-10 h-8 sm:h-10 shrink-0" />

          {/* Centerpiece: Dual Orbital Rings + 4 Icon Badges + Logo Card + Calligraphic Signature */}
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-4 gap-5 sm:gap-7">
            <div
              dir="ltr"
              className="relative flex items-center justify-center w-64 h-44 sm:w-80 sm:h-52 my-1"
            >
              {/* Inner Orbital Ring */}
              <motion.div
                aria-hidden="true"
                animate={shouldReduceMotion ? undefined : { rotate: 360 }}
                transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
                className="absolute w-32 h-32 sm:w-40 sm:h-40 rounded-full border border-dashed border-blue-500/25 dark:border-blue-400/25"
              />

              {/* Outer Orbital Ring */}
              <motion.div
                aria-hidden="true"
                animate={shouldReduceMotion ? undefined : { rotate: -360 }}
                transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
                className="absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border border-slate-300/60 dark:border-slate-700/50"
              />

              {/* 4 Symmetric Floating Icon Badges */}
              {ORBIT_BADGES.map(({ id, Icon, positionClass }, idx) => {
                const isLit = idx <= activeStage + 1;
                return (
                  <div
                    key={id}
                    aria-hidden="true"
                    className={`absolute ${positionClass}`}
                  >
                    <motion.div
                      animate={
                        shouldReduceMotion
                          ? { opacity: isLit ? 1 : 0.45, scale: isLit ? 1 : 0.92 }
                          : {
                              y: [0, idx % 2 === 0 ? -4 : 4, 0],
                              opacity: isLit ? 1 : 0.45,
                              scale: isLit ? 1 : 0.92,
                            }
                      }
                      transition={{
                        y: {
                          duration: 3.6 + idx * 0.4,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        },
                        opacity: { duration: 0.35, ease: [0.19, 1, 0.22, 1] },
                        scale: { duration: 0.35, ease: [0.19, 1, 0.22, 1] },
                      }}
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 shadow-sm flex items-center justify-center transition-colors duration-300 ${
                        isLit ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </motion.div>
                  </div>
                );
              })}

              {/* Center Brand Card with Diagonal Sheen */}
              <div className="relative px-5 py-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 shadow-lg overflow-hidden flex items-center justify-center">
                {!logoFailed ? (
                  <span className="relative z-10 inline-flex items-center justify-center h-9 sm:h-11 overflow-hidden">
                    <img
                      src={logoSrc}
                      alt={t.app.name}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-[205%] w-auto max-w-none object-contain"
                    />
                  </span>
                ) : (
                  <span className="relative z-10 inline-flex items-center gap-2 h-9 sm:h-11 px-1 font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    <span className="w-7 h-7 rounded-lg bg-blue-600 text-white text-xs font-mono flex items-center justify-center">
                      FL
                    </span>
                    <span>{t.app.name}</span>
                  </span>
                )}

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 dark:via-blue-300/25 to-transparent animate-boot-sheen z-20"
                />
              </div>
            </div>

            {/* Apple-Style Calligraphic SVG Signature Reveal */}
            <div className="w-full pt-1">
              <AppleSignatureMark signatureText={signatureText} />
            </div>
          </div>

          {/* Smooth 60fps Quintic Progress Bar & 3-Stage Crossfade */}
          <div className="relative z-10 pt-3 pb-10 sm:pb-12 px-4 flex flex-col items-center gap-3">
            <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 min-h-[22px]">
              <AnimatePresence mode="wait">
                <motion.span
                  key={stageMeta.key}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="inline-flex items-center gap-1.5"
                >
                  {stageMeta.icon}
                  <span>{stageMeta.label}</span>
                </motion.span>
              </AnimatePresence>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                ·
              </span>
              <span className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                {activeProgress}%
              </span>
            </div>

            <div
              dir="ltr"
              className="w-64 sm:w-72 h-1.5 rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden"
            >
              <div
                className="h-full w-full origin-left will-change-transform bg-gradient-to-r from-blue-600 via-sky-500 to-blue-600 dark:from-blue-500 dark:via-sky-400 dark:to-blue-500"
                style={{ transform: `scaleX(${activeProgress / 100})` }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
