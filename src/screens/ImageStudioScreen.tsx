import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Brush,
  Check,
  Code2,
  Columns2,
  Combine,
  Copy,
  Crop,
  Download,
  EyeOff,
  FileImage,
  FileOutput,
  FlipHorizontal2,
  FlipVertical2,
  Globe,
  Image as ImageIcon,
  Info,
  Layers,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  Pipette,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Stamp,
  Trash2,
  Upload,
  Wand2,
  WifiOff,
  X,
} from 'lucide-react';
import { FormatPickerPopover } from '../components/FormatPickerPopover';
import {
  DEFAULT_PHOTO_ADJUSTMENTS,
  buildSafeHtmlDocument,
  canvasToBlob,
  compressImageItem,
  computeAutoEnhanceAdjustments,
  createAnimatedGifFromFiles,
  createOfflineSampleImage,
  cropImageItem,
  detectEdgeBackgroundHex,
  detectPrivacyCandidateRegions,
  downloadBlob,
  extractColorPalette,
  formatBytes,
  getExtensionForFormat,
  inspectImageMetadata,
  loadHtmlImage,
  loadImageInputFile,
  renderCollageCanvas,
  renderHtmlToImageBlob,
  renderMemeCanvas,
  renderPaletteCardCanvas,
  renderPhotoEditorCanvas,
  renderPrivacyRedactCanvas,
  renderRemoveBackgroundCanvas,
  renderSocialPresetCanvas,
  renderWatermarkCanvas,
  resizeImageItem,
  rotateImageItem,
  stripExtension,
  stripMetadataCleanBlob,
  upscaleImageItem,
} from '../core/imageEngine';
import {
  IMAGE_STUDIO_TOOLS,
  SOCIAL_PRESETS,
  type CollageLayoutId,
  type CropRectNormalized,
  type DrawStroke,
  type ExifSummary,
  type ImageInputFile,
  type ImageOutputFormat,
  type ImageStudioToolId,
  type ImageToolCategory,
  type PaletteSwatch,
  type PhotoAdjustments,
  type RedactRegion,
  type SocialPresetId,
  type TextOverlayLayer,
  type WatermarkAnchor,
} from '../core/imageTypes';
import { getDesktopBridge } from '../core/platform';
import { useI18n } from '../i18n';

const TOOL_ICONS: Record<ImageStudioToolId, React.ReactNode> = {
  compress: <Minimize2 className="w-5 h-5" />,
  resize: <Maximize2 className="w-5 h-5" />,
  crop: <Crop className="w-5 h-5" />,
  'to-jpg': <FileImage className="w-5 h-5" />,
  'convert-from-jpg': <FileOutput className="w-5 h-5" />,
  'photo-editor': <Sliders className="w-5 h-5" />,
  upscale: <Sparkles className="w-5 h-5" />,
  'remove-bg': <Scissors className="w-5 h-5" />,
  watermark: <Stamp className="w-5 h-5" />,
  meme: <Smile className="w-5 h-5" />,
  rotate: <RotateCw className="w-5 h-5" />,
  'html-to-image': <Code2 className="w-5 h-5" />,
  'blur-face': <EyeOff className="w-5 h-5" />,
  'social-resizer': <Layers className="w-5 h-5" />,
  collage: <LayoutGrid className="w-5 h-5" />,
  metadata: <Info className="w-5 h-5" />,
  palette: <Palette className="w-5 h-5" />,
};

const TOOL_ACCENT_STYLES: Record<ImageStudioToolId, string> = {
  compress: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
  resize: 'bg-blue-500/12 text-blue-700 dark:text-blue-400',
  crop: 'bg-sky-500/12 text-sky-700 dark:text-sky-400',
  'to-jpg': 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  'convert-from-jpg': 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  'photo-editor': 'bg-rose-500/12 text-rose-700 dark:text-rose-400',
  upscale: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
  'remove-bg': 'bg-teal-500/12 text-teal-700 dark:text-teal-400',
  watermark: 'bg-blue-600/12 text-blue-700 dark:text-blue-400',
  meme: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  rotate: 'bg-sky-500/12 text-sky-700 dark:text-sky-400',
  'html-to-image': 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  'blur-face': 'bg-slate-900/10 text-slate-800 dark:bg-slate-700/40 dark:text-slate-200',
  'social-resizer': 'bg-blue-500/12 text-blue-700 dark:text-blue-400',
  collage: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  metadata: 'bg-slate-900/10 text-slate-800 dark:bg-slate-700/40 dark:text-slate-200',
  palette: 'bg-rose-500/12 text-rose-700 dark:text-rose-400',
};

const DEFAULT_HTML_SNIPPET = `<div class="card">
  <div class="kicker">FIKRALAB STUDIO</div>
  <h1>Offline HTML to Image Card</h1>
  <p>Design crisp social banners, product announcements, and receipts with pure HTML & CSS.</p>
  <div class="footer">
    <span class="badge">100% Local Render</span>
    <span class="price">Ready to Export</span>
  </div>
</div>`;

const DEFAULT_CSS_SNIPPET = `.card {
  width: 100%;
  height: 100%;
  padding: 48px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: linear-gradient(135deg, #090C12 0%, #1E293B 60%, #1D4ED8 100%);
  color: #FAF9F6;
}
.kicker {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #F59E0B;
}
h1 {
  margin: 12px 0;
  font-size: 40px;
  line-height: 1.15;
  font-weight: 800;
}
p {
  margin: 0;
  font-size: 18px;
  line-height: 1.5;
  color: #CBD5E1;
  max-width: 580px;
}
.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 24px;
  border-top: 1px solid rgba(255,255,255,0.14);
}
.badge {
  background: #F59E0B;
  color: #090C12;
  padding: 8px 16px;
  border-radius: 8px;
  font-weight: 700;
  font-size: 14px;
}
.price {
  font-family: monospace;
  font-size: 16px;
  color: #93C5FD;
}`;

const WATERMARK_GRID: WatermarkAnchor[] = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

const QUICK_COLORS = ['#0F172A', '#FFFFFF', '#2563EB', '#F59E0B', '#059669', '#DC2626'];

function CheckerboardBackdrop() {
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    >
      <defs>
        <pattern
          id="fikralab-checker"
          width="20"
          height="20"
          patternUnits="userSpaceOnUse"
        >
          <rect
            width="10"
            height="10"
            className="fill-slate-200/80 dark:fill-slate-800/80"
          />
          <rect
            x="10"
            width="10"
            height="10"
            className="fill-white dark:fill-slate-900"
          />
          <rect
            y="10"
            width="10"
            height="10"
            className="fill-white dark:fill-slate-900"
          />
          <rect
            x="10"
            y="10"
            width="10"
            height="10"
            className="fill-slate-200/80 dark:fill-slate-800/80"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#fikralab-checker)" />
    </svg>
  );
}

export function ImageStudioScreen({ isOnline: propIsOnline }: { isOnline?: boolean } = {}) {
  const { t } = useI18n();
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
  const isDesktopApp = Boolean(getDesktopBridge());

  // Hub vs active workbench state
  const [activeTool, setActiveTool] = useState<ImageStudioToolId | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ImageToolCategory>('all');

  // Uploaded file queue
  const [files, setFiles] = useState<ImageInputFile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingOver, setDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wmLogoInputRef = useRef<HTMLInputElement | null>(null);

  // Toast / status feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  // Live preview rendering state
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [estimatedSizeBytes, setEstimatedSizeBytes] = useState<number | null>(null);
  const [outputDims, setOutputDims] = useState<{ w: number; h: number } | null>(null);

  // Shared format & quality
  const [outputFormat, setOutputFormat] = useState<ImageOutputFormat>('png');
  const [quality, setQuality] = useState<number>(85);

  // Compress
  const [compressFormat, setCompressFormat] = useState<ImageOutputFormat>('jpeg');
  const [targetMaxKb, setTargetMaxKb] = useState<number>(0);

  // Resize
  const [resizeMode, setResizeMode] = useState<'pixels' | 'percent'>('pixels');
  const [resizeW, setResizeW] = useState<number>(1200);
  const [resizeH, setResizeH] = useState<number>(800);
  const [resizePercent, setResizePercent] = useState<number>(50);
  const [keepAspect, setKeepAspect] = useState<boolean>(true);
  const [doNotEnlarge, setDoNotEnlarge] = useState<boolean>(true);

  // Crop
  const [cropAspect, setCropAspect] = useState<number | null>(null);
  const [cropRect, setCropRect] = useState<CropRectNormalized>({
    x: 0.1,
    y: 0.1,
    w: 0.8,
    h: 0.8,
  });
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const cropDragRef = useRef<{
    type: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    orig: CropRectNormalized;
  } | null>(null);

  // Convert to JPG / Convert from JPG
  const [matteBg, setMatteBg] = useState<string>('#FFFFFF');
  const [convertTargetFormat, setConvertTargetFormat] =
    useState<ImageOutputFormat>('png');
  const [animatedGifMode, setAnimatedGifMode] = useState<boolean>(false);
  const [gifDelayMs, setGifDelayMs] = useState<number>(450);
  const [gifLoop, setGifLoop] = useState<boolean>(true);

  // Rotate & Flip
  const [rotateDeg, setRotateDeg] = useState<number>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [flipV, setFlipV] = useState<boolean>(false);
  const [orientationFilter, setOrientationFilter] = useState<
    'all' | 'landscape' | 'portrait'
  >('all');

  // Upscale
  const [upscaleFactor, setUpscaleFactor] = useState<2 | 3 | 4>(2);
  const [upscaleSharpen, setUpscaleSharpen] = useState<number>(35);
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [upscaleCompareMode, setUpscaleCompareMode] = useState<'split' | 'side-by-side'>('split');
  const upscaleSplitStageRef = useRef<HTMLDivElement | null>(null);
  const upscaleDraggingRef = useRef<boolean>(false);

  // Remove Background
  const [bgTargetHex, setBgTargetHex] = useState<string>('#F3F4F6');
  const [bgTolerance, setBgTolerance] = useState<number>(42);
  const [bgFeather, setBgFeather] = useState<number>(14);
  const [bgEdgeFlood, setBgEdgeFlood] = useState<boolean>(true);
  const [bgInvertMask, setBgInvertMask] = useState<boolean>(false);
  const [bgReplacement, setBgReplacement] = useState<'transparent' | string>(
    'transparent'
  );
  const [eyedropperActive, setEyedropperActive] = useState<boolean>(false);
  const removeBgPreviewImgRef = useRef<HTMLImageElement | null>(null);

  // Watermark
  const [wmMode, setWmMode] = useState<'text' | 'image'>('text');
  const [wmText, setWmText] = useState<string>('© FikraLab');
  const [wmFontSize, setWmFontSize] = useState<number>(44);
  const [wmColor, setWmColor] = useState<string>('#FFFFFF');
  const [wmOpacity, setWmOpacity] = useState<number>(0.75);
  const [wmRotation, setWmRotation] = useState<number>(-22);
  const [wmAnchor, setWmAnchor] = useState<WatermarkAnchor>('bottom-right');
  const [wmTileGap, setWmTileGap] = useState<number>(2.0);
  const [wmLogoUrl, setWmLogoUrl] = useState<string | null>(null);
  const [wmLogoScale, setWmLogoScale] = useState<number>(22);

  // Meme Generator
  const [memeTopText, setMemeTopText] = useState<string>('WHEN YOUR CLIENT');
  const [memeBottomText, setMemeBottomText] = useState<string>('APPROVES THE DEVIS IN 5 MIN');
  const [memeFontSize, setMemeFontSize] = useState<number>(58);
  const [memeFontFamily, setMemeFontFamily] =
    useState<TextOverlayLayer['fontFamily']>('impact');
  const [memeTextColor, setMemeTextColor] = useState<string>('#FFFFFF');
  const [memeStrokeColor, setMemeStrokeColor] = useState<string>('#0F172A');
  const [memeUppercase, setMemeUppercase] = useState<boolean>(true);
  const [memeHeaderBar, setMemeHeaderBar] = useState<boolean>(false);
  const [memeExtraLayers] = useState<TextOverlayLayer[]>([]);

  // Photo Editor
  const [adjustments, setAdjustments] = useState<PhotoAdjustments>(
    DEFAULT_PHOTO_ADJUSTMENTS
  );
  const [activeFilterPreset, setActiveFilterPreset] = useState<string>('original');
  const [drawMode, setDrawMode] = useState<boolean>(false);
  const [brushColor, setBrushColor] = useState<string>('#F59E0B');
  const [brushWidth, setBrushWidth] = useState<number>(10);
  const [drawStrokes, setDrawStrokes] = useState<DrawStroke[]>([]);
  const [editorTextLayers, setEditorTextLayers] = useState<TextOverlayLayer[]>([]);
  const drawingActiveStrokeRef = useRef<DrawStroke | null>(null);

  // Blur Face / Privacy Redact
  const [redactRegions, setRedactRegions] = useState<RedactRegion[]>([]);
  const [redactMode, setRedactMode] = useState<'blur' | 'pixelate' | 'solid'>('blur');
  const [redactShape, setRedactShape] = useState<'rect' | 'ellipse'>('ellipse');
  const [redactIntensity, setRedactIntensity] = useState<number>(26);
  const [draftRedactBox, setDraftRedactBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const redactStartRef = useRef<{ x: number; y: number } | null>(null);

  // HTML to Image
  const [htmlMarkup, setHtmlMarkup] = useState<string>(DEFAULT_HTML_SNIPPET);
  const [htmlCss, setHtmlCss] = useState<string>(DEFAULT_CSS_SNIPPET);
  const [htmlWidth, setHtmlWidth] = useState<number>(1080);
  const [htmlHeight, setHtmlHeight] = useState<number>(640);
  const [htmlBg] = useState<string>('#FFFFFF');
  const [htmlFormat, setHtmlFormat] = useState<ImageOutputFormat>('png');
  const [htmlUrlInput, setHtmlUrlInput] = useState<string>('');
  const [urlFetching, setUrlFetching] = useState<boolean>(false);
  const [urlStatus, setUrlStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const loadedHtmlUrlRef = useRef<string | null>(null);

  // Social Kit
  const [socialFit, setSocialFit] = useState<'cover' | 'contain'>('cover');
  const [socialBg, setSocialBg] = useState<string>('#0F172A');
  const [selectedSocialPreset, setSelectedSocialPreset] =
    useState<SocialPresetId>('ig-square');

  // Collage Maker
  const [collageLayout, setCollageLayout] = useState<CollageLayoutId>('2x2');
  const [collageGap, setCollageGap] = useState<number>(20);
  const [collageRadius, setCollageRadius] = useState<number>(16);
  const [collageBg, setCollageBg] = useState<string>('#FFFFFF');

  // Metadata & Palette
  const [exifInfo, setExifInfo] = useState<ExifSummary | null>(null);
  const [paletteSwatches, setPaletteSwatches] = useState<PaletteSwatch[]>([]);

  const selectedFile = useMemo(
    () => files.find((f) => f.id === selectedId) ?? files[0] ?? null,
    [files, selectedId]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Cleanup objectUrls on unmount
  const filesRef = useRef<ImageInputFile[]>([]);
  filesRef.current = files;
  useEffect(() => {
    return () => {
      filesRef.current.forEach((f) => URL.revokeObjectURL(f.objectUrl));
      if (wmLogoUrl) URL.revokeObjectURL(wmLogoUrl);
    };
  }, [wmLogoUrl]);

  // Sync resize defaults when active image changes
  useEffect(() => {
    if (!selectedFile) return;
    setResizeW(selectedFile.width);
    setResizeH(selectedFile.height);
    setOutputDims({ w: selectedFile.width, h: selectedFile.height });
  }, [selectedFile?.id]);

  // Auto-detect edge color for remove-bg when image changes
  useEffect(() => {
    if (!selectedFile || activeTool !== 'remove-bg') return;
    let cancelled = false;
    loadHtmlImage(selectedFile.objectUrl)
      .then((img) => {
        if (!cancelled) {
          setBgTargetHex(detectEdgeBackgroundHex(img));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedFile?.id, activeTool]);

  // Inspect EXIF metadata & Palette when active
  useEffect(() => {
    if (!selectedFile) {
      setExifInfo(null);
      setPaletteSwatches([]);
      return;
    }
    let cancelled = false;
    if (activeTool === 'metadata') {
      inspectImageMetadata(selectedFile).then((info) => {
        if (!cancelled) setExifInfo(info);
      });
    }
    if (activeTool === 'palette') {
      loadHtmlImage(selectedFile.objectUrl)
        .then((img) => {
          if (!cancelled) setPaletteSwatches(extractColorPalette(img, 7));
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [selectedFile, activeTool]);

  // Live preview compositor for active tool
  useEffect(() => {
    if (!activeTool) return;
    if (activeTool === 'html-to-image') return;

    if (activeTool === 'collage') {
      if (files.length === 0) {
        setPreviewDataUrl(null);
        return;
      }
      let cancelled = false;
      renderCollageCanvas(files, {
        layout: collageLayout,
        width: 1200,
        height: 900,
        gap: collageGap,
        radius: collageRadius,
        bgColor: collageBg,
      })
        .then((c) => {
          if (!cancelled) {
            setPreviewDataUrl(c.toDataURL('image/png'));
            setOutputDims({ w: c.width, h: c.height });
          }
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    if (!selectedFile) {
      setPreviewDataUrl(null);
      setEstimatedSizeBytes(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const img = await loadHtmlImage(selectedFile.objectUrl);
        if (cancelled) return;

        if (activeTool === 'compress') {
          if (compressFormat === 'jpeg' || compressFormat === 'webp' || compressFormat === 'png') {
            const res = await compressImageItem(selectedFile, {
              format: compressFormat,
              quality: quality / 100,
              maxKb: targetMaxKb > 0 ? targetMaxKb : undefined,
            });
            if (cancelled) return;
            setEstimatedSizeBytes(res.blob.size);
            setOutputDims({ w: res.width, h: res.height });
            const reader = new FileReader();
            reader.onload = () => {
              if (!cancelled) setPreviewDataUrl(String(reader.result));
            };
            reader.readAsDataURL(res.blob);
          } else {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            c.getContext('2d')!.drawImage(img, 0, 0);
            const blob = await canvasToBlob(c, compressFormat, quality / 100);
            if (cancelled) return;
            setEstimatedSizeBytes(blob.size);
            setOutputDims({ w: c.width, h: c.height });
            setPreviewDataUrl(c.toDataURL('image/png'));
          }
          return;
        }

        if (activeTool === 'to-jpg') {
          const c = document.createElement('canvas');
          const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
          c.width = Math.max(1, Math.round(img.naturalWidth * scale));
          c.height = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = c.getContext('2d')!;
          ctx.fillStyle = matteBg;
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          setPreviewDataUrl(c.toDataURL('image/jpeg', quality / 100));
          setOutputDims({ w: img.naturalWidth, h: img.naturalHeight });
          return;
        }

        if (activeTool === 'resize') {
          const res = await resizeImageItem(selectedFile, {
            mode: resizeMode,
            width: resizeW,
            height: resizeH,
            percent: resizePercent,
            keepAspect,
            doNotEnlarge,
            format: outputFormat,
            quality: quality / 100,
          });
          if (cancelled) return;
          setEstimatedSizeBytes(res.blob.size);
          setOutputDims({ w: res.width, h: res.height });
          setPreviewDataUrl(selectedFile.objectUrl);
          return;
        }

        if (activeTool === 'rotate') {
          const res = await rotateImageItem(selectedFile, {
            angleDeg: rotateDeg,
            flipH,
            flipV,
            orientationFilter,
            format: outputFormat,
            quality: quality / 100,
          });
          if (cancelled) return;
          setOutputDims({ w: res.width, h: res.height });
          setEstimatedSizeBytes(res.blob.size);
          const url = URL.createObjectURL(res.blob);
          setPreviewDataUrl((prev) => {
            if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
            return url;
          });
          return;
        }

        if (activeTool === 'upscale') {
          const res = await upscaleImageItem(selectedFile, {
            factor: upscaleFactor,
            sharpen: upscaleSharpen,
            format: outputFormat,
            quality: quality / 100,
          });
          if (cancelled) return;
          setOutputDims({ w: res.width, h: res.height });
          setEstimatedSizeBytes(res.blob.size);
          setPreviewDataUrl(res.canvas.toDataURL('image/png'));
          return;
        }

        if (activeTool === 'remove-bg') {
          const c = renderRemoveBackgroundCanvas(img, {
            targetHex: bgTargetHex,
            tolerance: bgTolerance,
            feather: bgFeather,
            edgeFloodOnly: bgEdgeFlood,
            invertMask: bgInvertMask,
            replacementBg: bgReplacement,
            previewMaxDim: 920,
          });
          if (cancelled) return;
          setOutputDims({ w: img.naturalWidth, h: img.naturalHeight });
          setPreviewDataUrl(c.toDataURL('image/png'));
          return;
        }

        if (activeTool === 'watermark') {
          const logoImg = wmLogoUrl ? await loadHtmlImage(wmLogoUrl).catch(() => null) : null;
          if (cancelled) return;
          const c = renderWatermarkCanvas(img, {
            mode: wmMode,
            text: wmText,
            fontSize: wmFontSize,
            color: wmColor,
            opacity: wmOpacity,
            rotationDeg: wmRotation,
            anchor: wmAnchor,
            tileGap: wmTileGap,
            logoImg,
            logoScalePercent: wmLogoScale,
            previewMaxDim: 960,
          });
          setOutputDims({ w: img.naturalWidth, h: img.naturalHeight });
          setPreviewDataUrl(c.toDataURL('image/png'));
          return;
        }

        if (activeTool === 'meme') {
          const c = renderMemeCanvas(img, {
            topText: memeTopText,
            bottomText: memeBottomText,
            fontSize: memeFontSize,
            textColor: memeTextColor,
            strokeColor: memeStrokeColor,
            fontFamily: memeFontFamily,
            uppercase: memeUppercase,
            addWhiteHeaderBar: memeHeaderBar,
            extraLayers: memeExtraLayers,
            previewMaxDim: 960,
          });
          setOutputDims({ w: c.width, h: c.height });
          setPreviewDataUrl(c.toDataURL('image/png'));
          return;
        }

        if (activeTool === 'photo-editor') {
          const c = renderPhotoEditorCanvas(
            img,
            adjustments,
            drawStrokes,
            editorTextLayers,
            960
          );
          setOutputDims({ w: img.naturalWidth, h: img.naturalHeight });
          setPreviewDataUrl(c.toDataURL('image/png'));
          return;
        }

        if (activeTool === 'blur-face') {
          const c = renderPrivacyRedactCanvas(img, redactRegions, 960);
          setOutputDims({ w: img.naturalWidth, h: img.naturalHeight });
          setPreviewDataUrl(c.toDataURL('image/png'));
          return;
        }

        if (activeTool === 'social-resizer') {
          const spec =
            SOCIAL_PRESETS.find((s) => s.id === selectedSocialPreset) ?? SOCIAL_PRESETS[0];
          const c = await renderSocialPresetCanvas(img, spec, socialFit, socialBg);
          if (cancelled) return;
          setOutputDims({ w: spec.width, h: spec.height });
          setPreviewDataUrl(c.toDataURL('image/png'));
          return;
        }

        if (activeTool === 'palette') {
          const swatches = extractColorPalette(img, 7);
          const c = renderPaletteCardCanvas(img, swatches);
          setOutputDims({ w: img.naturalWidth, h: img.naturalHeight });
          setPreviewDataUrl(c.toDataURL('image/png'));
          return;
        }

        setOutputDims({ w: img.naturalWidth, h: img.naturalHeight });
        setPreviewDataUrl(selectedFile.objectUrl);
      } catch {
        // Ignore transient decode cancel
      }
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeTool,
    selectedFile,
    files,
    compressFormat,
    quality,
    targetMaxKb,
    matteBg,
    resizeMode,
    resizeW,
    resizeH,
    resizePercent,
    keepAspect,
    doNotEnlarge,
    outputFormat,
    rotateDeg,
    flipH,
    flipV,
    orientationFilter,
    upscaleFactor,
    upscaleSharpen,
    bgTargetHex,
    bgTolerance,
    bgFeather,
    bgEdgeFlood,
    bgInvertMask,
    bgReplacement,
    wmMode,
    wmText,
    wmFontSize,
    wmColor,
    wmOpacity,
    wmRotation,
    wmAnchor,
    wmTileGap,
    wmLogoUrl,
    wmLogoScale,
    memeTopText,
    memeBottomText,
    memeFontSize,
    memeTextColor,
    memeStrokeColor,
    memeFontFamily,
    memeUppercase,
    memeHeaderBar,
    memeExtraLayers,
    adjustments,
    drawStrokes,
    editorTextLayers,
    redactRegions,
    selectedSocialPreset,
    socialFit,
    socialBg,
    collageLayout,
    collageGap,
    collageRadius,
    collageBg,
  ]);

  const handleAddFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|bmp|ico|avif)$/i.test(f.name)
    );
    if (incoming.length === 0) return;

    setBusy(true);
    try {
      const loaded: ImageInputFile[] = [];
      for (const f of incoming) {
        try {
          loaded.push(await loadImageInputFile(f));
        } catch {
          // Skip corrupt/unsupported binary
        }
      }
      if (loaded.length > 0) {
        setFiles((prev) => [...prev, ...loaded]);
        if (!selectedId) setSelectedId(loaded[0].id);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSample = async (variant: 'studio' | 'portrait' | 'product') => {
    setBusy(true);
    try {
      const sample = await createOfflineSampleImage(variant);
      setFiles((prev) => [...prev, sample]);
      setSelectedId(sample.id);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFile = (id: string) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.objectUrl);
      const next = prev.filter((f) => f.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleClearFiles = () => {
    files.forEach((f) => URL.revokeObjectURL(f.objectUrl));
    setFiles([]);
    setSelectedId(null);
    setRedactRegions([]);
    setDrawStrokes([]);
    setEditorTextLayers([]);
    setPreviewDataUrl(null);
  };

  const openToolWorkbench = (toolId: ImageStudioToolId) => {
    setActiveTool(toolId);
    setEyedropperActive(false);
    setDrawMode(false);
    if (toolId === 'to-jpg') setOutputFormat('jpeg');
    else if (toolId === 'remove-bg') setOutputFormat('png');
  };

  // Pointer helpers for Crop frame
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = cropDragRef.current;
      const stage = cropStageRef.current;
      if (!drag || !stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = (e.clientX - drag.startX) / rect.width;
      const dy = (e.clientY - drag.startY) / rect.height;
      const o = drag.orig;
      const minSize = 0.08;

      if (drag.type === 'move') {
        const nx = Math.max(0, Math.min(1 - o.w, o.x + dx));
        const ny = Math.max(0, Math.min(1 - o.h, o.y + dy));
        setCropRect({ ...o, x: nx, y: ny });
        return;
      }

      let nx = o.x;
      let ny = o.y;
      let nw = o.w;
      let nh = o.h;

      if (drag.type.includes('e')) {
        nw = Math.max(minSize, Math.min(1 - o.x, o.w + dx));
      }
      if (drag.type.includes('s')) {
        nh = Math.max(minSize, Math.min(1 - o.y, o.h + dy));
      }
      if (drag.type.includes('w')) {
        const clampedDx = Math.min(o.w - minSize, Math.max(-o.x, dx));
        nx = o.x + clampedDx;
        nw = o.w - clampedDx;
      }
      if (drag.type.includes('n')) {
        const clampedDy = Math.min(o.h - minSize, Math.max(-o.y, dy));
        ny = o.y + clampedDy;
        nh = o.h - clampedDy;
      }

      if (cropAspect && selectedFile) {
        const imgRatio = selectedFile.width / Math.max(1, selectedFile.height);
        const normAspect = cropAspect / imgRatio;
        nh = nw / normAspect;
        if (ny + nh > 1) {
          nh = 1 - ny;
          nw = nh * normAspect;
        }
      }

      setCropRect({ x: nx, y: ny, w: nw, h: nh });
    };

    const onPointerUp = () => {
      cropDragRef.current = null;
      upscaleDraggingRef.current = false;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [cropAspect, selectedFile]);

  const updateSplitFromClientX = (clientX: number) => {
    const el = upscaleSplitStageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.max(4, Math.min(96, Math.round(pct))));
  };

  const applyAspectPreset = (ratio: number | null) => {
    setCropAspect(ratio);
    if (!ratio || !selectedFile) {
      setCropRect({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
      return;
    }
    const imgRatio = selectedFile.width / Math.max(1, selectedFile.height);
    const normAspect = ratio / imgRatio;
    let w = 0.78;
    let h = w / normAspect;
    if (h > 0.85) {
      h = 0.85;
      w = h * normAspect;
    }
    setCropRect({
      x: Math.max(0, (1 - w) / 2),
      y: Math.max(0, (1 - h) / 2),
      w: Math.min(1, w),
      h: Math.min(1, h),
    });
  };

  // Interactive handlers for Remove Background eyedropper, Photo Editor Brush, and Privacy Redact drag
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (activeTool === 'remove-bg' && eyedropperActive && selectedFile) {
      const imgEl = removeBgPreviewImgRef.current;
      if (imgEl && imgEl.naturalWidth > 0) {
        const c = document.createElement('canvas');
        c.width = imgEl.naturalWidth;
        c.height = imgEl.naturalHeight;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(imgEl, 0, 0);
        const px = Math.min(c.width - 1, Math.max(0, Math.floor(nx * c.width)));
        const py = Math.min(c.height - 1, Math.max(0, Math.floor(ny * c.height)));
        const d = ctx.getImageData(px, py, 1, 1).data;
        const hex = `#${[d[0], d[1], d[2]]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')}`.toUpperCase();
        setBgTargetHex(hex);
        setEyedropperActive(false);
        showToast(`${t.imageStudio.controls.targetColor}: ${hex}`);
      }
      return;
    }

    if (activeTool === 'photo-editor' && drawMode) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const newStroke: DrawStroke = {
        id: `${Date.now()}`,
        color: brushColor,
        width: brushWidth,
        points: [{ x: nx, y: ny }],
      };
      drawingActiveStrokeRef.current = newStroke;
      setDrawStrokes((prev) => [...prev, newStroke]);
      return;
    }

    if (activeTool === 'blur-face') {
      e.currentTarget.setPointerCapture(e.pointerId);
      redactStartRef.current = { x: nx, y: ny };
      setDraftRedactBox({ x: nx, y: ny, w: 0.01, h: 0.01 });
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (activeTool === 'photo-editor' && drawMode && drawingActiveStrokeRef.current) {
      const targetId = drawingActiveStrokeRef.current.id;
      setDrawStrokes((prev) =>
        prev.map((s) =>
          s.id === targetId ? { ...s, points: [...s.points, { x: nx, y: ny }] } : s
        )
      );
      return;
    }

    if (activeTool === 'blur-face' && redactStartRef.current) {
      const s = redactStartRef.current;
      setDraftRedactBox({
        x: Math.min(s.x, nx),
        y: Math.min(s.y, ny),
        w: Math.abs(nx - s.x),
        h: Math.abs(ny - s.y),
      });
    }
  };

  const handleStagePointerUp = () => {
    if (drawingActiveStrokeRef.current) {
      drawingActiveStrokeRef.current = null;
    }
    if (activeTool === 'blur-face' && redactStartRef.current && draftRedactBox) {
      if (draftRedactBox.w > 0.025 && draftRedactBox.h > 0.025) {
        setRedactRegions((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...draftRedactBox,
            shape: redactShape,
            mode: redactMode,
            intensity: redactIntensity,
          },
        ]);
      }
      redactStartRef.current = null;
      setDraftRedactBox(null);
    }
  };

  // Fetch public webpage HTML safely via Electron IPC or Express /api/fetch-html proxy
  const handleFetchHtmlFromUrl = async (
    overrideUrl?: string
  ): Promise<{ ok: boolean; html?: string; css?: string }> => {
    if (!effectiveOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setUrlStatus({ type: 'error', text: t.imageStudio.controls.urlOfflineNotice });
      return { ok: false };
    }
    const raw = (overrideUrl ?? htmlUrlInput).trim();
    if (!raw) {
      setUrlStatus({ type: 'error', text: t.imageStudio.controls.urlInvalid });
      return { ok: false };
    }
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Invalid protocol');
      }
    } catch {
      setUrlStatus({ type: 'error', text: t.imageStudio.controls.urlInvalid });
      return { ok: false };
    }

    setUrlFetching(true);
    setUrlStatus(null);
    try {
      const bridge = getDesktopBridge();
      const result = bridge?.fetchPublicHtml
        ? await bridge.fetchPublicHtml(normalized)
        : await (async () => {
            const res = await fetch(
              `/api/fetch-html?url=${encodeURIComponent(normalized)}`
            );
            const contentType = (res.headers.get('content-type') || '').toLowerCase();
            if (!contentType.includes('application/json')) {
              return {
                ok: false,
                error: t.imageStudio.controls.urlLoadError,
              };
            }
            return (await res.json()) as {
              ok: boolean;
              html?: string;
              css?: string;
              url?: string;
              error?: string;
            };
          })();

      if (!result.ok || !result.html) {
        setUrlStatus({
          type: 'error',
          text: result.error || t.imageStudio.controls.urlLoadError,
        });
        return { ok: false };
      }

      const nextCss = result.css ? result.css : '';
      loadedHtmlUrlRef.current = normalized;
      setHtmlMarkup(result.html);
      setHtmlCss(nextCss);
      setUrlStatus({
        type: 'success',
        text: t.imageStudio.controls.urlLoadSuccess,
      });
      showToast(t.imageStudio.controls.urlLoadSuccess);
      return { ok: true, html: result.html, css: nextCss };
    } catch (err) {
      setUrlStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : t.imageStudio.controls.urlLoadError,
      });
      return { ok: false };
    } finally {
      setUrlFetching(false);
    }
  };

  // Master Export Handler across all 17 tools
  const handleExport = async () => {
    if (!activeTool) return;
    setBusy(true);
    try {
      if (activeTool === 'html-to-image') {
        let exportHtml = htmlMarkup;
        let exportCss = htmlCss;
        const rawUrl = htmlUrlInput.trim();
        if (rawUrl) {
          const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
          if (loadedHtmlUrlRef.current !== normalized) {
            const fetched = await handleFetchHtmlFromUrl(normalized);
            if (!fetched.ok || !fetched.html) {
              return;
            }
            exportHtml = fetched.html;
            exportCss = fetched.css ?? '';
          }
        }
        const blob = await renderHtmlToImageBlob({
          htmlBody: exportHtml,
          cssText: exportCss,
          width: htmlWidth,
          height: htmlHeight,
          bgColor: htmlBg,
          format: htmlFormat,
          quality: quality / 100,
        });
        downloadBlob(
          blob,
          `fikralab-html-card.${getExtensionForFormat(htmlFormat)}`
        );
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      if (activeTool === 'collage') {
        if (files.length === 0) return;
        const c = await renderCollageCanvas(files, {
          layout: collageLayout,
          width: 1800,
          height: 1350,
          gap: collageGap * 1.5,
          radius: collageRadius * 1.5,
          bgColor: collageBg,
        });
        const blob = await canvasToBlob(c, outputFormat, quality / 100, collageBg);
        downloadBlob(
          blob,
          `fikralab-collage.${getExtensionForFormat(outputFormat)}`
        );
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      if (!selectedFile) return;

      if (activeTool === 'convert-from-jpg' && animatedGifMode) {
        const gifBlob = await createAnimatedGifFromFiles(
          files,
          gifDelayMs,
          720,
          gifLoop
        );
        downloadBlob(gifBlob, 'fikralab-animated.gif');
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      // Single-item interactive tools
      if (activeTool === 'crop') {
        const res = await cropImageItem(
          selectedFile,
          cropRect,
          outputFormat,
          quality / 100
        );
        downloadBlob(
          res.blob,
          `${stripExtension(selectedFile.name)}-cropped.${getExtensionForFormat(outputFormat)}`
        );
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      if (activeTool === 'photo-editor') {
        const img = await loadHtmlImage(selectedFile.objectUrl);
        const c = renderPhotoEditorCanvas(
          img,
          adjustments,
          drawStrokes,
          editorTextLayers
        );
        const blob = await canvasToBlob(c, outputFormat, quality / 100);
        downloadBlob(
          blob,
          `${stripExtension(selectedFile.name)}-edited.${getExtensionForFormat(outputFormat)}`
        );
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      if (activeTool === 'remove-bg') {
        const img = await loadHtmlImage(selectedFile.objectUrl);
        const c = renderRemoveBackgroundCanvas(img, {
          targetHex: bgTargetHex,
          tolerance: bgTolerance,
          feather: bgFeather,
          edgeFloodOnly: bgEdgeFlood,
          invertMask: bgInvertMask,
          replacementBg: bgReplacement,
        });
        const fmt = bgReplacement === 'transparent' && outputFormat === 'jpeg' ? 'png' : outputFormat;
        const blob = await canvasToBlob(c, fmt, quality / 100);
        downloadBlob(
          blob,
          `${stripExtension(selectedFile.name)}-nobg.${getExtensionForFormat(fmt)}`
        );
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      if (activeTool === 'meme') {
        const img = await loadHtmlImage(selectedFile.objectUrl);
        const c = renderMemeCanvas(img, {
          topText: memeTopText,
          bottomText: memeBottomText,
          fontSize: memeFontSize,
          textColor: memeTextColor,
          strokeColor: memeStrokeColor,
          fontFamily: memeFontFamily,
          uppercase: memeUppercase,
          addWhiteHeaderBar: memeHeaderBar,
          extraLayers: memeExtraLayers,
        });
        const blob = await canvasToBlob(c, outputFormat, quality / 100);
        downloadBlob(
          blob,
          `${stripExtension(selectedFile.name)}-meme.${getExtensionForFormat(outputFormat)}`
        );
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      if (activeTool === 'blur-face') {
        const img = await loadHtmlImage(selectedFile.objectUrl);
        const c = renderPrivacyRedactCanvas(img, redactRegions);
        const blob = await canvasToBlob(c, outputFormat, quality / 100);
        downloadBlob(
          blob,
          `${stripExtension(selectedFile.name)}-redacted.${getExtensionForFormat(outputFormat)}`
        );
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      if (activeTool === 'metadata') {
        const cleanFmt = outputFormat === 'jpeg' || outputFormat === 'webp' ? outputFormat : 'png';
        const blob = await stripMetadataCleanBlob(selectedFile, cleanFmt, quality / 100);
        downloadBlob(
          blob,
          `${stripExtension(selectedFile.name)}-clean.${getExtensionForFormat(cleanFmt)}`
        );
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      if (activeTool === 'palette') {
        const img = await loadHtmlImage(selectedFile.objectUrl);
        const swatches = extractColorPalette(img, 7);
        const c = renderPaletteCardCanvas(img, swatches);
        const blob = await canvasToBlob(c, 'png', 0.95);
        downloadBlob(blob, `${stripExtension(selectedFile.name)}-palette.png`);
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      if (activeTool === 'social-resizer') {
        const img = await loadHtmlImage(selectedFile.objectUrl);
        const spec =
          SOCIAL_PRESETS.find((s) => s.id === selectedSocialPreset) ?? SOCIAL_PRESETS[0];
        const c = await renderSocialPresetCanvas(img, spec, socialFit, socialBg);
        const blob = await canvasToBlob(c, outputFormat, quality / 100, socialBg);
        downloadBlob(
          blob,
          `${stripExtension(selectedFile.name)}-${spec.id}.${getExtensionForFormat(outputFormat)}`
        );
        showToast(t.imageStudio.common.exportSuccess);
        return;
      }

      // Batch-capable tools: compress, resize, to-jpg, convert-from-jpg, upscale, watermark, rotate
      const logoImg =
        activeTool === 'watermark' && wmLogoUrl
          ? await loadHtmlImage(wmLogoUrl).catch(() => null)
          : null;

      for (const item of files) {
        const base = stripExtension(item.name);
        if (activeTool === 'compress') {
          if (compressFormat === 'jpeg' || compressFormat === 'webp' || compressFormat === 'png') {
            const res = await compressImageItem(item, {
              format: compressFormat,
              quality: quality / 100,
              maxKb: targetMaxKb > 0 ? targetMaxKb : undefined,
            });
            downloadBlob(
              res.blob,
              `${base}-compressed.${getExtensionForFormat(compressFormat)}`
            );
          } else {
            const img = await loadHtmlImage(item.objectUrl);
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            c.getContext('2d')!.drawImage(img, 0, 0);
            const blob = await canvasToBlob(c, compressFormat, quality / 100);
            downloadBlob(
              blob,
              `${base}-compressed.${getExtensionForFormat(compressFormat)}`
            );
          }
        } else if (activeTool === 'resize') {
          const res = await resizeImageItem(item, {
            mode: resizeMode,
            width: resizeW,
            height: resizeH,
            percent: resizePercent,
            keepAspect,
            doNotEnlarge,
            format: outputFormat,
            quality: quality / 100,
          });
          downloadBlob(
            res.blob,
            `${base}-${res.width}x${res.height}.${getExtensionForFormat(outputFormat)}`
          );
        } else if (activeTool === 'to-jpg') {
          const img = await loadHtmlImage(item.objectUrl);
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext('2d')!;
          ctx.fillStyle = matteBg;
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0);
          const blob = await canvasToBlob(c, 'jpeg', quality / 100, matteBg);
          downloadBlob(blob, `${base}.jpg`);
        } else if (activeTool === 'convert-from-jpg') {
          const img = await loadHtmlImage(item.objectUrl);
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          c.getContext('2d')!.drawImage(img, 0, 0);
          const blob = await canvasToBlob(c, convertTargetFormat, quality / 100);
          downloadBlob(
            blob,
            `${base}.${getExtensionForFormat(convertTargetFormat)}`
          );
        } else if (activeTool === 'upscale') {
          const res = await upscaleImageItem(item, {
            factor: upscaleFactor,
            sharpen: upscaleSharpen,
            format: outputFormat,
            quality: quality / 100,
          });
          downloadBlob(
            res.blob,
            `${base}-${upscaleFactor}x.${getExtensionForFormat(outputFormat)}`
          );
        } else if (activeTool === 'watermark') {
          const img = await loadHtmlImage(item.objectUrl);
          const c = renderWatermarkCanvas(img, {
            mode: wmMode,
            text: wmText,
            fontSize: wmFontSize,
            color: wmColor,
            opacity: wmOpacity,
            rotationDeg: wmRotation,
            anchor: wmAnchor,
            tileGap: wmTileGap,
            logoImg,
            logoScalePercent: wmLogoScale,
          });
          const blob = await canvasToBlob(c, outputFormat, quality / 100);
          downloadBlob(
            blob,
            `${base}-watermarked.${getExtensionForFormat(outputFormat)}`
          );
        } else if (activeTool === 'rotate') {
          const res = await rotateImageItem(item, {
            angleDeg: rotateDeg,
            flipH,
            flipV,
            orientationFilter,
            format: outputFormat,
            quality: quality / 100,
          });
          downloadBlob(
            res.blob,
            `${base}-rotated.${getExtensionForFormat(outputFormat)}`
          );
        }
      }

      showToast(t.imageStudio.common.exportSuccess);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadFullSocialKit = async () => {
    if (!selectedFile) return;
    setBusy(true);
    try {
      const img = await loadHtmlImage(selectedFile.objectUrl);
      const base = stripExtension(selectedFile.name);
      for (const spec of SOCIAL_PRESETS) {
        const c = await renderSocialPresetCanvas(img, spec, socialFit, socialBg);
        const blob = await canvasToBlob(c, outputFormat, quality / 100, socialBg);
        downloadBlob(
          blob,
          `${base}-${spec.id}-${spec.width}x${spec.height}.${getExtensionForFormat(outputFormat)}`
        );
      }
      showToast(t.imageStudio.common.exportSuccess);
    } finally {
      setBusy(false);
    }
  };

  const applyFilterPreset = (presetId: string) => {
    setActiveFilterPreset(presetId);
    switch (presetId) {
      case 'vivid':
        setAdjustments((a) => ({
          ...a,
          brightness: 106,
          contrast: 114,
          saturation: 138,
          sepia: 0,
          grayscale: 0,
          vignette: 12,
        }));
        break;
      case 'noir':
        setAdjustments((a) => ({
          ...a,
          brightness: 102,
          contrast: 128,
          saturation: 0,
          sepia: 0,
          grayscale: 100,
          vignette: 32,
        }));
        break;
      case 'warm':
        setAdjustments((a) => ({
          ...a,
          brightness: 104,
          contrast: 106,
          saturation: 112,
          sepia: 28,
          grayscale: 0,
          vignette: 18,
        }));
        break;
      case 'crisp':
        setAdjustments((a) => ({
          ...a,
          brightness: 105,
          contrast: 118,
          saturation: 108,
          sepia: 0,
          grayscale: 0,
          sharpen: 40,
          vignette: 0,
        }));
        break;
      case 'fikralab':
        setAdjustments((a) => ({
          ...a,
          brightness: 102,
          contrast: 115,
          saturation: 118,
          sepia: 16,
          grayscale: 0,
          vignette: 22,
          frameWidth: 24,
          frameColor: '#FAF9F6',
        }));
        break;
      default:
        setAdjustments(DEFAULT_PHOTO_ADJUSTMENTS);
    }
  };

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return IMAGE_STUDIO_TOOLS.filter((tool) => {
      if (categoryFilter !== 'all' && tool.category !== categoryFilter) return false;
      if (!q) return true;
      const copy = t.imageStudio.tools[tool.id];
      return (
        copy.title.toLowerCase().includes(q) ||
        copy.description.toLowerCase().includes(q) ||
        tool.id.includes(q)
      );
    });
  }, [categoryFilter, searchQuery, t.imageStudio.tools]);

  const activeToolMeta = activeTool
    ? IMAGE_STUDIO_TOOLS.find((item) => item.id === activeTool) ?? null
    : null;

  const isBatchTool = Boolean(activeToolMeta?.supportsBatch && files.length > 1);
  const savedBytes =
    selectedFile && estimatedSizeBytes !== null && selectedFile.size > 0
      ? selectedFile.size - estimatedSizeBytes
      : null;

  // ============================================================================
  // TOOL HUB VIEW (All 17 Visual Tools Grid)
  // ============================================================================
  if (!activeTool) {
    const categories: ImageToolCategory[] = [
      'all',
      'optimize',
      'transform',
      'create',
      'privacy',
    ];

    return (
      <div className="space-y-6">
        {/* Clean FikraLab Header & Privacy Bar */}
        <section className="bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5 text-start">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
                <span>{t.imageStudio.toolsCountLabel}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                {t.imageStudio.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                {t.imageStudio.subtitle}
              </p>
              {(!effectiveOnline || isDesktopApp) && !effectiveOnline && (
                <p className="pt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.imageStudio.controls.desktopOfflineReady}</span>
                </p>
              )}
            </div>

            <div className="w-full lg:w-80 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.imageStudio.searchPlaceholder}
                  className="w-full ps-9 pe-3 py-2.5 text-sm bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          {/* Category Tabs (Responsive Horizontal Scroll on Mobile) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {categories.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-[#FAF9F6] dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500/60'
                  }`}
                >
                  {t.imageStudio.categories[cat]}
                </button>
              );
            })}
          </div>
        </section>

        {/* Responsive 17-Tool Grid (Inspired by User Screenshot + FikraLab Aesthetic) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredTools.map((tool) => {
            const copy = t.imageStudio.tools[tool.id];
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => openToolWorkbench(tool.id)}
                className="group bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 hover:border-slate-900 dark:hover:border-amber-500/80 rounded-xl p-5 flex flex-col justify-between gap-4 text-start transition-colors"
              >
                <div className="space-y-3.5 w-full">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${TOOL_ACCENT_STYLES[tool.id]}`}
                    >
                      {TOOL_ICONS[tool.id]}
                    </div>

                    {/* Zero-pill crisp typographic metadata */}
                    <span className="text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
                      {tool.isNew ? (
                        <span className="text-amber-600 dark:text-amber-400">
                          {t.imageStudio.newTag}
                        </span>
                      ) : null}
                      {tool.isNew && tool.supportsBatch ? (
                        <span aria-hidden="true"> · </span>
                      ) : null}
                      {tool.supportsBatch ? (
                        <span className="text-blue-600 dark:text-blue-400">
                          {t.imageStudio.batchTag}
                        </span>
                      ) : null}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-slate-950 dark:text-white group-hover:text-blue-600 dark:group-hover:text-amber-400 transition-colors">
                      {copy.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      {copy.description}
                    </p>
                  </div>
                </div>

                <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-amber-400">
                  <span>{t.imageStudio.openTool}</span>
                  <span aria-hidden="true" className="rtl:rotate-180">
                    →
                  </span>
                </div>
              </button>
            );
          })}
        </section>
      </div>
    );
  }

  // ============================================================================
  // INTERACTIVE WORKBENCH VIEW
  // ============================================================================
  const activeCopy = t.imageStudio.tools[activeTool];
  const needsImageUpload = activeTool !== 'html-to-image';
  const safeHtmlPreviewDoc = buildSafeHtmlDocument(htmlMarkup, htmlCss, htmlBg);

  return (
    <div className="space-y-5">
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleAddFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={wmLogoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            if (wmLogoUrl) URL.revokeObjectURL(wmLogoUrl);
            setWmLogoUrl(URL.createObjectURL(f));
            setWmMode('image');
          }
          e.target.value = '';
        }}
      />

      {/* Workbench Top Bar (Responsive for Mobile, Tablet, Laptop) */}
      <header className="bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTool(null)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500 rounded-lg transition-colors shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            <span>{t.imageStudio.backToTools}</span>
          </button>

          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${TOOL_ACCENT_STYLES[activeTool]}`}
          >
            {TOOL_ICONS[activeTool]}
          </div>

          <div className="min-w-0 text-start">
            <h2 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white truncate">
              {activeCopy.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:block">
              {activeCopy.description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Quick Switch Tool Dropdown */}
          <select
            aria-label={t.imageStudio.switchTool}
            value={activeTool}
            onChange={(e) => openToolWorkbench(e.target.value as ImageStudioToolId)}
            className="px-3 py-2 text-xs font-semibold bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {IMAGE_STUDIO_TOOLS.map((tool) => (
              <option key={tool.id} value={tool.id}>
                {t.imageStudio.tools[tool.id].title}
              </option>
            ))}
          </select>

          {needsImageUpload && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {files.length > 0
                  ? t.imageStudio.upload.addMore
                  : t.imageStudio.upload.selectImages}
              </span>
            </button>
          )}

          {files.length > 0 && needsImageUpload && (
            <button
              type="button"
              onClick={handleClearFiles}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.imageStudio.upload.clearAll}</span>
            </button>
          )}
        </div>
      </header>

      {/* Inline Toast Feedback */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Responsive Split Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT / CENTER STAGE (Preview / Upload / Interactive Canvas) */}
        <section className="lg:col-span-7 xl:col-span-8 space-y-4">
          {needsImageUpload && !selectedFile ? (
            /* Empty Upload Dropzone + Offline Sample Presets */
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDraggingOver(true);
              }}
              onDragLeave={() => setDraggingOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDraggingOver(false);
                if (e.dataTransfer.files) void handleAddFiles(e.dataTransfer.files);
              }}
              className={`bg-white dark:bg-[#0B0F17] border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center space-y-5 transition-colors ${
                draggingOver
                  ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-blue-600 dark:text-amber-400">
                <Upload className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                  {t.imageStudio.upload.dropTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {t.imageStudio.upload.dropSub}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>{t.imageStudio.upload.selectImages}</span>
                </button>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  {t.imageStudio.upload.trySample}
                </span>
                {(['studio', 'portrait', 'product'] as const).map((variant) => (
                  <button
                    key={variant}
                    type="button"
                    onClick={() => void handleLoadSample(variant)}
                    className="px-3 py-1.5 font-semibold rounded-lg bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500 text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    {variant === 'studio'
                      ? t.imageStudio.upload.sampleStudio
                      : variant === 'portrait'
                        ? t.imageStudio.upload.samplePortrait
                        : t.imageStudio.upload.sampleProduct}
                  </button>
                ))}
              </div>
            </div>
          ) : activeTool === 'html-to-image' ? (
            /* HTML to Image Isolated Safe Preview + Code Editor */
            <div className="bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2 min-w-0">
                  <span>{t.imageStudio.common.preview}</span>
                  {loadedHtmlUrlRef.current && (
                    <span className="font-mono text-[11px] font-normal text-slate-400 truncate max-w-[260px]">
                      · {loadedHtmlUrlRef.current}
                    </span>
                  )}
                </div>
                <span className="font-mono tabular-nums text-slate-400">
                  {htmlWidth} × {htmlHeight} px
                </span>
              </div>

              {urlStatus?.type === 'error' && (
                <div
                  role="alert"
                  className="px-4 py-2.5 border-b border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span className="min-w-0 break-words">{urlStatus.text}</span>
                </div>
              )}

              <div className="relative p-4 sm:p-6 bg-[#FAF9F6] dark:bg-slate-950 flex items-center justify-center overflow-auto">
                <div
                  style={{
                    width: '100%',
                    maxWidth: `${Math.min(760, htmlWidth)}px`,
                    aspectRatio: `${htmlWidth} / ${htmlHeight}`,
                  }}
                  className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white shadow-xs"
                >
                  <iframe
                    title="HTML Preview"
                    sandbox=""
                    srcDoc={safeHtmlPreviewDoc}
                    className="w-full h-full border-0"
                  />

                  {urlFetching && (
                    <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white text-xs font-semibold">
                      <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                      <span>{t.common.loading}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Live Canvas Stage (Supports Crop, Upscale Split, Eyedropper, Redact Drag, Brush) */
            <div className="bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                  <span>{t.imageStudio.common.preview}</span>
                  {selectedFile && (
                    <span className="font-mono tabular-nums text-slate-400 font-normal">
                      ({selectedFile.name})
                    </span>
                  )}
                </div>
                {outputDims && (
                  <div className="flex items-center gap-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span>
                      {outputDims.w} × {outputDims.h} px
                    </span>
                    {estimatedSizeBytes !== null && (
                      <span className="text-blue-600 dark:text-amber-400 font-semibold">
                        ~{formatBytes(estimatedSizeBytes)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Contextual Hint Bar for Interactive Canvases */}
              {(activeTool === 'crop' ||
                activeTool === 'blur-face' ||
                (activeTool === 'remove-bg' && eyedropperActive)) && (
                <div className="px-4 py-2 bg-amber-50/80 dark:bg-amber-950/35 border-b border-amber-200/80 dark:border-amber-800/60 text-xs font-medium text-amber-900 dark:text-amber-200">
                  {activeTool === 'crop'
                    ? t.imageStudio.controls.dragCropHint
                    : activeTool === 'blur-face'
                      ? t.imageStudio.controls.dragToRedactHint
                      : t.imageStudio.controls.pickHint}
                </div>
              )}

              <div className="relative p-4 sm:p-6 min-h-[300px] sm:min-h-[420px] flex items-center justify-center bg-[#FAF9F6] dark:bg-slate-950 overflow-hidden select-none">
                <CheckerboardBackdrop />

                {/* Interactive Stage Wrapper sized closely to image */}
                {activeTool === 'crop' && selectedFile ? (
                  <div
                    ref={cropStageRef}
                    className="relative inline-block max-w-full max-h-[60vh] z-10"
                  >
                    <img
                      src={selectedFile.objectUrl}
                      alt={selectedFile.name}
                      className="max-w-full max-h-[58vh] block rounded shadow-sm pointer-events-none"
                    />
                    {/* Interactive Crop Selection Frame */}
                    <div
                      style={{
                        left: `${cropRect.x * 100}%`,
                        top: `${cropRect.y * 100}%`,
                        width: `${cropRect.w * 100}%`,
                        height: `${cropRect.h * 100}%`,
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        cropDragRef.current = {
                          type: 'move',
                          startX: e.clientX,
                          startY: e.clientY,
                          orig: { ...cropRect },
                        };
                      }}
                      className="absolute border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(9,12,18,0.52)] cursor-move touch-none"
                    >
                      {/* Rule-of-thirds guides */}
                      <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                        <div className="border-r border-b border-white/30" />
                        <div className="border-r border-b border-white/30" />
                        <div className="border-b border-white/30" />
                        <div className="border-r border-b border-white/30" />
                        <div className="border-r border-b border-white/30" />
                        <div className="border-b border-white/30" />
                      </div>
                      {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                        <button
                          key={corner}
                          type="button"
                          aria-label={corner}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            cropDragRef.current = {
                              type: corner,
                              startX: e.clientX,
                              startY: e.clientY,
                              orig: { ...cropRect },
                            };
                          }}
                          className={`absolute w-3.5 h-3.5 bg-amber-400 border-2 border-slate-950 rounded-xs ${
                            corner === 'nw'
                              ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                              : corner === 'ne'
                                ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                                : corner === 'sw'
                                  ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                                  : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                ) : activeTool === 'upscale' && selectedFile && previewDataUrl ? (
                  /* Upscale Before / After Comparison (Interactive Split Slider OR Side-by-Side) */
                  <div className="relative z-10 w-full flex flex-col items-center gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                      <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-0.5 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setUpscaleCompareMode('split')}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                            upscaleCompareMode === 'split'
                              ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>{t.imageStudio.controls.compareSplit}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setUpscaleCompareMode('side-by-side')}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                            upscaleCompareMode === 'side-by-side'
                              ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Columns2 className="w-3.5 h-3.5" />
                          <span>{t.imageStudio.controls.compareSideBySide}</span>
                        </button>
                      </div>

                      <div className="text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-300 bg-white/90 dark:bg-slate-900/90 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
                        {selectedFile.width}×{selectedFile.height} →{' '}
                        <span className="text-blue-600 dark:text-amber-400">
                          {outputDims?.w ?? selectedFile.width * upscaleFactor}×
                          {outputDims?.h ?? selectedFile.height * upscaleFactor}
                        </span>
                      </div>
                    </div>

                    {upscaleCompareMode === 'split' ? (
                      <div
                        ref={upscaleSplitStageRef}
                        onPointerDown={(e) => {
                          upscaleDraggingRef.current = true;
                          e.currentTarget.setPointerCapture(e.pointerId);
                          updateSplitFromClientX(e.clientX);
                        }}
                        onPointerMove={(e) => {
                          if (upscaleDraggingRef.current) {
                            updateSplitFromClientX(e.clientX);
                          }
                        }}
                        onPointerUp={() => {
                          upscaleDraggingRef.current = false;
                        }}
                        className="relative inline-block max-w-full max-h-[54vh] overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 cursor-ew-resize touch-none select-none"
                      >
                        <img
                          src={previewDataUrl}
                          alt={t.imageStudio.controls.afterUpscaled}
                          className="max-w-full max-h-[54vh] block pointer-events-none"
                        />
                        <div
                          style={{
                            clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
                          }}
                          className="absolute inset-0 pointer-events-none"
                        >
                          <img
                            src={selectedFile.objectUrl}
                            alt={t.imageStudio.controls.beforeOriginal}
                            className="w-full h-full object-contain"
                          />
                        </div>

                        {/* Clear Before / After Labels */}
                        <span className="absolute top-2.5 start-2.5 px-2 py-0.5 rounded bg-slate-950/85 text-white text-[11px] font-semibold pointer-events-none">
                          {t.imageStudio.controls.beforeOriginal} · {selectedFile.width}×{selectedFile.height}
                        </span>
                        <span className="absolute top-2.5 end-2.5 px-2 py-0.5 rounded bg-blue-600/95 text-white text-[11px] font-semibold pointer-events-none">
                          {t.imageStudio.controls.afterUpscaled} ({upscaleFactor}×)
                        </span>

                        {/* Draggable Split Divider */}
                        <div
                          style={{ left: `${splitPercent}%` }}
                          className="absolute inset-y-0 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(0,0,0,0.45)] pointer-events-none"
                        >
                          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 px-2 py-1 rounded-md bg-slate-950 border border-amber-400 text-amber-400 text-[10px] font-bold whitespace-nowrap shadow">
                            ↔ {upscaleFactor}×
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
                          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {t.imageStudio.controls.beforeOriginal}
                            </span>
                            <span className="font-mono text-slate-500">
                              {selectedFile.width}×{selectedFile.height}
                            </span>
                          </div>
                          <div className="p-2 flex-1 flex items-center justify-center bg-[#FAF9F6] dark:bg-slate-950">
                            <img
                              src={selectedFile.objectUrl}
                              alt={t.imageStudio.common.before}
                              className="max-h-[42vh] w-auto object-contain rounded"
                            />
                          </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 border border-blue-500/60 dark:border-amber-500/60 rounded-xl overflow-hidden flex flex-col">
                          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                            <span className="font-bold text-blue-600 dark:text-amber-400">
                              {t.imageStudio.controls.afterUpscaled} ({upscaleFactor}×)
                            </span>
                            <span className="font-mono text-blue-600 dark:text-amber-400 font-semibold">
                              {outputDims?.w ?? selectedFile.width * upscaleFactor}×
                              {outputDims?.h ?? selectedFile.height * upscaleFactor}
                            </span>
                          </div>
                          <div className="p-2 flex-1 flex items-center justify-center bg-[#FAF9F6] dark:bg-slate-950">
                            <img
                              src={previewDataUrl}
                              alt={t.imageStudio.common.after}
                              className="max-h-[42vh] w-auto object-contain rounded"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Standard Interactive / Preview Canvas Stage */
                  <div
                    onPointerDown={handleStagePointerDown}
                    onPointerMove={handleStagePointerMove}
                    onPointerUp={handleStagePointerUp}
                    className={`relative inline-block max-w-full max-h-[58vh] z-10 touch-none ${
                      eyedropperActive
                        ? 'cursor-crosshair'
                        : activeTool === 'blur-face' ||
                            (activeTool === 'photo-editor' && drawMode)
                          ? 'cursor-crosshair'
                          : ''
                    }`}
                  >
                    {selectedFile && (
                      <img
                        ref={removeBgPreviewImgRef}
                        src={selectedFile.objectUrl}
                        alt=""
                        className="hidden"
                      />
                    )}
                    <img
                      src={
                        eyedropperActive && selectedFile
                          ? selectedFile.objectUrl
                          : previewDataUrl ?? selectedFile?.objectUrl ?? ''
                      }
                      alt={selectedFile?.name ?? 'Preview'}
                      className="max-w-full max-h-[58vh] block rounded shadow-sm pointer-events-none"
                    />

                    {/* Live Dragging Marquee Box for Blur Face / Privacy Redact */}
                    {draftRedactBox && (
                      <div
                        style={{
                          left: `${draftRedactBox.x * 100}%`,
                          top: `${draftRedactBox.y * 100}%`,
                          width: `${draftRedactBox.w * 100}%`,
                          height: `${draftRedactBox.h * 100}%`,
                        }}
                        className={`absolute border-2 border-amber-400 bg-amber-400/20 pointer-events-none ${
                          redactShape === 'ellipse' ? 'rounded-full' : 'rounded-sm'
                        }`}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Extra Bottom Strip for Metadata Inspection or Color Palette Swatches */}
              {activeTool === 'metadata' && exifInfo && (
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 bg-white dark:bg-[#0B0F17]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        exifInfo.hasExifSegment
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {exifInfo.hasExifSegment ? (
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                      ) : (
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {exifInfo.hasExifSegment
                          ? t.imageStudio.controls.exifDetected
                          : t.imageStudio.controls.exifClean}
                      </span>
                    </span>
                    {exifInfo.hasGpsData && (
                      <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                        {t.imageStudio.controls.gpsWarning}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-start">
                    <div className="p-2.5 rounded-lg bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <p className="text-slate-500 dark:text-slate-400">
                        {t.imageStudio.common.dimensions}
                      </p>
                      <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {exifInfo.width} × {exifInfo.height} ({exifInfo.aspectRatio})
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <p className="text-slate-500 dark:text-slate-400">
                        {t.imageStudio.common.fileSize}
                      </p>
                      <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {formatBytes(exifInfo.fileSizeBytes)} · {exifInfo.megapixels} MP
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <p className="text-slate-500 dark:text-slate-400">
                        {t.imageStudio.controls.cameraLabel}
                      </p>
                      <p className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                        {[exifInfo.cameraMake, exifInfo.cameraModel].filter(Boolean).join(' ') || '—'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <p className="text-slate-500 dark:text-slate-400">
                        {t.imageStudio.controls.dateLabel}
                      </p>
                      <p className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                        {exifInfo.dateTime || '—'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTool === 'palette' && paletteSwatches.length > 0 && (
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-[#0B0F17]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 text-start">
                      {t.imageStudio.controls.clickToCopyHex}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const vars = paletteSwatches
                          .map((s, idx) => `  --color-${idx + 1}: ${s.hex};`)
                          .join('\n');
                        void navigator.clipboard?.writeText(`:root {\n${vars}\n}`);
                        showToast(t.imageStudio.common.copied);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500 text-slate-700 dark:text-slate-200"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{t.imageStudio.controls.copyCssVars}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                    {paletteSwatches.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(swatch.hex);
                          setCopiedHex(swatch.hex);
                          showToast(`${t.imageStudio.common.copied}: ${swatch.hex}`);
                        }}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900 hover:border-amber-500 transition-colors text-start space-y-1.5"
                      >
                        <div
                          style={{ backgroundColor: swatch.hex }}
                          className="w-full h-9 rounded-md border border-black/10 flex items-center justify-end px-1.5"
                        >
                          <span
                            className={`text-[9px] font-bold ${
                              swatch.textLight ? 'text-white/90' : 'text-slate-950/90'
                            }`}
                          >
                            {swatch.percent}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-200">
                          <span>{swatch.hex}</span>
                          {copiedHex === swatch.hex ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Batch / Multi-Image Queue Strip */}
          {needsImageUpload && files.length > 0 && (
            <div className="bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums">
                  {files.length} {t.imageStudio.upload.filesLoaded}
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-amber-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.imageStudio.upload.addMore}</span>
                </button>
              </div>
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {files.map((item) => {
                  const active = selectedFile?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`relative group shrink-0 w-24 rounded-lg border overflow-hidden transition-colors ${
                        active
                          ? 'border-blue-600 dark:border-amber-500 ring-2 ring-blue-600/20 dark:ring-amber-500/20'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className="w-full block text-start"
                      >
                        <img
                          src={item.objectUrl}
                          alt={item.name}
                          className="w-24 h-16 object-cover bg-slate-100 dark:bg-slate-900"
                        />
                        <div className="p-1.5 bg-[#FAF9F6] dark:bg-slate-900 text-[10px]">
                          <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {item.name}
                          </p>
                          <p className="font-mono text-slate-500 dark:text-slate-400">
                            {formatBytes(item.size)}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveFile(item.id)}
                        aria-label={t.common.delete}
                        className="absolute top-1 end-1 w-5 h-5 rounded-md bg-slate-950/75 text-white flex items-center justify-center opacity-80 hover:opacity-100"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT INSPECTOR PANEL (Tool-Specific Controls & Export) */}
        <aside className="lg:col-span-5 xl:col-span-4 bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5 lg:sticky lg:top-20 text-start">
          {/* 1. COMPRESS CONTROLS */}
          {activeTool === 'compress' && (
            <div className="space-y-4">
              <FormatPickerPopover
                value={compressFormat}
                onChange={setCompressFormat}
                label={t.imageStudio.common.format}
                allowedGroups={['image']}
              />

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.imageStudio.common.quality}</span>
                  <span className="font-mono tabular-nums text-blue-600 dark:text-amber-400">
                    {quality}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.imageStudio.controls.targetMaxKb}
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {[0, 50, 100, 250, 500].map((kb) => (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => setTargetMaxKb(kb)}
                      className={`py-1 text-[11px] font-mono font-semibold rounded-md border ${
                        targetMaxKb === kb
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {kb === 0 ? 'Auto' : `${kb}K`}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  step={25}
                  value={targetMaxKb}
                  onChange={(e) => setTargetMaxKb(Math.max(0, Number(e.target.value)))}
                  placeholder={t.imageStudio.controls.noLimit}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              {selectedFile && estimatedSizeBytes !== null && (
                <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.imageStudio.common.original}</span>
                    <span className="font-mono">{formatBytes(selectedFile.size)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.imageStudio.common.processed}</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {formatBytes(estimatedSizeBytes)}
                    </span>
                  </div>
                  {savedBytes !== null && savedBytes > 0 && (
                    <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-800 font-semibold text-emerald-700 dark:text-emerald-400">
                      <span>{t.imageStudio.common.savedSpace}</span>
                      <span className="font-mono">
                        -{Math.round((savedBytes / selectedFile.size) * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. RESIZE CONTROLS */}
          {activeTool === 'resize' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t.imageStudio.controls.quickTargets}
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { lbl: '1920px', w: 1920 },
                    { lbl: '1280px', w: 1280 },
                    { lbl: '1080px', w: 1080 },
                    { lbl: '600px', w: 600 },
                  ].map((preset) => (
                    <button
                      key={preset.lbl}
                      type="button"
                      onClick={() => {
                        setResizeMode('pixels');
                        setDoNotEnlarge(false);
                        setResizeW(preset.w);
                        if (keepAspect && selectedFile) {
                          setResizeH(
                            Math.max(
                              1,
                              Math.round((preset.w / selectedFile.width) * selectedFile.height)
                            )
                          );
                        }
                      }}
                      className="py-1 text-[11px] font-mono font-semibold rounded-md border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-500"
                    >
                      {preset.lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                {(['pixels', 'percent'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setResizeMode(m)}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                      resizeMode === m
                        ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m === 'pixels'
                      ? t.imageStudio.controls.pixels
                      : t.imageStudio.controls.percent}
                  </button>
                ))}
              </div>

              {resizeMode === 'pixels' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {t.imageStudio.common.width}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={8000}
                      value={resizeW}
                      onChange={(e) => {
                        const nw = Math.max(1, Number(e.target.value));
                        setResizeW(nw);
                        if (keepAspect && selectedFile) {
                          setResizeH(
                            Math.max(1, Math.round((nw / selectedFile.width) * selectedFile.height))
                          );
                        }
                      }}
                      className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {t.imageStudio.common.height}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={8000}
                      disabled={keepAspect}
                      value={resizeH}
                      onChange={(e) => setResizeH(Math.max(1, Number(e.target.value)))}
                      className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg disabled:opacity-60"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{t.imageStudio.common.size}</span>
                    <span className="font-mono text-blue-600 dark:text-amber-400">
                      {resizePercent}%
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[25, 50, 75, 150].map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setResizePercent(p)}
                        className={`py-1.5 text-xs font-mono font-semibold rounded-lg border ${
                          resizePercent === p
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {p}%
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={250}
                    value={resizePercent}
                    onChange={(e) => setResizePercent(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={keepAspect}
                  onChange={(e) => setKeepAspect(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                <span>{t.imageStudio.controls.keepAspect}</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={doNotEnlarge}
                  onChange={(e) => setDoNotEnlarge(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                <span>{t.imageStudio.controls.doNotEnlarge}</span>
              </label>
            </div>
          )}

          {/* 3. CROP CONTROLS */}
          {activeTool === 'crop' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: t.imageStudio.controls.aspectFree, value: null },
                  { label: '1:1', value: 1 },
                  { label: '4:3', value: 4 / 3 },
                  { label: '16:9', value: 16 / 9 },
                  { label: '3:2', value: 3 / 2 },
                  { label: '9:16', value: 9 / 16 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyAspectPreset(preset.value)}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      cropAspect === preset.value
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              {selectedFile && (
                <div className="grid grid-cols-2 gap-2 text-xs font-mono p-3 rounded-xl bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div>
                    W: {Math.round(cropRect.w * selectedFile.width)} px
                  </div>
                  <div>
                    H: {Math.round(cropRect.h * selectedFile.height)} px
                  </div>
                  <div>
                    X: {Math.round(cropRect.x * selectedFile.width)} px
                  </div>
                  <div>
                    Y: {Math.round(cropRect.y * selectedFile.height)} px
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. CONVERT TO JPG */}
          {activeTool === 'to-jpg' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.imageStudio.controls.matteBg}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={matteBg}
                    onChange={(e) => setMatteBg(e.target.value)}
                    className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  />
                  {['#FFFFFF', '#0F172A', '#FAF9F6', '#F59E0B'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setMatteBg(c)}
                      style={{ backgroundColor: c }}
                      aria-label={c}
                      className={`w-7 h-7 rounded-md border ${
                        matteBg === c
                          ? 'ring-2 ring-blue-600 border-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. CONVERT FROM JPG & ANIMATED GIF */}
          {activeTool === 'convert-from-jpg' && (
            <div className="space-y-4">
              <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900 cursor-pointer">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Combine className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>{t.imageStudio.controls.animatedGifMode}</span>
                </span>
                <input
                  type="checkbox"
                  checked={animatedGifMode}
                  onChange={(e) => setAnimatedGifMode(e.target.checked)}
                  className="accent-amber-500"
                />
              </label>

              {animatedGifMode ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{t.imageStudio.controls.frameDelayMs}</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">
                        {gifDelayMs} ms
                      </span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={2000}
                      step={50}
                      value={gifDelayMs}
                      onChange={(e) => setGifDelayMs(Number(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={gifLoop}
                      onChange={(e) => setGifLoop(e.target.checked)}
                      className="accent-blue-600"
                    />
                    <span>{t.imageStudio.controls.loopGif}</span>
                  </label>
                </div>
              ) : (
                <FormatPickerPopover
                  value={convertTargetFormat}
                  onChange={setConvertTargetFormat}
                  label={t.imageStudio.common.format}
                  allowedGroups={['image']}
                />
              )}
            </div>
          )}

          {/* 6. ROTATE & FLIP */}
          {activeTool === 'rotate' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setRotateDeg((d) => (d - 90 + 360) % 360)}
                  className="py-2 px-2 text-xs font-semibold bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 rounded-lg flex flex-col items-center gap-1"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>-90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRotateDeg((d) => (d + 90) % 360)}
                  className="py-2 px-2 text-xs font-semibold bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 rounded-lg flex flex-col items-center gap-1"
                >
                  <RotateCw className="w-4 h-4" />
                  <span>+90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRotateDeg((d) => (d + 180) % 360)}
                  className="py-2 px-2 text-xs font-semibold bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 rounded-lg flex flex-col items-center gap-1"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>180°</span>
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.imageStudio.common.rotation}</span>
                  <span className="font-mono text-blue-600 dark:text-amber-400">
                    {rotateDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={rotateDeg > 180 ? rotateDeg - 360 : rotateDeg}
                  onChange={(e) => setRotateDeg(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFlipH((v) => !v)}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg border flex items-center justify-center gap-1.5 ${
                    flipH
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <FlipHorizontal2 className="w-4 h-4" />
                  <span>{t.imageStudio.controls.flipH}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlipV((v) => !v)}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg border flex items-center justify-center gap-1.5 ${
                    flipV
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <FlipVertical2 className="w-4 h-4" />
                  <span>{t.imageStudio.controls.flipV}</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.imageStudio.controls.orientationFilter}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['all', t.imageStudio.controls.filterAll],
                      ['landscape', t.imageStudio.controls.filterLandscape],
                      ['portrait', t.imageStudio.controls.filterPortrait],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setOrientationFilter(val)}
                      className={`py-2 px-1.5 text-[11px] font-semibold rounded-lg border ${
                        orientationFilter === val
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 7. UPSCALE CONTROLS */}
          {activeTool === 'upscale' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.imageStudio.controls.upscaleFactor}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([2, 3, 4] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setUpscaleFactor(f)}
                      className={`py-2.5 text-sm font-mono font-bold rounded-lg border ${
                        upscaleFactor === f
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {f}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.imageStudio.controls.sharpen}</span>
                  <span className="font-mono text-blue-600 dark:text-amber-400">
                    {upscaleSharpen}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={upscaleSharpen}
                  onChange={(e) => setUpscaleSharpen(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setUpscaleCompareMode('split')}
                    className={`py-2 px-2 text-xs font-semibold rounded-lg border ${
                      upscaleCompareMode === 'split'
                        ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950 border-slate-950 dark:border-amber-500'
                        : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {t.imageStudio.controls.compareSplit}
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpscaleCompareMode('side-by-side')}
                    className={`py-2 px-2 text-xs font-semibold rounded-lg border ${
                      upscaleCompareMode === 'side-by-side'
                        ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950 border-slate-950 dark:border-amber-500'
                        : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {t.imageStudio.controls.compareSideBySide}
                  </button>
                </div>

                {upscaleCompareMode === 'split' && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{t.imageStudio.controls.splitCompare}</span>
                      <span className="font-mono text-slate-500">{splitPercent}%</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={splitPercent}
                      onChange={(e) => setSplitPercent(Number(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 8. REMOVE BACKGROUND CONTROLS */}
          {activeTool === 'remove-bg' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.imageStudio.controls.targetColor}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={bgTargetHex}
                    onChange={(e) => setBgTargetHex(e.target.value.toUpperCase())}
                    className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setEyedropperActive((v) => !v)}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg border flex items-center justify-center gap-1.5 transition-colors ${
                      eyedropperActive
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <Pipette className="w-3.5 h-3.5" />
                    <span>{t.imageStudio.controls.pickFromImage}</span>
                  </button>
                  {selectedFile && (
                    <button
                      type="button"
                      onClick={() => {
                        void loadHtmlImage(selectedFile.objectUrl).then((img) =>
                          setBgTargetHex(detectEdgeBackgroundHex(img))
                        );
                      }}
                      title={t.imageStudio.controls.autoDetectEdge}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-500"
                    >
                      <Wand2 className="w-4 h-4 text-blue-600 dark:text-amber-400" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.imageStudio.controls.tolerance}</span>
                  <span className="font-mono">{bgTolerance}</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={150}
                  value={bgTolerance}
                  onChange={(e) => setBgTolerance(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.imageStudio.controls.feather}</span>
                  <span className="font-mono">{bgFeather}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={bgFeather}
                  onChange={(e) => setBgFeather(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <label className="flex items-start gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={bgEdgeFlood}
                  onChange={(e) => setBgEdgeFlood(e.target.checked)}
                  className="mt-0.5 accent-blue-600"
                />
                <span>{t.imageStudio.controls.edgeFloodOnly}</span>
              </label>

              <label className="flex items-start gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={bgInvertMask}
                  onChange={(e) => setBgInvertMask(e.target.checked)}
                  className="mt-0.5 accent-amber-500"
                />
                <span>{t.imageStudio.controls.invertMask}</span>
              </label>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.imageStudio.controls.replacementBg}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBgReplacement('transparent')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                      bgReplacement === 'transparent'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {t.imageStudio.common.transparent}
                  </button>
                  {['#FFFFFF', '#090C12', '#2563EB', '#F59E0B'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBgReplacement(c)}
                      style={{ backgroundColor: c }}
                      aria-label={c}
                      className={`w-7 h-7 rounded-md border ${
                        bgReplacement === c
                          ? 'ring-2 ring-blue-600 border-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 9. WATERMARK CONTROLS */}
          {activeTool === 'watermark' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setWmMode('text')}
                  className={`py-2 text-xs font-semibold rounded-lg ${
                    wmMode === 'text'
                      ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.imageStudio.controls.wmModeText}
                </button>
                <button
                  type="button"
                  onClick={() => setWmMode('image')}
                  className={`py-2 text-xs font-semibold rounded-lg ${
                    wmMode === 'image'
                      ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.imageStudio.controls.wmModeImage}
                </button>
              </div>

              {wmMode === 'text' ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">
                      {t.imageStudio.controls.wmText}
                    </label>
                    <input
                      type="text"
                      value={wmText}
                      onChange={(e) => setWmText(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={wmColor}
                      onChange={(e) => setWmColor(e.target.value)}
                      className="w-8 h-8 rounded border border-slate-200 dark:border-slate-700"
                    />
                    {QUICK_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setWmColor(c)}
                        style={{ backgroundColor: c }}
                        aria-label={c}
                        className="w-6 h-6 rounded border border-slate-300 dark:border-slate-700"
                      />
                    ))}
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{t.imageStudio.common.size}</span>
                      <span className="font-mono">{wmFontSize}</span>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={120}
                      value={wmFontSize}
                      onChange={(e) => setWmFontSize(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => wmLogoInputRef.current?.click()}
                    className="w-full py-2.5 px-3 text-xs font-semibold rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 flex items-center justify-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{t.imageStudio.controls.wmUploadLogo}</span>
                  </button>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{t.imageStudio.common.size}</span>
                      <span className="font-mono">{wmLogoScale}%</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={60}
                      value={wmLogoScale}
                      onChange={(e) => setWmLogoScale(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{t.imageStudio.common.opacity}</span>
                    <span className="font-mono">{Math.round(wmOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(wmOpacity * 100)}
                    onChange={(e) => setWmOpacity(Number(e.target.value) / 100)}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{t.imageStudio.common.rotation}</span>
                    <span className="font-mono">{wmRotation}°</span>
                  </div>
                  <input
                    type="range"
                    min={-90}
                    max={90}
                    value={wmRotation}
                    onChange={(e) => setWmRotation(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold">
                  {t.imageStudio.controls.wmPosition}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {WATERMARK_GRID.map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setWmAnchor(pos)}
                      className={`h-8 rounded-md border flex items-center justify-center ${
                        wmAnchor === pos
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-current" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setWmAnchor('tile')}
                  className={`w-full py-2 text-xs font-semibold rounded-lg border ${
                    wmAnchor === 'tile'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {t.imageStudio.controls.wmTilePattern}
                </button>
                {wmAnchor === 'tile' && (
                  <input
                    type="range"
                    min={1.2}
                    max={3.5}
                    step={0.1}
                    value={wmTileGap}
                    onChange={(e) => setWmTileGap(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                )}
              </div>
            </div>
          )}

          {/* 10. MEME GENERATOR CONTROLS */}
          {activeTool === 'meme' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  {t.imageStudio.controls.topText}
                </label>
                <input
                  type="text"
                  value={memeTopText}
                  onChange={(e) => setMemeTopText(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  {t.imageStudio.controls.bottomText}
                </label>
                <input
                  type="text"
                  value={memeBottomText}
                  onChange={(e) => setMemeBottomText(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold">
                    {t.imageStudio.controls.fontFamily}
                  </label>
                  <select
                    value={memeFontFamily}
                    onChange={(e) =>
                      setMemeFontFamily(e.target.value as TextOverlayLayer['fontFamily'])
                    }
                    className="w-full px-2.5 py-2 text-xs bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="impact">Impact</option>
                    <option value="sans">Sans</option>
                    <option value="serif">Serif</option>
                    <option value="mono">Mono</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{t.imageStudio.common.size}</span>
                    <span className="font-mono">{memeFontSize}</span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={110}
                    value={memeFontSize}
                    onChange={(e) => setMemeFontSize(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="color"
                    value={memeTextColor}
                    onChange={(e) => setMemeTextColor(e.target.value)}
                    className="w-7 h-7 rounded"
                  />
                  <span>{t.imageStudio.common.color}</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="color"
                    value={memeStrokeColor}
                    onChange={(e) => setMemeStrokeColor(e.target.value)}
                    className="w-7 h-7 rounded"
                  />
                  <span>{t.imageStudio.controls.strokeColor}</span>
                </label>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={memeUppercase}
                    onChange={(e) => setMemeUppercase(e.target.checked)}
                    className="accent-blue-600"
                  />
                  <span>{t.imageStudio.controls.uppercase}</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={memeHeaderBar}
                    onChange={(e) => setMemeHeaderBar(e.target.checked)}
                    className="accent-blue-600"
                  />
                  <span>{t.imageStudio.controls.headerBar}</span>
                </label>
              </div>
            </div>
          )}

          {/* 11. PHOTO EDITOR CONTROLS */}
          {activeTool === 'photo-editor' && (
            <div className="space-y-4">
              {selectedFile && (
                <button
                  type="button"
                  onClick={() => {
                    void loadHtmlImage(selectedFile.objectUrl).then((img) => {
                      setAdjustments(computeAutoEnhanceAdjustments(img));
                      setActiveFilterPreset('auto');
                      showToast(t.imageStudio.controls.autoEnhance);
                    });
                  }}
                  className="w-full py-2.5 px-3 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center gap-2 transition-colors"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>{t.imageStudio.controls.autoEnhance}</span>
                </button>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold">
                  {t.imageStudio.controls.presetFilter}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    ['original', 'vivid', 'noir', 'warm', 'crisp', 'fikralab'] as const
                  ).map((pid) => (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => applyFilterPreset(pid)}
                      className={`py-1.5 px-2 text-[11px] font-semibold rounded-lg border ${
                        activeFilterPreset === pid
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {t.imageStudio.controls.filterPresets[pid]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {(
                  [
                    ['brightness', t.imageStudio.controls.brightness, 50, 150],
                    ['contrast', t.imageStudio.controls.contrast, 50, 150],
                    ['saturation', t.imageStudio.controls.saturation, 0, 200],
                    ['sepia', t.imageStudio.controls.sepia, 0, 100],
                    ['vignette', t.imageStudio.controls.vignette, 0, 100],
                    ['frameWidth', t.imageStudio.controls.frameWidth, 0, 60],
                    ['cornerRadius', t.imageStudio.controls.cornerRadius, 0, 100],
                  ] as const
                ).map(([key, label, min, max]) => (
                  <div key={key} className="space-y-0.5">
                    <div className="flex justify-between text-[11px] font-semibold">
                      <span>{label}</span>
                      <span className="font-mono">{adjustments[key]}</span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={adjustments[key]}
                      onChange={(e) =>
                        setAdjustments((prev) => ({
                          ...prev,
                          [key]: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawMode((v) => !v)}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg border flex items-center justify-center gap-1.5 ${
                      drawMode
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <Brush className="w-3.5 h-3.5" />
                    <span>{t.imageStudio.controls.drawBrush}</span>
                  </button>
                  {drawStrokes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDrawStrokes((s) => s.slice(0, -1))}
                      className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800"
                    >
                      {t.imageStudio.common.undo}
                    </button>
                  )}
                </div>

                {drawMode && (
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={brushColor}
                      onChange={(e) => setBrushColor(e.target.value)}
                      className="w-8 h-8 rounded"
                    />
                    <input
                      type="range"
                      min={4}
                      max={40}
                      value={brushWidth}
                      onChange={(e) => setBrushWidth(Number(e.target.value))}
                      className="flex-1 accent-amber-500"
                    />
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditorTextLayers((prev) => [
                        ...prev,
                        {
                          id: `${Date.now()}`,
                          text: 'FikraLab',
                          x: 0.5,
                          y: 0.85,
                          fontSize: 54,
                          color: '#FFFFFF',
                          strokeColor: '#0F172A',
                          fontFamily: 'sans',
                          uppercase: false,
                        },
                      ])
                    }
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  >
                    + {t.imageStudio.controls.addCaptionLayer}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustments(DEFAULT_PHOTO_ADJUSTMENTS);
                      setActiveFilterPreset('original');
                      setDrawStrokes([]);
                      setEditorTextLayers([]);
                    }}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    {t.imageStudio.common.reset}
                  </button>
                </div>

                {editorTextLayers.map((layer) => (
                  <div key={layer.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={layer.text}
                      onChange={(e) =>
                        setEditorTextLayers((prev) =>
                          prev.map((l) =>
                            l.id === layer.id ? { ...l, text: e.target.value } : l
                          )
                        )
                      }
                      className="flex-1 px-2.5 py-1.5 text-xs bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditorTextLayers((prev) =>
                          prev.filter((l) => l.id !== layer.id)
                        )
                      }
                      className="p-1.5 text-red-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12. BLUR FACE / PRIVACY REDACT CONTROLS */}
          {activeTool === 'blur-face' && (
            <div className="space-y-4">
              {selectedFile && (
                <button
                  type="button"
                  onClick={() => {
                    void loadHtmlImage(selectedFile.objectUrl).then((img) => {
                      const detected = detectPrivacyCandidateRegions(img).map((r) => ({
                        ...r,
                        mode: redactMode,
                        shape: redactShape,
                        intensity: redactIntensity,
                      }));
                      setRedactRegions(detected);
                      showToast(
                        `${t.imageStudio.controls.zonesCount}: ${detected.length}`
                      );
                    });
                  }}
                  className="w-full py-2.5 px-3 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center gap-2 transition-colors"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>{t.imageStudio.controls.autoDetectFaces}</span>
                </button>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['blur', t.imageStudio.controls.redactModeBlur],
                    ['pixelate', t.imageStudio.controls.redactModePixel],
                    ['solid', t.imageStudio.controls.redactModeSolid],
                  ] as const
                ).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRedactMode(m)}
                    className={`py-2 px-2 text-[11px] font-semibold rounded-lg border ${
                      redactMode === m
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRedactShape('ellipse')}
                  className={`py-2 text-xs font-semibold rounded-lg border ${
                    redactShape === 'ellipse'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {t.imageStudio.controls.redactShapeEllipse}
                </button>
                <button
                  type="button"
                  onClick={() => setRedactShape('rect')}
                  className={`py-2 text-xs font-semibold rounded-lg border ${
                    redactShape === 'rect'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {t.imageStudio.controls.redactShapeRect}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.imageStudio.controls.redactIntensity}</span>
                  <span className="font-mono">{redactIntensity}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={60}
                  value={redactIntensity}
                  onChange={(e) => setRedactIntensity(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold">
                  {t.imageStudio.controls.zonesCount}:{' '}
                  <span className="font-mono text-blue-600 dark:text-amber-400">
                    {redactRegions.length}
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={redactRegions.length === 0}
                    onClick={() => setRedactRegions((r) => r.slice(0, -1))}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    {t.imageStudio.common.undo}
                  </button>
                  <button
                    type="button"
                    disabled={redactRegions.length === 0}
                    onClick={() => setRedactRegions([])}
                    className="px-2.5 py-1 rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 disabled:opacity-40"
                  >
                    {t.imageStudio.common.clear}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 13. HTML TO IMAGE CONTROLS */}
          {activeTool === 'html-to-image' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">
                  {t.imageStudio.controls.fetchUrlOptional}
                </label>
                <div className="flex gap-1.5">
                  <div className="relative flex-1 min-w-0 flex items-center">
                    <Globe className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 pointer-events-none" />
                    <input
                      type="url"
                      value={htmlUrlInput}
                      onChange={(e) => {
                        setHtmlUrlInput(e.target.value);
                        if (urlStatus) setUrlStatus(null);
                      }}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData('text').trim();
                        if (/^https?:\/\/\S+/i.test(pasted)) {
                          e.preventDefault();
                          setHtmlUrlInput(pasted);
                          if (urlStatus) setUrlStatus(null);
                          void handleFetchHtmlFromUrl(pasted);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleFetchHtmlFromUrl();
                        }
                      }}
                      placeholder="https://example.com"
                      className="w-full min-w-0 ps-8 pe-2.5 py-2 text-xs bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-amber-500"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={urlFetching || !effectiveOnline}
                    onClick={() => void handleFetchHtmlFromUrl()}
                    className="px-3 py-2 text-xs font-semibold bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950 rounded-lg whitespace-nowrap inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {urlFetching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{urlFetching ? t.common.loading : t.imageStudio.controls.fetchUrlBtn}</span>
                  </button>
                </div>
                {!effectiveOnline && (
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                    {t.imageStudio.controls.urlOfflineNotice}
                  </p>
                )}
                {urlStatus && (
                  <p
                    className={`text-[11px] font-medium ${
                      urlStatus.type === 'error'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {urlStatus.text}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t.imageStudio.controls.smartTemplates}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setHtmlUrlInput('');
                      setUrlStatus(null);
                      loadedHtmlUrlRef.current = null;
                      setHtmlMarkup(DEFAULT_HTML_SNIPPET);
                      setHtmlCss(DEFAULT_CSS_SNIPPET);
                      setHtmlWidth(1080);
                      setHtmlHeight(640);
                    }}
                    className="py-1.5 px-2 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-500 truncate"
                  >
                    {t.imageStudio.controls.urlTemplateHero}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHtmlUrlInput('');
                      setUrlStatus(null);
                      loadedHtmlUrlRef.current = null;
                      setHtmlWidth(720);
                      setHtmlHeight(880);
                      setHtmlMarkup(`<div class="receipt">\n  <h2>FIKRALAB INVOICE #2048</h2>\n  <div class="row"><span>Design Package</span><strong>$640.00</strong></div>\n  <div class="row"><span>Tax (20%)</span><strong>$128.00</strong></div>\n  <div class="total"><span>Total Paid</span><strong>$768.00</strong></div>\n</div>`);
                      setHtmlCss(`.receipt { height:100%; padding:40px; background:#FAF9F6; color:#0F172A; display:flex; flex-direction:column; gap:18px; border:2px solid #E2E8F0; }\nh2 { margin:0 0 12px; font-size:24px; border-bottom:2px dashed #CBD5E1; padding-bottom:14px; }\n.row { display:flex; justify-content:space-between; font-size:18px; color:#334155; }\n.total { margin-top:auto; padding-top:16px; border-top:2px solid #0F172A; display:flex; justify-content:space-between; font-size:24px; color:#2563EB; }`);
                    }}
                    className="py-1.5 px-2 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-500 truncate"
                  >
                    {t.imageStudio.controls.urlTemplateReceipt}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHtmlUrlInput('');
                      setUrlStatus(null);
                      loadedHtmlUrlRef.current = null;
                      setHtmlWidth(1080);
                      setHtmlHeight(1080);
                      setHtmlMarkup(`<div class="promo">\n  <span>LIMITED LAUNCH</span>\n  <h1>Build Faster. Ship Clean.</h1>\n  <p>Export visual assets directly inside FikraLab.</p>\n</div>`);
                      setHtmlCss(`.promo { height:100%; padding:64px; background:linear-gradient(145deg,#F59E0B,#D97706); color:#090C12; display:flex; flex-direction:column; justify-content:center; gap:20px; }\nspan { font-weight:800; letter-spacing:0.15em; font-size:15px; }\nh1 { margin:0; font-size:64px; line-height:1.05; }\np { margin:0; font-size:24px; font-weight:600; opacity:0.85; }`);
                    }}
                    className="py-1.5 px-2 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-500 truncate"
                  >
                    {t.imageStudio.controls.urlTemplateQuote}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold">
                  {t.imageStudio.controls.viewportPreset}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { label: '1080 × 640', w: 1080, h: 640 },
                    { label: '1080 × 1080', w: 1080, h: 1080 },
                    { label: '1280 × 720', w: 1280, h: 720 },
                    { label: '390 × 844', w: 390, h: 844 },
                  ].map((vp) => (
                    <button
                      key={vp.label}
                      type="button"
                      onClick={() => {
                        setHtmlWidth(vp.w);
                        setHtmlHeight(vp.h);
                      }}
                      className={`py-1.5 text-xs font-mono font-semibold rounded-lg border ${
                        htmlWidth === vp.w && htmlHeight === vp.h
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {vp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  {t.imageStudio.controls.htmlSource}
                </label>
                <textarea
                  rows={5}
                  value={htmlMarkup}
                  onChange={(e) => setHtmlMarkup(e.target.value)}
                  className="w-full p-2.5 text-xs font-mono bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  {t.imageStudio.controls.cssSource}
                </label>
                <textarea
                  rows={4}
                  value={htmlCss}
                  onChange={(e) => setHtmlCss(e.target.value)}
                  className="w-full p-2.5 text-xs font-mono bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <FormatPickerPopover
                value={htmlFormat}
                onChange={setHtmlFormat}
                label={t.imageStudio.common.format}
                allowedGroups={['image']}
              />
            </div>
          )}

          {/* 14. SOCIAL & APP ICON KIT */}
          {activeTool === 'social-resizer' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                {SOCIAL_PRESETS.map((spec) => (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => setSelectedSocialPreset(spec.id)}
                    className={`w-full px-3 py-2.5 rounded-lg border flex items-center justify-between text-xs font-semibold transition-colors ${
                      selectedSocialPreset === spec.id
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span>{t.imageStudio.controls.socialNames[spec.id]}</span>
                    <span className="font-mono opacity-80">
                      {spec.width}×{spec.height} ({spec.ratioLabel})
                    </span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSocialFit('cover')}
                  className={`py-2 text-xs font-semibold rounded-lg border ${
                    socialFit === 'cover'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {t.imageStudio.controls.fitCover}
                </button>
                <button
                  type="button"
                  onClick={() => setSocialFit('contain')}
                  className={`py-2 text-xs font-semibold rounded-lg border ${
                    socialFit === 'contain'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {t.imageStudio.controls.fitContain}
                </button>
              </div>
              {socialFit === 'contain' && (
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="color"
                    value={socialBg}
                    onChange={(e) => setSocialBg(e.target.value)}
                    className="w-8 h-8 rounded"
                  />
                  <span>{t.imageStudio.common.background}</span>
                </div>
              )}
            </div>
          )}

          {/* 15. COLLAGE MAKER CONTROLS */}
          {activeTool === 'collage' && (
            <div className="space-y-4">
              {files.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextLayout: CollageLayoutId =
                      files.length <= 2 ? '2x1' : files.length === 3 ? 'bento' : '2x2';
                    setCollageLayout(nextLayout);
                  }}
                  className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-[#FAF9F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500 flex items-center justify-center gap-1.5"
                >
                  <Wand2 className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t.imageStudio.controls.autoGridMatch}</span>
                </button>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold">
                  {t.imageStudio.controls.collageLayout}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['2x1', '1x2', '2x2', '3x1', 'bento'] as const).map((lid) => (
                    <button
                      key={lid}
                      type="button"
                      onClick={() => setCollageLayout(lid)}
                      className={`py-2 px-2 text-xs font-semibold rounded-lg border ${
                        collageLayout === lid
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-[#FAF9F6] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {t.imageStudio.controls.collageLayouts[lid]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.imageStudio.controls.gap}</span>
                  <span className="font-mono">{collageGap} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={collageGap}
                  onChange={(e) => setCollageGap(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.imageStudio.controls.cornerRadius}</span>
                  <span className="font-mono">{collageRadius} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={64}
                  value={collageRadius}
                  onChange={(e) => setCollageRadius(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="color"
                  value={collageBg}
                  onChange={(e) => setCollageBg(e.target.value)}
                  className="w-8 h-8 rounded"
                />
                <span>{t.imageStudio.common.background}</span>
              </div>
            </div>
          )}

          {/* UNIVERSAL OUTPUT FORMAT PICKER & QUALITY */}
          {activeTool !== 'compress' &&
            activeTool !== 'to-jpg' &&
            activeTool !== 'convert-from-jpg' &&
            activeTool !== 'html-to-image' &&
            activeTool !== 'palette' && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <FormatPickerPopover
                  value={outputFormat}
                  onChange={setOutputFormat}
                  label={t.imageStudio.common.format}
                  allowedGroups={['image']}
                />

                {(['jpeg', 'jpg', 'webp', 'avif'].includes(outputFormat.toLowerCase())) && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{t.imageStudio.common.quality}</span>
                      <span className="font-mono">{quality}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}
              </div>
            )}

          {/* PRIMARY DOWNLOAD / EXPORT CTA */}
          <div className="pt-2 space-y-2">
            <button
              type="button"
              disabled={busy || (needsImageUpload && files.length === 0)}
              onClick={() => void handleExport()}
              className="w-full py-3 px-4 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>
                {busy
                  ? t.imageStudio.common.processing
                  : activeTool === 'convert-from-jpg' && animatedGifMode
                    ? t.imageStudio.controls.buildAnimatedGif
                    : activeTool === 'metadata'
                      ? t.imageStudio.controls.stripMetadataDownload
                      : activeTool === 'palette'
                        ? t.imageStudio.controls.exportPaletteCard
                        : isBatchTool
                          ? `${t.imageStudio.common.downloadAll} (${files.length})`
                          : t.imageStudio.common.download}
              </span>
            </button>

            {activeTool === 'social-resizer' && selectedFile && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDownloadFullSocialKit()}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-45 flex items-center justify-center gap-2 transition-colors"
              >
                <Layers className="w-4 h-4" />
                <span>{t.imageStudio.controls.downloadKitAll}</span>
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
