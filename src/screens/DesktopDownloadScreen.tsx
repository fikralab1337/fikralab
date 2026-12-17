import { useEffect, useState } from 'react';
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
const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/fikralab1337/fikralab/releases/latest';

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
    filename: 'FikraLab-Linux-x86_64.AppImage',
    url: `${LATEST_DOWNLOAD_BASE}/FikraLab-Linux-x86_64.AppImage`,
  },
  linuxDeb: {
    filename: 'FikraLab-Linux-amd64.deb',
    url: `${LATEST_DOWNLOAD_BASE}/FikraLab-Linux-amd64.deb`,
  },
  latestPageUrl: `${RELEASES_BASE_URL}/latest`,
  sha256Url: `${LATEST_DOWNLOAD_BASE}/SHA256SUMS.txt`,
} as const;

type AssetKey = 'windowsInstaller' | 'windowsPortable' | 'linuxAppImage' | 'linuxDeb';

interface ResolvedAssetInfo {
  filename: string;
  url: string;
  sizeBytes?: number;
}

interface LiveReleaseState {
  tagName?: string;
  assets: Record<AssetKey, ResolvedAssetInfo>;
}

const DEFAULT_LIVE_RELEASE: LiveReleaseState = {
  assets: {
    windowsInstaller: { ...DESKTOP_RELEASE_ASSETS.windowsInstaller },
    windowsPortable: { ...DESKTOP_RELEASE_ASSETS.windowsPortable },
    linuxAppImage: { ...DESKTOP_RELEASE_ASSETS.linuxAppImage },
    linuxDeb: { ...DESKTOP_RELEASE_ASSETS.linuxDeb },
  },
};

function isAllowedReleaseUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol === 'https:' &&
      (host === 'github.com' ||
        host.endsWith('.github.com') ||
        host.endsWith('.githubusercontent.com'))
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function formatAssetMb(bytes?: number): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

type GuidePlatform = 'windows' | 'linux' | 'macos';
type LinuxDistroId = 'ubuntu24' | 'ubuntu22' | 'fedora' | 'arch' | 'opensuse';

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
  const [selectedLinuxDistro, setSelectedLinuxDistro] = useState<LinuxDistroId>('ubuntu24');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [liveRelease, setLiveRelease] = useState<LiveReleaseState>(DEFAULT_LIVE_RELEASE);

  useEffect(() => {
    const controller = new AbortController();
    fetch(GITHUB_LATEST_RELEASE_API, {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {
        tag_name?: unknown;
        assets?: Array<{
          name?: unknown;
          browser_download_url?: unknown;
          size?: unknown;
        }>;
      } | null) => {
        if (!data || !Array.isArray(data.assets)) return;

        const nextAssets: Record<AssetKey, ResolvedAssetInfo> = {
          windowsInstaller: { ...DESKTOP_RELEASE_ASSETS.windowsInstaller },
          windowsPortable: { ...DESKTOP_RELEASE_ASSETS.windowsPortable },
          linuxAppImage: { ...DESKTOP_RELEASE_ASSETS.linuxAppImage },
          linuxDeb: { ...DESKTOP_RELEASE_ASSETS.linuxDeb },
        };

        for (const asset of data.assets) {
          const name = typeof asset?.name === 'string' ? asset.name : '';
          const safeUrl =
            typeof asset?.browser_download_url === 'string'
              ? isAllowedReleaseUrl(asset.browser_download_url)
              : null;
          const sizeBytes =
            typeof asset?.size === 'number' && Number.isFinite(asset.size) ? asset.size : undefined;
          if (!name || !safeUrl) continue;

          if (/setup.*\.exe$/i.test(name) || name === DESKTOP_RELEASE_ASSETS.windowsInstaller.filename) {
            nextAssets.windowsInstaller = { filename: name, url: safeUrl, sizeBytes };
          } else if (/portable.*\.exe$/i.test(name) || name === DESKTOP_RELEASE_ASSETS.windowsPortable.filename) {
            nextAssets.windowsPortable = { filename: name, url: safeUrl, sizeBytes };
          } else if (/\.AppImage$/i.test(name)) {
            nextAssets.linuxAppImage = { filename: name, url: safeUrl, sizeBytes };
          } else if (/\.deb$/i.test(name)) {
            nextAssets.linuxDeb = { filename: name, url: safeUrl, sizeBytes };
          }
        }

        setLiveRelease({
          tagName: typeof data.tag_name === 'string' ? data.tag_name : undefined,
          assets: nextAssets,
        });
      })
      .catch(() => {
        // Fallback to static latest/download URLs silently
      });

    return () => controller.abort();
  }, []);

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

  const dd = t.desktopDownload;

  const linuxPrepCommands: Record<LinuxDistroId, string> = {
    ubuntu24: 'sudo apt update && sudo apt install -y libfuse2t64',
    ubuntu22: 'sudo apt update && sudo apt install -y libfuse2',
    fedora: 'sudo dnf install -y fuse fuse-libs',
    arch: 'sudo pacman -Syu --needed fuse2',
    opensuse: 'sudo zypper install -y fuse libfuse2',
  };

  const linuxDistroOptions: Array<{ id: LinuxDistroId; label: string }> = [
    { id: 'ubuntu24', label: dd.steps.distroUbuntu24 },
    { id: 'ubuntu22', label: dd.steps.distroUbuntu22 },
    { id: 'fedora', label: dd.steps.distroFedora },
    { id: 'arch', label: dd.steps.distroArch },
    { id: 'opensuse', label: dd.steps.distroOpenSuse },
  ];

  const linuxAppImageCmd = `cd ~/Downloads && chmod +x ${liveRelease.assets.linuxAppImage.filename} && ./${liveRelease.assets.linuxAppImage.filename}`;
  const linuxAppImageSandboxCmd = `cd ~/Downloads && ./${liveRelease.assets.linuxAppImage.filename} --no-sandbox`;
  const linuxDebCmd = `cd ~/Downloads && sudo apt update && sudo apt install -y ./${liveRelease.assets.linuxDeb.filename}`;
  const linuxFixDepsCmd = 'sudo apt --fix-broken install -y';
  const linuxVerifyShaCmd = `cd ~/Downloads && sha256sum ${liveRelease.assets.linuxAppImage.filename} ${liveRelease.assets.linuxDeb.filename}`;
  const linuxRefreshIconsCmd =
    'sudo gtk-update-icon-cache -f /usr/share/icons/hicolor && sudo update-desktop-database';
  const linuxLaunchCmd = 'fikralab';

  const platformSteps: Record<
    GuidePlatform,
    Array<{
      title: string;
      body: string;
      distroSelector?: boolean;
      hint?: string;
      commands?: Array<{ id: string; label?: string; code: string }>;
    }>
  > = {
    windows: [
      { title: dd.steps.win1Title, body: dd.steps.win1Body },
      { title: dd.steps.win2Title, body: dd.steps.win2Body },
      { title: dd.steps.win3Title, body: dd.steps.win3Body },
      { title: dd.steps.win4Title, body: dd.steps.win4Body },
    ],
    linux: [
      {
        title: dd.steps.linux1Title,
        body: dd.steps.linux1Body,
        distroSelector: true,
        hint: dd.steps.linuxPrepSudoHint,
        commands: [
          {
            id: `prep-${selectedLinuxDistro}`,
            label: dd.steps.cmdPrepLabel,
            code: linuxPrepCommands[selectedLinuxDistro],
          },
        ],
      },
      {
        title: dd.steps.linux2Title,
        body: dd.steps.linux2Body,
        commands: [
          {
            id: 'deb-install',
            label: dd.steps.cmdInstallDebLabel,
            code: linuxDebCmd,
          },
          {
            id: 'deb-fix',
            label: dd.steps.cmdFixDepsLabel,
            code: linuxFixDepsCmd,
          },
        ],
      },
      {
        title: dd.steps.linux3Title,
        body: dd.steps.linux3Body,
        commands: [
          {
            id: 'appimage-run',
            label: dd.steps.cmdRunAppImageLabel,
            code: linuxAppImageCmd,
          },
          {
            id: 'appimage-sandbox',
            label: dd.steps.cmdSandboxAppImageLabel,
            code: linuxAppImageSandboxCmd,
          },
        ],
      },
      {
        title: dd.steps.linux4Title,
        body: dd.steps.linux4Body,
        commands: [
          {
            id: 'verify-sha',
            label: dd.steps.cmdVerifyShaLabel,
            code: linuxVerifyShaCmd,
          },
          {
            id: 'refresh-icons',
            label: dd.steps.cmdRefreshIconsLabel,
            code: linuxRefreshIconsCmd,
          },
        ],
      },
      {
        title: dd.steps.linux5Title,
        body: dd.steps.linux5Body,
        commands: [
          {
            id: 'launch-terminal',
            label: dd.steps.cmdLaunchTerminalLabel,
            code: linuxLaunchCmd,
          },
        ],
      },
    ],
    macos: [
      { title: dd.steps.mac1Title, body: dd.steps.mac1Body },
      { title: dd.steps.mac2Title, body: dd.steps.mac2Body },
    ],
  };

  const winSetupSize = formatAssetMb(liveRelease.assets.windowsInstaller.sizeBytes);
  const winPortableSize = formatAssetMb(liveRelease.assets.windowsPortable.sizeBytes);
  const linuxAppImageSize = formatAssetMb(liveRelease.assets.linuxAppImage.sizeBytes);
  const linuxDebSize = formatAssetMb(liveRelease.assets.linuxDeb.sizeBytes);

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
              {liveRelease.tagName && (
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 normal-case">
                  {liveRelease.tagName}
                </span>
              )}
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
              href={liveRelease.assets.windowsInstaller.url}
              download={liveRelease.assets.windowsInstaller.filename}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSelectedGuide('windows')}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-500 text-slate-950 font-semibold text-xs flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Download className="w-4 h-4 shrink-0" />
                <span className="truncate">{dd.windowsInstallerBtn}</span>
              </span>
              <span className="font-mono text-[11px] opacity-85 shrink-0">
                {winSetupSize ? `${winSetupSize} · ` : ''}.exe
              </span>
            </a>

            <a
              href={liveRelease.assets.windowsPortable.url}
              download={liveRelease.assets.windowsPortable.filename}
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
                {winPortableSize ? `${winPortableSize} · ` : ''}.exe
              </span>
            </a>

            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate text-center">
              {liveRelease.assets.windowsInstaller.filename}
            </p>

            <button
              type="button"
              onClick={() => setSelectedGuide('windows')}
              className="w-full pt-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline text-center"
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
              href={liveRelease.assets.linuxAppImage.url}
              download={liveRelease.assets.linuxAppImage.filename}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSelectedGuide('linux')}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-500 text-slate-950 font-semibold text-xs flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Download className="w-4 h-4 shrink-0" />
                <span className="truncate">{dd.linuxAppImageBtn}</span>
              </span>
              <span className="font-mono text-[11px] opacity-85 shrink-0">
                {linuxAppImageSize ? `${linuxAppImageSize} · ` : ''}.AppImage
              </span>
            </a>

            <a
              href={liveRelease.assets.linuxDeb.url}
              download={liveRelease.assets.linuxDeb.filename}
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
                {linuxDebSize ? `${linuxDebSize} · ` : ''}.deb
              </span>
            </a>

            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate text-center">
              {liveRelease.assets.linuxAppImage.filename} · {liveRelease.assets.linuxDeb.filename}
            </p>

            <button
              type="button"
              onClick={() => setSelectedGuide('linux')}
              className="w-full pt-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline text-center"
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
              <div className="flex-1 min-w-0 space-y-2.5">
                <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-50">
                  {step.title}
                </h4>
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.body}
                </p>

                {step.distroSelector && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {linuxDistroOptions.map((distro) => {
                      const isDistroActive = selectedLinuxDistro === distro.id;
                      return (
                        <button
                          key={distro.id}
                          type="button"
                          onClick={() => setSelectedLinuxDistro(distro.id)}
                          aria-pressed={isDistroActive}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                            isDistroActive
                              ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:border-amber-400/70'
                          }`}
                        >
                          {distro.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {step.commands && step.commands.length > 0 && (
                  <div className="space-y-2">
                    {step.commands.map((cmd) => (
                      <div key={cmd.id} className="space-y-1">
                        {cmd.label && (
                          <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {cmd.label}
                          </span>
                        )}
                        <div
                          dir="ltr"
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/90 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto"
                        >
                          <code className="whitespace-nowrap">{cmd.code}</code>
                          <button
                            type="button"
                            onClick={() => void copyCommand(cmd.id, cmd.code)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-[11px] font-sans font-semibold text-slate-700 dark:text-slate-200 shrink-0 transition-colors"
                          >
                            {copiedId === cmd.id ? (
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
                      </div>
                    ))}
                  </div>
                )}

                {step.hint && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 leading-relaxed">
                    {step.hint}
                  </p>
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
