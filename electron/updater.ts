import { app, BrowserWindow, shell } from 'electron';
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater';
import https from 'node:https';

export type DesktopDistribution =
  | 'win-nsis'
  | 'win-portable'
  | 'linux-appimage'
  | 'linux-deb'
  | 'macos';

export type DesktopUpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error';

export interface DesktopUpdaterState {
  status: DesktopUpdaterStatus;
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  releaseUrl: string;
  downloadUrl?: string;
  downloadProgress?: number;
  distribution: DesktopDistribution;
  supportsNativeAutoUpdate: boolean;
  autoDownload: boolean;
  checkedAt?: number;
  error?: string;
}

const GITHUB_OWNER = 'fikralab1337';
const GITHUB_REPO = 'fikralab';
const RELEASES_LATEST_PAGE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const RELEASES_DOWNLOAD_BASE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download`;
const GITHUB_LATEST_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

function detectDistribution(): DesktopDistribution {
  if (process.platform === 'win32') {
    return process.env.PORTABLE_EXECUTABLE_FILE ? 'win-portable' : 'win-nsis';
  }
  if (process.platform === 'linux') {
    return process.env.APPIMAGE ? 'linux-appimage' : 'linux-deb';
  }
  return 'macos';
}

function getFallbackAssetUrl(dist: DesktopDistribution): string {
  switch (dist) {
    case 'win-portable':
      return `${RELEASES_DOWNLOAD_BASE}/FikraLab-Portable-Windows-x64.exe`;
    case 'win-nsis':
      return `${RELEASES_DOWNLOAD_BASE}/FikraLab-Setup-Windows-x64.exe`;
    case 'linux-appimage':
      return `${RELEASES_DOWNLOAD_BASE}/FikraLab-Linux-x64.AppImage`;
    case 'linux-deb':
      return `${RELEASES_DOWNLOAD_BASE}/FikraLab-Linux-x64.deb`;
    case 'macos':
    default:
      return RELEASES_LATEST_PAGE;
  }
}

function normalizeSemver(raw: string): [number, number, number] {
  const clean = raw.trim().replace(/^v/i, '').split('-')[0] || '0.0.0';
  const parts = clean.split('.').map((p) => {
    const num = Number.parseInt(p, 10);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function compareSemver(a: string, b: string): number {
  const pa = normalizeSemver(a);
  const pb = normalizeSemver(b);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

function formatReleaseNotes(notes: UpdateInfo['releaseNotes']): string | undefined {
  if (!notes) return undefined;
  if (typeof notes === 'string') {
    return notes.trim().slice(0, 1200) || undefined;
  }
  if (Array.isArray(notes)) {
    const joined = notes
      .map((entry) => (typeof entry?.note === 'string' ? entry.note.trim() : ''))
      .filter(Boolean)
      .join('\n\n');
    return joined.slice(0, 1200) || undefined;
  }
  return undefined;
}

function fetchLatestGithubRelease(): Promise<{
  ok: boolean;
  statusCode?: number;
  tagName?: string;
  body?: string;
  htmlUrl?: string;
  error?: string;
}> {
  return new Promise((resolve) => {
    const req = https.get(
      GITHUB_LATEST_API,
      {
        headers: {
          'User-Agent': `FikraLab-Desktop/${app.getVersion()}`,
          Accept: 'application/vnd.github+json',
        },
        timeout: 12_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const statusCode = res.statusCode ?? 0;
          if (statusCode === 404) {
            resolve({ ok: false, statusCode: 404, error: 'No published release yet' });
            return;
          }
          if (statusCode < 200 || statusCode >= 300) {
            resolve({
              ok: false,
              statusCode,
              error: `Release check returned HTTP ${statusCode}`,
            });
            return;
          }
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
              tag_name?: unknown;
              body?: unknown;
              html_url?: unknown;
            };
            resolve({
              ok: true,
              statusCode,
              tagName: typeof parsed.tag_name === 'string' ? parsed.tag_name : undefined,
              body: typeof parsed.body === 'string' ? parsed.body.trim().slice(0, 1200) : undefined,
              htmlUrl: typeof parsed.html_url === 'string' ? parsed.html_url : RELEASES_LATEST_PAGE,
            });
          } catch (err) {
            resolve({
              ok: false,
              error: err instanceof Error ? err.message : 'Invalid release response',
            });
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Update check timed out'));
    });
    req.on('error', (err) => {
      resolve({ ok: false, error: err.message });
    });
  });
}

const distribution = detectDistribution();
const supportsNativeAutoUpdate =
  app.isPackaged &&
  (distribution === 'win-nsis' || distribution === 'linux-appimage' || distribution === 'macos');

let state: DesktopUpdaterState = {
  status: 'idle',
  currentVersion: app.getVersion() || '1.0.0',
  releaseUrl: RELEASES_LATEST_PAGE,
  downloadUrl: getFallbackAssetUrl(distribution),
  distribution,
  supportsNativeAutoUpdate,
  autoDownload: true,
};

let initialized = false;
let periodicTimer: NodeJS.Timeout | null = null;
let lastCheckSilent = true;
let windowProvider: (() => BrowserWindow | null) | null = null;

function broadcastState(): void {
  const win = windowProvider?.();
  if (!win || win.isDestroyed()) return;
  win.webContents.send('fikralab:updater-state-changed', state);
}

function setState(patch: Partial<DesktopUpdaterState>): DesktopUpdaterState {
  state = { ...state, ...patch };
  broadcastState();
  return state;
}

export function getUpdaterState(): DesktopUpdaterState {
  return state;
}

export function setUpdaterAutoDownload(enabled: boolean): DesktopUpdaterState {
  const clean = Boolean(enabled);
  autoUpdater.autoDownload = clean;
  return setState({ autoDownload: clean });
}

export async function checkForUpdates(silent = false): Promise<DesktopUpdaterState> {
  if (state.status === 'checking' || state.status === 'downloading') {
    return state;
  }

  lastCheckSilent = silent;
  setState({ status: 'checking', error: undefined });

  if (supportsNativeAutoUpdate) {
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to check for updates';
      if (silent && (/404|ENOTFOUND|ECONNREFUSED|ERR_INTERNET_DISCONNECTED|net::/i.test(msg))) {
        return setState({ status: 'up-to-date', checkedAt: Date.now(), error: undefined });
      }
      return setState({ status: 'error', checkedAt: Date.now(), error: msg });
    }
    return state;
  }

  // GitHub Releases fallback for Windows Portable, Linux .deb, and unpacked dev mode
  const res = await fetchLatestGithubRelease();
  if (!res.ok) {
    if (res.statusCode === 404) {
      return setState({ status: 'up-to-date', checkedAt: Date.now(), error: undefined });
    }
    if (silent) {
      return setState({ status: 'idle', checkedAt: Date.now(), error: undefined });
    }
    return setState({
      status: 'error',
      checkedAt: Date.now(),
      error: res.error || 'Unable to reach GitHub Releases.',
    });
  }

  const latestRaw = (res.tagName || '').replace(/^v/i, '').trim();
  const currentRaw = state.currentVersion;
  if (latestRaw && compareSemver(latestRaw, currentRaw) > 0) {
    return setState({
      status: 'available',
      latestVersion: latestRaw,
      releaseNotes: res.body,
      releaseUrl: res.htmlUrl || RELEASES_LATEST_PAGE,
      downloadUrl: getFallbackAssetUrl(distribution),
      checkedAt: Date.now(),
      error: undefined,
    });
  }

  return setState({
    status: 'up-to-date',
    latestVersion: latestRaw || currentRaw,
    releaseUrl: res.htmlUrl || RELEASES_LATEST_PAGE,
    checkedAt: Date.now(),
    error: undefined,
  });
}

export async function downloadAvailableUpdate(): Promise<DesktopUpdaterState> {
  if (supportsNativeAutoUpdate) {
    if (state.status === 'downloaded') return state;
    try {
      setState({ status: 'downloading', downloadProgress: 0, error: undefined });
      await autoUpdater.downloadUpdate();
    } catch (err) {
      return setState({
        status: 'error',
        error: err instanceof Error ? err.message : 'Failed to download update.',
      });
    }
    return state;
  }

  const target = state.downloadUrl || state.releaseUrl || RELEASES_LATEST_PAGE;
  try {
    const parsed = new URL(target);
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('github.com')) {
      await shell.openExternal(parsed.toString());
    }
  } catch {
    await shell.openExternal(RELEASES_LATEST_PAGE);
  }
  return state;
}

export function installUpdateAndRestart(): { ok: boolean; error?: string } {
  if (!supportsNativeAutoUpdate || state.status !== 'downloaded') {
    return { ok: false, error: 'No downloaded native update is ready to install.' };
  }
  setImmediate(() => {
    autoUpdater.quitAndInstall(false, true);
  });
  return { ok: true };
}

export function initDesktopUpdater(getWindow: () => BrowserWindow | null): void {
  windowProvider = getWindow;
  if (initialized) return;
  initialized = true;

  autoUpdater.autoDownload = state.autoDownload;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;

  if (supportsNativeAutoUpdate) {
    autoUpdater.on('checking-for-update', () => {
      setState({ status: 'checking', error: undefined });
    });

    autoUpdater.on('update-available', (info: UpdateInfo) => {
      setState({
        status: state.autoDownload ? 'downloading' : 'available',
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes),
        downloadProgress: state.autoDownload ? 0 : undefined,
        checkedAt: Date.now(),
        error: undefined,
      });
    });

    autoUpdater.on('update-not-available', (info: UpdateInfo) => {
      setState({
        status: 'up-to-date',
        latestVersion: info.version || state.currentVersion,
        checkedAt: Date.now(),
        error: undefined,
      });
    });

    autoUpdater.on('download-progress', (progress: ProgressInfo) => {
      setState({
        status: 'downloading',
        downloadProgress: Math.min(100, Math.max(0, Math.round(progress.percent || 0))),
      });
    });

    autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
      setState({
        status: 'downloaded',
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes),
        downloadProgress: 100,
        checkedAt: Date.now(),
        error: undefined,
      });
    });

    autoUpdater.on('error', (err: Error) => {
      const msg = err?.message || 'Auto-update error';
      if (lastCheckSilent && (/404|ENOTFOUND|ECONNREFUSED|ERR_INTERNET_DISCONNECTED|net::/i.test(msg))) {
        setState({ status: 'up-to-date', checkedAt: Date.now(), error: undefined });
        return;
      }
      setState({
        status: 'error',
        checkedAt: Date.now(),
        error: msg,
      });
    });
  }

  // Initial background check 6s after window startup, then every 4h
  setTimeout(() => {
    void checkForUpdates(true);
  }, 6000);

  periodicTimer = setInterval(() => {
    void checkForUpdates(true);
  }, CHECK_INTERVAL_MS);
  periodicTimer.unref?.();
}

export function disposeDesktopUpdater(): void {
  if (periodicTimer) {
    clearInterval(periodicTimer);
    periodicTimer = null;
  }
}
