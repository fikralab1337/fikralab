import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type MediaPlatformId =
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'twitter'
  | 'facebook'
  | 'vimeo'
  | 'reddit'
  | 'twitch'
  | 'soundcloud'
  | 'pinterest'
  | 'dailymotion'
  | 'direct'
  | 'other';

export type MediaPrimaryKind = 'video' | 'audio' | 'image';

export type MediaTargetFormat =
  | 'mp4'
  | 'webm'
  | 'mkv'
  | 'mov'
  | 'mp3'
  | 'm4a'
  | 'wav'
  | 'ogg'
  | 'flac'
  | 'aac'
  | 'jpg'
  | 'png'
  | 'webp';

export interface PublicMediaOption {
  optionId: string;
  kind: MediaPrimaryKind;
  nativeFormat: string;
  qualityLabel: string;
  watermarkFree: boolean;
  hasAudio: boolean;
  sizeBytes?: number;
  width?: number;
  height?: number;
  note?: string;
}

export type MediaOrientation = 'portrait' | 'landscape' | 'square';

export interface MediaInspectResponse {
  ok: boolean;
  inspectId?: string;
  sourceUrl?: string;
  platform?: MediaPlatformId;
  mediaKind?: MediaPrimaryKind;
  title?: string;
  author?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  orientation?: MediaOrientation;
  thumbnailUrl?: string;
  watermarkFreeAvailable?: boolean;
  availableFormats?: MediaTargetFormat[];
  options?: PublicMediaOption[];
  partialNotice?: string;
  ffmpegAvailable?: boolean;
  error?: string;
}

interface InternalMediaStream {
  optionId: string;
  kind: MediaPrimaryKind;
  nativeFormat: string;
  qualityLabel: string;
  watermarkFree: boolean;
  hasAudio: boolean;
  sizeBytes?: number;
  width?: number;
  height?: number;
  note?: string;
  primaryUrl: string;
  companionAudioUrl?: string;
  headers?: Record<string, string>;
  requiresTranscode?: boolean;
}

interface CachedInspectEntry {
  createdAt: number;
  title: string;
  platform: MediaPlatformId;
  mediaKind: MediaPrimaryKind;
  thumbnailUrl?: string;
  streams: Map<string, InternalMediaStream>;
}

const MAX_REDIRECTS = 5;
const INSPECT_TIMEOUT_MS = 12000;
const DOWNLOAD_TIMEOUT_MS = 180000;
const MAX_INSPECT_HTML_BYTES = 4 * 1024 * 1024;
const MAX_MEDIA_BYTES = 250 * 1024 * 1024;
const CACHE_TTL_MS = 25 * 60 * 1000;
const MAX_CACHE_ITEMS = 150;

const VIDEO_TARGET_FORMATS: MediaTargetFormat[] = ['mp4', 'webm', 'mkv', 'mov'];
const AUDIO_TARGET_FORMATS: MediaTargetFormat[] = ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac'];
const IMAGE_TARGET_FORMATS: MediaTargetFormat[] = ['jpg', 'png', 'webp'];

const inspectCache = new Map<string, CachedInspectEntry>();

let cachedFfmpegPath: string | null | undefined;
let cachedYtDlpPath: string | null | undefined;

async function resolveBinary(candidates: string[], versionArg: string): Promise<string | null> {
  for (const candidate of candidates) {
    try {
      await execFileAsync(candidate, [versionArg], { timeout: 2500 });
      return candidate;
    } catch {
      // try next candidate
    }
  }
  return null;
}

export async function getFfmpegPath(): Promise<string | null> {
  if (cachedFfmpegPath !== undefined) return cachedFfmpegPath;
  cachedFfmpegPath = await resolveBinary(['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', 'ffmpeg'], '-version');
  return cachedFfmpegPath;
}

async function getYtDlpPath(): Promise<string | null> {
  if (cachedYtDlpPath !== undefined) return cachedYtDlpPath;
  cachedYtDlpPath = await resolveBinary(['/usr/local/bin/yt-dlp', '/usr/bin/yt-dlp', 'yt-dlp'], '--version');
  return cachedYtDlpPath;
}

function pruneCache() {
  const now = Date.now();
  for (const [key, entry] of inspectCache.entries()) {
    if (now - entry.createdAt > CACHE_TTL_MS) {
      inspectCache.delete(key);
    }
  }
  while (inspectCache.size > MAX_CACHE_ITEMS) {
    const oldestKey = inspectCache.keys().next().value;
    if (!oldestKey) break;
    inspectCache.delete(oldestKey);
  }
}

export function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 192 && b === 0 && c === 2) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split('%')[0];
  const ver = net.isIP(ip);
  if (ver === 4) return isPrivateOrReservedIpv4(ip);
  if (ver === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateOrReservedIpv4(mapped);
    }
    if (/^fe[89ab][0-9a-f]:/i.test(ip) || ip.startsWith('fe80:')) return true;
    if (/^f[cd][0-9a-f]{2}:/i.test(ip)) return true;
    if (ip.startsWith('ff')) return true;
    return false;
  }
  return true;
}

export async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || rawUrl.length > 2048) {
    throw new Error('URL is empty or exceeds maximum length');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported');
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error('URLs with embedded credentials are not allowed');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Private or local network hosts are blocked');
  }

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or reserved IP addresses are blocked');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('Unable to resolve hostname');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Resolved IP address belongs to a private or reserved network');
    }
  }
  return parsed;
}

export function extractUrlFromShareText(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/https?:\/\/[^\s<>"'`()[\]{}]+/i);
  if (urlMatch) {
    return urlMatch[0].replace(/[.,!?;:'")\]}]+$/, '');
  }

  const domainLike = trimmed.match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>"'`()[\]{}]*)?/i);
  if (domainLike) {
    return `https://${domainLike[0].replace(/[.,!?;:'")\]}]+$/, '')}`;
  }
  return null;
}

export function detectPlatform(rawUrl: string): MediaPlatformId {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
    const pathname = new URL(rawUrl).pathname.toLowerCase();

    if (
      host === 'youtu.be' ||
      host.endsWith('youtube.com') ||
      host.endsWith('youtube-nocookie.com')
    ) {
      return 'youtube';
    }
    if (host.endsWith('tiktok.com')) return 'tiktok';
    if (host.endsWith('instagram.com') || host === 'instagr.am') return 'instagram';
    if (
      host === 'x.com' ||
      host.endsWith('.x.com') ||
      host.endsWith('twitter.com') ||
      host === 't.co' ||
      host.endsWith('fxtwitter.com') ||
      host.endsWith('vxtwitter.com')
    ) {
      return 'twitter';
    }
    if (host.endsWith('facebook.com') || host === 'fb.watch' || host === 'fb.com') {
      return 'facebook';
    }
    if (host.endsWith('vimeo.com')) return 'vimeo';
    if (host.endsWith('reddit.com') || host === 'redd.it' || host === 'v.redd.it') return 'reddit';
    if (host.endsWith('twitch.tv')) return 'twitch';
    if (host.endsWith('soundcloud.com')) return 'soundcloud';
    if (host.endsWith('pinterest.com') || host === 'pin.it') return 'pinterest';
    if (host.endsWith('dailymotion.com') || host === 'dai.ly') return 'dailymotion';

    if (/\.(mp4|webm|mkv|mov|m4v|mp3|m4a|wav|ogg|flac|aac|m3u8|jpg|jpeg|png|webp)$/i.test(pathname)) {
      return 'direct';
    }
    return 'other';
  } catch {
    return 'other';
  }
}

async function safeFetch(
  rawUrl: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = await validatePublicHttpUrl(rawUrl);
  let response: Response | null = null;
  const timeoutMs = init.timeoutMs ?? INSPECT_TIMEOUT_MS;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    response = await fetch(currentUrl.toString(), {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) throw new Error('Redirect response missing Location header');
      if (hop === MAX_REDIRECTS) throw new Error('Too many redirects');
      const nextResolved = new URL(loc, currentUrl).toString();
      currentUrl = await validatePublicHttpUrl(nextResolved);
      continue;
    }
    break;
  }

  if (!response) {
    throw new Error('No HTTP response received');
  }
  return { response, finalUrl: currentUrl.toString() };
}

async function readResponseTextCapped(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('Response exceeded safety byte limit');
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\\u0026/g, '&')
    .replace(/\\\//g, '/');
}

function sanitizeDownloadFilename(rawTitle: string, ext: string): string {
  const withoutExt = rawTitle.replace(
    /\.(mp4|webm|mkv|mov|m4v|mp3|m4a|wav|ogg|flac|aac|jpg|jpeg|png|webp|m3u8)$/i,
    ''
  );
  const cleaned = withoutExt
    .replace(/[\r\n\0]/g, ' ')
    .replace(/[^a-zA-Z0-9._\-\s\u0600-\u06FF]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 72);
  const safeBase = cleaned || 'fikralab-media';
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
  return `${safeBase}.${safeExt}`;
}

export function formatContentDispositionAttachment(rawFilename: string): string {
  const safeUtf8 = rawFilename.replace(/[\r\n\0"\\;]/g, '').trim() || 'fikralab-media.bin';
  const asciiFallback =
    safeUtf8
      .replace(/[^\x20-\x7E]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '') || 'fikralab-media.bin';
  const encodedUtf8 = encodeURIComponent(safeUtf8).replace(
    /['()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`;
}

async function resolveValidatedHttpRedirects(rawUrl: string): Promise<string> {
  let currentUrl = await validatePublicHttpUrl(rawUrl);
  for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
    try {
      const response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(6000),
        headers: {
          ...DEFAULT_BROWSER_HEADERS,
          Range: 'bytes=0-0',
        },
      });
      try {
        await response.body?.cancel();
      } catch {
        // ignore cancel failures
      }
      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get('location');
        if (!loc) throw new Error('Redirect response missing Location header');
        currentUrl = await validatePublicHttpUrl(new URL(loc, currentUrl).toString());
        continue;
      }
      return currentUrl.toString();
    } catch (err) {
      if (err instanceof Error && /(private|reserved|blocked|invalid url|http:\/\/|embedded credentials|redirect)/i.test(err.message)) {
        throw err;
      }
      return currentUrl.toString();
    }
  }
  return currentUrl.toString();
}

function extractYoutubeVideoId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.replace(/^www\./, '') === 'youtu.be') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const vParam = u.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
    const pathMatch = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{11})/);
    return pathMatch ? pathMatch[1] : null;
  } catch {
    return null;
  }
}

function extractMetaTag(html: string, names: string[]): string | undefined {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      'i'
    );
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      'i'
    );
    const m = html.match(re1) || html.match(re2);
    if (m?.[1]) return decodeHtmlEntities(m[1].trim());
  }
  return undefined;
}

function extractJsonArrayMatches(html: string, keyRegex: RegExp): string[] {
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = keyRegex.exec(html)) !== null) {
    if (match[1]) {
      const candidate = decodeHtmlEntities(match[1]);
      if (/^https?:\/\//i.test(candidate) && !results.includes(candidate)) {
        results.push(candidate);
      }
    }
  }
  return results;
}

const DEFAULT_BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

async function tryYtDlpInspect(canonicalUrl: string): Promise<{
  title?: string;
  author?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  streams: InternalMediaStream[];
} | null> {
  const ytdlp = await getYtDlpPath();
  if (!ytdlp) return null;

  try {
    const { stdout } = await execFileAsync(
      ytdlp,
      ['-J', '--no-playlist', '--no-warnings', '--', canonicalUrl],
      { timeout: 15000, maxBuffer: 6 * 1024 * 1024 }
    );
    const info = JSON.parse(stdout) as {
      title?: string;
      uploader?: string;
      channel?: string;
      duration?: number;
      thumbnail?: string;
      width?: number;
      height?: number;
      formats?: Array<{
        url?: string;
        ext?: string;
        height?: number;
        width?: number;
        vcodec?: string;
        acodec?: string;
        filesize?: number;
        filesize_approx?: number;
        abr?: number;
      }>;
    };

    const rawFormats = Array.isArray(info.formats) ? info.formats : [];
    const streams: InternalMediaStream[] = [];
    const muxed = rawFormats
      .filter((f) => f.url && f.vcodec && f.vcodec !== 'none' && f.acodec && f.acodec !== 'none')
      .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));

    const bestAudio = rawFormats
      .filter((f) => f.url && (!f.vcodec || f.vcodec === 'none') && f.acodec && f.acodec !== 'none')
      .sort((a, b) => (b.abr ?? 0) - (a.abr ?? 0))[0];

    const videoOnly = rawFormats
      .filter((f) => f.url && f.vcodec && f.vcodec !== 'none' && (!f.acodec || f.acodec === 'none') && f.ext === 'mp4')
      .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));

    const seenHeights = new Set<number>();
    for (const v of videoOnly) {
      if (!v.url || !bestAudio?.url || !v.height || seenHeights.has(v.height)) continue;
      if (v.height < 360) continue;
      seenHeights.add(v.height);
      streams.push({
        optionId: `yt_hd_${streams.length + 1}`,
        kind: 'video',
        nativeFormat: 'mp4',
        qualityLabel: `${v.height}p${v.height >= 1080 ? ' HD' : ''}`,
        watermarkFree: true,
        hasAudio: true,
        sizeBytes: (v.filesize || v.filesize_approx || 0) + (bestAudio.filesize || 0) || undefined,
        width: v.width ?? info.width,
        height: v.height ?? info.height,
        primaryUrl: v.url,
        companionAudioUrl: bestAudio.url,
      });
      if (streams.length >= 3) break;
    }

    for (const m of muxed) {
      if (!m.url) continue;
      const h = m.height || 0;
      if (h && seenHeights.has(h)) continue;
      if (h) seenHeights.add(h);
      streams.push({
        optionId: `yt_mux_${streams.length + 1}`,
        kind: 'video',
        nativeFormat: m.ext === 'webm' ? 'webm' : 'mp4',
        qualityLabel: h ? `${h}p` : 'Standard',
        watermarkFree: true,
        hasAudio: true,
        sizeBytes: m.filesize || m.filesize_approx,
        width: m.width ?? info.width,
        height: m.height ?? info.height,
        primaryUrl: m.url,
      });
      if (streams.length >= 5) break;
    }

    if (bestAudio?.url) {
      streams.push({
        optionId: 'yt_audio_best',
        kind: 'audio',
        nativeFormat: bestAudio.ext === 'webm' ? 'webm' : 'm4a',
        qualityLabel: bestAudio.abr ? `${Math.round(bestAudio.abr)} kbps` : 'High Quality Audio',
        watermarkFree: true,
        hasAudio: true,
        sizeBytes: bestAudio.filesize || bestAudio.filesize_approx,
        primaryUrl: bestAudio.url,
      });
    }

    return {
      title: info.title,
      author: info.uploader || info.channel,
      durationSec: typeof info.duration === 'number' ? Math.round(info.duration) : undefined,
      thumbnailUrl: info.thumbnail,
      width: info.width,
      height: info.height,
      streams,
    };
  } catch {
    return null;
  }
}

async function resolveTikTok(canonicalUrl: string): Promise<{
  title: string;
  author?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  streams: InternalMediaStream[];
}> {
  const streams: InternalMediaStream[] = [];
  let title = 'TikTok Video';
  let author: string | undefined;
  let durationSec: number | undefined;
  let thumbnailUrl: string | undefined;

  try {
    const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(canonicalUrl)}&hd=1`;
    const { response } = await safeFetch(apiUrl, {
      headers: {
        ...DEFAULT_BROWSER_HEADERS,
        Accept: 'application/json',
      },
    });
    if (response.ok) {
      const payload = (await response.json()) as {
        code?: number;
        data?: {
          title?: string;
          duration?: number;
          width?: number;
          height?: number;
          cover?: string;
          origin_cover?: string;
          hdplay?: string;
          hd_size?: number;
          play?: string;
          size?: number;
          wmplay?: string;
          wm_size?: number;
          music?: string;
          music_info?: { title?: string; author?: string };
          author?: { nickname?: string; unique_id?: string };
          images?: string[];
        };
      };

      const d = payload?.data;
      if (payload?.code === 0 && d) {
        if (d.title) title = d.title.trim();
        author = d.author?.nickname || d.author?.unique_id;
        if (typeof d.duration === 'number' && d.duration > 0) durationSec = Math.round(d.duration);
        thumbnailUrl = d.origin_cover || d.cover;
        const ttW = typeof d.width === 'number' && d.width > 0 ? d.width : undefined;
        const ttH = typeof d.height === 'number' && d.height > 0 ? d.height : undefined;

        if (d.hdplay) {
          streams.push({
            optionId: 'tt_hd_nowm',
            kind: 'video',
            nativeFormat: 'mp4',
            qualityLabel: '1080p HD · No Watermark',
            watermarkFree: true,
            hasAudio: true,
            sizeBytes: d.hd_size,
            width: ttW,
            height: ttH,
            note: 'Clean HD stream without TikTok watermark',
            primaryUrl: d.hdplay,
          });
        }
        if (d.play && d.play !== d.hdplay) {
          streams.push({
            optionId: 'tt_sd_nowm',
            kind: 'video',
            nativeFormat: 'mp4',
            qualityLabel: '720p · No Watermark',
            watermarkFree: true,
            hasAudio: true,
            sizeBytes: d.size,
            width: ttW,
            height: ttH,
            note: 'Standard stream without TikTok watermark',
            primaryUrl: d.play,
          });
        }
        if (d.wmplay) {
          streams.push({
            optionId: 'tt_wm',
            kind: 'video',
            nativeFormat: 'mp4',
            qualityLabel: 'Standard · With Watermark',
            watermarkFree: false,
            hasAudio: true,
            sizeBytes: d.wm_size,
            width: ttW,
            height: ttH,
            primaryUrl: d.wmplay,
          });
        }
        if (d.music) {
          streams.push({
            optionId: 'tt_audio',
            kind: 'audio',
            nativeFormat: 'mp3',
            qualityLabel: 'Original Sound · Audio',
            watermarkFree: true,
            hasAudio: true,
            primaryUrl: d.music,
          });
        }
        if (Array.isArray(d.images) && d.images.length > 0 && streams.length === 0) {
          d.images.slice(0, 6).forEach((imgUrl, idx) => {
            streams.push({
              optionId: `tt_img_${idx + 1}`,
              kind: 'image',
              nativeFormat: 'jpg',
              qualityLabel: `Slide ${idx + 1} · Original`,
              watermarkFree: true,
              hasAudio: false,
              primaryUrl: imgUrl,
            });
          });
        }
      }
    }
  } catch {
    // Fallback below
  }

  if (streams.length === 0) {
    const { response, finalUrl } = await safeFetch(canonicalUrl, { headers: DEFAULT_BROWSER_HEADERS });
    if (response.ok) {
      const html = await readResponseTextCapped(response, MAX_INSPECT_HTML_BYTES);
      title = extractMetaTag(html, ['og:title', 'twitter:title']) || title;
      thumbnailUrl = thumbnailUrl || extractMetaTag(html, ['og:image', 'twitter:image']);
      const rehydrationMatch = html.match(
        /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i
      );
      if (rehydrationMatch?.[1]) {
        const urls = extractJsonArrayMatches(
          rehydrationMatch[1],
          /"(?:playAddr|downloadAddr|UrlList)":\s*"?(https?:[^"\\]+)"?/gi
        );
        if (urls[0]) {
          streams.push({
            optionId: 'tt_html_1',
            kind: 'video',
            nativeFormat: 'mp4',
            qualityLabel: 'HD Video · No Watermark',
            watermarkFree: true,
            hasAudio: true,
            primaryUrl: urls[0],
            headers: { Referer: finalUrl },
          });
        }
      }
    }
  }

  return { title, author, durationSec, thumbnailUrl, streams };
}

async function resolveVimeo(canonicalUrl: string): Promise<{
  title: string;
  author?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  streams: InternalMediaStream[];
}> {
  const match = canonicalUrl.match(/vimeo\.com\/(?:video\/|.*\/)?(\d{5,12})/i);
  const clipId = match?.[1];
  const streams: InternalMediaStream[] = [];
  let title = 'Vimeo Video';
  let author: string | undefined;
  let durationSec: number | undefined;
  let thumbnailUrl: string | undefined;

  if (clipId) {
    try {
      const { response } = await safeFetch(`https://player.vimeo.com/video/${clipId}/config`, {
        headers: {
          ...DEFAULT_BROWSER_HEADERS,
          Referer: 'https://vimeo.com/',
        },
      });
      if (response.ok) {
        const cfg = (await response.json()) as {
          video?: {
            title?: string;
            duration?: number;
            owner?: { name?: string };
            thumbs?: Record<string, string>;
          };
          request?: {
            files?: {
              progressive?: Array<{
                url?: string;
                quality?: string;
                width?: number;
                height?: number;
                mime?: string;
              }>;
              hls?: { cdns?: Record<string, { url?: string }>; default_cdn?: string };
            };
          };
        };

        if (cfg.video?.title) title = cfg.video.title;
        if (cfg.video?.owner?.name) author = cfg.video.owner.name;
        if (typeof cfg.video?.duration === 'number') durationSec = Math.round(cfg.video.duration);
        const thumbs = cfg.video?.thumbs;
        if (thumbs) {
          thumbnailUrl = thumbs['1280'] || thumbs['960'] || thumbs['640'] || thumbs.base;
        }

        const prog = Array.isArray(cfg.request?.files?.progressive)
          ? [...cfg.request!.files!.progressive!]
          : [];
        prog.sort((a, b) => (b.height ?? 0) - (a.height ?? 0));
        for (const p of prog) {
          if (!p.url) continue;
          streams.push({
            optionId: `vimeo_${p.quality || streams.length + 1}`,
            kind: 'video',
            nativeFormat: 'mp4',
            qualityLabel: p.height ? `${p.height}p${p.height >= 1080 ? ' HD' : ''}` : p.quality || 'HD',
            watermarkFree: true,
            hasAudio: true,
            width: p.width,
            height: p.height,
            primaryUrl: p.url,
          });
        }

        if (streams.length === 0 && cfg.request?.files?.hls?.cdns) {
          const def = cfg.request.files.hls.default_cdn;
          const hlsUrl =
            (def && cfg.request.files.hls.cdns[def]?.url) ||
            Object.values(cfg.request.files.hls.cdns)[0]?.url;
          if (hlsUrl) {
            streams.push({
              optionId: 'vimeo_hls',
              kind: 'video',
              nativeFormat: 'm3u8',
              qualityLabel: 'HD Stream (Auto)',
              watermarkFree: true,
              hasAudio: true,
              primaryUrl: hlsUrl,
              requiresTranscode: true,
            });
          }
        }
      }
    } catch {
      // fallback below
    }
  }

  return { title, author, durationSec, thumbnailUrl, streams };
}

async function resolveTwitter(canonicalUrl: string): Promise<{
  title: string;
  author?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  streams: InternalMediaStream[];
}> {
  const { finalUrl } = await safeFetch(canonicalUrl, {
    method: 'HEAD',
    headers: DEFAULT_BROWSER_HEADERS,
  }).catch(() => ({ finalUrl: canonicalUrl }));

  const idMatch = finalUrl.match(/status\/(\d{10,25})/i);
  const statusId = idMatch?.[1];
  const streams: InternalMediaStream[] = [];
  let title = 'X / Twitter Post';
  let author: string | undefined;
  let durationSec: number | undefined;
  let thumbnailUrl: string | undefined;

  if (statusId) {
    for (const endpoint of [
      `https://api.fxtwitter.com/i/status/${statusId}`,
      `https://api.vxtwitter.com/i/status/${statusId}`,
    ]) {
      try {
        const { response } = await safeFetch(endpoint, {
          timeoutMs: 6500,
          headers: { ...DEFAULT_BROWSER_HEADERS, Accept: 'application/json' },
        });
        if (!response.ok) continue;
        const json = (await response.json()) as {
          tweet?: {
            text?: string;
            author?: { name?: string; screen_name?: string };
            media?: {
              videos?: Array<{
                url?: string;
                thumbnail_url?: string;
                duration?: number;
                width?: number;
                height?: number;
              }>;
              photos?: Array<{ url?: string; width?: number; height?: number }>;
            };
          };
          text?: string;
          user_name?: string;
          user_screen_name?: string;
          media_extended?: Array<{
            type?: string;
            url?: string;
            thumbnail_url?: string;
            duration_millis?: number;
            size?: { width?: number; height?: number };
          }>;
        };

        if (json.tweet) {
          if (json.tweet.text) title = json.tweet.text.slice(0, 120);
          author = json.tweet.author?.name || json.tweet.author?.screen_name;
          const vids = json.tweet.media?.videos ?? [];
          vids.forEach((v, idx) => {
            if (!v.url) return;
            if (!thumbnailUrl && v.thumbnail_url) thumbnailUrl = v.thumbnail_url;
            if (!durationSec && v.duration) durationSec = Math.round(v.duration);
            streams.push({
              optionId: `x_vid_${idx + 1}`,
              kind: 'video',
              nativeFormat: 'mp4',
              qualityLabel: v.height ? `${v.height}p HD · No Watermark` : 'HD MP4 · No Watermark',
              watermarkFree: true,
              hasAudio: true,
              width: v.width,
              height: v.height,
              primaryUrl: v.url,
            });
          });
          const photos = json.tweet.media?.photos ?? [];
          if (streams.length === 0) {
            photos.forEach((p, idx) => {
              if (!p.url) return;
              if (!thumbnailUrl) thumbnailUrl = p.url;
              streams.push({
                optionId: `x_img_${idx + 1}`,
                kind: 'image',
                nativeFormat: 'jpg',
                qualityLabel: p.width && p.height ? `${p.width}×${p.height}` : 'Original Image',
                watermarkFree: true,
                hasAudio: false,
                width: p.width,
                height: p.height,
                primaryUrl: p.url,
              });
            });
          }
          if (streams.length > 0) break;
        } else if (Array.isArray(json.media_extended)) {
          if (json.text) title = json.text.slice(0, 120);
          author = json.user_name || json.user_screen_name;
          json.media_extended.forEach((m, idx) => {
            if (!m.url) return;
            const isVideo = m.type === 'video' || m.type === 'gif';
            if (!thumbnailUrl) thumbnailUrl = m.thumbnail_url || (!isVideo ? m.url : undefined);
            if (!durationSec && m.duration_millis) durationSec = Math.round(m.duration_millis / 1000);
            streams.push({
              optionId: `vx_${idx + 1}`,
              kind: isVideo ? 'video' : 'image',
              nativeFormat: isVideo ? 'mp4' : 'jpg',
              qualityLabel: isVideo ? 'HD MP4 · No Watermark' : 'Original Image',
              watermarkFree: true,
              hasAudio: m.type === 'video',
              width: m.size?.width,
              height: m.size?.height,
              primaryUrl: m.url,
            });
          });
          if (streams.length > 0) break;
        }
      } catch {
        // try next endpoint
      }
    }
  }

  return { title, author, durationSec, thumbnailUrl, streams };
}

async function resolveReddit(canonicalUrl: string): Promise<{
  title: string;
  author?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  streams: InternalMediaStream[];
}> {
  const { finalUrl } = await safeFetch(canonicalUrl, {
    method: 'GET',
    headers: DEFAULT_BROWSER_HEADERS,
  }).catch(() => ({ finalUrl: canonicalUrl }));

  const u = new URL(finalUrl);
  const cleanJsonUrl = `${u.origin}${u.pathname.replace(/\/+$/, '')}.json?raw_json=1`;
  const { response } = await safeFetch(cleanJsonUrl, {
    headers: { ...DEFAULT_BROWSER_HEADERS, Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Reddit returned HTTP ${response.status}`);
  }
  const listings = (await response.json()) as Array<{
    data?: {
      children?: Array<{
        data?: {
          title?: string;
          author?: string;
          thumbnail?: string;
          preview?: { images?: Array<{ source?: { url?: string } }> };
          secure_media?: {
            reddit_video?: {
              fallback_url?: string;
              hls_url?: string;
              duration?: number;
              height?: number;
              width?: number;
            };
          };
          url_overridden_by_dest?: string;
        };
      }>;
    };
  }>;

  const post = listings?.[0]?.data?.children?.[0]?.data;
  const title = post?.title || 'Reddit Media';
  const author = post?.author ? `u/${post.author}` : undefined;
  const previewThumb = post?.preview?.images?.[0]?.source?.url;
  const thumbnailUrl = previewThumb || (post?.thumbnail?.startsWith('http') ? post.thumbnail : undefined);
  const rv = post?.secure_media?.reddit_video;
  const streams: InternalMediaStream[] = [];

  if (rv?.fallback_url) {
    const cleanVideoUrl = rv.fallback_url.split('?')[0];
    const baseDir = cleanVideoUrl.slice(0, cleanVideoUrl.lastIndexOf('/'));
    let audioUrl: string | undefined;
    for (const candidateAudio of [
      `${baseDir}/DASH_AUDIO_128.mp4`,
      `${baseDir}/DASH_AUDIO_64.mp4`,
      `${baseDir}/DASH_audio.mp4`,
      `${baseDir}/audio`,
    ]) {
      try {
        const head = await safeFetch(candidateAudio, { method: 'HEAD', timeoutMs: 3000 });
        if (head.response.ok) {
          audioUrl = candidateAudio;
          break;
        }
      } catch {
        // continue checking
      }
    }

    streams.push({
      optionId: 'reddit_hd',
      kind: 'video',
      nativeFormat: 'mp4',
      qualityLabel: rv.height ? `${rv.height}p HD · No Watermark` : 'HD MP4 · No Watermark',
      watermarkFree: true,
      hasAudio: Boolean(audioUrl),
      width: rv.width,
      height: rv.height,
      primaryUrl: rv.fallback_url,
      companionAudioUrl: audioUrl,
      requiresTranscode: Boolean(audioUrl),
    });
  } else if (post?.url_overridden_by_dest && /\.(mp4|webm|jpg|jpeg|png|webp|gif)$/i.test(post.url_overridden_by_dest)) {
    const isVid = /\.(mp4|webm)$/i.test(post.url_overridden_by_dest);
    streams.push({
      optionId: 'reddit_direct',
      kind: isVid ? 'video' : 'image',
      nativeFormat: isVid ? 'mp4' : 'jpg',
      qualityLabel: 'Original',
      watermarkFree: true,
      hasAudio: isVid,
      primaryUrl: post.url_overridden_by_dest,
    });
  }

  return {
    title,
    author,
    durationSec: rv?.duration ? Math.round(rv.duration) : undefined,
    thumbnailUrl,
    streams,
  };
}

async function resolveYouTube(canonicalUrl: string): Promise<{
  title: string;
  author?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  streams: InternalMediaStream[];
  partialNotice?: string;
}> {
  const videoId = extractYoutubeVideoId(canonicalUrl);
  const ytDlpRes = await tryYtDlpInspect(canonicalUrl);
  if (ytDlpRes && ytDlpRes.streams.length > 0) {
    return {
      title: ytDlpRes.title || 'YouTube Video',
      author: ytDlpRes.author,
      durationSec: ytDlpRes.durationSec,
      thumbnailUrl: ytDlpRes.thumbnailUrl,
      streams: ytDlpRes.streams,
    };
  }

  let title = 'YouTube Video';
  let author: string | undefined;
  let durationSec: number | undefined;
  let thumbnailUrl = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : undefined;

  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
    const { response } = await safeFetch(oembedUrl, { timeoutMs: 5000 });
    if (response.ok) {
      const meta = (await response.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      if (meta.title) title = meta.title;
      if (meta.author_name) author = meta.author_name;
      if (meta.thumbnail_url) thumbnailUrl = meta.thumbnail_url;
    }
  } catch {
    // ignore oembed failure
  }

  const streams: InternalMediaStream[] = [];
  if (videoId) {
    const clients = [
      {
        clientName: 'IOS',
        clientVersion: '19.29.1',
        ua: 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)',
      },
      {
        clientName: 'ANDROID_VR',
        clientVersion: '1.56.21',
        ua: 'com.google.android.apps.youtube.vr.oculus/1.56.21 (Linux; U; Android 12L; Quest 3 Build/SQ3A.220605.009.A1)',
      },
    ];

    for (const c of clients) {
      try {
        const { response } = await safeFetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
          method: 'POST',
          timeoutMs: 6500,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': c.ua,
          },
          body: JSON.stringify({
            videoId,
            context: { client: { clientName: c.clientName, clientVersion: c.clientVersion, hl: 'en', gl: 'US' } },
          }),
        });
        if (!response.ok) continue;
        const player = (await response.json()) as {
          videoDetails?: { title?: string; author?: string; lengthSeconds?: string };
          streamingData?: {
            formats?: Array<{
              url?: string;
              mimeType?: string;
              qualityLabel?: string;
              width?: number;
              height?: number;
              contentLength?: string;
            }>;
            adaptiveFormats?: Array<{
              url?: string;
              mimeType?: string;
              qualityLabel?: string;
              width?: number;
              height?: number;
              bitrate?: number;
              contentLength?: string;
            }>;
          };
        };

        if (player.videoDetails?.title) title = player.videoDetails.title;
        if (player.videoDetails?.author) author = player.videoDetails.author;
        if (player.videoDetails?.lengthSeconds) {
          durationSec = Number(player.videoDetails.lengthSeconds) || undefined;
        }

        const muxed = player.streamingData?.formats ?? [];
        const adaptive = player.streamingData?.adaptiveFormats ?? [];
        const bestAudio = adaptive
          .filter((f) => f.url && f.mimeType?.startsWith('audio/'))
          .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];

        const adaptiveVideos = adaptive
          .filter((f) => f.url && f.mimeType?.includes('video/mp4') && (f.height ?? 0) >= 480)
          .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));

        const seenH = new Set<number>();
        for (const v of adaptiveVideos) {
          if (!v.url || !bestAudio?.url || !v.height || seenH.has(v.height)) continue;
          seenH.add(v.height);
          streams.push({
            optionId: `yt_av_${streams.length + 1}`,
            kind: 'video',
            nativeFormat: 'mp4',
            qualityLabel: `${v.height}p${v.height >= 1080 ? ' HD' : ''}`,
            watermarkFree: true,
            hasAudio: true,
            width: v.width,
            height: v.height,
            primaryUrl: v.url,
            companionAudioUrl: bestAudio.url,
            requiresTranscode: true,
          });
          if (streams.length >= 3) break;
        }

        for (const m of muxed) {
          if (!m.url) continue;
          streams.push({
            optionId: `yt_m_${streams.length + 1}`,
            kind: 'video',
            nativeFormat: m.mimeType?.includes('webm') ? 'webm' : 'mp4',
            qualityLabel: m.qualityLabel || (m.height ? `${m.height}p` : 'Standard'),
            watermarkFree: true,
            hasAudio: true,
            width: m.width,
            height: m.height,
            sizeBytes: m.contentLength ? Number(m.contentLength) : undefined,
            primaryUrl: m.url,
          });
        }

        if (bestAudio?.url) {
          streams.push({
            optionId: 'yt_aud',
            kind: 'audio',
            nativeFormat: bestAudio.mimeType?.includes('webm') ? 'webm' : 'm4a',
            qualityLabel: bestAudio.bitrate ? `${Math.round(bestAudio.bitrate / 1000)} kbps` : 'Audio Stream',
            watermarkFree: true,
            hasAudio: true,
            sizeBytes: bestAudio.contentLength ? Number(bestAudio.contentLength) : undefined,
            primaryUrl: bestAudio.url,
          });
        }
        if (streams.length > 0) break;
      } catch {
        // try next client
      }
    }
  }

  let partialNotice: string | undefined;
  if (streams.length === 0) {
    if (thumbnailUrl) {
      streams.push({
        optionId: 'yt_thumb_hq',
        kind: 'image',
        nativeFormat: 'jpg',
        qualityLabel: 'Thumbnail · High Quality',
        watermarkFree: true,
        hasAudio: false,
        primaryUrl: thumbnailUrl,
      });
    }
    partialNotice =
      'YouTube temporarily challenged this server IP for video stream extraction. Thumbnail download works immediately; install yt-dlp or use FikraLab Desktop on your local connection for direct YouTube MP4/MP3 streams.';
  }

  return { title, author, durationSec, thumbnailUrl, streams, partialNotice };
}

async function resolveGenericOrSocialHtml(canonicalUrl: string, platform: MediaPlatformId): Promise<{
  title: string;
  author?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  streams: InternalMediaStream[];
  partialNotice?: string;
}> {
  const { response, finalUrl } = await safeFetch(canonicalUrl, {
    headers: DEFAULT_BROWSER_HEADERS,
  });

  if (!response.ok) {
    throw new Error(`Source returned HTTP ${response.status}`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const contentLengthHeader = Number(response.headers.get('content-length') || 0);
  const contentLength = Number.isFinite(contentLengthHeader) && contentLengthHeader > 0 ? contentLengthHeader : undefined;

  if (
    contentType.startsWith('video/') ||
    contentType.startsWith('audio/') ||
    contentType.startsWith('image/') ||
    contentType.includes('mpegurl')
  ) {
    try {
      await response.body?.cancel();
    } catch {
      // ignore cancel errors
    }
    const extFromPath = path.extname(new URL(finalUrl).pathname).replace(/^\./, '').toLowerCase();
    const isHls = contentType.includes('mpegurl') || extFromPath === 'm3u8';
    const isAudio = contentType.startsWith('audio/');
    const isImage = contentType.startsWith('image/');
    const kind: MediaPrimaryKind = isImage ? 'image' : isAudio ? 'audio' : 'video';
    const nativeFmt = isHls
      ? 'm3u8'
      : extFromPath || (isImage ? 'jpg' : isAudio ? 'mp3' : 'mp4');

    return {
      title: decodeURIComponent(path.basename(new URL(finalUrl).pathname) || 'Direct Media'),
      streams: [
        {
          optionId: 'direct_1',
          kind,
          nativeFormat: nativeFmt,
          qualityLabel: isHls ? 'HLS Stream' : 'Original Quality',
          watermarkFree: true,
          hasAudio: !isImage,
          sizeBytes: contentLength,
          primaryUrl: finalUrl,
          requiresTranscode: isHls,
        },
      ],
    };
  }

  const html = await readResponseTextCapped(response, MAX_INSPECT_HTML_BYTES);
  const title =
    extractMetaTag(html, ['og:title', 'twitter:title']) ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() ||
    `${platform} Media`;
  const author = extractMetaTag(html, ['og:site_name', 'author', 'twitter:creator']);
  const thumbnailUrl = extractMetaTag(html, ['og:image:secure_url', 'og:image', 'twitter:image']);

  const metaWidth =
    Number(extractMetaTag(html, ['og:video:width', 'twitter:player:width', 'og:image:width']) || 0) ||
    Number(html.match(/"(?:original_width|video_width|width)"\s*:\s*(\d{2,4})/)?.[1] || 0) ||
    undefined;
  const metaHeight =
    Number(extractMetaTag(html, ['og:video:height', 'twitter:player:height', 'og:image:height']) || 0) ||
    Number(html.match(/"(?:original_height|video_height|height)"\s*:\s*(\d{2,4})/)?.[1] || 0) ||
    undefined;

  const candidateVideoUrls: string[] = [];
  const ogVid = extractMetaTag(html, ['og:video:secure_url', 'og:video:url', 'og:video', 'twitter:player:stream']);
  if (ogVid && /^https?:\/\//i.test(ogVid) && !/\.(html|php)$/i.test(ogVid)) {
    candidateVideoUrls.push(ogVid);
  }

  for (const extra of extractJsonArrayMatches(
    html,
    /"(?:browser_native_hd_url|playable_url_quality_hd|hd_src|sd_src|playable_url|browser_native_sd_url|video_url|contentUrl|mp4Url|fallback_url)"\s*:\s*"(https?:[^"]+)"/gi
  )) {
    if (!candidateVideoUrls.includes(extra)) candidateVideoUrls.push(extra);
  }

  const sourceTagMatches = extractJsonArrayMatches(
    html,
    /<(?:video|source)[^>]+src=["'](https?:[^"']+)["']/gi
  );
  for (const srcUrl of sourceTagMatches) {
    if (!candidateVideoUrls.includes(srcUrl)) candidateVideoUrls.push(srcUrl);
  }

  const audioUrl =
    extractMetaTag(html, ['og:audio:secure_url', 'og:audio']) ||
    extractJsonArrayMatches(html, /<(?:audio|source)[^>]+src=["'](https?:[^"']+\.(?:mp3|m4a|wav|ogg|aac)[^"']*)["']/gi)[0];

  const streams: InternalMediaStream[] = [];
  candidateVideoUrls.slice(0, 4).forEach((vUrl, idx) => {
    const isHls = /\.m3u8(\?|$)/i.test(vUrl);
    streams.push({
      optionId: `web_vid_${idx + 1}`,
      kind: 'video',
      nativeFormat: isHls ? 'm3u8' : /\.webm(\?|$)/i.test(vUrl) ? 'webm' : 'mp4',
      qualityLabel: idx === 0 ? 'HD · No Watermark' : `Stream ${idx + 1}`,
      watermarkFree: true,
      hasAudio: true,
      width: metaWidth,
      height: metaHeight,
      primaryUrl: vUrl,
      requiresTranscode: isHls,
    });
  });

  if (audioUrl) {
    streams.push({
      optionId: 'web_aud_1',
      kind: 'audio',
      nativeFormat: /\.m4a(\?|$)/i.test(audioUrl) ? 'm4a' : 'mp3',
      qualityLabel: 'Audio Stream',
      watermarkFree: true,
      hasAudio: true,
      primaryUrl: audioUrl,
    });
  }

  let partialNotice: string | undefined;
  if (streams.length === 0 && thumbnailUrl) {
    streams.push({
      optionId: 'web_img_cover',
      kind: 'image',
      nativeFormat: 'jpg',
      qualityLabel: 'Cover / Preview Image',
      watermarkFree: true,
      hasAudio: false,
      width: metaWidth,
      height: metaHeight,
      primaryUrl: thumbnailUrl,
    });
    partialNotice =
      'This post requires a logged-in browser session or blocked direct video scraping. Preview cover image was extracted and is ready to download.';
  }

  return { title, author, thumbnailUrl, streams, partialNotice };
}

export async function inspectMediaLink(rawInput: string): Promise<MediaInspectResponse> {
  try {
    const extractedUrl = extractUrlFromShareText(rawInput);
    if (!extractedUrl) {
      return { ok: false, error: 'Please paste a valid media link or share text containing a URL.' };
    }

    const validatedUrl = (await validatePublicHttpUrl(extractedUrl)).toString();
    const platform = detectPlatform(validatedUrl);
    const ffmpegPath = await getFfmpegPath();

    let resolved: {
      title: string;
      author?: string;
      durationSec?: number;
      thumbnailUrl?: string;
      streams: InternalMediaStream[];
      partialNotice?: string;
    };

    if (platform === 'tiktok') {
      resolved = await resolveTikTok(validatedUrl);
    } else if (platform === 'youtube') {
      resolved = await resolveYouTube(validatedUrl);
    } else if (platform === 'vimeo') {
      resolved = await resolveVimeo(validatedUrl);
    } else if (platform === 'twitter') {
      resolved = await resolveTwitter(validatedUrl);
      if (resolved.streams.length === 0) {
        resolved = await resolveGenericOrSocialHtml(validatedUrl, platform);
      }
    } else if (platform === 'reddit') {
      resolved = await resolveReddit(validatedUrl);
    } else {
      const ytdlpFallback = platform !== 'direct' ? await tryYtDlpInspect(validatedUrl) : null;
      if (ytdlpFallback && ytdlpFallback.streams.length > 0) {
        resolved = {
          title: ytdlpFallback.title || `${platform} Media`,
          author: ytdlpFallback.author,
          durationSec: ytdlpFallback.durationSec,
          thumbnailUrl: ytdlpFallback.thumbnailUrl,
          streams: ytdlpFallback.streams,
        };
      } else {
        resolved = await resolveGenericOrSocialHtml(validatedUrl, platform);
      }
    }

    // Add thumbnail download option if a thumbnail exists and we have video/audio streams
    if (resolved.thumbnailUrl && !resolved.streams.some((s) => s.kind === 'image')) {
      resolved.streams.push({
        optionId: 'thumb_cover',
        kind: 'image',
        nativeFormat: 'jpg',
        qualityLabel: 'Thumbnail / Cover',
        watermarkFree: true,
        hasAudio: false,
        primaryUrl: resolved.thumbnailUrl,
      });
    }

    if (resolved.streams.length === 0) {
      return {
        ok: false,
        platform,
        sourceUrl: validatedUrl,
        error:
          resolved.partialNotice ||
          'No downloadable public media streams were found at that link. Check that the post is public or try a direct media URL.',
      };
    }

    const hasVideo = resolved.streams.some((s) => s.kind === 'video');
    const hasAudio = resolved.streams.some((s) => s.kind === 'audio');
    const mediaKind: MediaPrimaryKind = hasVideo ? 'video' : hasAudio ? 'audio' : 'image';

    const availableFormats: MediaTargetFormat[] = [];
    if (hasVideo) {
      if (ffmpegPath) {
        availableFormats.push(...VIDEO_TARGET_FORMATS, ...AUDIO_TARGET_FORMATS);
      } else {
        availableFormats.push('mp4');
      }
    } else if (hasAudio) {
      if (ffmpegPath) {
        availableFormats.push(...AUDIO_TARGET_FORMATS);
      } else {
        availableFormats.push('mp3');
      }
    }
    if (resolved.streams.some((s) => s.kind === 'image') || resolved.thumbnailUrl) {
      if (ffmpegPath) {
        availableFormats.push(...IMAGE_TARGET_FORMATS);
      } else {
        availableFormats.push('jpg');
      }
    }

    pruneCache();
    const inspectId = crypto.randomUUID();
    const streamMap = new Map<string, InternalMediaStream>();
    for (const s of resolved.streams) {
      streamMap.set(s.optionId, s);
    }

    inspectCache.set(inspectId, {
      createdAt: Date.now(),
      title: resolved.title,
      platform,
      mediaKind,
      thumbnailUrl: resolved.thumbnailUrl,
      streams: streamMap,
    });

    const publicOptions: PublicMediaOption[] = resolved.streams.map((s) => ({
      optionId: s.optionId,
      kind: s.kind,
      nativeFormat: s.nativeFormat,
      qualityLabel: s.qualityLabel,
      watermarkFree: s.watermarkFree,
      hasAudio: s.hasAudio,
      sizeBytes: s.sizeBytes,
      width: s.width,
      height: s.height,
      note: s.note,
    }));

    const primaryWithDims =
      resolved.streams.find((s) => s.kind === 'video' && s.width && s.height) ??
      resolved.streams.find((s) => s.width && s.height);

    const detectedWidth = primaryWithDims?.width;
    const detectedHeight = primaryWithDims?.height;
    let orientation: MediaOrientation | undefined;
    if (detectedWidth && detectedHeight) {
      const ratio = detectedWidth / detectedHeight;
      orientation = ratio < 0.9 ? 'portrait' : ratio > 1.1 ? 'landscape' : 'square';
    } else if (/youtube\.com\/shorts\/|instagram\.com\/reels?\/|facebook\.com\/reel\//i.test(validatedUrl)) {
      orientation = 'portrait';
    }

    return {
      ok: true,
      inspectId,
      sourceUrl: validatedUrl,
      platform,
      mediaKind,
      title: resolved.title,
      author: resolved.author,
      durationSec: resolved.durationSec,
      width: detectedWidth,
      height: detectedHeight,
      orientation,
      thumbnailUrl: resolved.thumbnailUrl,
      watermarkFreeAvailable: resolved.streams.some((s) => s.watermarkFree && s.kind === 'video'),
      availableFormats: Array.from(new Set(availableFormats)),
      options: publicOptions,
      partialNotice: resolved.partialNotice,
      ffmpegAvailable: Boolean(ffmpegPath),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to inspect media URL',
    };
  }
}

function getMimeForMediaFormat(format: MediaTargetFormat): string {
  const map: Record<MediaTargetFormat, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mkv: 'video/x-matroska',
    mov: 'video/quicktime',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    flac: 'audio/flac',
    aac: 'audio/aac',
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };
  return map[format] || 'application/octet-stream';
}

function buildFfmpegArgs(params: {
  inputUrl: string;
  companionAudioUrl?: string;
  targetFormat: MediaTargetFormat;
  outputPath: string;
}): string[] {
  const { inputUrl, companionAudioUrl, targetFormat, outputPath } = params;
  const args: string[] = [
    '-y',
    '-loglevel',
    'error',
    '-protocol_whitelist',
    'http,https,tcp,tls,crypto',
    '-i',
    inputUrl,
  ];

  if (companionAudioUrl) {
    args.push(
      '-protocol_whitelist',
      'http,https,tcp,tls,crypto',
      '-i',
      companionAudioUrl,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0?'
    );
  }

  // Enforce max output duration (15 min) and file size (250 MB)
  args.push('-t', '900', '-fs', String(MAX_MEDIA_BYTES));

  if (targetFormat === 'mp3') {
    args.push('-vn', '-c:a', 'libmp3lame', '-b:a', '320k', outputPath);
  } else if (targetFormat === 'm4a') {
    args.push('-vn', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', outputPath);
  } else if (targetFormat === 'aac') {
    args.push('-vn', '-c:a', 'aac', '-b:a', '256k', '-f', 'adts', outputPath);
  } else if (targetFormat === 'wav') {
    args.push('-vn', '-c:a', 'pcm_s16le', outputPath);
  } else if (targetFormat === 'ogg') {
    args.push('-vn', '-c:a', 'libvorbis', '-q:a', '6', outputPath);
  } else if (targetFormat === 'flac') {
    args.push('-vn', '-c:a', 'flac', outputPath);
  } else if (targetFormat === 'mp4') {
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', outputPath);
  } else if (targetFormat === 'mov') {
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-b:a', '192k', '-f', 'mov', outputPath);
  } else if (targetFormat === 'webm') {
    args.push('-c:v', 'libvpx', '-b:v', '1500k', '-c:a', 'libvorbis', '-f', 'webm', outputPath);
  } else if (targetFormat === 'mkv') {
    args.push('-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-f', 'matroska', outputPath);
  } else if (targetFormat === 'jpg') {
    args.push('-frames:v', '1', '-q:v', '2', outputPath);
  } else if (targetFormat === 'png') {
    args.push('-frames:v', '1', outputPath);
  } else if (targetFormat === 'webp') {
    args.push('-frames:v', '1', '-q:v', '90', outputPath);
  } else {
    args.push(outputPath);
  }

  return args;
}

export async function fetchCachedThumbnail(inspectId: string): Promise<{
  ok: boolean;
  mimeType?: string;
  buffer?: Buffer;
}> {
  const entry = inspectCache.get(inspectId);
  if (!entry?.thumbnailUrl) {
    return { ok: false };
  }
  try {
    const validated = (await validatePublicHttpUrl(entry.thumbnailUrl)).toString();
    const { response } = await safeFetch(validated, {
      timeoutMs: 8000,
      headers: {
        ...DEFAULT_BROWSER_HEADERS,
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
    });
    if (!response.ok) return { ok: false };
    const ct = (response.headers.get('content-type') || 'image/jpeg').toLowerCase();
    if (!ct.startsWith('image/')) return { ok: false };
    const ab = await response.arrayBuffer();
    if (ab.byteLength > 8 * 1024 * 1024) return { ok: false };
    return { ok: true, mimeType: ct.split(';')[0], buffer: Buffer.from(ab) };
  } catch {
    return { ok: false };
  }
}

async function runFfmpegSafe(args: string[]): Promise<void> {
  const ffmpegPath = await getFfmpegPath();
  if (!ffmpegPath) {
    throw new Error('FFmpeg binary is not available on this host for format transcoding');
  }

  await new Promise<void>((resolve, reject) => {
    const child = spawn(ffmpegPath, args, {
      shell: false,
      stdio: ['ignore', 'ignore', 'pipe'],
    });

    let stderrText = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Media conversion timed out'));
    }, DOWNLOAD_TIMEOUT_MS);

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrText.length < 1500) {
        stderrText += chunk.toString('utf8');
      }
    });

    child.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderrText.trim() || `FFmpeg exited with code ${code}`));
    });
  });
}

export interface PreparedMediaDownload {
  ok: boolean;
  filename?: string;
  mimeType?: string;
  sizeBytes?: number;
  stream?: Readable;
  cleanup?: () => Promise<void>;
  error?: string;
}

const VALID_TARGET_FORMATS = new Set<MediaTargetFormat>([
  ...VIDEO_TARGET_FORMATS,
  ...AUDIO_TARGET_FORMATS,
  ...IMAGE_TARGET_FORMATS,
]);

export async function prepareMediaDownload(params: {
  inspectId: string;
  optionId: string;
  targetFormat: string;
}): Promise<PreparedMediaDownload> {
  const entry = inspectCache.get(params.inspectId);
  if (!entry) {
    return { ok: false, error: 'Media session expired. Please analyze the link again.' };
  }

  const streamSpec = entry.streams.get(params.optionId);
  if (!streamSpec) {
    return { ok: false, error: 'Selected quality stream not found.' };
  }

  const fmt = params.targetFormat.toLowerCase().trim() as MediaTargetFormat;
  if (!VALID_TARGET_FORMATS.has(fmt)) {
    return { ok: false, error: 'Unsupported target download format.' };
  }

  // Enforce logical media boundaries
  if (streamSpec.kind === 'image' && !IMAGE_TARGET_FORMATS.includes(fmt)) {
    return { ok: false, error: 'Image sources can only export to JPG, PNG, or WEBP.' };
  }
  if (streamSpec.kind === 'audio' && VIDEO_TARGET_FORMATS.includes(fmt)) {
    return { ok: false, error: 'Audio-only streams cannot be converted into video formats.' };
  }

  // Defense in depth: re-validate cached URLs right before fetch / ffmpeg
  const validatedPrimary = (await validatePublicHttpUrl(streamSpec.primaryUrl)).toString();
  const validatedAudio = streamSpec.companionAudioUrl
    ? (await validatePublicHttpUrl(streamSpec.companionAudioUrl)).toString()
    : undefined;

  const filename = sanitizeDownloadFilename(entry.title, fmt);
  const mimeType = getMimeForMediaFormat(fmt);

  const canDirectStream =
    !streamSpec.requiresTranscode &&
    !validatedAudio &&
    (streamSpec.nativeFormat === fmt || (streamSpec.nativeFormat === 'jpeg' && fmt === 'jpg'));

  if (canDirectStream) {
    const { response } = await safeFetch(validatedPrimary, {
      timeoutMs: DOWNLOAD_TIMEOUT_MS,
      headers: {
        ...DEFAULT_BROWSER_HEADERS,
        ...(streamSpec.headers || {}),
      },
    });
    if (!response.ok || !response.body) {
      return { ok: false, error: `Upstream media host returned HTTP ${response.status}` };
    }
    const len = Number(response.headers.get('content-length') || 0);
    if (len > MAX_MEDIA_BYTES) {
      await response.body.cancel();
      return { ok: false, error: 'Media file exceeds 250 MB safety limit.' };
    }

    const nodeStream = Readable.fromWeb(response.body as never);
    return {
      ok: true,
      filename,
      mimeType,
      sizeBytes: Number.isFinite(len) && len > 0 ? len : undefined,
      stream: nodeStream,
    };
  }

  const tempFile = path.join(os.tmpdir(), `fikralab-media-${crypto.randomUUID()}.${fmt}`);
  const cleanup = async () => {
    try {
      await fs.promises.unlink(tempFile);
    } catch {
      // ignore missing file
    }
  };

  try {
    const ffmpegPrimary = await resolveValidatedHttpRedirects(validatedPrimary);
    const ffmpegAudio = validatedAudio ? await resolveValidatedHttpRedirects(validatedAudio) : undefined;
    const args = buildFfmpegArgs({
      inputUrl: ffmpegPrimary,
      companionAudioUrl: ffmpegAudio,
      targetFormat: fmt,
      outputPath: tempFile,
    });
    await runFfmpegSafe(args);
    const stat = await fs.promises.stat(tempFile);
    if (!stat.size) {
      await cleanup();
      return { ok: false, error: 'Converted media output was empty.' };
    }
    const fileStream = fs.createReadStream(tempFile);
    return {
      ok: true,
      filename,
      mimeType,
      sizeBytes: stat.size,
      stream: fileStream,
      cleanup,
    };
  } catch (err) {
    await cleanup();
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to convert and download media',
    };
  }
}
