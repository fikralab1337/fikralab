import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Loader2,
  Monitor,
  Music,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import {
  buildBrowserExtensionFilePayloads,
  buildBrowserExtensionZip,
  getDefaultExtensionAppUrl,
  getExtensionStoreUrls,
  normalizeExtensionAppUrl,
} from '../core/extensionBuilder';
import { downloadBlob, formatBytes } from '../core/imageEngine';
import { getDesktopBridge } from '../core/platform';
import { useI18n } from '../i18n';

type MediaPlatform =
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

type MediaKind = 'video' | 'audio' | 'image';
type MediaOrientation = 'portrait' | 'landscape' | 'square';

interface MediaOption {
  optionId: string;
  kind: MediaKind;
  nativeFormat: string;
  qualityLabel: string;
  watermarkFree: boolean;
  hasAudio: boolean;
  sizeBytes?: number;
  width?: number;
  height?: number;
  note?: string;
}

interface MediaInspectData {
  ok: boolean;
  canceled?: boolean;
  inspectId?: string;
  sourceUrl?: string;
  platform?: MediaPlatform;
  mediaKind?: MediaKind;
  title?: string;
  author?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  orientation?: MediaOrientation;
  thumbnailUrl?: string;
  thumbnailDataUrl?: string;
  watermarkFreeAvailable?: boolean;
  availableFormats?: string[];
  options?: MediaOption[];
  partialNotice?: string;
  ffmpegAvailable?: boolean;
  isLocalOffline?: boolean;
  error?: string;
}

interface RecentMediaEntry {
  url: string;
  title: string;
  platform: MediaPlatform;
  savedAt: string;
}

export interface MediaDownloaderScreenProps {
  isOnline?: boolean;
  initialMediaUrl?: string | null;
  initialFormat?: string | null;
  onConsumeInitialMedia?: () => void;
}

const HISTORY_STORAGE_KEY = 'fikralab_media_history_v1';
const VIDEO_FORMATS = new Set(['mp4', 'webm', 'mkv', 'mov']);
const AUDIO_FORMATS = new Set(['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac']);
const IMAGE_FORMATS = new Set(['jpg', 'png', 'webp']);

const SUPPORTED_BADGES: MediaPlatform[] = [
  'youtube',
  'tiktok',
  'instagram',
  'twitter',
  'facebook',
  'vimeo',
  'reddit',
  'twitch',
  'soundcloud',
  'direct',
];

function extractPreviewUrlFromText(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/https?:\/\/[^\s<>"'`()[\]{}]+/i);
  if (match) return match[0].replace(/[.,!?;:'")\]}]+$/, '');
  return null;
}

function formatDuration(seconds?: number): string | null {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getTargetCategory(format: string): MediaKind {
  const clean = format.toLowerCase();
  if (AUDIO_FORMATS.has(clean)) return 'audio';
  if (IMAGE_FORMATS.has(clean)) return 'image';
  return 'video';
}

function pickBestOptionForFormat(options: MediaOption[], format: string): MediaOption | undefined {
  const category = getTargetCategory(format);
  if (category === 'image') {
    return options.find((o) => o.kind === 'image') ?? options[0];
  }
  if (category === 'audio') {
    return (
      options.find((o) => o.kind === 'audio' && o.watermarkFree) ??
      options.find((o) => o.kind === 'audio') ??
      options.find((o) => o.kind === 'video' && o.hasAudio && o.watermarkFree) ??
      options.find((o) => o.kind === 'video' && o.hasAudio) ??
      options[0]
    );
  }
  return (
    options.find((o) => o.kind === 'video' && o.watermarkFree) ??
    options.find((o) => o.kind === 'video') ??
    options[0]
  );
}

function loadHistory(): RecentMediaEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveHistory(entries: RecentMediaEntry[]) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, 8)));
  } catch {
    // ignore storage quota failures
  }
}

export function MediaDownloaderScreen({
  isOnline: propIsOnline,
  initialMediaUrl,
  initialFormat,
  onConsumeInitialMedia,
}: MediaDownloaderScreenProps = {}) {
  const { t } = useI18n();
  const desktopBridge = getDesktopBridge();

  const [localOnline, setLocalOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  useEffect(() => {
    const onUp = () => setLocalOnline(true);
    const onDown = () => setLocalOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);
  const effectiveOnline = propIsOnline ?? localOnline;

  const [inputText, setInputText] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [pickingLocal, setPickingLocal] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [result, setResult] = useState<MediaInspectData | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<string>('mp4');
  const [selectedOptionId, setSelectedOptionId] = useState<string>('');
  const [thumbFailed, setThumbFailed] = useState(false);
  const [thumbDims, setThumbDims] = useState<{ w: number; h: number } | null>(null);
  const [history, setHistory] = useState<RecentMediaEntry[]>(() => loadHistory());

  // Browser Extension Builder Modal
  const [showExtensionModal, setShowExtensionModal] = useState(false);
  const [extAppUrl, setExtAppUrl] = useState<string>(() => getDefaultExtensionAppUrl());
  const [extBuilding, setExtBuilding] = useState(false);
  const [extPreparingFolder, setExtPreparingFolder] = useState(false);
  const [extError, setExtError] = useState<string | null>(null);
  const [extSuccess, setExtSuccess] = useState<string | null>(null);
  const [extBrowserTab, setExtBrowserTab] = useState<'chrome' | 'opera' | 'edge' | 'brave' | 'firefox'>('chrome');
  const [extUrlCopied, setExtUrlCopied] = useState(false);
  const storeUrls = useMemo(() => getExtensionStoreUrls(), []);

  const extractedShareUrl = useMemo(() => {
    const found = extractPreviewUrlFromText(inputText);
    if (!found) return null;
    return found !== inputText.trim() ? found : null;
  }, [inputText]);

  const handleAnalyze = useCallback(
    async (overrideInput?: string, preferredFormatHint?: string) => {
      const raw = (overrideInput ?? inputText).trim();
      if (!raw) {
        setErrorMsg(t.mediaDownloader.invalidInputError);
        return;
      }

      if (!effectiveOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setErrorMsg(t.mediaDownloader.offlineRemoteBlocked);
        return;
      }

      setInspecting(true);
      setErrorMsg(null);
      setStatusMsg(null);
      setThumbFailed(false);
      setThumbDims(null);

      try {
        let payload: MediaInspectData;
        if (desktopBridge?.mediaInspect) {
          payload = (await desktopBridge.mediaInspect(raw)) as MediaInspectData;
        } else {
          const res = await fetch('/api/media/inspect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ input: raw }),
          });
          payload = (await res.json()) as MediaInspectData;
        }

        if (!payload.ok || !payload.options || payload.options.length === 0) {
          setResult(null);
          setErrorMsg(payload.error || t.mediaDownloader.genericError);
          return;
        }

        const formats = payload.availableFormats ?? ['mp4'];
        const cleanHint = preferredFormatHint?.toLowerCase();
        const preferredFmt =
          cleanHint && formats.includes(cleanHint)
            ? cleanHint
            : payload.mediaKind === 'audio'
              ? formats.find((f) => f === 'mp3') ?? formats[0]
              : payload.mediaKind === 'image'
                ? formats.find((f) => f === 'jpg') ?? formats[0]
                : formats.find((f) => f === 'mp4') ?? formats[0];

        const bestOption = pickBestOptionForFormat(payload.options, preferredFmt);

        setResult(payload);
        setSelectedFormat(preferredFmt);
        setSelectedOptionId(bestOption?.optionId || payload.options[0].optionId);

        if (payload.sourceUrl) {
          setHistory((prev) => {
            const nextHistory: RecentMediaEntry[] = [
              {
                url: payload.sourceUrl!,
                title: payload.title || payload.sourceUrl!,
                platform: (payload.platform || 'other') as MediaPlatform,
                savedAt: new Date().toISOString().slice(0, 10),
              },
              ...prev.filter((h) => h.url !== payload.sourceUrl),
            ].slice(0, 8);
            saveHistory(nextHistory);
            return nextHistory;
          });
        }
      } catch (err) {
        setResult(null);
        setErrorMsg(err instanceof Error ? err.message : t.mediaDownloader.genericError);
      } finally {
        setInspecting(false);
      }
    },
    [
      desktopBridge,
      effectiveOnline,
      inputText,
      t.mediaDownloader.genericError,
      t.mediaDownloader.invalidInputError,
      t.mediaDownloader.offlineRemoteBlocked,
    ]
  );

  // Consume deep-link parameters when opened from the Browser Extension
  const consumedUrlRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialMediaUrl || consumedUrlRef.current === initialMediaUrl) return;
    consumedUrlRef.current = initialMediaUrl;
    setInputText(initialMediaUrl);
    if (effectiveOnline) {
      void handleAnalyze(initialMediaUrl, initialFormat || undefined);
    } else {
      setErrorMsg(t.mediaDownloader.offlineRemoteBlocked);
    }
    onConsumeInitialMedia?.();
  }, [
    effectiveOnline,
    handleAnalyze,
    initialFormat,
    initialMediaUrl,
    onConsumeInitialMedia,
    t.mediaDownloader.offlineRemoteBlocked,
  ]);

  const handlePickLocalMedia = async () => {
    if (!desktopBridge?.mediaPickLocal) return;
    setPickingLocal(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setThumbFailed(false);
    setThumbDims(null);
    try {
      const payload = (await desktopBridge.mediaPickLocal()) as MediaInspectData;
      if (payload.canceled) return;
      if (!payload.ok || !payload.options || payload.options.length === 0) {
        setErrorMsg(payload.error || t.mediaDownloader.genericError);
        return;
      }

      const formats = payload.availableFormats ?? ['mp4'];
      const preferredFmt =
        payload.mediaKind === 'audio'
          ? formats.find((f) => f === 'mp3') ?? formats[0]
          : formats.find((f) => f === 'mp4') ?? formats[0];
      const bestOption = pickBestOptionForFormat(payload.options, preferredFmt);

      setResult(payload);
      setSelectedFormat(preferredFmt);
      setSelectedOptionId(bestOption?.optionId || payload.options[0].optionId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.mediaDownloader.genericError);
    } finally {
      setPickingLocal(false);
    }
  };

  const handlePasteFromClipboard = async () => {
    setErrorMsg(null);
    try {
      if (!navigator.clipboard?.readText) {
        setErrorMsg(t.mediaDownloader.clipboardDenied);
        return;
      }
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        setInputText(clip.trim());
      }
    } catch {
      setErrorMsg(t.mediaDownloader.clipboardDenied);
    }
  };

  // Auto-align selected stream option when user switches format category (video <-> audio <-> image)
  useEffect(() => {
    if (!result?.options?.length) return;
    const targetCat = getTargetCategory(selectedFormat);
    const current = result.options.find((o) => o.optionId === selectedOptionId);
    const currentMatches =
      current &&
      ((targetCat === 'image' && current.kind === 'image') ||
        (targetCat === 'video' && current.kind === 'video') ||
        (targetCat === 'audio' && (current.kind === 'audio' || (current.kind === 'video' && current.hasAudio))));
    if (!currentMatches) {
      const nextBest = pickBestOptionForFormat(result.options, selectedFormat);
      if (nextBest) setSelectedOptionId(nextBest.optionId);
    }
  }, [selectedFormat, result, selectedOptionId]);

  const matchingOptions = useMemo(() => {
    if (!result?.options) return [];
    const targetCat = getTargetCategory(selectedFormat);
    if (targetCat === 'image') {
      return result.options.filter((o) => o.kind === 'image');
    }
    if (targetCat === 'audio') {
      const audioStreams = result.options.filter((o) => o.kind === 'audio');
      const muxedVideoStreams = result.options.filter((o) => o.kind === 'video' && o.hasAudio);
      return [...audioStreams, ...muxedVideoStreams];
    }
    return result.options.filter((o) => o.kind === 'video');
  }, [result, selectedFormat]);

  const groupedFormats = useMemo(() => {
    const all = result?.availableFormats ?? [];
    return {
      video: all.filter((f) => VIDEO_FORMATS.has(f)),
      audio: all.filter((f) => AUDIO_FORMATS.has(f)),
      image: all.filter((f) => IMAGE_FORMATS.has(f)),
    };
  }, [result]);

  const activeOption = useMemo(
    () => result?.options?.find((o) => o.optionId === selectedOptionId) ?? matchingOptions[0],
    [result, selectedOptionId, matchingOptions]
  );

  const handleDownload = async () => {
    if (!result?.inspectId || !activeOption) return;
    setDownloading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (desktopBridge?.mediaSave) {
        const res = await desktopBridge.mediaSave(
          result.inspectId,
          activeOption.optionId,
          selectedFormat
        );
        if (res.canceled) {
          setDownloading(false);
          return;
        }
        if (!res.ok) {
          setErrorMsg(res.error || t.mediaDownloader.genericError);
          return;
        }
        setStatusMsg(t.mediaDownloader.downloadSuccess);
        return;
      }

      const params = new URLSearchParams({
        inspectId: result.inspectId,
        optionId: activeOption.optionId,
        format: selectedFormat,
      });
      const response = await fetch(`/api/media/download?${params.toString()}`);
      if (!response.ok) {
        const errJson = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errJson?.error || t.mediaDownloader.genericError);
      }

      const disp = response.headers.get('content-disposition') || '';
      const nameMatch = disp.match(/filename="([^"]+)"/i);
      const filename = nameMatch?.[1] || `fikralab-media.${selectedFormat}`;

      const blob = await response.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      setStatusMsg(t.mediaDownloader.downloadSuccess);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.mediaDownloader.genericError);
    } finally {
      setDownloading(false);
    }
  };

  const browserExtensionsAddress = useMemo(() => {
    const map: Record<'chrome' | 'opera' | 'edge' | 'brave' | 'firefox', string> = {
      chrome: 'chrome://extensions',
      opera: 'opera://extensions',
      edge: 'edge://extensions',
      brave: 'brave://extensions',
      firefox: 'about:debugging#/runtime/this-firefox',
    };
    return map[extBrowserTab];
  }, [extBrowserTab]);

  const handleCopyBrowserExtensionsUrl = async (overrideAddr?: string) => {
    const addr = overrideAddr || browserExtensionsAddress;
    try {
      await navigator.clipboard?.writeText(addr);
      setExtUrlCopied(true);
      window.setTimeout(() => setExtUrlCopied(false), 2000);
    } catch {
      // ignore clipboard errors when blocked
    }
  };

  const handlePrepareExtensionFolder = async () => {
    if (!desktopBridge?.mediaSaveExtensionFolder) return;
    setExtError(null);
    setExtSuccess(null);
    const normalized = normalizeExtensionAppUrl(extAppUrl);
    if (!normalized) {
      setExtError(t.mediaDownloader.extensionInvalidUrl);
      return;
    }
    setExtPreparingFolder(true);
    try {
      const files = await buildBrowserExtensionFilePayloads(normalized);
      const res = await desktopBridge.mediaSaveExtensionFolder(files);
      if (!res.ok) {
        setExtError(res.error || t.mediaDownloader.genericError);
        return;
      }
      await handleCopyBrowserExtensionsUrl();
      setExtSuccess(
        res.folderPath
          ? `${t.mediaDownloader.extensionFolderPrepared} (${res.folderPath})`
          : t.mediaDownloader.extensionFolderPrepared
      );
    } catch (err) {
      setExtError(err instanceof Error ? err.message : t.mediaDownloader.extensionInvalidUrl);
    } finally {
      setExtPreparingFolder(false);
    }
  };

  const handleDownloadExtensionZip = async () => {
    setExtError(null);
    setExtSuccess(null);
    const normalized = normalizeExtensionAppUrl(extAppUrl);
    if (!normalized) {
      setExtError(t.mediaDownloader.extensionInvalidUrl);
      return;
    }
    setExtBuilding(true);
    try {
      const zipBlob = await buildBrowserExtensionZip(normalized);
      downloadBlob(zipBlob, 'fikralab-media-extension.zip');
      setExtSuccess(t.mediaDownloader.extensionDownloaded);
    } catch (err) {
      setExtError(err instanceof Error ? err.message : t.mediaDownloader.extensionInvalidUrl);
    } finally {
      setExtBuilding(false);
    }
  };

  const thumbSrc = useMemo(() => {
    if (thumbFailed || !result) return null;
    if (result.thumbnailDataUrl) return result.thumbnailDataUrl;
    if (desktopBridge) return null;
    if (result.inspectId && result.thumbnailUrl) {
      return `/api/media/thumbnail?inspectId=${encodeURIComponent(result.inspectId)}`;
    }
    return null;
  }, [result, thumbFailed, desktopBridge]);

  const mediaFrame = useMemo(() => {
    if (!result) {
      return {
        orientation: 'landscape' as MediaOrientation,
        streamWidth: undefined as number | undefined,
        streamHeight: undefined as number | undefined,
        frameClass: 'aspect-video w-full',
      };
    }

    const streamOptionWithDims =
      (activeOption?.width && activeOption?.height ? activeOption : undefined) ??
      result.options?.find((o) => o.kind === 'video' && o.width && o.height) ??
      result.options?.find((o) => o.width && o.height);

    const streamWidth = streamOptionWithDims?.width ?? result.width;
    const streamHeight = streamOptionWithDims?.height ?? result.height;
    const sourceUrl = result.sourceUrl || '';
    const isShortsUrl = /youtube\.com\/shorts\//i.test(sourceUrl);
    const isVerticalSocialUrl =
      /youtube\.com\/shorts\/|instagram\.com\/reels?\/|facebook\.com\/reel\//i.test(sourceUrl);

    let orientation: MediaOrientation;
    let ratio: number | undefined;

    if (streamWidth && streamHeight) {
      ratio = streamWidth / streamHeight;
      orientation = ratio < 0.9 ? 'portrait' : ratio > 1.1 ? 'landscape' : 'square';
    } else if (
      thumbDims &&
      thumbDims.w > 0 &&
      thumbDims.h > 0 &&
      !(isShortsUrl && thumbDims.w > thumbDims.h)
    ) {
      ratio = thumbDims.w / thumbDims.h;
      orientation = ratio < 0.9 ? 'portrait' : ratio > 1.1 ? 'landscape' : 'square';
    } else if (result.orientation) {
      orientation = result.orientation;
    } else if (isVerticalSocialUrl || result.platform === 'tiktok') {
      orientation = 'portrait';
    } else {
      orientation = 'landscape';
    }

    let frameClass = 'aspect-video w-full';
    if (orientation === 'portrait') {
      frameClass =
        ratio && ratio >= 0.72 && ratio < 0.9
          ? 'aspect-[4/5] max-w-[310px] mx-auto w-full'
          : 'aspect-[9/16] max-w-[260px] sm:max-w-[280px] mx-auto w-full';
    } else if (orientation === 'square') {
      frameClass = 'aspect-square max-w-[350px] mx-auto w-full';
    }

    return {
      orientation,
      streamWidth,
      streamHeight,
      frameClass,
    };
  }, [result, activeOption, thumbDims]);

  const durationText = formatDuration(result?.durationSec);

  return (
    <div className="space-y-8 text-start">
      {/* DESKTOP OFFLINE BANNER */}
      {desktopBridge && !effectiveOnline && (
        <section className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/35 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <WifiOff className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.mediaDownloader.offlineDesktopBannerTitle}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.mediaDownloader.offlineDesktopBannerSub}
              </p>
            </div>
          </div>

          {desktopBridge.mediaPickLocal && (
            <button
              type="button"
              disabled={pickingLocal}
              onClick={() => void handlePickLocalMedia()}
              className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap inline-flex items-center justify-center gap-2 shrink-0 transition-colors disabled:opacity-60"
            >
              {pickingLocal ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FolderOpen className="w-4 h-4" />
              )}
              <span>{t.mediaDownloader.convertLocalBtn}</span>
            </button>
          )}
        </section>
      )}

      {/* HERO SEARCH SURFACE */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] px-5 py-9 sm:px-10 sm:py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -start-24 w-72 h-72 rounded-full bg-blue-500/10 dark:bg-blue-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -end-24 w-72 h-72 rounded-full bg-amber-500/12 dark:bg-amber-500/10 blur-3xl"
        />

        <div className="relative max-w-3xl mx-auto text-center space-y-6">
          <div className="space-y-3">
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              <span className="bg-gradient-to-r from-blue-600 via-indigo-500 to-amber-500 bg-clip-text text-transparent">
                {t.mediaDownloader.heroHeadlineLead} {t.mediaDownloader.heroHeadlineAccent}
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
              {t.mediaDownloader.heroSub}
            </p>
          </div>

          {/* Search / Link Paste Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAnalyze();
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <div className="relative flex-1 flex items-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 focus-within:border-blue-600 dark:focus-within:border-amber-500 transition-colors shadow-xs">
              <Link2 className="w-4 h-4 text-slate-400 absolute start-4 pointer-events-none shrink-0" />
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text').trim();
                  if (pasted && extractPreviewUrlFromText(pasted) && effectiveOnline) {
                    e.preventDefault();
                    setInputText(pasted);
                    void handleAnalyze(pasted);
                  }
                }}
                placeholder={t.mediaDownloader.inputPlaceholder}
                autoComplete="off"
                spellCheck={false}
                className="w-full min-h-[52px] ps-11 pe-20 py-3 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <div className="absolute end-2 flex items-center gap-1">
                {inputText && (
                  <button
                    type="button"
                    onClick={() => {
                      setInputText('');
                      setErrorMsg(null);
                    }}
                    title={t.mediaDownloader.clearInput}
                    aria-label={t.mediaDownloader.clearInput}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handlePasteFromClipboard()}
                  title={t.mediaDownloader.pasteFromClipboard}
                  aria-label={t.mediaDownloader.pasteFromClipboard}
                  className="p-2 rounded-xl text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-amber-400 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <ClipboardPaste className="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={inspecting || !effectiveOnline}
              className="min-h-[52px] px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              {inspecting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.mediaDownloader.analyzingBtn}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>{t.mediaDownloader.getLinksBtn}</span>
                </>
              )}
            </button>
          </form>

          {/* Secondary Actions: Offline Local File Converter (Desktop) & Browser Extension */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {desktopBridge?.mediaPickLocal && (
              <button
                type="button"
                disabled={pickingLocal}
                onClick={() => void handlePickLocalMedia()}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-500 dark:hover:border-amber-500 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                {pickingLocal ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-amber-400" />
                )}
                <span>{t.mediaDownloader.convertLocalBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setExtError(null);
                setExtSuccess(null);
                setShowExtensionModal(true);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-500 dark:hover:border-amber-500 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors"
            >
              <Puzzle className="w-3.5 h-3.5 text-blue-600 dark:text-amber-400" />
              <span>{t.mediaDownloader.extensionButton}</span>
            </button>
          </div>

          {extractedShareUrl && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 text-xs text-blue-700 dark:text-blue-300 max-w-full">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="shrink-0 font-medium">{t.mediaDownloader.shareLinkDetected}</span>
              <span className="font-mono truncate">{extractedShareUrl}</span>
            </div>
          )}

          {/* Supported Platforms Footer Line */}
          <div className="space-y-2.5 pt-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.mediaDownloader.supportedPlatformsLabel}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {SUPPORTED_BADGES.map((pid) => (
                <span
                  key={pid}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                >
                  {t.mediaDownloader.platforms[pid]}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FEEDBACK MESSAGES */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
          <span className="min-w-0 break-words">{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="min-w-0">{statusMsg}</span>
        </div>
      )}

      {/* LOADING SKELETON */}
      {inspecting && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-5 aspect-video rounded-xl bg-slate-100 dark:bg-slate-800" />
          <div className="lg:col-span-7 space-y-4">
            <div className="h-6 w-2/3 rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-4 w-1/3 rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="grid grid-cols-4 gap-2 pt-2">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
            <div className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 mt-4" />
          </div>
        </section>
      )}

      {/* RESULT CARD */}
      {!inspecting && result && result.ok && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] p-5 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT: THUMBNAIL + META */}
            <div className="lg:col-span-5 space-y-3">
              <div
                className={`relative ${mediaFrame.frameClass} rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900 flex items-center justify-center transition-all`}
              >
                {thumbSrc ? (
                  <img
                    src={thumbSrc}
                    alt={result.title || 'Media preview'}
                    referrerPolicy="no-referrer"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setThumbDims({ w: img.naturalWidth, h: img.naturalHeight });
                      }
                    }}
                    onError={() => setThumbFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-slate-400">
                    {result.mediaKind === 'audio' ? (
                      <Music className="w-10 h-10" />
                    ) : result.mediaKind === 'image' ? (
                      <ImageIcon className="w-10 h-10" />
                    ) : (
                      <Film className="w-10 h-10" />
                    )}
                    <span className="text-xs font-medium uppercase tracking-wider">
                      {result.isLocalOffline
                        ? t.mediaDownloader.localFileBadge
                        : result.platform
                          ? t.mediaDownloader.platforms[result.platform]
                          : 'Media'}
                    </span>
                  </div>
                )}

                {durationText && (
                  <span className="absolute bottom-2.5 end-2.5 px-2 py-0.5 rounded-md bg-slate-950/85 text-white text-xs font-mono tabular-nums inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {durationText}
                  </span>
                )}
              </div>

              <div
                className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300 ${
                  mediaFrame.orientation !== 'landscape' ? 'justify-center' : ''
                }`}
              >
                {result.isLocalOffline ? (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                    <FolderOpen className="w-3.5 h-3.5" />
                    {t.mediaDownloader.localFileBadge}
                  </span>
                ) : result.platform ? (
                  <span>{t.mediaDownloader.platforms[result.platform]}</span>
                ) : null}

                {result.mediaKind !== 'audio' && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400">
                      {mediaFrame.orientation === 'portrait' ? (
                        <Smartphone className="w-3.5 h-3.5" />
                      ) : mediaFrame.orientation === 'square' ? (
                        <Square className="w-3.5 h-3.5" />
                      ) : (
                        <Monitor className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {mediaFrame.orientation === 'portrait'
                          ? t.mediaDownloader.orientationPortrait
                          : mediaFrame.orientation === 'square'
                            ? t.mediaDownloader.orientationSquare
                            : t.mediaDownloader.orientationLandscape}
                      </span>
                      {mediaFrame.streamWidth && mediaFrame.streamHeight && (
                        <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                          {mediaFrame.streamWidth}×{mediaFrame.streamHeight}
                        </span>
                      )}
                    </span>
                  </>
                )}

                {result.watermarkFreeAvailable && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {t.mediaDownloader.noWatermarkBadge}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* RIGHT: FORMATS + QUALITY + DOWNLOAD CTA */}
            <div className="lg:col-span-7 space-y-5 min-w-0">
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">
                    {result.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setResult(null);
                      setErrorMsg(null);
                      setStatusMsg(null);
                      setThumbDims(null);
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-amber-400 whitespace-nowrap shrink-0"
                  >
                    {t.mediaDownloader.resetResult}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {result.author && (
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5" />
                      <span>{result.author}</span>
                    </span>
                  )}
                  {result.sourceUrl && (
                    <span className="font-mono truncate max-w-full sm:max-w-xs">
                      {result.sourceUrl}
                    </span>
                  )}
                </div>
              </div>

              {result.partialNotice && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                  {result.partialNotice}
                </div>
              )}

              {/* Media-Specific Formats */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.mediaDownloader.formatSectionTitle}
                </p>

                {groupedFormats.video.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      {t.mediaDownloader.videoFormatsGroup}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {groupedFormats.video.map((fmt) => {
                        const active = selectedFormat === fmt;
                        return (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => setSelectedFormat(fmt)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase border transition-colors ${
                              active
                                ? 'bg-blue-600 text-white border-blue-600 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                                : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500'
                            }`}
                          >
                            {fmt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {groupedFormats.audio.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      {t.mediaDownloader.audioFormatsGroup}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {groupedFormats.audio.map((fmt) => {
                        const active = selectedFormat === fmt;
                        return (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => setSelectedFormat(fmt)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase border transition-colors ${
                              active
                                ? 'bg-blue-600 text-white border-blue-600 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                                : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500'
                            }`}
                          >
                            {fmt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {groupedFormats.image.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      {t.mediaDownloader.imageFormatsGroup}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {groupedFormats.image.map((fmt) => {
                        const active = selectedFormat === fmt;
                        return (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => setSelectedFormat(fmt)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase border transition-colors ${
                              active
                                ? 'bg-blue-600 text-white border-blue-600 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                                : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500'
                            }`}
                          >
                            {fmt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Quality / Stream Options */}
              {matchingOptions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t.mediaDownloader.qualitySectionTitle}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {matchingOptions.map((opt) => {
                      const active = activeOption?.optionId === opt.optionId;
                      return (
                        <button
                          key={opt.optionId}
                          type="button"
                          onClick={() => setSelectedOptionId(opt.optionId)}
                          className={`px-3.5 py-2.5 rounded-xl border text-start flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'border-blue-600 bg-blue-50/70 dark:border-amber-500 dark:bg-amber-950/25'
                              : 'border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-400'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {opt.qualityLabel}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {opt.watermarkFree
                                ? t.mediaDownloader.watermarkFreeShort
                                : t.mediaDownloader.withWatermarkShort}
                              {opt.sizeBytes ? ` · ${formatBytes(opt.sizeBytes)}` : ''}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[10px] font-mono font-bold uppercase text-slate-700 dark:text-slate-300 shrink-0">
                            {opt.nativeFormat}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Primary Download Button */}
              <button
                type="button"
                disabled={downloading || !activeOption}
                onClick={() => void handleDownload()}
                className="w-full py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {downloading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.mediaDownloader.downloadingBtn}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>
                      {t.mediaDownloader.downloadNowBtn} {selectedFormat.toUpperCase()}
                      {activeOption ? ` · ${activeOption.qualityLabel}` : ''}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* CAPABILITY HIGHLIGHTS */}
      {!result && !inspecting && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t.mediaDownloader.highlights.noWatermarkTitle}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.mediaDownloader.highlights.noWatermarkDesc}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Music className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t.mediaDownloader.highlights.multiFormatTitle}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.mediaDownloader.highlights.multiFormatDesc}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t.mediaDownloader.highlights.smartShareTitle}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.mediaDownloader.highlights.smartShareDesc}
            </p>
          </div>
        </section>
      )}

      {/* RECENT DOWNLOAD LINKS HISTORY */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {t.mediaDownloader.recentLinksTitle}
          </h3>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                saveHistory([]);
              }}
              className="text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.mediaDownloader.clearHistory}</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
            {t.mediaDownloader.emptyHistoryHint}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {history.map((item) => (
              <div
                key={item.url}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF9F6] dark:hover:bg-slate-900/60 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                    {t.mediaDownloader.platforms[item.platform]} · {item.url}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!effectiveOnline}
                  onClick={() => {
                    setInputText(item.url);
                    void handleAnalyze(item.url);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 disabled:opacity-50 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{t.mediaDownloader.loadAgain}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* BROWSER EXTENSION MODAL */}
      {showExtensionModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fikralab-ext-title"
          onClick={() => setShowExtensionModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] p-6 space-y-5 shadow-xl text-start max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Puzzle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3
                    id="fikralab-ext-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    {t.mediaDownloader.extensionTitle}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Chrome · Opera · Edge · Brave · Firefox
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowExtensionModal(false)}
                aria-label={t.common.close}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.mediaDownloader.extensionSubtitle}
            </p>

            {/* Optional 1-Click Official Store Install Links (when configured) */}
            {(storeUrls.chrome || storeUrls.edge || storeUrls.firefox) && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {t.mediaDownloader.extensionStoreReadyTitle}
                </p>
                <div className="flex flex-wrap gap-2">
                  {storeUrls.chrome && (
                    <a
                      href={storeUrls.chrome}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <span>{t.mediaDownloader.extensionStoreAddChrome}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {storeUrls.edge && (
                    <a
                      href={storeUrls.edge}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <span>{t.mediaDownloader.extensionStoreAddEdge}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {storeUrls.firefox && (
                    <a
                      href={storeUrls.firefox}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-500 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <span>{t.mediaDownloader.extensionStoreAddFirefox}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Clear Explanation of Browser Auto-Install Security Rule */}
            <div className="rounded-xl bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 px-3.5 py-3 space-y-1">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                {t.mediaDownloader.extensionWhyManualTitle}
              </p>
              <p className="text-[11px] text-amber-800 dark:text-amber-300/90 leading-relaxed">
                {t.mediaDownloader.extensionWhyManualDesc}
              </p>
            </div>

            {/* Configurable FikraLab Web URL */}
            <div className="space-y-1.5">
              <label
                htmlFor="ext-app-url"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {t.mediaDownloader.extensionAppUrlLabel}
              </label>
              <input
                id="ext-app-url"
                type="url"
                value={extAppUrl}
                onChange={(e) => {
                  setExtAppUrl(e.target.value);
                  if (extError) setExtError(null);
                  if (extSuccess) setExtSuccess(null);
                }}
                placeholder="https://fikralab-1337-cross-platform.web.app"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-amber-500"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t.mediaDownloader.extensionAppUrlHint}
              </p>
            </div>

            {extError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {extError}
              </div>
            )}

            {extSuccess && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="min-w-0 break-words">{extSuccess}</span>
              </div>
            )}

            <div className="space-y-2">
              {desktopBridge?.mediaSaveExtensionFolder && (
                <button
                  type="button"
                  disabled={extPreparingFolder}
                  onClick={() => void handlePrepareExtensionFolder()}
                  className="w-full py-3 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 disabled:opacity-60 text-white dark:text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {extPreparingFolder ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FolderOpen className="w-4 h-4" />
                  )}
                  <span>{t.mediaDownloader.extensionPrepareFolderBtn}</span>
                </button>
              )}

              <button
                type="button"
                disabled={extBuilding}
                onClick={() => void handleDownloadExtensionZip()}
                className={`w-full py-3 px-4 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                  desktopBridge?.mediaSaveExtensionFolder
                    ? 'border border-slate-200 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-500 text-slate-800 dark:text-slate-100'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {extBuilding ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{t.mediaDownloader.extensionDownloadZip}</span>
              </button>
            </div>

            {/* Interactive Guided Setup per Browser */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {t.mediaDownloader.extensionStepsTitle}
                </h4>
                <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  {(['chrome', 'opera', 'edge', 'brave', 'firefox'] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setExtBrowserTab(b)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold capitalize whitespace-nowrap shrink-0 transition-colors ${
                        extBrowserTab === b
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              {/* Copyable Browser Extensions URL Bar */}
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <code className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
                  {browserExtensionsAddress}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyBrowserExtensionsUrl()}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  {extUrlCopied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      <span>{t.mediaDownloader.extensionCopiedUrl}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>{t.mediaDownloader.extensionCopyUrl}</span>
                    </>
                  )}
                </button>
              </div>

              {extBrowserTab === 'firefox' ? (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.mediaDownloader.extensionStepFirefox}
                </p>
              ) : (
                <div className="space-y-2">
                  <ol className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-decimal list-inside">
                    <li>
                      {desktopBridge?.mediaSaveExtensionFolder
                        ? t.mediaDownloader.extensionStep1Desktop
                        : t.mediaDownloader.extensionStep1}
                    </li>
                    <li>{t.mediaDownloader.extensionStep2}</li>
                    <li>{t.mediaDownloader.extensionStep3}</li>
                  </ol>
                  <p className="text-[11px] font-medium text-blue-700 dark:text-blue-400 leading-relaxed">
                    {t.mediaDownloader.extensionDragHint}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

