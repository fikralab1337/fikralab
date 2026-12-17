import { app, BrowserWindow, shell } from 'electron';
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';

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
  currentBuildId: string;
  latestVersion?: string;
  latestBuildId?: string;
  isSameVersionUpdate?: boolean;
  publishedAt?: string;
  releaseNotes?: string;
  releaseUrl: string;
  downloadUrl?: string;
  downloadedFilePath?: string;
  downloadProgress?: number;
  distribution: DesktopDistribution;
  supportsNativeAutoUpdate: boolean;
  supportsInAppUpdate: boolean;
  autoDownload: boolean;
  checkedAt?: number;
  error?: string;
}

interface LocalBuildMeta {
  appVersion: string;
  buildId: string;
  commitSha: string;
  runNumber: string;
  builtAt: string;
  builtAtMs: number;
}

interface RemoteReleaseMeta {
  version: string;
  tagName: string;
  buildId?: string;
  commitSha?: string;
  runNumber?: string;
  publishedAt?: string;
  publishedAtMs: number;
  releaseNotes?: string;
  releaseUrl: string;
  assets: Array<{
    name: string;
    browserDownloadUrl: string;
    updatedAt?: string;
  }>;
}

const GITHUB_OWNER = 'fikralab1337';
const GITHUB_REPO = 'fikralab';
const RELEASES_LATEST_PAGE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const RELEASES_DOWNLOAD_BASE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download`;
const GITHUB_LATEST_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const RELEASE_MANIFEST_URL = `${RELEASES_DOWNLOAD_BASE}/release-manifest.json`;
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const SAME_VERSION_CLOCK_BUFFER_MS = 5 * 60 * 1000;

function detectDistribution(): DesktopDistribution {
  if (process.platform === 'win32') {
    return process.env.PORTABLE_EXECUTABLE_FILE ? 'win-portable' : 'win-nsis';
  }
  if (process.platform === 'linux') {
    return process.env.APPIMAGE ? 'linux-appimage' : 'linux-deb';
  }
  return 'macos';
}

function getFallbackAssetName(dist: DesktopDistribution): string {
  switch (dist) {
    case 'win-portable':
      return 'FikraLab-Portable-Windows-x64.exe';
    case 'win-nsis':
      return 'FikraLab-Setup-Windows-x64.exe';
    case 'linux-appimage':
      return 'FikraLab-Linux-x86_64.AppImage';
    case 'linux-deb':
      return 'FikraLab-Linux-amd64.deb';
    case 'macos':
    default:
      return '';
  }
}

function getFallbackAssetUrl(dist: DesktopDistribution): string {
  const assetName = getFallbackAssetName(dist);
  return assetName ? `${RELEASES_DOWNLOAD_BASE}/${assetName}` : RELEASES_LATEST_PAGE;
}

function normalizeSemver(raw: string): [number, number, number] {
  const clean = raw.trim().replace(/^v/i, '').split(/[+-]/)[0] || '0.0.0';
  const parts = clean.split('.').map((p) => {
    const num = Number.parseInt(p, 10);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function cleanVersionString(raw?: string): string {
  if (!raw) return '';
  const clean = raw.trim().replace(/^v/i, '').split('+')[0]?.trim() || '';
  return clean;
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

function readLocalBuildMeta(): LocalBuildMeta {
  const fallbackVersion = app.getVersion() || '1.0.0';
  let fallbackMtimeMs = 0;
  try {
    fallbackMtimeMs = fs.statSync(path.join(__dirname, 'main.js')).mtimeMs;
  } catch {
    fallbackMtimeMs = 0;
  }

  try {
    const raw = fs.readFileSync(path.join(__dirname, 'build-env.json'), 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalBuildMeta>;
    const appVersion =
      typeof parsed.appVersion === 'string' && parsed.appVersion.trim()
        ? parsed.appVersion.trim()
        : fallbackVersion;
    const commitSha = typeof parsed.commitSha === 'string' ? parsed.commitSha.trim() : '';
    const runNumber = typeof parsed.runNumber === 'string' ? parsed.runNumber.trim() : '';
    const builtAtMs =
      typeof parsed.builtAtMs === 'number' && Number.isFinite(parsed.builtAtMs)
        ? parsed.builtAtMs
        : fallbackMtimeMs;
    const builtAt =
      typeof parsed.builtAt === 'string' && parsed.builtAt.trim()
        ? parsed.builtAt.trim()
        : builtAtMs > 0
          ? new Date(builtAtMs).toISOString()
          : '';
    const buildId =
      typeof parsed.buildId === 'string' && parsed.buildId.trim()
        ? parsed.buildId.trim()
        : appVersion;
    return {
      appVersion,
      buildId,
      commitSha,
      runNumber,
      builtAt,
      builtAtMs,
    };
  } catch {
    return {
      appVersion: fallbackVersion,
      buildId: fallbackVersion,
      commitSha: '',
      runNumber: '',
      builtAt: fallbackMtimeMs > 0 ? new Date(fallbackMtimeMs).toISOString() : '',
      builtAtMs: fallbackMtimeMs,
    };
  }
}

function isAllowedGithubDownloadHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  return (
    host === 'github.com' ||
    host.endsWith('.github.com') ||
    host === 'objects.githubusercontent.com' ||
    host === 'release-assets.githubusercontent.com' ||
    host.endsWith('.githubusercontent.com')
  );
}

function fetchHttpsText(
  rawUrl: string,
  headers: Record<string, string>,
  redirectsLeft = 5
): Promise<{ ok: boolean; statusCode: number; text?: string; error?: string }> {
  return new Promise((resolve) => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      resolve({ ok: false, statusCode: 0, error: 'Invalid URL' });
      return;
    }

    if (parsed.protocol !== 'https:' || !isAllowedGithubDownloadHost(parsed.hostname)) {
      resolve({ ok: false, statusCode: 0, error: 'Disallowed update host' });
      return;
    }

    const req = https.get(
      parsed,
      {
        headers,
        timeout: 12_000,
      },
      (res) => {
        const statusCode = res.statusCode ?? 0;
        if (
          statusCode >= 300 &&
          statusCode < 400 &&
          typeof res.headers.location === 'string' &&
          redirectsLeft > 0
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsed).toString();
          void fetchHttpsText(nextUrl, headers, redirectsLeft - 1).then(resolve);
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.byteLength;
          if (totalBytes <= 2 * 1024 * 1024) {
            chunks.push(chunk);
          }
        });
        res.on('end', () => {
          if (statusCode < 200 || statusCode >= 300) {
            resolve({ ok: false, statusCode, error: `HTTP ${statusCode}` });
            return;
          }
          resolve({
            ok: true,
            statusCode,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });
    req.on('error', (err) => {
      resolve({ ok: false, statusCode: 0, error: err.message });
    });
  });
}

function downloadHttpsFile(
  rawUrl: string,
  destPath: string,
  onProgress: (percent: number) => void,
  redirectsLeft = 5
): Promise<{ ok: boolean; sha256?: string; error?: string }> {
  return new Promise((resolve) => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      resolve({ ok: false, error: 'Invalid download URL' });
      return;
    }

    if (parsed.protocol !== 'https:' || !isAllowedGithubDownloadHost(parsed.hostname)) {
      resolve({ ok: false, error: 'Untrusted download host' });
      return;
    }

    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': `FikraLab-Desktop/${app.getVersion()}`,
          Accept: 'application/octet-stream',
        },
        timeout: 45_000,
      },
      (res) => {
        const statusCode = res.statusCode ?? 0;
        if (
          statusCode >= 300 &&
          statusCode < 400 &&
          typeof res.headers.location === 'string' &&
          redirectsLeft > 0
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsed).toString();
          void downloadHttpsFile(nextUrl, destPath, onProgress, redirectsLeft - 1).then(resolve);
          return;
        }

        if (statusCode < 200 || statusCode >= 300) {
          res.resume();
          resolve({ ok: false, error: `Download returned HTTP ${statusCode}` });
          return;
        }

        const totalLength = Number.parseInt(String(res.headers['content-length'] || '0'), 10);
        let received = 0;
        const hash = crypto.createHash('sha256');
        const out = fs.createWriteStream(destPath);

        res.on('data', (chunk: Buffer) => {
          received += chunk.byteLength;
          hash.update(chunk);
          if (Number.isFinite(totalLength) && totalLength > 0) {
            onProgress(Math.min(99, Math.max(1, Math.round((received / totalLength) * 100))));
          }
        });

        out.on('finish', () => {
          out.close(() => {
            onProgress(100);
            resolve({ ok: true, sha256: hash.digest('hex').toLowerCase() });
          });
        });

        const fail = (err: Error) => {
          res.destroy();
          out.destroy();
          void fs.promises.unlink(destPath).catch(() => undefined);
          resolve({ ok: false, error: err.message });
        };

        res.on('error', fail);
        out.on('error', fail);
        res.pipe(out);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Download timed out'));
    });
    req.on('error', (err) => {
      resolve({ ok: false, error: err.message });
    });
  });
}

function formatReleaseNotes(notes: UpdateInfo['releaseNotes']): string | undefined {
  if (!notes) return undefined;
  if (typeof notes === 'string') {
    return notes.trim().slice(0, 3500) || undefined;
  }
  if (Array.isArray(notes)) {
    const joined = notes
      .map((entry) => (typeof entry?.note === 'string' ? entry.note.trim() : ''))
      .filter(Boolean)
      .join('\n\n');
    return joined.slice(0, 3500) || undefined;
  }
  return undefined;
}

async function fetchRemoteReleaseMeta(): Promise<{
  ok: boolean;
  statusCode?: number;
  meta?: RemoteReleaseMeta;
  error?: string;
}> {
  const userAgent = `FikraLab-Desktop/${app.getVersion()}`;
  const cacheBust = `t=${Date.now()}`;

  const [manifestRes, apiRes] = await Promise.all([
    fetchHttpsText(`${RELEASE_MANIFEST_URL}?${cacheBust}`, {
      'User-Agent': userAgent,
      Accept: 'application/json',
      'Cache-Control': 'no-cache',
    }),
    fetchHttpsText(GITHUB_LATEST_API, {
      'User-Agent': userAgent,
      Accept: 'application/vnd.github+json',
    }),
  ]);

  interface ReleaseManifestPayload {
    version?: string;
    tag?: string;
    buildId?: string;
    commitSha?: string;
    runNumber?: string;
    publishedAt?: string;
    publishedAtMs?: number;
    releaseNotes?: string;
  }

  interface GitHubReleaseApiPayload {
    tag_name?: string;
    body?: string;
    html_url?: string;
    published_at?: string;
    assets?: Array<{
      name?: unknown;
      browser_download_url?: unknown;
      updated_at?: unknown;
    }>;
  }

  let manifest: ReleaseManifestPayload | null = null;

  if (manifestRes.ok && manifestRes.text) {
    try {
      manifest = JSON.parse(manifestRes.text) as ReleaseManifestPayload;
    } catch {
      manifest = null;
    }
  }

  let apiParsed: GitHubReleaseApiPayload | null = null;

  if (apiRes.ok && apiRes.text) {
    try {
      apiParsed = JSON.parse(apiRes.text) as GitHubReleaseApiPayload;
    } catch {
      apiParsed = null;
    }
  }

  if (!manifest && !apiParsed) {
    if (apiRes.statusCode === 404 && manifestRes.statusCode === 404) {
      return { ok: false, statusCode: 404, error: 'No published release yet' };
    }
    return {
      ok: false,
      statusCode: apiRes.statusCode || manifestRes.statusCode,
      error: apiRes.error || manifestRes.error || 'Unable to reach GitHub Releases.',
    };
  }

  const assets = Array.isArray(apiParsed?.assets)
    ? apiParsed.assets
        .filter(
          (a): a is { name: string; browser_download_url: string; updated_at?: string } =>
            typeof a?.name === 'string' && typeof a?.browser_download_url === 'string'
        )
        .map((a) => ({
          name: a.name,
          browserDownloadUrl: a.browser_download_url,
          updatedAt: typeof a.updated_at === 'string' ? a.updated_at : undefined,
        }))
    : [];

  const tagName =
    (typeof manifest?.tag === 'string' && manifest.tag.trim()) ||
    (typeof apiParsed?.tag_name === 'string' && apiParsed.tag_name.trim()) ||
    '';

  const version =
    cleanVersionString(manifest?.version) ||
    cleanVersionString(tagName) ||
    localBuildMeta.appVersion;

  const assetLatestMs = assets.reduce((maxMs, asset) => {
    const parsed = asset.updatedAt ? Date.parse(asset.updatedAt) : 0;
    return Number.isFinite(parsed) && parsed > maxMs ? parsed : maxMs;
  }, 0);

  const apiPublishedMs = apiParsed?.published_at ? Date.parse(apiParsed.published_at) : 0;
  const manifestPublishedMs =
    typeof manifest?.publishedAtMs === 'number' && Number.isFinite(manifest.publishedAtMs)
      ? manifest.publishedAtMs
      : manifest?.publishedAt
        ? Date.parse(manifest.publishedAt)
        : 0;

  const publishedAtMs = Math.max(
    Number.isFinite(manifestPublishedMs) ? manifestPublishedMs : 0,
    assetLatestMs,
    Number.isFinite(apiPublishedMs) ? apiPublishedMs : 0
  );

  const publishedAt =
    (typeof manifest?.publishedAt === 'string' && manifest.publishedAt.trim()) ||
    (publishedAtMs > 0 ? new Date(publishedAtMs).toISOString() : undefined);

  const apiNotes =
    typeof apiParsed?.body === 'string' && apiParsed.body.trim()
      ? apiParsed.body.trim().slice(0, 3500)
      : undefined;
  const manifestNotes =
    typeof manifest?.releaseNotes === 'string' && manifest.releaseNotes.trim()
      ? manifest.releaseNotes.trim().slice(0, 3500)
      : undefined;

  return {
    ok: true,
    meta: {
      version,
      tagName: tagName || `v${version}`,
      buildId: typeof manifest?.buildId === 'string' ? manifest.buildId.trim() : undefined,
      commitSha: typeof manifest?.commitSha === 'string' ? manifest.commitSha.trim() : undefined,
      runNumber: typeof manifest?.runNumber === 'string' ? manifest.runNumber.trim() : undefined,
      publishedAt,
      publishedAtMs,
      releaseNotes: apiNotes || manifestNotes,
      releaseUrl:
        typeof apiParsed?.html_url === 'string' && apiParsed.html_url.trim()
          ? apiParsed.html_url.trim()
          : RELEASES_LATEST_PAGE,
      assets,
    },
  };
}

function getReceiptPath(): string {
  return path.join(app.getPath('userData'), 'updater-receipt.json');
}

function readInstallReceipt(): { buildId?: string; sha256?: string } | null {
  try {
    const raw = fs.readFileSync(getReceiptPath(), 'utf8');
    return JSON.parse(raw) as { buildId?: string; sha256?: string };
  } catch {
    return null;
  }
}

function writeInstallReceipt(receipt: { buildId?: string; sha256?: string }): void {
  try {
    fs.writeFileSync(getReceiptPath(), JSON.stringify(receipt, null, 2), 'utf8');
  } catch {
    // ignore receipt write failure
  }
}

function isSameVersionBuildNewer(
  remote: {
    version: string;
    buildId?: string;
    commitSha?: string;
    runNumber?: string;
    publishedAtMs: number;
  },
  local: LocalBuildMeta
): boolean {
  if (!remote.version || compareSemver(remote.version, local.appVersion) !== 0) {
    return false;
  }

  // Exact same build fingerprint -> already up to date
  if (remote.buildId && local.buildId && remote.buildId === local.buildId) {
    return false;
  }

  // Prevent re-prompting portable/deb users who already installed this exact remote buildId
  if (!supportsNativeAutoUpdate && remote.buildId) {
    const receipt = readInstallReceipt();
    if (receipt?.buildId === remote.buildId) {
      return false;
    }
  }

  const remoteRun = remote.runNumber ? Number.parseInt(remote.runNumber, 10) : Number.NaN;
  const localRun = local.runNumber ? Number.parseInt(local.runNumber, 10) : Number.NaN;
  if (Number.isFinite(remoteRun) && Number.isFinite(localRun)) {
    return remoteRun > localRun;
  }

  if (remote.commitSha && local.commitSha) {
    if (remote.commitSha !== local.commitSha) {
      if (remote.publishedAtMs > 0 && local.builtAtMs > 0) {
        return remote.publishedAtMs >= local.builtAtMs - 120_000;
      }
      return true;
    }
  }

  if (remote.publishedAtMs > 0 && local.builtAtMs > 0) {
    return remote.publishedAtMs > local.builtAtMs + SAME_VERSION_CLOCK_BUFFER_MS;
  }

  return false;
}

const localBuildMeta = readLocalBuildMeta();
const distribution = detectDistribution();
const supportsNativeAutoUpdate =
  app.isPackaged &&
  (distribution === 'win-nsis' || distribution === 'linux-appimage' || distribution === 'macos');
const supportsInAppUpdate =
  app.isPackaged &&
  (distribution === 'win-nsis' ||
    distribution === 'win-portable' ||
    distribution === 'linux-appimage' ||
    distribution === 'linux-deb' ||
    distribution === 'macos');

let state: DesktopUpdaterState = {
  status: 'idle',
  currentVersion: localBuildMeta.appVersion,
  currentBuildId: localBuildMeta.buildId,
  releaseUrl: RELEASES_LATEST_PAGE,
  downloadUrl: getFallbackAssetUrl(distribution),
  distribution,
  supportsNativeAutoUpdate,
  supportsInAppUpdate,
  autoDownload: true,
};

let initialized = false;
let periodicTimer: NodeJS.Timeout | null = null;
let lastCheckSilent = true;
let windowProvider: (() => BrowserWindow | null) | null = null;
let cachedRemoteMeta: RemoteReleaseMeta | null = null;
let expectedAssetSha256: string | undefined;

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

async function fetchExpectedSha256ForAsset(
  meta: RemoteReleaseMeta | null,
  assetName: string
): Promise<string | undefined> {
  if (!assetName) return undefined;
  const sumsAsset = meta?.assets.find((a) => a.name === 'SHA256SUMS.txt');
  const url = sumsAsset?.browserDownloadUrl || `${RELEASES_DOWNLOAD_BASE}/SHA256SUMS.txt`;
  const res = await fetchHttpsText(url, {
    'User-Agent': `FikraLab-Desktop/${app.getVersion()}`,
    Accept: 'text/plain',
  });
  if (!res.ok || !res.text) return undefined;

  for (const line of res.text.split(/\r?\n/)) {
    const match = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (match && path.basename(match[2].trim()) === assetName) {
      return match[1].toLowerCase();
    }
  }
  return undefined;
}

export async function checkForUpdates(silent = false): Promise<DesktopUpdaterState> {
  if (state.status === 'checking' || state.status === 'downloading') {
    return state;
  }

  lastCheckSilent = silent;
  setState({ status: 'checking', error: undefined });

  const remoteRes = await fetchRemoteReleaseMeta();
  if (remoteRes.ok && remoteRes.meta) {
    cachedRemoteMeta = remoteRes.meta;
  }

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

  // Fallback for Windows Portable, Linux .deb, and unpackaged dev mode
  if (!remoteRes.ok || !remoteRes.meta) {
    if (remoteRes.statusCode === 404) {
      return setState({ status: 'up-to-date', checkedAt: Date.now(), error: undefined });
    }
    if (silent) {
      return setState({ status: 'idle', checkedAt: Date.now(), error: undefined });
    }
    return setState({
      status: 'error',
      checkedAt: Date.now(),
      error: remoteRes.error || 'Unable to reach GitHub Releases.',
    });
  }

  const remote = remoteRes.meta;
  const semverDiff = compareSemver(remote.version, localBuildMeta.appVersion);
  const isNewSemver = semverDiff > 0;
  const isSameVersionNewer =
    semverDiff === 0 &&
    isSameVersionBuildNewer(
      {
        version: remote.version,
        buildId: remote.buildId,
        commitSha: remote.commitSha,
        runNumber: remote.runNumber,
        publishedAtMs: remote.publishedAtMs,
      },
      localBuildMeta
    );

  const fallbackName = getFallbackAssetName(distribution);
  const matchedAsset = fallbackName
    ? remote.assets.find((a) => a.name === fallbackName)
    : undefined;
  const downloadUrl = matchedAsset?.browserDownloadUrl || getFallbackAssetUrl(distribution);

  if (isNewSemver || isSameVersionNewer) {
    if (
      state.status === 'downloaded' &&
      state.latestBuildId === (remote.buildId || remote.version) &&
      state.downloadedFilePath &&
      fs.existsSync(state.downloadedFilePath)
    ) {
      return setState({
        status: 'downloaded',
        latestVersion: remote.version,
        latestBuildId: remote.buildId || remote.version,
        isSameVersionUpdate: isSameVersionNewer,
        publishedAt: remote.publishedAt,
        releaseNotes: remote.releaseNotes,
        releaseUrl: remote.releaseUrl,
        downloadUrl,
        checkedAt: Date.now(),
        error: undefined,
      });
    }

    setState({
      status: 'available',
      latestVersion: remote.version,
      latestBuildId: remote.buildId || remote.version,
      isSameVersionUpdate: isSameVersionNewer,
      publishedAt: remote.publishedAt,
      releaseNotes: remote.releaseNotes,
      releaseUrl: remote.releaseUrl,
      downloadUrl,
      downloadedFilePath: undefined,
      checkedAt: Date.now(),
      error: undefined,
    });

    if (supportsInAppUpdate && state.autoDownload) {
      void downloadAvailableUpdate();
    }
    return state;
  }

  return setState({
    status: 'up-to-date',
    latestVersion: remote.version || localBuildMeta.appVersion,
    latestBuildId: remote.buildId || localBuildMeta.buildId,
    isSameVersionUpdate: false,
    publishedAt: remote.publishedAt,
    releaseNotes: remote.releaseNotes || state.releaseNotes,
    releaseUrl: remote.releaseUrl,
    downloadUrl,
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

  if (supportsInAppUpdate && (distribution === 'win-portable' || distribution === 'linux-deb')) {
    if (
      state.status === 'downloaded' &&
      state.downloadedFilePath &&
      fs.existsSync(state.downloadedFilePath)
    ) {
      return state;
    }

    const assetName = getFallbackAssetName(distribution);
    const targetUrl = state.downloadUrl || getFallbackAssetUrl(distribution);
    const downloadsDir = app.getPath('downloads');
    const destPath = path.join(downloadsDir, assetName);
    const tempPath = path.join(downloadsDir, `.${assetName}.${Date.now()}.part`);

    setState({ status: 'downloading', downloadProgress: 0, error: undefined });

    expectedAssetSha256 = await fetchExpectedSha256ForAsset(cachedRemoteMeta, assetName);
    const result = await downloadHttpsFile(targetUrl, tempPath, (pct) => {
      setState({ status: 'downloading', downloadProgress: pct });
    });

    if (!result.ok) {
      return setState({
        status: 'error',
        error: result.error || 'Failed to download desktop update package.',
      });
    }

    if (expectedAssetSha256 && result.sha256 && result.sha256 !== expectedAssetSha256) {
      await fs.promises.unlink(tempPath).catch(() => undefined);
      return setState({
        status: 'error',
        error: 'Downloaded installer checksum verification failed. Please try again.',
      });
    }

    try {
      await fs.promises.mkdir(downloadsDir, { recursive: true });
      await fs.promises.rename(tempPath, destPath);
    } catch (err) {
      await fs.promises.unlink(tempPath).catch(() => undefined);
      return setState({
        status: 'error',
        error: err instanceof Error ? err.message : 'Unable to save downloaded installer.',
      });
    }

    return setState({
      status: 'downloaded',
      downloadedFilePath: destPath,
      downloadProgress: 100,
      checkedAt: Date.now(),
      error: undefined,
    });
  }

  const target = state.downloadUrl || state.releaseUrl || RELEASES_LATEST_PAGE;
  try {
    const parsed = new URL(target);
    if (parsed.protocol === 'https:' && isAllowedGithubDownloadHost(parsed.hostname)) {
      await shell.openExternal(parsed.toString());
    }
  } catch {
    await shell.openExternal(RELEASES_LATEST_PAGE);
  }
  return state;
}

export async function installUpdateAndRestart(): Promise<{ ok: boolean; error?: string }> {
  if (supportsNativeAutoUpdate) {
    if (state.status !== 'downloaded') {
      return { ok: false, error: 'No downloaded native update is ready to install.' };
    }
    setImmediate(() => {
      autoUpdater.quitAndInstall(false, true);
    });
    return { ok: true };
  }

  if (
    supportsInAppUpdate &&
    state.status === 'downloaded' &&
    state.downloadedFilePath &&
    fs.existsSync(state.downloadedFilePath)
  ) {
    if (state.latestBuildId) {
      writeInstallReceipt({ buildId: state.latestBuildId });
    }
    const openErr = await shell.openPath(state.downloadedFilePath);
    if (openErr) {
      return { ok: false, error: openErr };
    }
    if (distribution === 'win-portable') {
      setTimeout(() => {
        app.quit();
      }, 800);
    }
    return { ok: true };
  }

  return { ok: false, error: 'No downloaded update is ready to install.' };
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
    const updaterInternal = autoUpdater as unknown as {
      isUpdateAvailable: (info: UpdateInfo) => Promise<boolean>;
      isUpdateSupported?: (info: UpdateInfo) => Promise<boolean> | boolean;
    };
    const defaultIsUpdateAvailable = updaterInternal.isUpdateAvailable.bind(autoUpdater);

    updaterInternal.isUpdateAvailable = async (updateInfo: UpdateInfo): Promise<boolean> => {
      const semverAvailable = await defaultIsUpdateAvailable(updateInfo);
      if (semverAvailable) {
        autoUpdater.disableDifferentialDownload = false;
        return true;
      }

      if (compareSemver(updateInfo.version, localBuildMeta.appVersion) === 0) {
        const ymlReleaseMs = updateInfo.releaseDate ? Date.parse(updateInfo.releaseDate) : 0;
        const sameVersionNewer = isSameVersionBuildNewer(
          {
            version: updateInfo.version,
            buildId: cachedRemoteMeta?.buildId,
            commitSha: cachedRemoteMeta?.commitSha,
            runNumber: cachedRemoteMeta?.runNumber,
            publishedAtMs: Math.max(
              cachedRemoteMeta?.publishedAtMs ?? 0,
              Number.isFinite(ymlReleaseMs) ? ymlReleaseMs : 0
            ),
          },
          localBuildMeta
        );

        if (sameVersionNewer) {
          const supported = updaterInternal.isUpdateSupported
            ? await Promise.resolve(updaterInternal.isUpdateSupported(updateInfo))
            : true;
          if (supported) {
            autoUpdater.disableDifferentialDownload = true;
            return true;
          }
        }
      }

      return false;
    };

    autoUpdater.on('checking-for-update', () => {
      setState({ status: 'checking', error: undefined });
    });

    autoUpdater.on('update-available', (info: UpdateInfo) => {
      const isSameVersion = compareSemver(info.version, localBuildMeta.appVersion) === 0;
      const mergedNotes = cachedRemoteMeta?.releaseNotes || formatReleaseNotes(info.releaseNotes);
      setState({
        status: state.autoDownload ? 'downloading' : 'available',
        latestVersion: info.version,
        latestBuildId: cachedRemoteMeta?.buildId || info.version,
        isSameVersionUpdate: isSameVersion,
        publishedAt: cachedRemoteMeta?.publishedAt || info.releaseDate,
        releaseNotes: mergedNotes,
        releaseUrl: cachedRemoteMeta?.releaseUrl || state.releaseUrl,
        downloadProgress: state.autoDownload ? 0 : undefined,
        checkedAt: Date.now(),
        error: undefined,
      });
    });

    autoUpdater.on('update-not-available', (info: UpdateInfo) => {
      setState({
        status: 'up-to-date',
        latestVersion: info.version || state.currentVersion,
        latestBuildId: cachedRemoteMeta?.buildId || localBuildMeta.buildId,
        isSameVersionUpdate: false,
        publishedAt: cachedRemoteMeta?.publishedAt || info.releaseDate,
        releaseNotes: cachedRemoteMeta?.releaseNotes || formatReleaseNotes(info.releaseNotes) || state.releaseNotes,
        releaseUrl: cachedRemoteMeta?.releaseUrl || state.releaseUrl,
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
      const isSameVersion = compareSemver(info.version, localBuildMeta.appVersion) === 0;
      const mergedNotes = cachedRemoteMeta?.releaseNotes || formatReleaseNotes(info.releaseNotes) || state.releaseNotes;
      setState({
        status: 'downloaded',
        latestVersion: info.version,
        latestBuildId: cachedRemoteMeta?.buildId || info.version,
        isSameVersionUpdate: isSameVersion,
        publishedAt: cachedRemoteMeta?.publishedAt || info.releaseDate,
        releaseNotes: mergedNotes,
        releaseUrl: cachedRemoteMeta?.releaseUrl || state.releaseUrl,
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
