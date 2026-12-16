import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type DesktopMediaPlatform =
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

export interface DesktopMediaOption {
  optionId: string;
  kind: 'video' | 'audio' | 'image';
  nativeFormat: string;
  qualityLabel: string;
  watermarkFree: boolean;
  hasAudio: boolean;
  sizeBytes?: number;
  width?: number;
  height?: number;
  note?: string;
}

export interface DesktopMediaInspectResult {
  ok: boolean;
  inspectId?: string;
  sourceUrl?: string;
  platform?: DesktopMediaPlatform;
  mediaKind?: 'video' | 'audio' | 'image';
  title?: string;
  author?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  orientation?: 'portrait' | 'landscape' | 'square';
  thumbnailDataUrl?: string;
  watermarkFreeAvailable?: boolean;
  availableFormats?: string[];
  options?: DesktopMediaOption[];
  partialNotice?: string;
  ffmpegAvailable?: boolean;
  isLocalOffline?: boolean;
  error?: string;
}

interface CachedDesktopStream {
  optionId: string;
  kind: 'video' | 'audio' | 'image';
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
  isLocalFile?: boolean;
}

interface CachedDesktopInspect {
  createdAt: number;
  title: string;
  streams: Map<string, CachedDesktopStream>;
}

const MAX_REDIRECTS = 5;
const INSPECT_TIMEOUT_MS = 12000;
const DOWNLOAD_TIMEOUT_MS = 180000;
const MAX_INSPECT_HTML_BYTES = 4 * 1024 * 1024;
const MAX_MEDIA_BYTES = 250 * 1024 * 1024;
const CACHE_TTL_MS = 25 * 60 * 1000;

const VIDEO_FORMATS = ['mp4', 'webm', 'mkv', 'mov'];
const AUDIO_FORMATS = ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac'];
const IMAGE_FORMATS = ['jpg', 'png', 'webp'];
const VALID_FORMATS = new Set([...VIDEO_FORMATS, ...AUDIO_FORMATS, ...IMAGE_FORMATS]);

const desktopCache = new Map<string, CachedDesktopInspect>();

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

let ffmpegPathCache: string | null | undefined;
let ytdlpPathCache: string | null | undefined;

async function resolveBinary(candidates: string[], versionArg: string): Promise<string | null> {
  for (const candidate of candidates) {
    try {
      await execFileAsync(candidate, [versionArg], { timeout: 2500 });
      return candidate;
    } catch {
      // ignore missing binary
    }
  }
  return null;
}

async function getFfmpegPath(): Promise<string | null> {
  if (ffmpegPathCache !== undefined) return ffmpegPathCache;
  ffmpegPathCache = await resolveBinary(
    ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/opt/homebrew/bin/ffmpeg', 'ffmpeg'],
    '-version'
  );
  return ffmpegPathCache;
}

async function getYtDlpPath(): Promise<string | null> {
  if (ytdlpPathCache !== undefined) return ytdlpPathCache;
  ytdlpPathCache = await resolveBinary(
    ['/opt/homebrew/bin/yt-dlp', '/usr/local/bin/yt-dlp', '/usr/bin/yt-dlp', 'yt-dlp'],
    '--version'
  );
  return ytdlpPathCache;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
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

async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || rawUrl.length > 2048) {
    throw new Error('URL is empty or exceeds maximum length');
  }
  const parsed = new URL(rawUrl);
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
      if (!loc) throw new Error('Redirect missing Location header');
      if (hop === MAX_REDIRECTS) throw new Error('Too many redirects');
      currentUrl = await validatePublicHttpUrl(new URL(loc, currentUrl).toString());
      continue;
    }
    break;
  }
  if (!response) throw new Error('No HTTP response received');
  return { response, finalUrl: currentUrl.toString() };
}

function extractUrlFromShareText(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const m = trimmed.match(/https?:\/\/[^\s<>"'`()[\]{}]+/i);
  if (m) return m[0].replace(/[.,!?;:'")\]}]+$/, '');
  const d = trimmed.match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>"'`()[\]{}]*)?/i);
  return d ? `https://${d[0].replace(/[.,!?;:'")\]}]+$/, '')}` : null;
}

function detectPlatform(rawUrl: string): DesktopMediaPlatform {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be' || host.endsWith('youtube.com')) return 'youtube';
    if (host.endsWith('tiktok.com')) return 'tiktok';
    if (host.endsWith('instagram.com') || host === 'instagr.am') return 'instagram';
    if (host === 'x.com' || host.endsWith('twitter.com') || host === 't.co') return 'twitter';
    if (host.endsWith('facebook.com') || host === 'fb.watch' || host === 'fb.com') return 'facebook';
    if (host.endsWith('vimeo.com')) return 'vimeo';
    if (host.endsWith('reddit.com') || host === 'redd.it' || host === 'v.redd.it') return 'reddit';
    if (host.endsWith('twitch.tv')) return 'twitch';
    if (host.endsWith('soundcloud.com')) return 'soundcloud';
    if (host.endsWith('pinterest.com') || host === 'pin.it') return 'pinterest';
    if (host.endsWith('dailymotion.com') || host === 'dai.ly') return 'dailymotion';
    if (/\.(mp4|webm|mkv|mov|mp3|m4a|wav|ogg|flac|aac|m3u8|jpg|jpeg|png|webp)$/i.test(u.pathname)) {
      return 'direct';
    }
    return 'other';
  } catch {
    return 'other';
  }
}

function decodeEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\\u0026/g, '&')
    .replace(/\\\//g, '/');
}

function extractMeta(html: string, names: string[]): string | undefined {
  for (const name of names) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m =
      html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${esc}["'][^>]+content=["']([^"']+)["']`, 'i')) ||
      html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${esc}["']`, 'i'));
    if (m?.[1]) return decodeEntities(m[1].trim());
  }
  return undefined;
}

async function fetchThumbnailDataUrl(url: string | undefined): Promise<string | undefined> {
  if (!url) return undefined;
  try {
    const validated = (await validatePublicHttpUrl(url)).toString();
    const { response } = await safeFetch(validated, {
      timeoutMs: 6000,
      headers: { ...BROWSER_HEADERS, Accept: 'image/*,*/*;q=0.8' },
    });
    if (!response.ok) return undefined;
    const ct = (response.headers.get('content-type') || 'image/jpeg').toLowerCase().split(';')[0];
    if (!ct.startsWith('image/')) return undefined;
    const ab = await response.arrayBuffer();
    if (ab.byteLength > 4 * 1024 * 1024) return undefined;
    return `data:${ct};base64,${Buffer.from(ab).toString('base64')}`;
  } catch {
    return undefined;
  }
}

export function sanitizeDesktopFilename(rawTitle: string, ext: string): string {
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
  const base = cleaned || 'fikralab-media';
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
  return `${base}.${safeExt}`;
}

export function isValidDesktopMediaFormat(format: string): boolean {
  return VALID_FORMATS.has(format.toLowerCase().trim());
}

export function formatDesktopContentDispositionAttachment(rawFilename: string): string {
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
          ...BROWSER_HEADERS,
          Range: 'bytes=0-0',
        },
      });
      try {
        await response.body?.cancel();
      } catch {
        // ignore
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

export async function inspectDesktopMediaLink(rawInput: string): Promise<DesktopMediaInspectResult> {
  try {
    const extracted = extractUrlFromShareText(rawInput);
    if (!extracted) {
      return { ok: false, error: 'Please paste a valid media link or share text containing a URL.' };
    }
    const validatedUrl = (await validatePublicHttpUrl(extracted)).toString();
    const platform = detectPlatform(validatedUrl);
    const ffmpeg = await getFfmpegPath();

    let title = 'Media File';
    let author: string | undefined;
    let durationSec: number | undefined;
    let thumbnailUrl: string | undefined;
    const streams: CachedDesktopStream[] = [];
    let partialNotice: string | undefined;

    if (platform === 'tiktok') {
      const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(validatedUrl)}&hd=1`;
      const { response } = await safeFetch(apiUrl, { headers: { ...BROWSER_HEADERS, Accept: 'application/json' } });
      if (response.ok) {
        const json = (await response.json()) as {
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
            music?: string;
            author?: { nickname?: string; unique_id?: string };
          };
        };
        const d = json.data;
        if (json.code === 0 && d) {
          title = d.title || 'TikTok Video';
          author = d.author?.nickname || d.author?.unique_id;
          durationSec = d.duration ? Math.round(d.duration) : undefined;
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
        }
      }
    }

    if (streams.length === 0 && platform !== 'direct') {
      const ytdlp = await getYtDlpPath();
      if (ytdlp) {
        try {
          const { stdout } = await execFileAsync(
            ytdlp,
            ['-J', '--no-playlist', '--no-warnings', '--', validatedUrl],
            { timeout: 15000, maxBuffer: 6 * 1024 * 1024 }
          );
          const info = JSON.parse(stdout) as {
            title?: string;
            uploader?: string;
            duration?: number;
            thumbnail?: string;
            formats?: Array<{
              url?: string;
              ext?: string;
              height?: number;
              width?: number;
              vcodec?: string;
              acodec?: string;
              filesize?: number;
              abr?: number;
            }>;
          };
          if (info.title) title = info.title;
          author = info.uploader;
          durationSec = info.duration ? Math.round(info.duration) : undefined;
          thumbnailUrl = info.thumbnail;
          const muxed = (info.formats ?? [])
            .filter((f) => f.url && f.vcodec && f.vcodec !== 'none' && f.acodec && f.acodec !== 'none')
            .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));
          for (const m of muxed.slice(0, 4)) {
            if (!m.url) continue;
            streams.push({
              optionId: `yt_${streams.length + 1}`,
              kind: 'video',
              nativeFormat: m.ext === 'webm' ? 'webm' : 'mp4',
              qualityLabel: m.height ? `${m.height}p` : 'Standard',
              watermarkFree: true,
              hasAudio: true,
              sizeBytes: m.filesize,
              width: m.width,
              height: m.height,
              primaryUrl: m.url,
            });
          }
        } catch {
          // fallback below
        }
      }
    }

    if (streams.length === 0 && platform === 'vimeo') {
      const clipId = validatedUrl.match(/vimeo\.com\/(?:video\/|.*\/)?(\d{5,12})/i)?.[1];
      if (clipId) {
        const { response } = await safeFetch(`https://player.vimeo.com/video/${clipId}/config`, {
          headers: { ...BROWSER_HEADERS, Referer: 'https://vimeo.com/' },
        });
        if (response.ok) {
          const cfg = (await response.json()) as {
            video?: { title?: string; duration?: number; owner?: { name?: string }; thumbs?: Record<string, string> };
            request?: { files?: { progressive?: Array<{ url?: string; width?: number; height?: number; quality?: string }> } };
          };
          title = cfg.video?.title || 'Vimeo Video';
          author = cfg.video?.owner?.name;
          durationSec = cfg.video?.duration ? Math.round(cfg.video.duration) : undefined;
          thumbnailUrl = cfg.video?.thumbs?.['1280'] || cfg.video?.thumbs?.base;
          for (const p of (cfg.request?.files?.progressive ?? []).sort((a, b) => (b.height ?? 0) - (a.height ?? 0))) {
            if (!p.url) continue;
            streams.push({
              optionId: `vimeo_${streams.length + 1}`,
              kind: 'video',
              nativeFormat: 'mp4',
              qualityLabel: p.height ? `${p.height}p` : p.quality || 'HD',
              watermarkFree: true,
              hasAudio: true,
              width: p.width,
              height: p.height,
              primaryUrl: p.url,
            });
          }
        }
      }
    }

    if (streams.length === 0) {
      const { response, finalUrl } = await safeFetch(validatedUrl, { headers: BROWSER_HEADERS });
      const ct = (response.headers.get('content-type') || '').toLowerCase();
      const cl = Number(response.headers.get('content-length') || 0) || undefined;
      if (ct.startsWith('video/') || ct.startsWith('audio/') || ct.startsWith('image/') || ct.includes('mpegurl')) {
        try {
          await response.body?.cancel();
        } catch {
          // ignore
        }
        const ext = path.extname(new URL(finalUrl).pathname).replace(/^\./, '').toLowerCase();
        const kind = ct.startsWith('image/') ? 'image' : ct.startsWith('audio/') ? 'audio' : 'video';
        title = decodeURIComponent(path.basename(new URL(finalUrl).pathname) || 'Direct Media');
        streams.push({
          optionId: 'direct_1',
          kind,
          nativeFormat: ct.includes('mpegurl') ? 'm3u8' : ext || (kind === 'image' ? 'jpg' : kind === 'audio' ? 'mp3' : 'mp4'),
          qualityLabel: 'Original Quality',
          watermarkFree: true,
          hasAudio: kind !== 'image',
          sizeBytes: cl,
          primaryUrl: finalUrl,
          requiresTranscode: ct.includes('mpegurl'),
        });
      } else {
        const reader = response.body?.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              total += value.byteLength;
              if (total > MAX_INSPECT_HTML_BYTES) {
                await reader.cancel();
                break;
              }
              chunks.push(value);
            }
          }
        }
        const html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
        title = extractMeta(html, ['og:title', 'twitter:title']) || title;
        author = extractMeta(html, ['og:site_name', 'author']);
        thumbnailUrl = extractMeta(html, ['og:image:secure_url', 'og:image', 'twitter:image']);
        const ogVid = extractMeta(html, ['og:video:secure_url', 'og:video:url', 'og:video', 'twitter:player:stream']);
        const ogW =
          Number(extractMeta(html, ['og:video:width', 'twitter:player:width', 'og:image:width']) || 0) ||
          Number(html.match(/"(?:original_width|video_width|width)"\s*:\s*(\d{2,4})/)?.[1] || 0) ||
          undefined;
        const ogH =
          Number(extractMeta(html, ['og:video:height', 'twitter:player:height', 'og:image:height']) || 0) ||
          Number(html.match(/"(?:original_height|video_height|height)"\s*:\s*(\d{2,4})/)?.[1] || 0) ||
          undefined;
        if (ogVid && /^https?:\/\//i.test(ogVid)) {
          streams.push({
            optionId: 'web_vid_1',
            kind: 'video',
            nativeFormat: /\.webm/i.test(ogVid) ? 'webm' : 'mp4',
            qualityLabel: 'HD · No Watermark',
            watermarkFree: true,
            hasAudio: true,
            width: ogW,
            height: ogH,
            primaryUrl: ogVid,
          });
        }
      }
    }

    if (thumbnailUrl && !streams.some((s) => s.kind === 'image')) {
      streams.push({
        optionId: 'thumb_cover',
        kind: 'image',
        nativeFormat: 'jpg',
        qualityLabel: 'Thumbnail / Cover',
        watermarkFree: true,
        hasAudio: false,
        primaryUrl: thumbnailUrl,
      });
    }

    if (streams.length === 0) {
      return { ok: false, error: 'No downloadable public media streams found for this link.' };
    }

    const hasVideo = streams.some((s) => s.kind === 'video');
    const hasAudio = streams.some((s) => s.kind === 'audio');
    const mediaKind = hasVideo ? 'video' : hasAudio ? 'audio' : 'image';

    const availableFormats: string[] = [];
    if (hasVideo) {
      availableFormats.push(...(ffmpeg ? [...VIDEO_FORMATS, ...AUDIO_FORMATS] : ['mp4']));
    } else if (hasAudio) {
      availableFormats.push(...(ffmpeg ? AUDIO_FORMATS : ['mp3']));
    }
    if (streams.some((s) => s.kind === 'image') || thumbnailUrl) {
      availableFormats.push(...(ffmpeg ? IMAGE_FORMATS : ['jpg']));
    }

    const now = Date.now();
    for (const [k, v] of desktopCache.entries()) {
      if (now - v.createdAt > CACHE_TTL_MS) desktopCache.delete(k);
    }

    const inspectId = crypto.randomUUID();
    const map = new Map<string, CachedDesktopStream>();
    for (const s of streams) map.set(s.optionId, s);
    desktopCache.set(inspectId, { createdAt: now, title, streams: map });

    const thumbnailDataUrl = await fetchThumbnailDataUrl(thumbnailUrl);
    const primaryWithDims =
      streams.find((s) => s.kind === 'video' && s.width && s.height) ??
      streams.find((s) => s.width && s.height);
    const detectedWidth = primaryWithDims?.width;
    const detectedHeight = primaryWithDims?.height;
    let orientation: 'portrait' | 'landscape' | 'square' | undefined;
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
      title,
      author,
      durationSec,
      width: detectedWidth,
      height: detectedHeight,
      orientation,
      thumbnailDataUrl,
      watermarkFreeAvailable: streams.some((s) => s.watermarkFree && s.kind === 'video'),
      availableFormats: Array.from(new Set(availableFormats)),
      options: streams.map((s) => ({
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
      })),
      partialNotice,
      ffmpegAvailable: Boolean(ffmpeg),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to inspect media link',
    };
  }
}

export async function inspectLocalDesktopMediaFile(filePath: string): Promise<DesktopMediaInspectResult> {
  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) {
      return { ok: false, error: 'Selected path is not a regular file.' };
    }
    const ext = path.extname(filePath).replace(/^\./, '').toLowerCase();
    const isAudio = ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac', 'opus', 'wma'].includes(ext);
    const isVideo = ['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v', 'flv', 'ts', '3gp', 'mpeg', 'mpg'].includes(ext);
    if (!isAudio && !isVideo) {
      return { ok: false, error: 'Please select a supported local video or audio file.' };
    }

    const mediaKind: 'video' | 'audio' = isVideo ? 'video' : 'audio';
    const baseName = path.basename(filePath, path.extname(filePath)) || 'Local Media';
    const ffmpeg = await getFfmpegPath();

    let durationSec: number | undefined;
    let width: number | undefined;
    let height: number | undefined;
    let thumbnailDataUrl: string | undefined;

    if (ffmpeg) {
      try {
        const probeRes = await execFileAsync(ffmpeg, ['-i', filePath], { timeout: 5000 }).catch(
          (err: { stderr?: string }) => ({ stderr: err?.stderr || '' })
        );
        const stderr = probeRes.stderr || '';
        const durMatch = stderr.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2})/);
        if (durMatch) {
          durationSec = Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
        }
        const dimMatch = stderr.match(/Video:.*?\b(\d{3,4})x(\d{3,4})\b/);
        if (dimMatch) {
          let w = Number(dimMatch[1]);
          let h = Number(dimMatch[2]);
          const rotMatch = stderr.match(/(?:rotate\s*:\s*(-?\d+)|rotation of (-?\d+(?:\.\d+)?)\s*degrees)/i);
          if (rotMatch) {
            const deg = Math.round(Math.abs(Number(rotMatch[1] || rotMatch[2] || 0)));
            if (deg % 180 === 90) {
              const tmp = w;
              w = h;
              h = tmp;
            }
          }
          width = w;
          height = h;
        }
      } catch {
        // ignore probe failure
      }

      if (mediaKind === 'video') {
        const thumbTmp = path.join(os.tmpdir(), `fikralab-thumb-${crypto.randomUUID()}.jpg`);
        try {
          await execFileAsync(
            ffmpeg,
            ['-y', '-loglevel', 'error', '-ss', '00:00:01', '-i', filePath, '-frames:v', '1', '-q:v', '4', thumbTmp],
            { timeout: 6000 }
          );
          const buf = await fs.promises.readFile(thumbTmp);
          thumbnailDataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`;
        } catch {
          // ignore frame extraction fallback
        } finally {
          await fs.promises.unlink(thumbTmp).catch(() => undefined);
        }
      }
    }

    const availableFormats: string[] = [];
    if (mediaKind === 'video') {
      availableFormats.push(...(ffmpeg ? [...VIDEO_FORMATS, ...AUDIO_FORMATS, ...IMAGE_FORMATS] : [ext || 'mp4']));
    } else {
      availableFormats.push(...(ffmpeg ? AUDIO_FORMATS : [ext || 'mp3']));
    }

    const inspectId = crypto.randomUUID();
    const streamSpec: CachedDesktopStream = {
      optionId: 'local_source',
      kind: mediaKind,
      nativeFormat: ext || (mediaKind === 'video' ? 'mp4' : 'mp3'),
      qualityLabel: width && height ? `${height}p · Local Offline File` : 'Original · Local Offline File',
      watermarkFree: true,
      hasAudio: true,
      sizeBytes: stat.size,
      width,
      height,
      primaryUrl: filePath,
      isLocalFile: true,
    };

    const map = new Map<string, CachedDesktopStream>();
    map.set(streamSpec.optionId, streamSpec);
    desktopCache.set(inspectId, { createdAt: Date.now(), title: baseName, streams: map });

    let localOrientation: 'portrait' | 'landscape' | 'square' | undefined;
    if (width && height) {
      const ratio = width / height;
      localOrientation = ratio < 0.9 ? 'portrait' : ratio > 1.1 ? 'landscape' : 'square';
    }

    return {
      ok: true,
      inspectId,
      sourceUrl: filePath,
      platform: 'direct',
      mediaKind,
      title: baseName,
      durationSec,
      width,
      height,
      orientation: localOrientation,
      thumbnailDataUrl,
      watermarkFreeAvailable: true,
      availableFormats: Array.from(new Set(availableFormats)),
      options: [
        {
          optionId: streamSpec.optionId,
          kind: streamSpec.kind,
          nativeFormat: streamSpec.nativeFormat,
          qualityLabel: streamSpec.qualityLabel,
          watermarkFree: true,
          hasAudio: true,
          sizeBytes: stat.size,
          width,
          height,
        },
      ],
      ffmpegAvailable: Boolean(ffmpeg),
      isLocalOffline: true,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to read local media file',
    };
  }
}

export async function saveDesktopMediaToFile(params: {
  inspectId: string;
  optionId: string;
  targetFormat: string;
  targetFilePath: string;
}): Promise<{ ok: boolean; filePath?: string; error?: string }> {
  const entry = desktopCache.get(params.inspectId);
  if (!entry) {
    return { ok: false, error: 'Media session expired. Please inspect the link again.' };
  }
  const streamSpec = entry.streams.get(params.optionId);
  if (!streamSpec) {
    return { ok: false, error: 'Selected stream option was not found.' };
  }
  const fmt = params.targetFormat.toLowerCase().trim();
  if (!VALID_FORMATS.has(fmt)) {
    return { ok: false, error: 'Unsupported format requested.' };
  }

  const isLocal = Boolean(streamSpec.isLocalFile);
  const primaryUrl = isLocal
    ? streamSpec.primaryUrl
    : (await validatePublicHttpUrl(streamSpec.primaryUrl)).toString();
  const canDirect = !streamSpec.requiresTranscode && !streamSpec.companionAudioUrl && streamSpec.nativeFormat === fmt;

  if (canDirect) {
    if (isLocal) {
      await fs.promises.copyFile(primaryUrl, params.targetFilePath);
      return { ok: true, filePath: params.targetFilePath };
    }
    const { response } = await safeFetch(primaryUrl, {
      timeoutMs: DOWNLOAD_TIMEOUT_MS,
      headers: { ...BROWSER_HEADERS, ...(streamSpec.headers || {}) },
    });
    if (!response.ok || !response.body) {
      return { ok: false, error: `Source returned HTTP ${response.status}` };
    }
    const tmpOut = `${params.targetFilePath}.${crypto.randomBytes(4).toString('hex')}.part`;
    try {
      await pipeline(Readable.fromWeb(response.body as never), fs.createWriteStream(tmpOut));
      await fs.promises.rename(tmpOut, params.targetFilePath);
      return { ok: true, filePath: params.targetFilePath };
    } catch (err) {
      await fs.promises.unlink(tmpOut).catch(() => undefined);
      return { ok: false, error: err instanceof Error ? err.message : 'Download failed' };
    }
  }

  const ffmpeg = await getFfmpegPath();
  if (!ffmpeg) {
    return { ok: false, error: 'FFmpeg is required on this computer to convert formats.' };
  }

  const tmpFile = path.join(os.tmpdir(), `fikralab-dl-${crypto.randomUUID()}.${fmt}`);
  const protocolList = isLocal ? 'file,pipe' : 'http,https,tcp,tls,crypto';
  const ffmpegPrimary = isLocal ? primaryUrl : await resolveValidatedHttpRedirects(primaryUrl);
  const args: string[] = [
    '-y',
    '-loglevel',
    'error',
    '-protocol_whitelist',
    protocolList,
    '-i',
    ffmpegPrimary,
  ];
  if (streamSpec.companionAudioUrl && !isLocal) {
    const audioUrl = await resolveValidatedHttpRedirects(streamSpec.companionAudioUrl);
    args.push(
      '-protocol_whitelist',
      'http,https,tcp,tls,crypto',
      '-i',
      audioUrl,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0?'
    );
  }
  args.push('-t', '900', '-fs', String(MAX_MEDIA_BYTES));

  if (fmt === 'mp3') args.push('-vn', '-c:a', 'libmp3lame', '-b:a', '320k', tmpFile);
  else if (fmt === 'm4a') args.push('-vn', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', tmpFile);
  else if (fmt === 'aac') args.push('-vn', '-c:a', 'aac', '-b:a', '256k', '-f', 'adts', tmpFile);
  else if (fmt === 'wav') args.push('-vn', '-c:a', 'pcm_s16le', tmpFile);
  else if (fmt === 'ogg') args.push('-vn', '-c:a', 'libvorbis', '-q:a', '6', tmpFile);
  else if (fmt === 'flac') args.push('-vn', '-c:a', 'flac', tmpFile);
  else if (fmt === 'mp4') args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmpFile);
  else if (fmt === 'mov') args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-b:a', '192k', '-f', 'mov', tmpFile);
  else if (fmt === 'webm') args.push('-c:v', 'libvpx', '-b:v', '1500k', '-c:a', 'libvorbis', '-f', 'webm', tmpFile);
  else if (fmt === 'mkv') args.push('-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-f', 'matroska', tmpFile);
  else args.push('-frames:v', '1', tmpFile);

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(ffmpeg, args, { shell: false, stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error('Conversion timed out'));
      }, DOWNLOAD_TIMEOUT_MS);
      child.stderr.on('data', (c: Buffer) => {
        if (stderr.length < 1200) stderr += c.toString('utf8');
      });
      child.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.once('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error(stderr.trim() || `FFmpeg exited with code ${code}`));
      });
    });

    await fs.promises.copyFile(tmpFile, params.targetFilePath);
    return { ok: true, filePath: params.targetFilePath };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Conversion failed' };
  } finally {
    await fs.promises.unlink(tmpFile).catch(() => undefined);
  }
}

export function getSuggestedMediaFilename(inspectId: string, targetFormat: string): string {
  const entry = desktopCache.get(inspectId);
  return sanitizeDesktopFilename(entry?.title || 'fikralab-media', targetFormat);
}
