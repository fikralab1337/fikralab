import { buildZipBlob, type ArchiveEntry } from './archiveAndBinaryEncoders';

export const DEFAULT_PUBLIC_WEB_URL = 'https://fikralab-1337-cross-platform.web.app';

export interface ExtensionStoreUrls {
  chrome?: string;
  edge?: string;
  firefox?: string;
}

function sanitizeStoreHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function getExtensionStoreUrls(): ExtensionStoreUrls {
  const env = (import.meta as unknown as { env?: Record<string, unknown> }).env || {};
  return {
    chrome: sanitizeStoreHttpsUrl(env.VITE_CHROME_EXTENSION_URL),
    edge: sanitizeStoreHttpsUrl(env.VITE_EDGE_EXTENSION_URL),
    firefox: sanitizeStoreHttpsUrl(env.VITE_FIREFOX_EXTENSION_URL),
  };
}

export function getDefaultExtensionAppUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_PUBLIC_WEB_URL;
  const { protocol, hostname, origin } = window.location;
  if ((protocol === 'https:' || protocol === 'http:') && hostname !== '127.0.0.1') {
    return origin;
  }
  return DEFAULT_PUBLIC_WEB_URL;
}

export function normalizeExtensionAppUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

async function loadFikraLabAppIconImage(): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return null;
  const candidateSrcs = ['/images/appicon.png', './images/appicon.png'];
  for (const src of candidateSrcs) {
    const loaded = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve(img);
        } else {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
    if (loaded) return loaded;
  }
  return null;
}

function drawRoundedClip(ctx: CanvasRenderingContext2D, size: number, radius: number) {
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
}

async function renderExtensionIconPng(
  size: number,
  appIconImg: HTMLImageElement | null
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array();

  const radius = Math.max(2, Math.round(size * 0.22));

  if (appIconImg) {
    ctx.save();
    drawRoundedClip(ctx, size, radius);
    ctx.clip();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);

    const pad = size <= 16 ? 1 : Math.round(size * 0.08);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(appIconImg, pad, pad, size - pad * 2, size - pad * 2);
    ctx.restore();

    ctx.save();
    drawRoundedClip(ctx, size - 1, Math.max(2, radius - 1));
    ctx.translate(0.5, 0.5);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  } else {
    drawRoundedClip(ctx, size, radius);
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#090C12');
    grad.addColorStop(1, '#1E293B');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = '#F59E0B';
    ctx.font = `800 ${Math.round(size * 0.62)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('F', size * 0.5, size * 0.54);
  }

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png')
  );
  return new Uint8Array(await blob.arrayBuffer());
}

export async function buildBrowserExtensionFiles(rawAppUrl: string): Promise<ArchiveEntry[]> {
  const appBaseUrl = normalizeExtensionAppUrl(rawAppUrl);
  if (!appBaseUrl) {
    throw new Error('Please enter a valid http:// or https:// FikraLab app URL.');
  }

  const encoder = new TextEncoder();
  const appIconImg = await loadFikraLabAppIconImage();
  const [icon16, icon48, icon128] = await Promise.all([
    renderExtensionIconPng(16, appIconImg),
    renderExtensionIconPng(48, appIconImg),
    renderExtensionIconPng(128, appIconImg),
  ]);

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'FikraLab Media Downloader',
      version: '2.2.0',
      description:
        'Instant popup video/audio detector & direct downloader for YouTube, TikTok, Instagram, X, Facebook, Vimeo, Reddit & any site in Opera, Chrome, Edge, Brave, or Firefox.',
      permissions: ['activeTab', 'scripting', 'downloads', 'contextMenus'],
      host_permissions: ['http://*/*', 'https://*/*'],
      action: {
        default_title: 'FikraLab Media Downloader',
        default_popup: 'popup.html',
        default_icon: {
          '16': 'icons/icon16.png',
          '48': 'icons/icon48.png',
          '128': 'icons/icon128.png',
        },
      },
      background: {
        service_worker: 'background.js',
        scripts: ['background.js'],
      },
      icons: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
      browser_specific_settings: {
        gecko: {
          id: 'media-downloader@fikralab.app',
          strict_min_version: '109.0',
        },
      },
    },
    null,
    2
  );

  const popupHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>FikraLab Media Downloader</title>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body>
    <main class="shell">
      <header class="brand">
        <div class="brand-left">
          <img class="brand-icon" src="icons/icon48.png" alt="FikraLab" width="36" height="36" />
          <div>
            <h1>FikraLab</h1>
            <p>Media Downloader</p>
          </div>
        </div>
        <span id="platformLabel" class="platform-label">Ready</span>
      </header>

      <section class="url-section">
        <label class="field-label" for="mediaUrl">Active Media Link</label>
        <div class="url-row">
          <input
            id="mediaUrl"
            type="url"
            placeholder="https://..."
            autocomplete="off"
            spellcheck="false"
          />
          <button id="scanBtn" type="button" class="scan-btn" title="Scan link">
            Scan
          </button>
        </div>

        <div id="detectedPickerWrap" class="detected-wrap hidden">
          <label class="field-label" for="detectedSelect" id="detectedCountLabel">
            Found on this page
          </label>
          <select id="detectedSelect" class="select-field"></select>
        </div>
      </section>

      <section id="loadingCard" class="loading-card hidden" aria-live="polite">
        <div class="spinner" aria-hidden="true"></div>
        <div class="loading-copy">
          <strong id="loadingTitle">Extracting streams...</strong>
          <span>Detecting HD video, audio, and watermark-free links</span>
        </div>
      </section>

      <section id="resultCard" class="result-card hidden">
        <div class="media-preview-row">
          <div id="thumbBox" class="thumb-box landscape">
            <img
              id="thumbImg"
              class="thumb-img hidden"
              alt="Media thumbnail"
              referrerpolicy="no-referrer"
            />
            <div id="thumbFallback" class="thumb-fallback">Media</div>
            <span id="durationTag" class="duration-tag hidden"></span>
          </div>
          <div class="media-meta">
            <h2 id="mediaTitle" class="media-title"></h2>
            <p id="mediaSub" class="media-sub"></p>
            <p id="mediaWatermark" class="media-clean hidden"></p>
          </div>
        </div>

        <div class="control-block">
          <div class="field-label">Format</div>
          <div class="formats" id="formatRow"></div>
        </div>

        <div id="qualityWrap" class="control-block hidden">
          <label class="field-label" for="qualitySelect">Quality / Stream</label>
          <select id="qualitySelect" class="select-field"></select>
        </div>
      </section>

      <p id="statusMsg" class="status" aria-live="polite"></p>

      <div class="actions">
        <button id="downloadBtn" type="button" class="primary" disabled>
          Download Directly
        </button>
        <button id="openBtn" type="button" class="secondary">
          Open in FikraLab
        </button>
      </div>
    </main>
    <script src="popup.js"></script>
  </body>
</html>
`;

  const popupCss = `* { box-sizing: border-box; }
:root {
  --bg: #FAF9F6;
  --surface: #FFFFFF;
  --border: #E2E8F0;
  --text: #090C12;
  --muted: #475569;
  --blue: #2563EB;
  --blue-hover: #1D4ED8;
  --emerald: #047857;
  --danger: #B91C1C;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #090C12;
    --surface: #0F172A;
    --border: #1E293B;
    --text: #F8FAFC;
    --muted: #94A3B8;
    --blue: #2563EB;
    --blue-hover: #3B82F6;
    --emerald: #34D399;
    --danger: #F87171;
  }
}
body {
  margin: 0;
  width: 390px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
}
.hidden {
  display: none !important;
}
.shell {
  padding: 15px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.brand {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.brand-left {
  display: flex;
  align-items: center;
  gap: 10px;
}
.brand-icon {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  object-fit: cover;
  border: 1px solid var(--border);
  background: #FFFFFF;
  flex-shrink: 0;
}
.brand h1 {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.brand p {
  margin: 0;
  font-size: 11px;
  color: var(--muted);
}
.platform-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--blue);
  text-align: right;
  white-space: nowrap;
}
.url-section {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.field-label {
  display: block;
  font-size: 10px;
  font-weight: 700;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.url-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
#mediaUrl {
  flex: 1;
  min-width: 0;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
#mediaUrl:focus,
.select-field:focus {
  outline: 2px solid var(--blue);
  border-color: var(--blue);
}
.scan-btn {
  padding: 8px 12px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.scan-btn:hover {
  border-color: var(--blue);
  color: var(--blue);
}
.detected-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.select-field {
  width: 100%;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
}
.loading-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
}
.spinner {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2.5px solid var(--border);
  border-top-color: var(--blue);
  animation: spin 0.75s linear infinite;
  flex-shrink: 0;
}
@keyframes spin {
  to { transform: rotate(360deg); }
}
.loading-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.loading-copy strong {
  font-size: 12px;
  font-weight: 700;
}
.loading-copy span {
  font-size: 11px;
  color: var(--muted);
}
.result-card {
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
}
.media-preview-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.thumb-box {
  position: relative;
  border-radius: 9px;
  overflow: hidden;
  border: 1px solid var(--border);
  background: #0F172A;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.thumb-box.landscape {
  width: 112px;
  height: 64px;
}
.thumb-box.portrait {
  width: 60px;
  height: 92px;
}
.thumb-box.square {
  width: 76px;
  height: 76px;
}
.thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.thumb-fallback {
  font-size: 10px;
  font-weight: 700;
  color: #94A3B8;
  text-transform: uppercase;
}
.duration-tag {
  position: absolute;
  right: 4px;
  bottom: 4px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(9, 12, 18, 0.85);
  color: #FFFFFF;
  font-size: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.media-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.media-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.media-sub {
  margin: 0;
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.media-clean {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  color: var(--emerald);
}
.control-block {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.formats {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.fmt {
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 11px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  text-transform: uppercase;
  cursor: pointer;
}
.fmt.active {
  background: var(--blue);
  border-color: var(--blue);
  color: #FFFFFF;
}
.status {
  margin: 0;
  min-height: 15px;
  font-size: 11px;
  font-weight: 600;
  color: var(--danger);
}
.status.ok {
  color: var(--emerald);
}
.status.info {
  color: var(--muted);
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.primary {
  width: 100%;
  padding: 10px 14px;
  border: 0;
  border-radius: 10px;
  background: var(--blue);
  color: #FFFFFF;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.primary:hover:not(:disabled) {
  background: var(--blue-hover);
}
.primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.secondary {
  width: 100%;
  padding: 8px 12px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}
.secondary:hover {
  border-color: var(--blue);
  color: var(--text);
}
`;

  const serializedAppBase = JSON.stringify(appBaseUrl);

  const popupJs = `const APP_BASE_URL = ${serializedAppBase};
const DESKTOP_BRIDGE_PORTS = [47832, 47833, 47834, 47835];
const extApi = globalThis.browser || globalThis.chrome;

const VIDEO_FORMATS = new Set(['mp4', 'webm', 'mkv', 'mov']);
const AUDIO_FORMATS = new Set(['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac']);
const IMAGE_FORMATS = new Set(['jpg', 'png', 'webp']);

let currentInspect = null;
let selectedFormat = 'mp4';
let selectedOptionId = '';
let inspectSequence = 0;
let activeBackendBase = null;
let activeTabRef = null;
let isDownloading = false;
let cachedPageDirectStreams = [];

function isSafeHttpUrl(value) {
  try {
    const parsed = new URL(String(value || '').trim());
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function detectPlatformLabel(rawUrl) {
  if (!isSafeHttpUrl(rawUrl)) return 'Any Website';
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase().replace(/^www\\./, '');
    const path = u.pathname.toLowerCase();
    if (host === 'youtu.be' || host.endsWith('youtube.com')) {
      return path.startsWith('/shorts/') ? 'YouTube Shorts' : 'YouTube';
    }
    if (host.endsWith('tiktok.com')) return 'TikTok';
    if (host.endsWith('instagram.com')) return path.includes('/reel') ? 'Instagram Reels' : 'Instagram';
    if (host === 'x.com' || host.endsWith('twitter.com')) return 'X (Twitter)';
    if (host.endsWith('facebook.com') || host === 'fb.watch') return 'Facebook';
    if (host.endsWith('vimeo.com')) return 'Vimeo';
    if (host.endsWith('reddit.com') || host === 'redd.it') return 'Reddit';
    if (host.endsWith('twitch.tv')) return 'Twitch';
    if (host.endsWith('soundcloud.com')) return 'SoundCloud';
    if (host.endsWith('pinterest.com') || host === 'pin.it') return 'Pinterest';
    if (host.endsWith('dailymotion.com') || host === 'dai.ly') return 'Dailymotion';
    if (/\\.(mp4|webm|mkv|mov|m3u8)(\\?|$)/i.test(path)) return 'Direct Video';
    if (/\\.(mp3|m4a|wav|ogg|flac|aac)(\\?|$)/i.test(path)) return 'Direct Audio';
    return host;
  } catch {
    return 'Web Media';
  }
}

function extractYoutubeId(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const h = u.hostname.toLowerCase().replace(/^www\\./, '');
    if (h === 'youtu.be') {
      const id = u.pathname.replace(/^\\/+/, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (!h.endsWith('youtube.com')) return null;
    const v = u.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const m = u.pathname.match(/^\\/(?:shorts|embed|live|v)\\/([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function formatDuration(seconds) {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  return m + ':' + String(s).padStart(2, '0');
}

function getFormatCategory(fmt) {
  const clean = String(fmt || '').toLowerCase();
  if (AUDIO_FORMATS.has(clean)) return 'audio';
  if (IMAGE_FORMATS.has(clean)) return 'image';
  return 'video';
}

function getMatchingOptions(options, fmt) {
  if (!Array.isArray(options)) return [];
  const cat = getFormatCategory(fmt);
  if (cat === 'image') return options.filter((o) => o.kind === 'image');
  if (cat === 'audio') {
    const audioOnly = options.filter((o) => o.kind === 'audio');
    const muxed = options.filter((o) => o.kind === 'video' && o.hasAudio);
    return audioOnly.concat(muxed);
  }
  return options.filter((o) => {
    if (o.kind !== 'video') return false;
    if (o.directModeOnly && o.nativeFormat && o.nativeFormat !== fmt) return false;
    return true;
  });
}

function sanitizeDownloadFilename(title, fmt) {
  const cleanTitle = String(title || 'fikralab-media')
    .replace(/[<>:"/\\\\|?*\\x00-\\x1F]+/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const safeBase = cleanTitle || 'fikralab-media';
  const safeExt = String(fmt || 'mp4').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
  return safeBase + '.' + safeExt;
}

function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...(init || {}), signal: controller.signal }).finally(() => clearTimeout(timer));
}

// Fast DOM media & link extractor (scores active viewport-centered video on TikTok / Shorts / Reels)
function scanActivePageFast() {
  const candidates = [];
  const directStreams = [];
  const seenUrls = new Set();
  const pageUrl = window.location.href;
  const host = window.location.hostname.toLowerCase().replace(/^www\\./, '');
  const path = window.location.pathname.toLowerCase();

  function pushCandidate(rawUrl, label, priority) {
    if (!rawUrl || typeof rawUrl !== 'string') return;
    const t = rawUrl.trim();
    if (!t || t.startsWith('blob:') || t.startsWith('data:') || t.startsWith('javascript:')) return;
    try {
      const resolved = new URL(t, pageUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return;
      resolved.hash = '';
      const clean = resolved.toString();
      if (seenUrls.has(clean)) return;
      seenUrls.add(clean);
      candidates.push({
        url: clean,
        label: String(label || clean).replace(/\\s+/g, ' ').trim().slice(0, 90),
        priority: priority || 50,
      });
    } catch {
      // ignore
    }
  }

  function pushStream(rawUrl, kind, label) {
    if (!rawUrl || typeof rawUrl !== 'string') return;
    const t = rawUrl.trim();
    if (!t || t.startsWith('blob:') || t.startsWith('data:')) return;
    try {
      const u = new URL(t, pageUrl);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
      directStreams.push({ url: u.toString(), kind, label });
    } catch {
      // ignore
    }
  }

  function findCardScope(videoEl) {
    const sel =
      '[data-e2e="recommend-list-item-container"], [data-e2e="feed-video"], [data-e2e="user-post-item"], ytd-reel-video-renderer, ytd-rich-item-renderer, ytd-video-renderer, article, [data-testid="tweet"]';
    if (videoEl.closest) {
      const direct = videoEl.closest(sel);
      if (direct) return direct;
    }
    let anc = videoEl.parentElement;
    for (let k = 0; k < 8 && anc && anc !== document.body; k++) {
      if (
        (anc.id && /^xgwrapper-/.test(anc.id)) ||
        anc.querySelector('a[href*="/video/"], a[href*="/watch?v="], a[href*="/shorts/"], a[href*="/reel/"], [data-e2e="video-author-uniqueid"]')
      ) {
        return anc;
      }
      anc = anc.parentElement;
    }
    return videoEl.parentElement || document.body;
  }

  function extractTikTokShareFromScope(videoEl, scope, rank) {
    let ttHref = '';
    let ttLabel = '';
    const directAnchor = scope ? scope.querySelector('a[href*="/video/"], a[href*="/photo/"]') : null;
    if (directAnchor) {
      const href = directAnchor.getAttribute('href') || '';
      if (/\\/(?:video|photo)\\/\\d{15,22}/.test(href)) {
        ttHref = href;
        ttLabel = directAnchor.getAttribute('aria-label') || directAnchor.getAttribute('title') || directAnchor.textContent || '';
      }
    }

    let videoId = '';
    if (!ttHref) {
      let anc = videoEl;
      for (let k = 0; k < 9 && anc; k++) {
        const idAttr =
          (anc.id || '') +
          ' ' +
          (anc.getAttribute ? (anc.getAttribute('data-video-id') || '') + ' ' + (anc.getAttribute('data-item-id') || '') + ' ' + (anc.getAttribute('data-aweme-id') || '') : '');
        const idMatch = idAttr.match(/(?:xgwrapper-\\d+-|item-|video-|\\b)(\\d{15,22})\\b/);
        if (idMatch && idMatch[1]) {
          videoId = idMatch[1];
          break;
        }
        anc = anc.parentElement;
      }
      if (!videoId && scope) {
        const idNode = scope.querySelector('[id^="xgwrapper-"], [data-video-id], [data-item-id], [data-aweme-id]');
        if (idNode) {
          const raw =
            (idNode.id || '') +
            ' ' +
            (idNode.getAttribute('data-video-id') || '') +
            ' ' +
            (idNode.getAttribute('data-item-id') || '') +
            ' ' +
            (idNode.getAttribute('data-aweme-id') || '');
          const m = raw.match(/(\\d{15,22})/);
          if (m && m[1]) videoId = m[1];
        }
      }
    }

    let authorHandle = '';
    if (scope) {
      const authorEl = scope.querySelector('[data-e2e="video-author-uniqueid"], [data-e2e="browse-username"]');
      if (authorEl && authorEl.textContent) {
        authorHandle = authorEl.textContent.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
      }
      if (!authorHandle) {
        const authorLink = scope.querySelector('a[href^="/@"], a[href*="tiktok.com/@"]');
        if (authorLink) {
          const m = (authorLink.getAttribute('href') || '').match(/\\/@([a-zA-Z0-9._]+)/);
          if (m && m[1]) authorHandle = m[1];
        }
      }
      if (!ttLabel) {
        const descEl = scope.querySelector('[data-e2e="video-desc"], [data-e2e="browse-video-desc"]');
        if (descEl && descEl.textContent) ttLabel = descEl.textContent.trim();
      }
    }

    if (ttHref) {
      const cleanLabel = (authorHandle ? '@' + authorHandle + (ttLabel ? ' · ' + ttLabel : '') : ttLabel || 'TikTok Video');
      pushCandidate(ttHref, cleanLabel, 165 - rank * 12);
      return true;
    }
    if (videoId) {
      const shareUrl = authorHandle
        ? 'https://www.tiktok.com/@' + authorHandle + '/video/' + videoId
        : 'https://www.tiktok.com/video/' + videoId;
      const cleanLabel = (authorHandle ? '@' + authorHandle + (ttLabel ? ' · ' + ttLabel : '') : ttLabel || 'TikTok Video #' + videoId.slice(-6));
      pushCandidate(shareUrl, cleanLabel, 165 - rank * 12);
      return true;
    }
    return false;
  }

  const isTikTokHost = host.endsWith('tiktok.com');
  const isFeed =
    (host.endsWith('youtube.com') &&
      (path === '/' || path.startsWith('/feed') || path.startsWith('/results') || path.startsWith('/@'))) ||
    (isTikTokHost && !/\\/(?:video|photo)\\/\\d+/.test(path)) ||
    (host.endsWith('instagram.com') && !/\\/(p|reel|reels|tv)\\//.test(path)) ||
    ((host === 'x.com' || host.endsWith('twitter.com')) && !/\\/status\\/\\d+/.test(path)) ||
    (host.endsWith('facebook.com') && (path === '/' || path === '/watch' || path === '/reels'));

  if (!isFeed) {
    pushCandidate(pageUrl, document.title || pageUrl, 130);
  }

  // Score visible/playing <video> elements so scrolling TikTok / Shorts / Reels always picks the centered video
  const vh = window.innerHeight || document.documentElement.clientHeight || 800;
  const videos = document.querySelectorAll('video');
  const scoredVideos = [];
  for (let i = 0; i < videos.length && i < 12; i++) {
    const v = videos[i];
    const rect = v.getBoundingClientRect();
    const visibleH = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
    const playing = !v.paused && !v.ended && v.readyState > 0;
    if (visibleH < 16 && !playing && i >= 3) continue;
    const centerY = (rect.top + rect.bottom) * 0.5;
    const distFromCenter = Math.abs(centerY - vh * 0.5);
    let score = visibleH * 2 - distFromCenter;
    if (playing) score += 1200;
    if (rect.top <= vh * 0.55 && rect.bottom >= vh * 0.45) score += 600;
    if (v.closest && v.closest('ytd-reel-video-renderer[is-active]')) score += 1500;
    scoredVideos.push({ v, playing, score });
  }
  scoredVideos.sort((a, b) => b.score - a.score);

  for (let rank = 0; rank < scoredVideos.length && rank < 4; rank++) {
    const { v, playing } = scoredVideos[rank];
    const src = v.currentSrc || v.getAttribute('src') || '';
    if (src && !src.startsWith('blob:')) {
      pushStream(src, 'video', playing ? 'Active Video Stream' : 'HTML5 Video Stream');
      if (isFeed && !isTikTokHost) {
        pushCandidate(src, document.title || 'Active Video Stream', (playing ? 115 : 95) - rank * 8);
      }
    }
    const sources = v.querySelectorAll('source');
    for (let j = 0; j < sources.length && j < 3; j++) {
      const sSrc = sources[j].getAttribute('src') || '';
      if (sSrc && !sSrc.startsWith('blob:')) {
        pushStream(sSrc, 'video', 'Video Source');
      }
    }

    if (isFeed) {
      const card = findCardScope(v);
      if (isTikTokHost) {
        const extracted = extractTikTokShareFromScope(v, card, rank);
        if (!extracted && src && !src.startsWith('blob:')) {
          pushCandidate(src, 'TikTok Video Stream', 100 - rank * 8);
        }
      } else if (card) {
        const a = card.querySelector('a[href*="/watch?v="], a[href*="/shorts/"], a[href*="/video/"], a[href*="/reel/"], a[href*="/status/"]');
        if (a) {
          pushCandidate(
            a.getAttribute('href'),
            a.getAttribute('title') || a.getAttribute('aria-label') || a.textContent || 'Active Video',
            (playing ? 145 : 120) - rank * 10
          );
        }
      }
    }
  }

  const audios = document.querySelectorAll('audio');
  for (let i = 0; i < audios.length && i < 3; i++) {
    const src = audios[i].currentSrc || audios[i].getAttribute('src') || '';
    if (src) pushStream(src, 'audio', 'Audio Stream');
  }

  // OpenGraph media tags
  const ogSelectors = [
    ['meta[property="og:video:secure_url"]', 'video'],
    ['meta[property="og:video"]', 'video'],
    ['meta[name="twitter:player:stream"]', 'video'],
    ['meta[property="og:audio"]', 'audio'],
    ['meta[property="og:image"]', 'image'],
  ];
  for (let i = 0; i < ogSelectors.length; i++) {
    const el = document.querySelector(ogSelectors[i][0]);
    const content = el ? el.getAttribute('content') : '';
    if (content) pushStream(content, ogSelectors[i][1], document.title || 'Page Media');
  }

  // Capped social video links backup (prefer viewport-visible links first)
  const linkSelectors = [
    'a[href*="/watch?v="]',
    'a[href*="/shorts/"]',
    'a[href*="/video/"]',
    'a[href*="/photo/"]',
    'a[href*="/reel/"]',
    'a[href*="/reels/"]',
    'a[href*="/status/"]',
  ];
  let collected = 0;
  for (let s = 0; s < linkSelectors.length && collected < 8; s++) {
    const nodes = document.querySelectorAll(linkSelectors[s]);
    for (let i = 0; i < nodes.length && collected < 8; i++) {
      const a = nodes[i];
      const href = a.getAttribute('href');
      if (!href) continue;
      const lbl = (a.getAttribute('title') || a.getAttribute('aria-label') || a.textContent || '').trim();
      pushCandidate(href, lbl || ('Video #' + (collected + 1)), isFeed ? 85 - collected : 70 - collected);
      collected++;
    }
  }

  // Only include generic feed URL (like tiktok.com/foryou) when zero video links were discovered
  if (isFeed && candidates.length === 0) {
    pushCandidate(pageUrl, 'Current Page: ' + (document.title || pageUrl), 10);
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return {
    candidates: candidates.slice(0, 10),
    directStreams: directStreams.slice(0, 8),
    pageTitle: document.title || '',
  };
}

// Self-contained YouTube player extractor executed inside active youtube.com tab
// so the browser attaches https://www.youtube.com Origin instead of chrome-extension:// (which returns 403)
async function fetchYoutubePlayerInTab(videoId) {
  try {
    const payload = JSON.stringify({
      videoId: String(videoId || ''),
      context: {
        client: {
          clientName: 'ANDROID_VR',
          clientVersion: '1.56.21',
          hl: 'en',
          gl: 'US',
        },
      },
    });
    const endpoint = window.location.origin + '/youtubei/v1/player?prettyPrint=false';
    let res = await fetch(endpoint, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    });
    let j = res.ok ? await res.json().catch(() => null) : null;
    let sd = j && j.streamingData;
    if (
      !sd ||
      ((!Array.isArray(sd.formats) || sd.formats.length === 0) &&
        (!Array.isArray(sd.adaptiveFormats) || sd.adaptiveFormats.length === 0))
    ) {
      res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      j = res.ok ? await res.json().catch(() => null) : null;
      sd = j && j.streamingData;
    }
    if (!j) return null;
    const pick = (arr) =>
      Array.isArray(arr)
        ? arr.slice(0, 40).map((f) => ({
            url: typeof f.url === 'string' ? f.url : '',
            mimeType: typeof f.mimeType === 'string' ? f.mimeType : '',
            qualityLabel: typeof f.qualityLabel === 'string' ? f.qualityLabel : '',
            width: typeof f.width === 'number' ? f.width : 0,
            height: typeof f.height === 'number' ? f.height : 0,
            bitrate: typeof f.bitrate === 'number' ? f.bitrate : 0,
            contentLength: f.contentLength ? Number(f.contentLength) : 0,
          }))
        : [];
    return {
      title: (j.videoDetails && j.videoDetails.title) || '',
      author: (j.videoDetails && j.videoDetails.author) || '',
      lengthSeconds: (j.videoDetails && Number(j.videoDetails.lengthSeconds)) || 0,
      formats: pick(sd && sd.formats),
      adaptiveFormats: pick(sd && sd.adaptiveFormats),
    };
  } catch {
    return null;
  }
}

function isYoutubeTabUrl(rawUrl) {
  try {
    const h = new URL(String(rawUrl || '')).hostname.toLowerCase().replace(/^www\\./, '');
    return h === 'youtube.com' || h.endsWith('.youtube.com');
  } catch {
    return false;
  }
}

function queryActiveTab() {
  return new Promise((resolve) => {
    try {
      const maybe = extApi.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        resolve(Array.isArray(tabs) && tabs[0] ? tabs[0] : null);
      });
      if (maybe && typeof maybe.then === 'function') {
        maybe.then((tabs) => resolve(Array.isArray(tabs) && tabs[0] ? tabs[0] : null)).catch(() => resolve(null));
      }
    } catch {
      resolve(null);
    }
  });
}

async function scanTabFastWithTimeout(tab) {
  const fallback = {
    candidates: tab && isSafeHttpUrl(tab.url) ? [{ url: tab.url, label: tab.title || tab.url }] : [],
    directStreams: [],
    pageTitle: (tab && tab.title) || '',
  };
  if (!tab || typeof tab.id !== 'number' || !extApi.scripting || typeof extApi.scripting.executeScript !== 'function') {
    return fallback;
  }
  try {
    const execPromise = extApi.scripting.executeScript({
      target: { tabId: tab.id },
      func: scanActivePageFast,
    });
    const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 250));
    const res = await Promise.race([execPromise, timeoutPromise]);
    const payload = res && res[0] && res[0].result ? res[0].result : null;
    if (payload && Array.isArray(payload.candidates)) {
      const safeCandidates = payload.candidates.filter((c) => c && isSafeHttpUrl(c.url));
      const safeStreams = Array.isArray(payload.directStreams)
        ? payload.directStreams.filter((s) => s && isSafeHttpUrl(s.url))
        : [];
      return {
        candidates: safeCandidates.length > 0 ? safeCandidates : fallback.candidates,
        directStreams: safeStreams,
        pageTitle: payload.pageTitle || fallback.pageTitle,
      };
    }
  } catch {
    // Restricted browser pages disallow script injection
  }
  return fallback;
}

// Try FikraLab Desktop Bridge (127.0.0.1:47832-47835 in parallel, capped at 220ms)
async function tryDesktopInspectParallel(rawUrl) {
  const attempts = DESKTOP_BRIDGE_PORTS.map(async (port) => {
    const base = 'http://127.0.0.1:' + port;
    const res = await fetchWithTimeout(
      base + '/api/media/inspect',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: rawUrl }),
      },
      220
    );
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || res.redirected || !ct.includes('application/json')) {
      throw new Error('Not available');
    }
    const json = await res.json();
    if (json && json.ok && json.inspectId && Array.isArray(json.options) && json.options.length > 0) {
      return { data: json, backendBase: base };
    }
    throw new Error('Empty options');
  });

  try {
    return await Promise.any(attempts);
  } catch {
    return null;
  }
}

async function tryRemoteAppInspect(rawUrl) {
  if (
    !APP_BASE_URL ||
    APP_BASE_URL.endsWith('.web.app') ||
    APP_BASE_URL.endsWith('.firebaseapp.com')
  ) {
    return null;
  }
  try {
    const res = await fetchWithTimeout(
      APP_BASE_URL + '/api/media/inspect',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: rawUrl }),
      },
      2500
    );
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || res.redirected || !ct.includes('application/json')) return null;
    const json = await res.json().catch(() => null);
    if (json && json.ok && json.inspectId && Array.isArray(json.options) && json.options.length > 0) {
      return { data: json, backendBase: APP_BASE_URL };
    }
  } catch {
    // ignore unreachable or gated preview URLs
  }
  return null;
}

// Built-in Direct Browser Resolvers (works 100% standalone inside Opera/Chrome/Edge/Brave/Firefox!)
async function resolveDirectInExtension(rawUrl, activePageStreams, activeTabTitle, tabRef) {
  const ytId = extractYoutubeId(rawUrl);
  if (ytId) {
    const thumb = 'https://i.ytimg.com/vi/' + ytId + '/hqdefault.jpg';
    let title = activeTabTitle || 'YouTube Video';
    let author = '';
    let durationSec;
    const options = [];
    const formatsSet = new Set();

    try {
      let ytData = null;
      if (
        tabRef &&
        typeof tabRef.id === 'number' &&
        isYoutubeTabUrl(tabRef.url) &&
        extApi.scripting &&
        typeof extApi.scripting.executeScript === 'function'
      ) {
        const tabExec = extApi.scripting.executeScript({
          target: { tabId: tabRef.id },
          func: fetchYoutubePlayerInTab,
          args: [ytId],
        });
        const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 4500));
        const resArr = await Promise.race([tabExec, timeout]);
        ytData = resArr && resArr[0] && resArr[0].result ? resArr[0].result : null;
      }

      if (!ytData) {
        const res = await fetchWithTimeout(
          'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              videoId: ytId,
              context: {
                client: { clientName: 'ANDROID_VR', clientVersion: '1.56.21', hl: 'en', gl: 'US' },
              },
            }),
          },
          4000
        );
        if (res.ok) {
          const j = await res.json().catch(() => null);
          if (j) {
            const sd = j.streamingData || {};
            ytData = {
              title: (j.videoDetails && j.videoDetails.title) || '',
              author: (j.videoDetails && j.videoDetails.author) || '',
              lengthSeconds: (j.videoDetails && Number(j.videoDetails.lengthSeconds)) || 0,
              formats: Array.isArray(sd.formats) ? sd.formats : [],
              adaptiveFormats: Array.isArray(sd.adaptiveFormats) ? sd.adaptiveFormats : [],
            };
          }
        }
      }

      if (ytData) {
        if (ytData.title) title = ytData.title;
        if (ytData.author) author = ytData.author;
        if (ytData.lengthSeconds) durationSec = Number(ytData.lengthSeconds) || undefined;
        const muxed = Array.isArray(ytData.formats) ? ytData.formats : [];
        const adaptive = Array.isArray(ytData.adaptiveFormats) ? ytData.adaptiveFormats : [];

        muxed.forEach((f, idx) => {
          if (!f.url || !isSafeHttpUrl(f.url)) return;
          const isWebm = String(f.mimeType || '').includes('webm');
          const fmt = isWebm ? 'webm' : 'mp4';
          formatsSet.add(fmt);
          options.push({
            optionId: 'dir_yt_mux_' + idx,
            kind: 'video',
            nativeFormat: fmt,
            qualityLabel: (f.qualityLabel || (f.height ? f.height + 'p' : 'Standard')) + ' · Video + Audio',
            watermarkFree: true,
            hasAudio: true,
            sizeBytes: f.contentLength ? Number(f.contentLength) : undefined,
            width: f.width || undefined,
            height: f.height || undefined,
            directUrl: f.url,
            directModeOnly: true,
          });
        });

        const seenVideoQ = new Set();
        adaptive
          .filter((f) => f.url && isSafeHttpUrl(f.url) && String(f.mimeType || '').startsWith('video/') && (f.height || 0) >= 360)
          .sort((a, b) => (b.height || 0) - (a.height || 0))
          .forEach((f, idx) => {
            const isWebm = String(f.mimeType || '').includes('webm');
            const fmt = isWebm ? 'webm' : 'mp4';
            const key = fmt + '_' + (f.height || '');
            if (seenVideoQ.has(key)) return;
            seenVideoQ.add(key);
            formatsSet.add(fmt);
            options.push({
              optionId: 'dir_yt_vid_' + idx,
              kind: 'video',
              nativeFormat: fmt,
              qualityLabel: (f.qualityLabel || (f.height ? f.height + 'p' : 'HD')) + ' (Video Only)',
              watermarkFree: true,
              hasAudio: false,
              sizeBytes: f.contentLength ? Number(f.contentLength) : undefined,
              width: f.width || undefined,
              height: f.height || undefined,
              directUrl: f.url,
              directModeOnly: true,
            });
          });

        const bestM4a = adaptive
          .filter((f) => f.url && isSafeHttpUrl(f.url) && String(f.mimeType || '').startsWith('audio/mp4'))
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
        if (bestM4a) {
          formatsSet.add('m4a');
          options.push({
            optionId: 'dir_yt_m4a',
            kind: 'audio',
            nativeFormat: 'm4a',
            qualityLabel: bestM4a.bitrate ? Math.round(bestM4a.bitrate / 1000) + ' kbps · M4A Audio' : 'High Quality M4A Audio',
            watermarkFree: true,
            hasAudio: true,
            sizeBytes: bestM4a.contentLength ? Number(bestM4a.contentLength) : undefined,
            directUrl: bestM4a.url,
            directModeOnly: true,
          });
        }

        const bestWebmAud = adaptive
          .filter((f) => f.url && isSafeHttpUrl(f.url) && String(f.mimeType || '').startsWith('audio/webm'))
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
        if (bestWebmAud) {
          formatsSet.add('webm');
          options.push({
            optionId: 'dir_yt_weba',
            kind: 'audio',
            nativeFormat: 'webm',
            qualityLabel: bestWebmAud.bitrate ? Math.round(bestWebmAud.bitrate / 1000) + ' kbps · Opus Audio' : 'Opus Audio',
            watermarkFree: true,
            hasAudio: true,
            sizeBytes: bestWebmAud.contentLength ? Number(bestWebmAud.contentLength) : undefined,
            directUrl: bestWebmAud.url,
            directModeOnly: true,
          });
        }
      }
    } catch {
      // fallback below
    }

    formatsSet.add('jpg');
    options.push({
      optionId: 'dir_yt_thumb',
      kind: 'image',
      nativeFormat: 'jpg',
      qualityLabel: 'Thumbnail · High Quality',
      watermarkFree: true,
      hasAudio: false,
      directUrl: thumb,
      directModeOnly: true,
    });

    const isShorts = /youtube\\.com\\/shorts\\//i.test(rawUrl);
    const firstVid = options.find((o) => o.kind === 'video' && o.width && o.height);
    const w = firstVid ? firstVid.width : undefined;
    const h = firstVid ? firstVid.height : undefined;
    let orientation = isShorts ? 'portrait' : 'landscape';
    if (w && h) {
      const r = w / h;
      orientation = r < 0.9 ? 'portrait' : r > 1.1 ? 'landscape' : 'square';
    }

    const hasMediaStreams = options.some((o) => o.kind === 'video' || o.kind === 'audio');
    return {
      ok: true,
      isDirectExtensionMode: true,
      isThumbOnlyFallback: !hasMediaStreams,
      sourceUrl: rawUrl,
      mediaKind: options.some((o) => o.kind === 'video') ? 'video' : hasMediaStreams ? 'audio' : 'image',
      title,
      author,
      durationSec,
      width: w,
      height: h,
      orientation,
      thumbnailUrl: thumb,
      watermarkFreeAvailable: hasMediaStreams,
      availableFormats: Array.from(formatsSet),
      options,
    };
  }

  // TikTok direct resolver
  if (/tiktok\\.com/i.test(rawUrl)) {
    try {
      const res = await fetchWithTimeout(
        'https://www.tikwm.com/api/?url=' + encodeURIComponent(rawUrl) + '&hd=1',
        { headers: { Accept: 'application/json' } },
        6500
      );
      if (res.ok) {
        const j = await res.json().catch(() => null);
        const d = j && j.code === 0 ? j.data : null;
        if (d) {
          const options = [];
          const formatsSet = new Set();
          if (d.hdplay && isSafeHttpUrl(d.hdplay)) {
            formatsSet.add('mp4');
            options.push({
              optionId: 'dir_tt_hd',
              kind: 'video',
              nativeFormat: 'mp4',
              qualityLabel: '1080p HD · No Watermark',
              watermarkFree: true,
              hasAudio: true,
              sizeBytes: d.hd_size,
              width: d.width,
              height: d.height,
              directUrl: d.hdplay,
              directModeOnly: true,
            });
          }
          if (d.play && isSafeHttpUrl(d.play) && d.play !== d.hdplay) {
            formatsSet.add('mp4');
            options.push({
              optionId: 'dir_tt_sd',
              kind: 'video',
              nativeFormat: 'mp4',
              qualityLabel: '720p · No Watermark',
              watermarkFree: true,
              hasAudio: true,
              sizeBytes: d.size,
              width: d.width,
              height: d.height,
              directUrl: d.play,
              directModeOnly: true,
            });
          }
          if (d.wmplay && isSafeHttpUrl(d.wmplay)) {
            formatsSet.add('mp4');
            options.push({
              optionId: 'dir_tt_wm',
              kind: 'video',
              nativeFormat: 'mp4',
              qualityLabel: 'Standard · With Watermark',
              watermarkFree: false,
              hasAudio: true,
              sizeBytes: d.wm_size,
              width: d.width,
              height: d.height,
              directUrl: d.wmplay,
              directModeOnly: true,
            });
          }
          if (d.music && isSafeHttpUrl(d.music)) {
            formatsSet.add('mp3');
            options.push({
              optionId: 'dir_tt_mp3',
              kind: 'audio',
              nativeFormat: 'mp3',
              qualityLabel: 'Original Sound · MP3',
              watermarkFree: true,
              hasAudio: true,
              directUrl: d.music,
              directModeOnly: true,
            });
          }
          const cover = d.origin_cover || d.cover;
          if (cover && isSafeHttpUrl(cover)) {
            formatsSet.add('jpg');
            options.push({
              optionId: 'dir_tt_cover',
              kind: 'image',
              nativeFormat: 'jpg',
              qualityLabel: 'Cover Image · JPG',
              watermarkFree: true,
              hasAudio: false,
              directUrl: cover,
              directModeOnly: true,
            });
          }
          if (options.length > 0) {
            let orientation = 'portrait';
            if (d.width && d.height) {
              const r = d.width / d.height;
              orientation = r < 0.9 ? 'portrait' : r > 1.1 ? 'landscape' : 'square';
            }
            return {
              ok: true,
              isDirectExtensionMode: true,
              sourceUrl: rawUrl,
              mediaKind: options.some((o) => o.kind === 'video') ? 'video' : 'audio',
              title: (d.title || 'TikTok Video').trim(),
              author: (d.author && (d.author.nickname || d.author.unique_id)) || '',
              durationSec: d.duration,
              width: d.width,
              height: d.height,
              orientation,
              thumbnailUrl: cover,
              watermarkFreeAvailable: true,
              availableFormats: Array.from(formatsSet),
              options,
            };
          }
        }
      }
    } catch {
      // fall through
    }
  }

  // X / Twitter direct resolver
  const xMatch = rawUrl.match(/(?:x\\.com|twitter\\.com)\\/[^/]+\\/status\\/(\\d+)/i);
  if (xMatch && xMatch[1]) {
    for (const ep of ['https://api.fxtwitter.com/i/status/' + xMatch[1], 'https://api.vxtwitter.com/i/status/' + xMatch[1]]) {
      try {
        const res = await fetchWithTimeout(ep, { headers: { Accept: 'application/json' } }, 5000);
        if (!res.ok) continue;
        const j = await res.json().catch(() => null);
        const vids = (j && j.tweet && j.tweet.media && j.tweet.media.videos) || [];
        const options = [];
        const formatsSet = new Set();
        let thumb = '';
        vids.forEach((v, idx) => {
          if (!v.url || !isSafeHttpUrl(v.url)) return;
          if (!thumb && v.thumbnail_url && isSafeHttpUrl(v.thumbnail_url)) thumb = v.thumbnail_url;
          formatsSet.add('mp4');
          options.push({
            optionId: 'dir_x_' + idx,
            kind: 'video',
            nativeFormat: 'mp4',
            qualityLabel: (v.height ? v.height + 'p HD' : 'HD MP4') + ' · No Watermark',
            watermarkFree: true,
            hasAudio: true,
            width: v.width,
            height: v.height,
            directUrl: v.url,
            directModeOnly: true,
          });
        });
        if (options.length > 0) {
          return {
            ok: true,
            isDirectExtensionMode: true,
            sourceUrl: rawUrl,
            mediaKind: 'video',
            title: (j.tweet.text || 'X Post').slice(0, 120),
            author: (j.tweet.author && (j.tweet.author.name || j.tweet.author.screen_name)) || '',
            orientation: vids[0] && vids[0].height > vids[0].width ? 'portrait' : 'landscape',
            thumbnailUrl: thumb,
            watermarkFreeAvailable: true,
            availableFormats: Array.from(formatsSet),
            options,
          };
        }
      } catch {
        // next endpoint
      }
    }
  }

  // Vimeo direct resolver
  const vimeoMatch = rawUrl.match(/vimeo\\.com\\/(?:video\\/|.*\\/)?(\\d{5,12})/i);
  if (vimeoMatch && vimeoMatch[1]) {
    try {
      const res = await fetchWithTimeout('https://player.vimeo.com/video/' + vimeoMatch[1] + '/config', {}, 5000);
      if (res.ok) {
        const cfg = await res.json().catch(() => null);
        const prog = (cfg && cfg.request && cfg.request.files && cfg.request.files.progressive) || [];
        prog.sort((a, b) => (b.height || 0) - (a.height || 0));
        const options = prog
          .filter((p) => p.url && isSafeHttpUrl(p.url))
          .map((p, idx) => ({
            optionId: 'dir_vm_' + idx,
            kind: 'video',
            nativeFormat: 'mp4',
            qualityLabel: (p.height ? p.height + 'p' : p.quality || 'HD') + ' · MP4',
            watermarkFree: true,
            hasAudio: true,
            width: p.width,
            height: p.height,
            directUrl: p.url,
            directModeOnly: true,
          }));
        if (options.length > 0) {
          return {
            ok: true,
            isDirectExtensionMode: true,
            sourceUrl: rawUrl,
            mediaKind: 'video',
            title: (cfg.video && cfg.video.title) || 'Vimeo Video',
            author: (cfg.video && cfg.video.owner && cfg.video.owner.name) || '',
            durationSec: cfg.video && cfg.video.duration,
            thumbnailUrl: cfg.video && cfg.video.thumbs && (cfg.video.thumbs['960'] || cfg.video.thumbs['640']),
            watermarkFreeAvailable: true,
            availableFormats: ['mp4'],
            options,
          };
        }
      }
    } catch {
      // fall through
    }
  }

  // Direct media file URL
  if (/\\.(mp4|webm|mkv|mov|mp3|m4a|wav|ogg|flac|aac|jpg|jpeg|png|webp)(\\?|$)/i.test(rawUrl)) {
    const extMatch = rawUrl.match(/\\.([a-z0-9]+)(?:\\?|$)/i);
    const ext = (extMatch && extMatch[1].toLowerCase()) || 'mp4';
    const normExt = ext === 'jpeg' ? 'jpg' : ext;
    const isAud = AUDIO_FORMATS.has(normExt);
    const isImg = IMAGE_FORMATS.has(normExt);
    return {
      ok: true,
      isDirectExtensionMode: true,
      sourceUrl: rawUrl,
      mediaKind: isImg ? 'image' : isAud ? 'audio' : 'video',
      title: activeTabTitle || 'Direct Media File',
      watermarkFreeAvailable: true,
      availableFormats: [normExt],
      options: [
        {
          optionId: 'dir_file',
          kind: isImg ? 'image' : isAud ? 'audio' : 'video',
          nativeFormat: normExt,
          qualityLabel: 'Original Quality · ' + normExt.toUpperCase(),
          watermarkFree: true,
          hasAudio: !isImg,
          directUrl: rawUrl,
          directModeOnly: true,
        },
      ],
    };
  }

  // Fallback for Instagram, Facebook, Reddit, or ANY website: inspect scanned page streams + direct HTML
  const options = [];
  const formatsSet = new Set();
  let thumb = '';
  const allFound = Array.isArray(activePageStreams) ? [...activePageStreams] : [];

  if (allFound.filter((s) => s.kind === 'video' || s.kind === 'audio').length === 0) {
    try {
      const pageRes = await fetchWithTimeout(rawUrl, {}, 4500);
      if (pageRes.ok) {
        const html = await pageRes.text();
        const ogMatches = html.matchAll(/(?:og:video:secure_url|og:video|playable_url_quality_hd|browser_native_hd_url|playable_url|video_url)["']?\\s*(?:content=|:\\s*)["'](https?:[^"']+)["']/gi);
        for (const m of ogMatches) {
          if (m[1]) {
            const clean = m[1].replace(/\\\\u0026/g, '&').replace(/\\\\\\//g, '/');
            if (isSafeHttpUrl(clean)) {
              allFound.push({ url: clean, kind: 'video', label: 'HD Stream · No Watermark' });
            }
          }
        }
        const imgMatch = html.match(/property=["']og:image["'][^>]+content=["'](https?:[^"']+)["']/i);
        if (imgMatch && imgMatch[1] && isSafeHttpUrl(imgMatch[1])) {
          allFound.push({ url: imgMatch[1], kind: 'image', label: 'Cover Image' });
        }
      }
    } catch {
      // ignore page fetch failure
    }
  }

  const seenStreams = new Set();
  allFound.forEach((s, idx) => {
    if (!s || !isSafeHttpUrl(s.url) || seenStreams.has(s.url)) return;
    seenStreams.add(s.url);
    if (s.kind === 'image') {
      if (!thumb) thumb = s.url;
      formatsSet.add('jpg');
      options.push({
        optionId: 'dir_page_img_' + idx,
        kind: 'image',
        nativeFormat: 'jpg',
        qualityLabel: 'Cover / Image',
        watermarkFree: true,
        hasAudio: false,
        directUrl: s.url,
        directModeOnly: true,
      });
    } else if (s.kind === 'audio') {
      const ext = /\\.m4a/i.test(s.url) ? 'm4a' : 'mp3';
      formatsSet.add(ext);
      options.push({
        optionId: 'dir_page_aud_' + idx,
        kind: 'audio',
        nativeFormat: ext,
        qualityLabel: s.label || 'Audio Stream',
        watermarkFree: true,
        hasAudio: true,
        directUrl: s.url,
        directModeOnly: true,
      });
    } else {
      const ext = /\\.webm/i.test(s.url) ? 'webm' : 'mp4';
      formatsSet.add(ext);
      options.push({
        optionId: 'dir_page_vid_' + idx,
        kind: 'video',
        nativeFormat: ext,
        qualityLabel: s.label || 'HD Stream',
        watermarkFree: true,
        hasAudio: true,
        directUrl: s.url,
        directModeOnly: true,
      });
    }
  });

  if (options.length > 0) {
    return {
      ok: true,
      isDirectExtensionMode: true,
      sourceUrl: rawUrl,
      mediaKind: options.some((o) => o.kind === 'video') ? 'video' : options.some((o) => o.kind === 'audio') ? 'audio' : 'image',
      title: activeTabTitle || detectPlatformLabel(rawUrl) + ' Media',
      thumbnailUrl: thumb || undefined,
      watermarkFreeAvailable: options.some((o) => o.kind === 'video'),
      availableFormats: Array.from(formatsSet),
      options,
    };
  }

  return null;
}

function startBrowserDownload(downloadUrl, filename) {
  return new Promise((resolve, reject) => {
    if (!extApi.downloads || typeof extApi.downloads.download !== 'function') {
      reject(new Error('Downloads API unavailable'));
      return;
    }
    try {
      const opts = { url: downloadUrl, filename, saveAs: false };
      const maybe = extApi.downloads.download(opts, (downloadId) => {
        const lastErr = extApi.runtime && extApi.runtime.lastError;
        if (lastErr) {
          reject(new Error(lastErr.message || 'Download blocked by browser'));
          return;
        }
        resolve(downloadId);
      });
      if (maybe && typeof maybe.then === 'function') {
        maybe.then(resolve).catch(reject);
      }
    } catch (err) {
      reject(err);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const mediaUrlInput = document.getElementById('mediaUrl');
  const scanBtn = document.getElementById('scanBtn');
  const platformLabel = document.getElementById('platformLabel');
  const detectedPickerWrap = document.getElementById('detectedPickerWrap');
  const detectedCountLabel = document.getElementById('detectedCountLabel');
  const detectedSelect = document.getElementById('detectedSelect');

  const loadingCard = document.getElementById('loadingCard');
  const loadingTitle = document.getElementById('loadingTitle');
  const resultCard = document.getElementById('resultCard');
  const thumbBox = document.getElementById('thumbBox');
  const thumbImg = document.getElementById('thumbImg');
  const thumbFallback = document.getElementById('thumbFallback');
  const durationTag = document.getElementById('durationTag');
  const mediaTitle = document.getElementById('mediaTitle');
  const mediaSub = document.getElementById('mediaSub');
  const mediaWatermark = document.getElementById('mediaWatermark');
  const formatRow = document.getElementById('formatRow');
  const qualityWrap = document.getElementById('qualityWrap');
  const qualitySelect = document.getElementById('qualitySelect');
  const statusMsg = document.getElementById('statusMsg');
  const downloadBtn = document.getElementById('downloadBtn');
  const openBtn = document.getElementById('openBtn');

  function setStatus(text, tone) {
    if (!statusMsg) return;
    statusMsg.textContent = text || '';
    statusMsg.className = 'status' + (tone ? ' ' + tone : '');
  }

  function updateDownloadButtonLabel() {
    if (!downloadBtn) return;
    if (!currentInspect || !currentInspect.ok) {
      downloadBtn.disabled = true;
      downloadBtn.textContent = 'Download Directly';
      return;
    }
    downloadBtn.disabled = false;
    downloadBtn.textContent = 'Download ' + selectedFormat.toUpperCase() + ' Now';
  }

  function renderQualityOptions() {
    if (!qualitySelect || !qualityWrap || !currentInspect) return;
    while (qualitySelect.firstChild) qualitySelect.removeChild(qualitySelect.firstChild);

    const matches = getMatchingOptions(currentInspect.options || [], selectedFormat);
    if (matches.length === 0) {
      qualityWrap.classList.add('hidden');
      selectedOptionId = '';
      updateDownloadButtonLabel();
      return;
    }

    let chosen = matches.find((o) => o.optionId === selectedOptionId);
    if (!chosen) {
      chosen =
        matches.find((o) => o.watermarkFree && o.hasAudio) ||
        matches.find((o) => o.watermarkFree) ||
        matches[0];
      selectedOptionId = chosen.optionId;
    }

    matches.forEach((opt) => {
      const optionEl = document.createElement('option');
      optionEl.value = opt.optionId;
      const wmText = opt.watermarkFree ? 'No Watermark' : 'Standard';
      const sizeMb = opt.sizeBytes ? ' · ' + (opt.sizeBytes / (1024 * 1024)).toFixed(1) + ' MB' : '';
      optionEl.textContent = opt.qualityLabel + ' (' + wmText + sizeMb + ')';
      if (opt.optionId === selectedOptionId) optionEl.selected = true;
      qualitySelect.appendChild(optionEl);
    });

    qualityWrap.classList.remove('hidden');
    updateDownloadButtonLabel();
  }

  function renderFormatButtons(formats) {
    if (!formatRow) return;
    while (formatRow.firstChild) formatRow.removeChild(formatRow.firstChild);

    formats.forEach((fmt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fmt' + (fmt === selectedFormat ? ' active' : '');
      btn.textContent = fmt.toUpperCase();
      btn.addEventListener('click', () => {
        selectedFormat = fmt;
        Array.from(formatRow.querySelectorAll('.fmt')).forEach((el) => el.classList.remove('active'));
        btn.classList.add('active');
        selectedOptionId = '';
        renderQualityOptions();
      });
      formatRow.appendChild(btn);
    });
  }

  function renderInspectResult(data, serverBaseUrl) {
    currentInspect = data;
    activeBackendBase = serverBaseUrl || null;
    if (loadingCard) loadingCard.classList.add('hidden');
    if (!resultCard) return;
    resultCard.classList.remove('hidden');

    if (platformLabel) {
      platformLabel.textContent = detectPlatformLabel(data.sourceUrl || (mediaUrlInput ? mediaUrlInput.value : ''));
    }

    if (thumbBox) {
      const orient = data.orientation === 'portrait' ? 'portrait' : data.orientation === 'square' ? 'square' : 'landscape';
      thumbBox.className = 'thumb-box ' + orient;
    }
    if (thumbImg && thumbFallback) {
      const directThumb = isSafeHttpUrl(data.thumbnailUrl)
        ? data.thumbnailUrl
        : serverBaseUrl && data.inspectId && data.thumbnailUrl
          ? serverBaseUrl + '/api/media/thumbnail?inspectId=' + encodeURIComponent(data.inspectId)
          : '';

      if (directThumb) {
        thumbImg.onload = () => {
          thumbImg.classList.remove('hidden');
          thumbFallback.classList.add('hidden');
        };
        thumbImg.onerror = () => {
          thumbImg.classList.add('hidden');
          thumbFallback.classList.remove('hidden');
        };
        thumbImg.src = directThumb;
      } else {
        thumbImg.classList.add('hidden');
        thumbFallback.classList.remove('hidden');
      }
    }

    if (durationTag) {
      const dur = formatDuration(data.durationSec);
      if (dur) {
        durationTag.textContent = dur;
        durationTag.classList.remove('hidden');
      } else {
        durationTag.classList.add('hidden');
      }
    }

    if (mediaTitle) mediaTitle.textContent = data.title || 'Detected Media';
    if (mediaSub) {
      const parts = [];
      if (data.author) parts.push(data.author);
      if (data.width && data.height) parts.push(data.width + '×' + data.height);
      mediaSub.textContent = parts.join(' · ') || (data.sourceUrl || '');
    }
    if (mediaWatermark) {
      if (data.watermarkFreeAvailable) {
        mediaWatermark.textContent = 'No Watermark Ready';
        mediaWatermark.classList.remove('hidden');
      } else {
        mediaWatermark.classList.add('hidden');
      }
    }

    const formats = Array.isArray(data.availableFormats) && data.availableFormats.length > 0 ? data.availableFormats : ['mp4'];
    if (!formats.includes(selectedFormat)) {
      selectedFormat =
        data.mediaKind === 'audio'
          ? (formats.includes('mp3') ? 'mp3' : formats.includes('m4a') ? 'm4a' : formats[0])
          : data.mediaKind === 'image'
            ? (formats.includes('jpg') ? 'jpg' : formats[0])
            : (formats.includes('mp4') ? 'mp4' : formats[0]);
    }

    renderFormatButtons(formats);
    selectedOptionId = '';
    renderQualityOptions();
    setStatus('', '');
  }

  async function inspectUrl(rawUrl, activeTabTitle) {
    const cleanUrl = String(rawUrl || '').trim();
    if (!isSafeHttpUrl(cleanUrl)) {
      setStatus('Please enter a valid http:// or https:// link.', '');
      return;
    }

    const seq = ++inspectSequence;
    currentInspect = null;
    activeBackendBase = null;
    let hasRenderedBest = false;
    updateDownloadButtonLabel();
    if (platformLabel) platformLabel.textContent = detectPlatformLabel(cleanUrl);
    if (resultCard) resultCard.classList.add('hidden');
    if (loadingCard) loadingCard.classList.remove('hidden');
    if (loadingTitle) loadingTitle.textContent = 'Scanning ' + detectPlatformLabel(cleanUrl) + '...';
    setStatus('', '');

    // True non-blocking parallel inspect: direct extractor renders as soon as ready; fast local desktop (<=220ms) or remote server upgrades if better
    const desktopPromise = tryDesktopInspectParallel(cleanUrl).then((desktopResult) => {
      if (seq === inspectSequence && !isDownloading && desktopResult && desktopResult.data) {
        hasRenderedBest = true;
        renderInspectResult(desktopResult.data, desktopResult.backendBase);
        return desktopResult;
      }
      return null;
    });

    const remotePromise = tryRemoteAppInspect(cleanUrl);
    const directResult = await resolveDirectInExtension(cleanUrl, cachedPageDirectStreams, activeTabTitle, activeTabRef);
    if (seq !== inspectSequence) return;

    if (!hasRenderedBest && directResult && directResult.ok && Array.isArray(directResult.options) && directResult.options.length > 0 && !directResult.isThumbOnlyFallback) {
      renderInspectResult(directResult, null);
      void remotePromise.then((remoteResult) => {
        if (seq === inspectSequence && !isDownloading && !hasRenderedBest && remoteResult && remoteResult.data) {
          hasRenderedBest = true;
          renderInspectResult(remoteResult.data, remoteResult.backendBase);
        }
      });
      return;
    }

    const [desktopResult, remoteResult] = await Promise.all([desktopPromise, remotePromise]);
    if (seq !== inspectSequence) return;
    if (hasRenderedBest || (desktopResult && desktopResult.data)) return;

    if (remoteResult && remoteResult.data) {
      hasRenderedBest = true;
      renderInspectResult(remoteResult.data, remoteResult.backendBase);
      return;
    }

    if (directResult && directResult.ok && Array.isArray(directResult.options) && directResult.options.length > 0) {
      renderInspectResult(directResult, null);
      return;
    }

    if (loadingCard) loadingCard.classList.add('hidden');
    setStatus('No direct downloadable video found on this link. Try another link or Open in FikraLab.', 'info');
  }

  if (qualitySelect) {
    qualitySelect.addEventListener('change', () => {
      selectedOptionId = qualitySelect.value;
    });
  }

  if (scanBtn) {
    scanBtn.addEventListener('click', () => {
      if (mediaUrlInput) void inspectUrl(mediaUrlInput.value, '');
    });
  }

  if (mediaUrlInput) {
    mediaUrlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void inspectUrl(mediaUrlInput.value, '');
      }
    });
  }

  if (detectedSelect) {
    detectedSelect.addEventListener('change', () => {
      const picked = detectedSelect.value;
      if (isSafeHttpUrl(picked) && mediaUrlInput) {
        mediaUrlInput.value = picked;
        void inspectUrl(picked, '');
      }
    });
  }

  if (downloadBtn) {
    downloadBtn.addEventListener('click', async () => {
      if (!currentInspect || !selectedOptionId) return;
      const activeOpt = (currentInspect.options || []).find((o) => o.optionId === selectedOptionId);
      if (!activeOpt) return;

      downloadBtn.disabled = true;
      isDownloading = true;
      downloadBtn.textContent = 'Starting Download...';
      setStatus('Starting ' + selectedFormat.toUpperCase() + ' download...', 'info');

      let downloadUrl = '';
      if (activeOpt.directUrl && isSafeHttpUrl(activeOpt.directUrl)) {
        downloadUrl = activeOpt.directUrl;
      } else if (activeBackendBase && currentInspect.inspectId) {
        const params = new URLSearchParams({
          inspectId: currentInspect.inspectId,
          optionId: selectedOptionId,
          format: selectedFormat,
        });
        downloadUrl = activeBackendBase + '/api/media/download?' + params.toString();
      }

      if (!downloadUrl) {
        isDownloading = false;
        setStatus('Download link expired. Click Scan to refresh.', '');
        updateDownloadButtonLabel();
        return;
      }

      const safeName = sanitizeDownloadFilename(currentInspect.title, selectedFormat);

      try {
        await startBrowserDownload(downloadUrl, safeName);
        setStatus('Downloading now! Check your browser Downloads bar.', 'ok');
      } catch {
        try {
          const resp = await fetchWithTimeout(downloadUrl, {}, 60000);
          if (!resp.ok) throw new Error('Download blocked');
          const blob = await resp.blob();
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = safeName;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
          setStatus('File downloaded successfully.', 'ok');
        } catch {
          setStatus('Browser blocked direct save. Click Open in FikraLab below.', '');
        }
      } finally {
        isDownloading = false;
        updateDownloadButtonLabel();
      }
    });
  }

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      const candidate = mediaUrlInput ? mediaUrlInput.value.trim() : '';
      const target = isSafeHttpUrl(candidate)
        ? APP_BASE_URL + '/?tool=media-downloader&mediaUrl=' + encodeURIComponent(candidate) + '&format=' + encodeURIComponent(selectedFormat)
        : APP_BASE_URL + '/?tool=media-downloader';
      extApi.tabs.create({ url: target });
      window.close();
    });
  }

  async function bootPopup() {
    const activeTab = await queryActiveTab();
    activeTabRef = activeTab;
    if (activeTab && isSafeHttpUrl(activeTab.url) && mediaUrlInput) {
      mediaUrlInput.value = activeTab.url;
      if (platformLabel) platformLabel.textContent = detectPlatformLabel(activeTab.url);
    }

    const scan = await scanTabFastWithTimeout(activeTab);
    cachedPageDirectStreams = scan.directStreams || [];
    const discovered = scan.candidates || [];

    if (discovered.length > 0) {
      const primary = discovered[0];
      if (mediaUrlInput) mediaUrlInput.value = primary.url;
      if (platformLabel) platformLabel.textContent = detectPlatformLabel(primary.url);

      if (discovered.length > 1 && detectedPickerWrap && detectedSelect && detectedCountLabel) {
        while (detectedSelect.firstChild) detectedSelect.removeChild(detectedSelect.firstChild);
        detectedCountLabel.textContent = 'Detected on page (' + discovered.length + ' links)';
        discovered.forEach((item, idx) => {
          const opt = document.createElement('option');
          opt.value = item.url;
          opt.textContent = '[' + detectPlatformLabel(item.url) + '] ' + (item.label || item.url);
          if (idx === 0) opt.selected = true;
          detectedSelect.appendChild(opt);
        });
        detectedPickerWrap.classList.remove('hidden');
      }

      await inspectUrl(primary.url, scan.pageTitle || (activeTab && activeTab.title) || '');
    } else {
      if (platformLabel) platformLabel.textContent = 'Paste Link';
      setStatus('Open a YouTube, TikTok, Instagram, X, or video page—or paste a link above.', 'info');
    }
  }

  // Defer startup past first paint so the browser presents the popup frame instantaneously (< 30ms)
  requestAnimationFrame(() => {
    setTimeout(() => {
      void bootPopup();
    }, 30);
  });
});
`;

  const backgroundJs = `const APP_BASE_URL = ${serializedAppBase};
const extApi = globalThis.browser || globalThis.chrome;

function isSafeHttpUrl(value) {
  try {
    const parsed = new URL(String(value || '').trim());
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

if (extApi && extApi.runtime && extApi.runtime.onInstalled) {
  extApi.runtime.onInstalled.addListener(() => {
    if (!extApi.contextMenus) return;
    extApi.contextMenus.removeAll(() => {
      extApi.contextMenus.create({
        id: 'fikralab-media-page',
        title: 'Download page media with FikraLab',
        contexts: ['page', 'video', 'audio'],
      });
      extApi.contextMenus.create({
        id: 'fikralab-media-link',
        title: 'Download link with FikraLab',
        contexts: ['link'],
      });
    });
  });
}

if (extApi && extApi.contextMenus && extApi.contextMenus.onClicked) {
  extApi.contextMenus.onClicked.addListener((info, tab) => {
    const candidate =
      info.menuItemId === 'fikralab-media-link'
        ? info.linkUrl
        : info.srcUrl || info.pageUrl || (tab && tab.url) || '';
    if (!isSafeHttpUrl(candidate)) return;
    const target =
      APP_BASE_URL +
      '/?tool=media-downloader&mediaUrl=' +
      encodeURIComponent(candidate) +
      '&format=mp4';
    extApi.tabs.create({ url: target });
  });
}
`;

  const readmeTxt = `FikraLab Media Downloader Browser Extension v2.2 (Manifest V3)
=================================================================
Configured App URL: ${appBaseUrl}

Works in: Opera, Google Chrome, Microsoft Edge, Brave, Vivaldi, Arc & Mozilla Firefox

Features:
- Instantaneous popup launch (< 30ms post-paint startup) with official FikraLab icon
- Built-in YouTube active-tab stream extraction (MP4 Video + Audio, HD, WEBM, M4A, JPG) & direct TikTok, X, Vimeo, HTML5 support
- Viewport-aware TikTok (/foryou), YouTube Shorts & Instagram Reels scrolled video share-link detector
- Automatically bridges to FikraLab Desktop App (127.0.0.1:47832) when open for 4K MP4 muxing & MP3/WAV conversion

How to install in Opera / Google Chrome / Microsoft Edge / Brave / Vivaldi:
1. Unzip this downloaded folder anywhere on your computer (or use Prepare Ready Folder on Desktop).
2. Open:
   - Opera: opera://extensions
   - Chrome: chrome://extensions
   - Edge: edge://extensions
   - Brave: brave://extensions
3. Turn ON "Developer mode" in the top-right corner.
4. Click "Load unpacked" (or drag-and-drop the folder directly onto the page).
5. Pin "FikraLab Media Downloader" to your toolbar and click it on any video website.

How to install in Mozilla Firefox:
1. Unzip this folder.
2. Open about:debugging#/runtime/this-firefox.
3. Click "Load Temporary Add-on..." and select manifest.json.
`;

  const entries: ArchiveEntry[] = [
    { name: 'manifest.json', data: encoder.encode(manifestJson) },
    { name: 'popup.html', data: encoder.encode(popupHtml) },
    { name: 'popup.css', data: encoder.encode(popupCss) },
    { name: 'popup.js', data: encoder.encode(popupJs) },
    { name: 'background.js', data: encoder.encode(backgroundJs) },
    { name: 'README.txt', data: encoder.encode(readmeTxt) },
    { name: 'icons/icon16.png', data: icon16 },
    { name: 'icons/icon48.png', data: icon48 },
    { name: 'icons/icon128.png', data: icon128 },
  ];

  return entries;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function buildBrowserExtensionFilePayloads(
  rawAppUrl: string
): Promise<Array<{ name: string; base64: string }>> {
  const entries = await buildBrowserExtensionFiles(rawAppUrl);
  return entries.map((entry) => ({
    name: entry.name,
    base64: uint8ToBase64(entry.data),
  }));
}

export async function buildBrowserExtensionZip(rawAppUrl: string): Promise<Blob> {
  const entries = await buildBrowserExtensionFiles(rawAppUrl);
  return buildZipBlob(entries, 'application/zip');
}
