import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  HardDrive,
  Laptop,
  Monitor,
  ShieldCheck,
  Terminal,
  Video,
} from 'lucide-react';
import { isElectronRuntime } from '../core/platform';
import { useI18n } from '../i18n';

const RELEASES_BASE_URL = 'https://github.com/fikralab1337/fikralab/releases';
const LATEST_DOWNLOAD_BASE = `${RELEASES_BASE_URL}/latest/download`;

export const DESKTOP_RELEASE_ASSETS = {
  windowsInstaller: {
    filename: 'FikraLab-Setup-Windows-x64.exe',
    url: `${LATEST_DOWNLOAD_BASE}/FikraLab-Setup-Windows-x64.exe`,
  },
  windowsPortable: {
    filename: 'FikraLab-Portable-Windows-x64.exe',
    url: `${LATEST_DOWNLOAD_BASE}/FikraLab-Portable-Windows-x64.exe`,
  },
  linuxAppImage: {
    filename: 'FikraLab-Linux-x64.AppImage',
    url: `${LATEST_DOWNLOAD_BASE}/FikraLab-Linux-x64.AppImage`,
  },
  linuxDeb: {
    filename: 'FikraLab-Linux-x64.deb',
    url: `${LATEST_DOWNLOAD_BASE}/FikraLab-Linux-x64.deb`,
  },
  latestPageUrl: `${RELEASES_BASE_URL}/latest`,
} as const;

type GuidePlatform = 'windows' | 'linux' | 'macos';

function detectInitialPlatform(): GuidePlatform {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macos';
  if (ua.includes('linux') && !ua.includes('android')) return 'linux';
  return 'windows';
}

function WindowsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M3 4.6 10.8 3.5v7.6H3V4.6Zm8.9-1.2L21 2v9.1h-9.1V3.4ZM3 12.2h7.8v7.7L3 18.8v-6.6Zm8.9 0H21v9.2l-9.1-1.3v-7.9Z" />
    </svg>
  );
}

function LinuxIcon({ className }: { className?: string }) {
  return <Terminal aria-hidden="true" className={className} />;
}

function AppleIcon({ className }: { className?: string }) {
  return <Laptop aria-hidden="true" className={className} />;
}

export function DesktopDownloadScreen() {
  const { t } = useI18n();
  const [selectedGuide, setSelectedGuide] = useState<GuidePlatform>(() => detectInitialPlatform());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Strict web-only guard: never render desktop download page inside the Electron app.
  if (isElectronRuntime()) {
    return null;
  }

  const copyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const linuxAppImageCmd = `chmod +x ${DESKTOP_RELEASE_ASSETS.linuxAppImage.filename} && ./${DESKTOP_RELEASE_ASSETS.linuxAppImage.filename}`;
  const linuxDebCmd = `sudo apt install ./${DESKTOP_RELEASE_ASSETS.linuxDeb.filename}`;

  const dd = t.desktopDownload;

  const platformSteps: Record<
    GuidePlatform,
    Array<{ title: string; body: string; command?: { id: string; code: string } }>
  > = {
    windows: [
      { title: dd.steps.win1Title, body: dd.steps.win1Body },
      { title: dd.steps.win2Title, body: dd.steps.win2Body },
      { title: dd.steps.win3Title, body: dd.steps.win3Body },
      { title: dd.steps.win4Title, body: dd.steps.win4Body },
    ],
    linux: [
      { title: dd.steps.linux1Title, body: dd.steps.linux1Body },
      {
        title: dd.steps.linux2Title,
        body: dd.steps.linux2Body,
        command: { id: 'appimage', code: linuxAppImageCmd },
      },
      {
        title: dd.steps.linux3Title,
        body: dd.steps.linux3Body,
        command: { id: 'deb', code: linuxDebCmd },
      },
      { title: dd.steps.linux4Title, body: dd.steps.linux4Body },
    ],
    macos: [
      { title: dd.steps.mac1Title, body: dd.steps.mac1Body },
      { title: dd.steps.mac2Title, body: dd.steps.mac2Body },
    ],
  };

  return (
    <div className="space-y-6 text-start">
      {/* Header Banner */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#111622] p-5 sm:p-7"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              <Monitor className="w-4 h-4 shrink-0" />
              <span>{dd.kicker}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {dd.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {dd.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={DESKTOP_RELEASE_ASSETS.latestPageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-amber-400 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{dd.allReleasesLink}</span>
            </a>
          </div>
        </div>
      </motion.section>

      {/* 3 Platform Download Cards: Windows, Linux, macOS (Coming Soon) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Windows Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.03 }}
          className={`rounded-2xl border bg-white dark:bg-[#111622] p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors ${
            selectedGuide === 'windows'
              ? 'border-amber-500/80 dark:border-amber-500/60'
              : 'border-slate-200/90 dark:border-slate-800/90'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-sky-500/12 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400 flex items-center justify-center shrink-0">
                <WindowsIcon className="w-5 h-5" />
              </div>
              <div className="text-end">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{dd.statusAvailable}</span>
                </span>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                  Windows 10 / 11 · x64
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-950 dark:text-slate-50">
                {dd.windowsTitle}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {dd.windowsDesc}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <a
              href={DESKTOP_RELEASE_ASSETS.windowsInstaller.url}
              download={DESKTOP_RELEASE_ASSETS.windowsInstaller.filename}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSelectedGuide('windows')}
              className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-500 text-slate-950 font-semibold text-xs flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Download className="w-4 h-4 shrink-0" />
                <span className="truncate">{dd.windowsInstallerBtn}</span>
              </span>
              <span className="font-mono text-[11px] opacity-80 shrink-0">.exe</span>
            </a>

            <a
              href={DESKTOP_RELEASE_ASSETS.windowsPortable.url}
              download={DESKTOP_RELEASE_ASSETS.windowsPortable.filename}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSelectedGuide('windows')}
              className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/90 hover:border-amber-400 text-slate-800 dark:text-slate-200 font-semibold text-xs flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Download className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="truncate">{dd.windowsPortableBtn}</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                .exe
              </span>
            </a>

            <button
              type="button"
              onClick={() => setSelectedGuide('windows')}
              className="w-full pt-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline text-center"
            >
              {dd.viewInstallSteps}
            </button>
          </div>
        </motion.div>

        {/* Linux Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.07 }}
          className={`rounded-2xl border bg-white dark:bg-[#111622] p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors ${
            selectedGuide === 'linux'
              ? 'border-amber-500/80 dark:border-amber-500/60'
              : 'border-slate-200/90 dark:border-slate-800/90'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-500/12 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400 flex items-center justify-center shrink-0">
                <LinuxIcon className="w-5 h-5" />
              </div>
              <div className="text-end">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{dd.statusAvailable}</span>
                </span>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                  Ubuntu / Debian / Any · x64
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-950 dark:text-slate-50">
                {dd.linuxTitle}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {dd.linuxDesc}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <a
              href={DESKTOP_RELEASE_ASSETS.linuxAppImage.url}
              download={DESKTOP_RELEASE_ASSETS.linuxAppImage.filename}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSelectedGuide('linux')}
              className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-500 text-slate-950 font-semibold text-xs flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Download className="w-4 h-4 shrink-0" />
                <span className="truncate">{dd.linuxAppImageBtn}</span>
              </span>
              <span className="font-mono text-[11px] opacity-80 shrink-0">.AppImage</span>
            </a>

            <a
              href={DESKTOP_RELEASE_ASSETS.linuxDeb.url}
              download={DESKTOP_RELEASE_ASSETS.linuxDeb.filename}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSelectedGuide('linux')}
              className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/90 hover:border-amber-400 text-slate-800 dark:text-slate-200 font-semibold text-xs flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Download className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="truncate">{dd.linuxDebBtn}</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                .deb
              </span>
            </a>

            <button
              type="button"
              onClick={() => setSelectedGuide('linux')}
              className="w-full pt-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline text-center"
            >
              {dd.viewInstallSteps}
            </button>
          </div>
        </motion.div>

        {/* macOS Card (Coming Soon) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.11 }}
          className={`rounded-2xl border bg-white dark:bg-[#111622] p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors ${
            selectedGuide === 'macos'
              ? 'border-amber-500/80 dark:border-amber-500/60'
              : 'border-slate-200/90 dark:border-slate-800/90'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-500/12 text-slate-600 dark:bg-slate-700/40 dark:text-slate-300 flex items-center justify-center shrink-0">
                <AppleIcon className="w-5 h-5" />
              </div>
              <div className="text-end">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{dd.statusComingSoon}</span>
                </span>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                  Apple Silicon &amp; Intel · .dmg
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-950 dark:text-slate-50">
                {dd.macosTitle}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {dd.macosDesc}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 font-semibold text-xs flex items-center justify-between gap-2 cursor-not-allowed"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 shrink-0" />
                <span className="truncate">{dd.macosComingSoonBtn}</span>
              </span>
              <span className="font-mono text-[11px] opacity-75 shrink-0">.dmg</span>
            </button>

            <div className="px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              {dd.macosStandbyNote}
            </div>

            <button
              type="button"
              onClick={() => setSelectedGuide('macos')}
              className="w-full pt-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:underline text-center transition-colors"
            >
              {dd.viewInstallSteps}
            </button>
          </div>
        </motion.div>
      </section>

      {/* Step-by-Step Installation Guide */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#111622] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="space-y-0.5">
            <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-slate-50">
              {dd.howToInstallHeading}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {dd.howToInstallSub}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={dd.howToInstallHeading}
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start"
          >
            {(
              [
                { id: 'windows', label: dd.windowsTab },
                { id: 'linux', label: dd.linuxTab },
                { id: 'macos', label: dd.macosTab },
              ] as const
            ).map((tab) => {
              const active = selectedGuide === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedGuide(tab.id)}
                  className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktopGuidePlatformTab"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-amber-500 shadow-2xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <ol className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {platformSteps[selectedGuide].map((step, idx) => (
            <li key={step.title} className="py-4 first:pt-1 last:pb-1 flex items-start gap-4">
              <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800/90 text-amber-700 dark:text-amber-400 font-mono tabular-nums text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <div className="flex-1 min-w-0 space-y-2">
                <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-50">
                  {step.title}
                </h4>
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.body}
                </p>

                {step.command && (
                  <div
                    dir="ltr"
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/90 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto"
                  >
                    <code className="whitespace-nowrap">{step.command.code}</code>
                    <button
                      type="button"
                      onClick={() => void copyCommand(step.command!.id, step.command!.code)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-[11px] font-sans font-semibold text-slate-700 dark:text-slate-200 shrink-0 transition-colors"
                    >
                      {copiedId === step.command.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>{dd.copiedBtn}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>{dd.copyBtn}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Why Desktop Included Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#111622] p-5 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <HardDrive className="w-4 h-4" />
          </div>
          <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-50">
            {dd.features.offlineTitle}
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {dd.features.offlineDesc}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#111622] p-5 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
            <Video className="w-4 h-4" />
          </div>
          <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-50">
            {dd.features.mediaTitle}
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {dd.features.mediaDesc}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#111622] p-5 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <FileText className="w-4 h-4" />
          </div>
          <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-50">
            {dd.features.docsTitle}
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {dd.features.docsDesc}
          </p>
        </div>
      </section>

      {/* Integrity Note */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-900/60 px-4 py-3 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>{dd.checksumNote}</span>
      </div>
    </div>
  );
}
