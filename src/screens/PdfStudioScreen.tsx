import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpenCheck,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Code2,
  Combine,
  Crop,
  Download,
  Eraser,
  EyeOff,
  FileCode2,
  FileDiff,
  FileImage,
  FileMinus2,
  FileOutput,
  FilePenLine,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FileType2,
  FolderKanban,
  FormInput,
  Hash,
  Highlighter,
  ImagePlus,
  Languages,
  Layers,
  Lock,
  LockOpen,
  Minimize2,
  Paintbrush,
  Palette,
  PenTool,
  Play,
  Plus,
  Presentation,
  RotateCw,
  Save,
  ScanLine,
  ScanText,
  Scissors,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stamp,
  Tag,
  Trash2,
  Upload,
  Wand2,
  WifiOff,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { sanitizeCssSnippet, sanitizeHtmlMarkup } from '../core/imageEngine';
import { getDesktopBridge } from '../core/platform';
import {
  addPdfHeaderFooter,
  addPdfPageNumbers,
  applyPdfAnnotationsAndSignatures,
  applyPdfFormChanges,
  buildExtractiveOfflineSummary,
  buildSanitizedHtmlSvgDataUrl,
  buildSearchableOcrPdf,
  compressPdf,
  convertToPdfA,
  createSamplePdfFile,
  cropPdfPages,
  downloadPdfBlob,
  excelFileToPdf,
  extractPdfPages,
  extractPdfTablePreview,
  extractStructuredPdfPages,
  flattenPdfDocument,
  formatPageSelection,
  formatPdfBytes,
  grayscalePdf,
  htmlAndCssToPdfBlob,
  imagesOrScansToPdf,
  inspectPdfForms,
  loadPdfInputFile,
  mergePdfs,
  organizePdfBySlots,
  parsePageRangeExpression,
  pdfPagesToMarkdownText,
  pdfToExcelExport,
  pdfToImagesZipOrSingle,
  pdfToPowerPointPptx,
  pdfToWordDocx,
  powerPointFileToPdf,
  protectPdfWithPassword,
  readPdfMetadata,
  redactPdfPermanently,
  removePdfPages,
  renderParagraphsToPdfBlob,
  renderPdfThumbnails,
  renderSinglePdfPageCanvas,
  repairPdf,
  rotatePdfPages,
  runPdfWorkflowPipeline,
  splitPdfToZipOrPdf,
  stampPdfWatermark,
  stripPdfExtension,
  unlockPdfWithPassword,
  updateOrStripPdfMetadata,
  wordDocxFileToPdf,
} from '../core/pdfEngine';
import {
  PDF_STUDIO_TOOLS,
  type OrganizePageSlot,
  type PdfAnnotationItem,
  type PdfCategory,
  type PdfFormFieldSpec,
  type PdfInputFile,
  type PdfMetadataInfo,
  type PdfNewFormField,
  type PdfPageThumb,
  type PdfRedactionBox,
  type PdfToolId,
  type PdfToolMeta,
  type SavedPdfWorkflow,
  type WorkflowStepAction,
} from '../core/pdfTypes';
import { PdfInteractiveCanvas, type CanvasToolMode } from '../components/PdfInteractiveCanvas';
import { useI18n } from '../i18n';

interface PdfStudioScreenProps {
  isOnline?: boolean;
}

const WORKFLOW_STORAGE_KEY = 'fikralab.pdfWorkflows.v1';

const ALL_CATEGORIES: PdfCategory[] = [
  'all',
  'workflows',
  'organize',
  'optimize',
  'convert',
  'edit',
  'security',
  'intelligence',
];

const WORKFLOW_STEPS: WorkflowStepAction[] = [
  'rotate-90',
  'rotate-180',
  'page-numbers',
  'watermark',
  'header-footer',
  'grayscale',
  'compress',
  'pdf-to-pdfa',
  'flatten',
  'strip-metadata',
  'protect',
];

const STARTER_WORKFLOWS: SavedPdfWorkflow[] = [
  {
    id: 'preset-client-pack',
    name: 'Client Delivery Pack',
    steps: ['page-numbers', 'watermark', 'compress'],
    watermarkText: 'CONFIDENTIAL',
  },
  {
    id: 'preset-legal-archive',
    name: 'Legal Archive & Privacy',
    steps: ['flatten', 'strip-metadata', 'pdf-to-pdfa'],
  },
];

const DEFAULT_HTML_TEMPLATE = `<div style="padding:48px;font-family:system-ui,sans-serif;">
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #2563eb;padding-bottom:16px;">
    <div>
      <p style="margin:0;font-size:12px;color:#2563eb;font-weight:700;letter-spacing:0.08em;">FIKRALAB EXPORT</p>
      <h1 style="margin:6px 0 0;font-size:28px;color:#0f172a;">Project Proposal Brief</h1>
    </div>
    <span style="font-size:13px;color:#64748b;">Ref #2026-04</span>
  </div>
  <p style="margin-top:24px;font-size:15px;line-height:1.65;color:#334155;">
    HTML & CSS markup renders directly into a crisp printable A4 or Letter PDF without server roundtrips.
  </p>
  <table style="width:100%;border-collapse:collapse;margin-top:24px;font-size:14px;">
    <tr style="background:#f1f5f9;text-align:left;">
      <th style="padding:10px 12px;border:1px solid #e2e8f0;">Deliverable</th>
      <th style="padding:10px 12px;border:1px solid #e2e8f0;">Timeline</th>
    </tr>
    <tr>
      <td style="padding:10px 12px;border:1px solid #e2e8f0;">Architecture & Design System</td>
      <td style="padding:10px 12px;border:1px solid #e2e8f0;">Week 1–2</td>
    </tr>
    <tr>
      <td style="padding:10px 12px;border:1px solid #e2e8f0;">Production Deployment</td>
      <td style="padding:10px 12px;border:1px solid #e2e8f0;">Week 3–4</td>
    </tr>
  </table>
</div>`;

const DEFAULT_CSS_TEMPLATE = `body { margin: 0; background: #ffffff; color: #0f172a; }`;

function getToolIcon(id: PdfToolId): React.ReactNode {
  const cls = 'w-5 h-5';
  switch (id) {
    case 'merge':
      return <Combine className={cls} />;
    case 'split':
      return <Scissors className={cls} />;
    case 'compress':
      return <Minimize2 className={cls} />;
    case 'pdf-to-word':
    case 'word-to-pdf':
      return <FileText className={cls} />;
    case 'pdf-to-powerpoint':
    case 'powerpoint-to-pdf':
      return <Presentation className={cls} />;
    case 'pdf-to-excel':
    case 'excel-to-pdf':
      return <FileSpreadsheet className={cls} />;
    case 'edit-pdf':
      return <FilePenLine className={cls} />;
    case 'pdf-to-jpg':
    case 'jpg-to-pdf':
      return <FileImage className={cls} />;
    case 'sign-pdf':
      return <PenTool className={cls} />;
    case 'watermark':
      return <Stamp className={cls} />;
    case 'rotate':
      return <RotateCw className={cls} />;
    case 'html-to-pdf':
      return <Code2 className={cls} />;
    case 'unlock-pdf':
      return <LockOpen className={cls} />;
    case 'protect-pdf':
      return <Lock className={cls} />;
    case 'organize':
      return <FolderKanban className={cls} />;
    case 'pdf-to-pdfa':
      return <Archive className={cls} />;
    case 'repair':
      return <Wrench className={cls} />;
    case 'page-numbers':
      return <Hash className={cls} />;
    case 'scan-to-pdf':
      return <ScanLine className={cls} />;
    case 'ocr-pdf':
      return <ScanText className={cls} />;
    case 'compare-pdf':
      return <FileDiff className={cls} />;
    case 'redact-pdf':
      return <EyeOff className={cls} />;
    case 'crop-pdf':
      return <Crop className={cls} />;
    case 'pdf-forms':
      return <FormInput className={cls} />;
    case 'ai-summarizer':
      return <Sparkles className={cls} />;
    case 'translate-pdf':
      return <Languages className={cls} />;
    case 'pdf-to-markdown':
      return <FileCode2 className={cls} />;
    case 'extract-pages':
      return <FileOutput className={cls} />;
    case 'remove-pages':
      return <FileMinus2 className={cls} />;
    case 'flatten-pdf':
      return <Layers className={cls} />;
    case 'header-footer':
      return <BookOpenCheck className={cls} />;
    case 'pdf-metadata':
      return <Tag className={cls} />;
    case 'grayscale-pdf':
      return <Palette className={cls} />;
    case 'workflow-builder':
      return <Workflow className={cls} />;
    default:
      return <FileText className={cls} />;
  }
}

function getCategoryIconBadgeClass(category: Exclude<PdfCategory, 'all'>): string {
  switch (category) {
    case 'organize':
      return 'bg-rose-50 text-rose-600 dark:bg-rose-950/55 dark:text-rose-400';
    case 'optimize':
      return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/55 dark:text-emerald-400';
    case 'convert':
      return 'bg-blue-50 text-blue-600 dark:bg-blue-950/55 dark:text-blue-400';
    case 'edit':
      return 'bg-purple-50 text-purple-600 dark:bg-purple-950/55 dark:text-purple-400';
    case 'security':
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    case 'intelligence':
      return 'bg-amber-50 text-amber-600 dark:bg-amber-950/55 dark:text-amber-400';
    case 'workflows':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300';
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function sanitizeImageUpload(file: File): boolean {
  return file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name);
}

export function PdfStudioScreen({ isOnline: propIsOnline = true }: PdfStudioScreenProps) {
  const { t, language } = useI18n();
  const isDesktopApp = Boolean(getDesktopBridge());
  const [localOnline, setLocalOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const handleOnline = () => setLocalOnline(true);
    const handleOffline = () => setLocalOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const effectiveOnline =
    propIsOnline && localOnline && (typeof navigator === 'undefined' ? true : navigator.onLine);

  // Catalog State
  const [activeCategory, setActiveCategory] = useState<PdfCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeToolId, setActiveToolId] = useState<PdfToolId | null>(null);

  // Shared File & Status State
  const [pdfFiles, setPdfFiles] = useState<PdfInputFile[]>([]);
  const [compareFileB, setCompareFileB] = useState<PdfInputFile | null>(null);
  const [officeFile, setOfficeFile] = useState<File | null>(null);
  const [imageFiles, setImageFiles] = useState<Array<{ id: string; name: string; size: number; dataUrl: string }>>([]);
  const [thumbs, setThumbs] = useState<PdfPageThumb[]>([]);
  const [thumbsLoading, setThumbsLoading] = useState(false);

  const [busy, setBusy] = useState(false);
  const [progressInfo, setProgressInfo] = useState<{ current: number; total: number } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const compareBInputRef = useRef<HTMLInputElement | null>(null);
  const watermarkImgRef = useRef<HTMLInputElement | null>(null);
  const signImgRef = useRef<HTMLInputElement | null>(null);
  const htmlFileInputRef = useRef<HTMLInputElement | null>(null);

  // Organize / Split / Extract / Remove / Rotate State
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [rangeExpression, setRangeExpression] = useState('1-2');
  const [splitMode, setSplitMode] = useState<'every-page' | 'fixed-chunk' | 'custom-range'>('every-page');
  const [splitChunkSize, setSplitChunkSize] = useState(2);
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [organizeSlots, setOrganizeSlots] = useState<OrganizePageSlot[]>([]);

  // Compress / PDF/A
  const [compressLevel, setCompressLevel] = useState<'low' | 'recommended' | 'extreme'>('recommended');
  const [pdfaTitle, setPdfaTitle] = useState('FikraLab Archive Document');

  // Watermark / Page Numbers / Header-Footer
  const [wmMode, setWmMode] = useState<'text' | 'image'>('text');
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmImageBytes, setWmImageBytes] = useState<Uint8Array | null>(null);
  const [wmImageMime, setWmImageMime] = useState('image/png');
  const [wmImageName, setWmImageName] = useState('');
  const [wmOpacity, setWmOpacity] = useState(0.26);
  const [wmRotation, setWmRotation] = useState(35);
  const [wmFontSize, setWmFontSize] = useState(42);
  const [wmColor, setWmColor] = useState('#2563EB');
  const [wmPos, setWmPos] = useState<'center' | 'tile' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'>('center');

  const [pnPosition, setPnPosition] = useState<'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right'>('bottom-center');
  const [pnFormat, setPnFormat] = useState<'number' | 'page-of' | 'dash'>('page-of');
  const [pnStartFrom, setPnStartFrom] = useState(1);
  const [pnFontSize, setPnFontSize] = useState(10);
  const [pnColor, setPnColor] = useState('#334155');
  const [pnSkipFirst, setPnSkipFirst] = useState(false);

  const [headerLeft, setHeaderLeft] = useState('FikraLab Document');
  const [headerRight, setHeaderRight] = useState(new Date().toISOString().slice(0, 10));
  const [footerLeft, setFooterLeft] = useState('Confidential');
  const [footerRight, setFooterRight] = useState('Page {page} / {total}');
  const [hfFontSize, setHfFontSize] = useState(9.5);
  const [hfColor, setHfColor] = useState('#475569');

  // Interactive Canvas Stage Tools (Crop, Redact, Edit, Sign, Forms)
  const [canvasPageIndex, setCanvasPageIndex] = useState(0);
  const [cropRect, setCropRect] = useState({ x: 0.06, y: 0.06, w: 0.88, h: 0.88 });
  const [cropApplyAll, setCropApplyAll] = useState(true);

  const [redactions, setRedactions] = useState<PdfRedactionBox[]>([]);
  const [redactColor, setRedactColor] = useState('#000000');

  const [editMode, setEditMode] = useState<'edit-text' | 'edit-rect' | 'edit-draw'>('edit-text');
  const [editText, setEditText] = useState('Approved');
  const [editColor, setEditColor] = useState('#2563EB');
  const [editFontSize, setEditFontSize] = useState(14);
  const [annotations, setAnnotations] = useState<PdfAnnotationItem[]>([]);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);

  // Sign PDF
  const [signSourceTab, setSignSourceTab] = useState<'draw' | 'type' | 'upload'>('draw');
  const [typedSignature, setTypedSignature] = useState('FikraLab');
  const [signColor, setSignColor] = useState('#0F172A');
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const signCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingSignRef = useRef(false);

  // Forms
  const [existingFields, setExistingFields] = useState<PdfFormFieldSpec[]>([]);
  const [newFormFields, setNewFormFields] = useState<PdfNewFormField[]>([]);
  const [newFieldType, setNewFieldType] = useState<'text' | 'checkbox' | 'dropdown'>('text');
  const [flattenFormsOnSave, setFlattenFormsOnSave] = useState(false);

  // Security & Metadata
  const [protectPassword, setProtectPassword] = useState('');
  const [protectConfirm, setProtectConfirm] = useState('');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopy, setAllowCopy] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [metaInfo, setMetaInfo] = useState<PdfMetadataInfo>({
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: '',
    producer: '',
    pageCount: 0,
    fileSizeBytes: 0,
  });

  // Conversions & Scan & HTML & Previews
  const [imgOutFormat, setImgOutFormat] = useState<'jpg' | 'png' | 'webp'>('jpg');
  const [imgRenderScale, setImgRenderScale] = useState(1.8);
  const [imgPreviews, setImgPreviews] = useState<string[]>([]);
  const [excelOutFormat, setExcelOutFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [excelPreviewRows, setExcelPreviewRows] = useState<string[][]>([]);
  const [singlePagePreviewUrl, setSinglePagePreviewUrl] = useState<string | null>(null);
  const [jpgPageSize, setJpgPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [jpgOrientation, setJpgOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [jpgMargin, setJpgMargin] = useState(24);
  const [scanFilter, setScanFilter] = useState<'original' | 'bw' | 'enhanced'>('bw');

  // Camera Scanner
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // HTML to PDF
  const [htmlCode, setHtmlCode] = useState(DEFAULT_HTML_TEMPLATE);
  const [cssCode, setCssCode] = useState(DEFAULT_CSS_TEMPLATE);
  const [htmlUrl, setHtmlUrl] = useState('');
  const [htmlPageSize, setHtmlPageSize] = useState<'a4' | 'letter'>('a4');
  const [htmlOrientation, setHtmlOrientation] = useState<'portrait' | 'landscape'>('portrait');

  // Compare PDF
  const [comparePageIndex, setComparePageIndex] = useState(0);
  const [comparePreviewA, setComparePreviewA] = useState<string | null>(null);
  const [comparePreviewB, setComparePreviewB] = useState<string | null>(null);
  const [compareDiffLines, setCompareDiffLines] = useState<Array<{ kind: 'same' | 'added' | 'removed'; text: string }>>([]);
  const [compareOnlyChanges, setCompareOnlyChanges] = useState(false);

  // Markdown / OCR / AI Summarizer / Translate
  const [textOutput, setTextOutput] = useState('');
  const [summaryStyle, setSummaryStyle] = useState<'concise' | 'detailed' | 'bullets'>('concise');
  const [targetLang, setTargetLang] = useState(() =>
    language === 'fr' ? 'French' : language === 'es' ? 'Spanish' : language === 'ar' ? 'Arabic' : 'English'
  );
  const [translatedPages, setTranslatedPages] = useState<string[]>([]);
  const [ocrPages, setOcrPages] = useState<Array<{ pageIndex: number; text: string }>>([]);
  const [ocrUseAi, setOcrUseAi] = useState(true);
  const [copiedFlag, setCopiedFlag] = useState(false);

  // Workflows
  const [savedWorkflows, setSavedWorkflows] = useState<SavedPdfWorkflow[]>(() => {
    try {
      const raw = localStorage.getItem(WORKFLOW_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedPdfWorkflow[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback to defaults
    }
    return STARTER_WORKFLOWS;
  });
  const [workflowName, setWorkflowName] = useState('Custom PDF Pipeline');
  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStepAction[]>(['page-numbers', 'compress']);
  const [wfWatermarkText, setWfWatermarkText] = useState('FIKRALAB');
  const [wfHeaderText, setWfHeaderText] = useState('FikraLab Document');
  const [wfPassword, setWfPassword] = useState('');

  const activeToolMeta: PdfToolMeta | null = useMemo(() => {
    if (!activeToolId) return null;
    if (activeToolId === 'workflow-builder') {
      return { id: 'workflow-builder', category: 'workflows', accepts: 'pdf-multi' };
    }
    return PDF_STUDIO_TOOLS.find((item) => item.id === activeToolId) || null;
  }, [activeToolId]);

  const primaryPdf = pdfFiles[0] || null;

  // Stop camera helper
  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  useEffect(() => {
    if (activeToolId !== 'scan-to-pdf') {
      stopCameraStream();
    }
  }, [activeToolId, stopCameraStream]);

  // Persist Workflows
  useEffect(() => {
    try {
      localStorage.setItem(WORKFLOW_STORAGE_KEY, JSON.stringify(savedWorkflows));
    } catch {
      // ignore storage errors
    }
  }, [savedWorkflows]);

  // Sync default AI/Translate target language with UI language
  useEffect(() => {
    setTargetLang(
      language === 'fr' ? 'French' : language === 'es' ? 'Spanish' : language === 'ar' ? 'Arabic' : 'English'
    );
  }, [language]);

  // Live HTML preview data URL
  const htmlPreviewDataUrl = useMemo(
    () =>
      activeToolId === 'html-to-pdf'
        ? buildSanitizedHtmlSvgDataUrl(htmlCode, cssCode, htmlPageSize, htmlOrientation).svgUrl
        : '',
    [activeToolId, htmlCode, cssCode, htmlPageSize, htmlOrientation]
  );

  // Load Thumbnails + Tool-specific introspection when primaryPdf or activeToolId changes
  useEffect(() => {
    let cancelled = false;
    if (!primaryPdf || !activeToolId) {
      setThumbs([]);
      setOrganizeSlots([]);
      setExistingFields([]);
      setExcelPreviewRows([]);
      setSinglePagePreviewUrl(null);
      return;
    }

    const needsThumbs =
      activeToolId === 'split' ||
      activeToolId === 'organize' ||
      activeToolId === 'extract-pages' ||
      activeToolId === 'remove-pages' ||
      activeToolId === 'rotate';

    if (needsThumbs) {
      setThumbsLoading(true);
      setThumbs([]);
      void renderPdfThumbnails(primaryPdf.bytes, {
        maxPages: 48,
        scale: 0.45,
        onBatch: (batch) => {
          if (!cancelled) setThumbs(batch);
        },
      })
        .then((list) => {
          if (cancelled) return;
          setThumbs(list);
          setOrganizeSlots(
            list.map((p) => ({
              id: crypto.randomUUID(),
              sourcePageIndex: p.pageIndex,
              rotation: 0,
              isBlank: false,
            }))
          );
          if (activeToolId === 'rotate') {
            setSelectedPages(list.map((p) => p.pageNumber));
          } else if (activeToolId === 'extract-pages') {
            const init = list.length > 0 ? [1] : [];
            setSelectedPages(init);
            setRangeExpression(formatPageSelection(init));
          } else {
            setSelectedPages([]);
            if (activeToolId === 'remove-pages') setRangeExpression('');
          }
        })
        .catch(() => {
          if (!cancelled) setThumbs([]);
        })
        .finally(() => {
          if (!cancelled) setThumbsLoading(false);
        });
    }

    if (activeToolId === 'pdf-forms') {
      void inspectPdfForms(primaryPdf.bytes)
        .then((fields) => {
          if (!cancelled) setExistingFields(fields);
        })
        .catch(() => {
          if (!cancelled) setExistingFields([]);
        });
    }

    if (activeToolId === 'pdf-metadata') {
      void readPdfMetadata(primaryPdf.bytes)
        .then((info) => {
          if (!cancelled) setMetaInfo(info);
        })
        .catch(() => {
          // ignore
        });
    }

    if (activeToolId === 'pdf-to-markdown') {
      void extractStructuredPdfPages(primaryPdf.bytes)
        .then((pages) => {
          if (!cancelled) setTextOutput(pdfPagesToMarkdownText(pages));
        })
        .catch(() => {
          if (!cancelled) setTextOutput('');
        });
    }

    if (activeToolId === 'pdf-to-excel') {
      void extractPdfTablePreview(primaryPdf.bytes, 24)
        .then((rows) => {
          if (!cancelled) setExcelPreviewRows(rows);
        })
        .catch(() => {
          if (!cancelled) setExcelPreviewRows([]);
        });
    } else {
      setExcelPreviewRows([]);
    }

    if (
      activeToolId === 'watermark' ||
      activeToolId === 'page-numbers' ||
      activeToolId === 'header-footer'
    ) {
      void renderSinglePdfPageCanvas(primaryPdf.bytes, 0, 1.05)
        .then((res) => {
          if (!cancelled) setSinglePagePreviewUrl(res.dataUrl);
        })
        .catch(() => {
          if (!cancelled) setSinglePagePreviewUrl(null);
        });
    } else {
      setSinglePagePreviewUrl(null);
    }

    return () => {
      cancelled = true;
    };
  }, [primaryPdf, activeToolId]);

  // Compare PDF Effect
  useEffect(() => {
    let cancelled = false;
    if (activeToolId !== 'compare-pdf' || !primaryPdf || !compareFileB) {
      setComparePreviewA(null);
      setComparePreviewB(null);
      setCompareDiffLines([]);
      return;
    }

    void Promise.all([
      renderSinglePdfPageCanvas(primaryPdf.bytes, comparePageIndex, 1.1).catch(() => null),
      renderSinglePdfPageCanvas(compareFileB.bytes, comparePageIndex, 1.1).catch(() => null),
      extractStructuredPdfPages(primaryPdf.bytes).catch(() => []),
      extractStructuredPdfPages(compareFileB.bytes).catch(() => []),
    ]).then(([imgA, imgB, pagesA, pagesB]) => {
      if (cancelled) return;
      setComparePreviewA(imgA?.dataUrl || null);
      setComparePreviewB(imgB?.dataUrl || null);

      const linesA = pagesA.flatMap((p) => p.lines.map((l) => l.text));
      const linesB = pagesB.flatMap((p) => p.lines.map((l) => l.text));
      const setA = new Set(linesA);
      const setB = new Set(linesB);
      const diff: Array<{ kind: 'same' | 'added' | 'removed'; text: string }> = [];

      linesA.forEach((line) => {
        if (!setB.has(line)) diff.push({ kind: 'removed', text: line });
        else diff.push({ kind: 'same', text: line });
      });
      linesB.forEach((line) => {
        if (!setA.has(line)) diff.push({ kind: 'added', text: line });
      });
      setCompareDiffLines(diff.slice(0, 150));
    });

    return () => {
      cancelled = true;
    };
  }, [activeToolId, primaryPdf, compareFileB, comparePageIndex]);

  // Generate typed signature PNG automatically when in typed tab
  useEffect(() => {
    if (activeToolId !== 'sign-pdf' || signSourceTab !== 'type') return;
    const text = typedSignature.trim() || 'Signature';
    const canvas = document.createElement('canvas');
    canvas.width = 460;
    canvas.height = 140;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = signColor;
    ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 22, 72);
    setSignatureDataUrl(canvas.toDataURL('image/png'));
  }, [activeToolId, signSourceTab, typedSignature, signColor]);

  const resetToolWorkspace = useCallback((nextTool: PdfToolId | null) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setProgressInfo(null);
    setCanvasPageIndex(0);
    setComparePageIndex(0);
    setRedactions([]);
    setAnnotations([]);
    setSelectedAnnotationId(null);
    setNewFormFields([]);
    setImgPreviews([]);
    setExcelPreviewRows([]);
    setSinglePagePreviewUrl(null);
    setTextOutput('');
    setTranslatedPages([]);
    setOcrPages([]);
    setActiveToolId(nextTool);
  }, []);

  const clearAllFiles = () => {
    setPdfFiles([]);
    setCompareFileB(null);
    setOfficeFile(null);
    setImageFiles([]);
    setThumbs([]);
    setOrganizeSlots([]);
    setRedactions([]);
    setAnnotations([]);
    setSelectedAnnotationId(null);
    setNewFormFields([]);
    setImgPreviews([]);
    setExcelPreviewRows([]);
    setSinglePagePreviewUrl(null);
    setTextOutput('');
    setTranslatedPages([]);
    setOcrPages([]);
    setProgressInfo(null);
    setErrorMessage(null);
    setStatusMessage(null);
  };

  const handleLoadSample = async (variant: 'report' | 'contract' = 'report') => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      if (activeToolId === 'compare-pdf') {
        const [a, b] = await Promise.all([
          createSamplePdfFile('report'),
          createSamplePdfFile('contract'),
        ]);
        setPdfFiles([a]);
        setCompareFileB(b);
        return;
      }
      if (activeToolId === 'jpg-to-pdf' || activeToolId === 'scan-to-pdf') {
        const sample = await createSamplePdfFile('report');
        const rendered = await renderSinglePdfPageCanvas(sample.bytes, 0, 1.5);
        setImageFiles([
          {
            id: crypto.randomUUID(),
            name: 'sample-scan-page.png',
            size: rendered.dataUrl.length,
            dataUrl: rendered.dataUrl,
          },
        ]);
        return;
      }
      const sample = await createSamplePdfFile(variant);
      setPdfFiles((prev) =>
        activeToolMeta?.accepts === 'pdf-multi' ? [...prev, sample] : [sample]
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t.pdfStudio.common.errSampleFailed);
    }
  };

  const handleIncomingFiles = async (fileList: FileList | null, target: 'primary' | 'compareB' = 'primary') => {
    if (!fileList || fileList.length === 0 || !activeToolMeta) return;
    setErrorMessage(null);
    setStatusMessage(null);
    const arr = Array.from(fileList);

    try {
      if (activeToolMeta.accepts === 'images' || activeToolMeta.accepts === 'camera-or-images') {
        const imgs = arr.filter(sanitizeImageUpload);
        if (imgs.length === 0) throw new Error(t.pdfStudio.common.errSelectImages);
        const loaded = await Promise.all(
          imgs.map(async (f) => ({
            id: crypto.randomUUID(),
            name: f.name,
            size: f.size,
            dataUrl: await fileToDataUrl(f),
          }))
        );
        setImageFiles((prev) => [...prev, ...loaded]);
        return;
      }

      if (
        activeToolMeta.accepts === 'word' ||
        activeToolMeta.accepts === 'powerpoint' ||
        activeToolMeta.accepts === 'excel'
      ) {
        setOfficeFile(arr[0]);
        return;
      }

      const loadedPdfs = await Promise.all(arr.map((f) => loadPdfInputFile(f)));
      if (target === 'compareB') {
        setCompareFileB(loadedPdfs[0]);
      } else if (activeToolMeta.accepts === 'pdf-multi') {
        setPdfFiles((prev) => [...prev, ...loadedPdfs]);
      } else {
        setPdfFiles([loadedPdfs[0]]);
        setCanvasPageIndex(0);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t.pdfStudio.common.errLoadFileFailed);
    }
  };

  // Camera Scanner Controls
  const startCamera = async () => {
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setErrorMessage(t.pdfStudio.common.errCameraDenied);
    }
  };

  const captureCameraFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/png');
    const nextNum = imageFiles.length + 1;
    setImageFiles((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: `scan_${prev.length + 1}.png`,
        size: dataUrl.length,
        dataUrl,
      },
    ]);
    setStatusMessage(t.pdfStudio.ui.capturedScanStatus.replace('{num}', String(nextNum)));
  };

  // Sign Pad Drawing Helpers
  const getSignCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = signCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const handleSignPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = signCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    isDrawingSignRef.current = true;
    const pt = getSignCoords(e);
    ctx.strokeStyle = signColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSignPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingSignRef.current || !signCanvasRef.current) return;
    const ctx = signCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getSignCoords(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleSignPointerUp = () => {
    if (!isDrawingSignRef.current || !signCanvasRef.current) return;
    isDrawingSignRef.current = false;
    setSignatureDataUrl(signCanvasRef.current.toDataURL('image/png'));
  };

  const clearSignPad = () => {
    const canvas = signCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setSignatureDataUrl(null);
  };

  // Fetch public HTML or import local .html file for HTML to PDF
  const handleLoadPublicHtmlUrl = async () => {
    if (!effectiveOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setErrorMessage(t.pdfStudio.ui.htmlUrlOfflineHint);
      return;
    }
    const raw = htmlUrl.trim();
    if (!raw) {
      setErrorMessage(t.pdfStudio.common.errInvalidUrl);
      return;
    }
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Invalid protocol');
      }
    } catch {
      setErrorMessage(t.pdfStudio.common.errInvalidUrl);
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      const bridge = getDesktopBridge();
      const data = bridge?.fetchPublicHtml
        ? await bridge.fetchPublicHtml(normalized)
        : await (async () => {
            const resp = await fetch(`/api/fetch-html?url=${encodeURIComponent(normalized)}`);
            const ct = (resp.headers.get('content-type') || '').toLowerCase();
            if (!ct.includes('application/json')) {
              return { ok: false, error: t.pdfStudio.common.errFetchHtmlFailed };
            }
            return (await resp.json()) as { ok?: boolean; html?: string; css?: string; error?: string };
          })();
      if (!data.ok || !data.html) {
        throw new Error(data.error || t.pdfStudio.common.errFetchHtmlFailed);
      }
      setHtmlCode(sanitizeHtmlMarkup(data.html).slice(0, 45000));
      if (typeof data.css === 'string' && data.css.trim()) {
        setCssCode(sanitizeCssSnippet(data.css).slice(0, 45000));
      }
      setStatusMessage(t.pdfStudio.ui.htmlLoadedStatus);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t.pdfStudio.common.errFetchHtmlFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadLocalHtmlFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    try {
      const rawText = (await file.text()).slice(0, 60000);
      const styleMatches = Array.from(rawText.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi))
        .map((m) => sanitizeCssSnippet(m[1]?.trim() || ''))
        .filter(Boolean);
      const bodyMatch = rawText.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const cleanedHtml = sanitizeHtmlMarkup(bodyMatch?.[1] ?? rawText).trim();
      setHtmlCode(cleanedHtml);
      if (styleMatches.length > 0) {
        setCssCode(styleMatches.join('\n'));
      }
      setStatusMessage(t.pdfStudio.ui.htmlLoadedStatus);
    } catch {
      setErrorMessage(t.pdfStudio.common.errLoadFileFailed);
    }
  };

  // Primary Execution Handler for All 37 Tools + Workflows
  const handleRunToolAction = async () => {
    if (!activeToolId) return;
    setBusy(true);
    setProgressInfo(null);
    setErrorMessage(null);
    setStatusMessage(null);

    const onProgress = (current: number, total: number) => {
      setProgressInfo({ current, total });
    };

    try {
      const baseName = primaryPdf ? stripPdfExtension(primaryPdf.name) : 'document';

      if (activeToolId === 'merge') {
        if (pdfFiles.length < 2) throw new Error(t.pdfStudio.common.errUploadTwoPdfs);
        const blob = await mergePdfs(pdfFiles);
        downloadPdfBlob(blob, `${baseName}-merged.pdf`);
        setStatusMessage(`${t.pdfStudio.common.exportSuccess} (${formatPdfBytes(blob.size)})`);
      } else if (activeToolId === 'split') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const res = await splitPdfToZipOrPdf(
          primaryPdf.bytes,
          primaryPdf.name,
          splitMode,
          splitChunkSize,
          rangeExpression
        );
        downloadPdfBlob(res.blob, res.fileName);
        setStatusMessage(`${t.pdfStudio.common.exportSuccess} (${res.count})`);
      } else if (activeToolId === 'extract-pages') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const pages =
          selectedPages.length > 0
            ? selectedPages
            : parsePageRangeExpression(rangeExpression, primaryPdf.pageCount);
        const blob = await extractPdfPages(primaryPdf.bytes, pages);
        downloadPdfBlob(blob, `${baseName}-extracted.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'remove-pages') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const pages =
          selectedPages.length > 0
            ? selectedPages
            : parsePageRangeExpression(rangeExpression, primaryPdf.pageCount);
        if (pages.length === 0) throw new Error(t.pdfStudio.common.errSelectPageRemove);
        const blob = await removePdfPages(primaryPdf.bytes, pages);
        downloadPdfBlob(blob, `${baseName}-cleaned.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'rotate') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await rotatePdfPages(
          primaryPdf.bytes,
          rotateAngle,
          selectedPages.length > 0 ? selectedPages : undefined
        );
        downloadPdfBlob(blob, `${baseName}-rotated.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'organize') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await organizePdfBySlots(primaryPdf.bytes, organizeSlots);
        downloadPdfBlob(blob, `${baseName}-organized.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'compress') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await compressPdf(primaryPdf.bytes, compressLevel, onProgress);
        downloadPdfBlob(blob, `${baseName}-compressed.pdf`);
        if (blob.size >= primaryPdf.size) {
          setStatusMessage(`${formatPdfBytes(primaryPdf.size)} → ${formatPdfBytes(blob.size)} · ${t.pdfStudio.ui.alreadyOptimalLabel}`);
        } else {
          const savedPct = Math.max(
            1,
            Math.round(((primaryPdf.size - blob.size) / Math.max(1, primaryPdf.size)) * 100)
          );
          setStatusMessage(
            `${formatPdfBytes(primaryPdf.size)} → ${formatPdfBytes(blob.size)} (${savedPct}% ${t.pdfStudio.ui.smallerPctLabel})`
          );
        }
      } else if (activeToolId === 'grayscale-pdf') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await grayscalePdf(primaryPdf.bytes, onProgress);
        downloadPdfBlob(blob, `${baseName}-grayscale.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'pdf-to-pdfa') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await convertToPdfA(primaryPdf.bytes, pdfaTitle);
        downloadPdfBlob(blob, `${baseName}-pdfa.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'repair') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const res = await repairPdf(primaryPdf.bytes, onProgress);
        downloadPdfBlob(res.blob, `${baseName}-repaired.pdf`);
        setStatusMessage(`${t.pdfStudio.common.exportSuccess} · ${res.report}`);
      } else if (activeToolId === 'watermark') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await stampPdfWatermark(primaryPdf.bytes, {
          mode: wmMode,
          text: wmText,
          imageBytes: wmImageBytes || undefined,
          imageMime: wmImageMime,
          opacity: wmOpacity,
          rotationDeg: wmRotation,
          fontSize: wmFontSize,
          colorHex: wmColor,
          position: wmPos,
        });
        downloadPdfBlob(blob, `${baseName}-watermarked.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'page-numbers') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await addPdfPageNumbers(primaryPdf.bytes, {
          position: pnPosition,
          startFrom: pnStartFrom,
          format: pnFormat,
          fontSize: pnFontSize,
          colorHex: pnColor,
          skipFirstPage: pnSkipFirst,
        });
        downloadPdfBlob(blob, `${baseName}-numbered.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'header-footer') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await addPdfHeaderFooter(primaryPdf.bytes, {
          headerLeft,
          headerRight,
          footerLeft,
          footerRight,
          fontSize: hfFontSize,
          colorHex: hfColor,
        });
        downloadPdfBlob(blob, `${baseName}-header-footer.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'crop-pdf') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await cropPdfPages(primaryPdf.bytes, cropRect, cropApplyAll, canvasPageIndex);
        downloadPdfBlob(blob, `${baseName}-cropped.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'edit-pdf' || activeToolId === 'sign-pdf') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        if (annotations.length === 0) {
          throw new Error(
            activeToolId === 'sign-pdf'
              ? t.pdfStudio.common.errSignFirst
              : t.pdfStudio.common.errEditFirst
          );
        }
        const blob = await applyPdfAnnotationsAndSignatures(primaryPdf.bytes, annotations);
        downloadPdfBlob(
          blob,
          `${baseName}-${activeToolId === 'sign-pdf' ? 'signed' : 'edited'}.pdf`
        );
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'redact-pdf') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await redactPdfPermanently(primaryPdf.bytes, redactions, onProgress);
        downloadPdfBlob(blob, `${baseName}-redacted.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'pdf-forms') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await applyPdfFormChanges(
          primaryPdf.bytes,
          existingFields,
          newFormFields,
          flattenFormsOnSave
        );
        downloadPdfBlob(blob, `${baseName}-form.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'protect-pdf') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        if (!protectPassword.trim()) throw new Error(t.pdfStudio.common.errEnterPassword);
        if (protectConfirm && protectPassword !== protectConfirm) {
          throw new Error(t.pdfStudio.common.errPasswordMismatch);
        }
        const blob = await protectPdfWithPassword(
          primaryPdf.bytes,
          protectPassword,
          protectPassword,
          allowPrinting,
          allowCopy,
          onProgress
        );
        downloadPdfBlob(blob, `${baseName}-protected.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'unlock-pdf') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await unlockPdfWithPassword(primaryPdf.bytes, unlockPassword, onProgress);
        downloadPdfBlob(blob, `${baseName}-unlocked.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'flatten-pdf') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await flattenPdfDocument(primaryPdf.bytes);
        downloadPdfBlob(blob, `${baseName}-flattened.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'pdf-metadata') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await updateOrStripPdfMetadata(primaryPdf.bytes, metaInfo, false);
        downloadPdfBlob(blob, `${baseName}-metadata.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'pdf-to-jpg') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const res = await pdfToImagesZipOrSingle(
          primaryPdf.bytes,
          primaryPdf.name,
          imgOutFormat,
          imgRenderScale,
          onProgress
        );
        setImgPreviews(res.previewDataUrls);
        downloadPdfBlob(res.blob, res.fileName);
        setStatusMessage(t.pdfStudio.ui.exportedImagesStatus.replace('{count}', String(res.count)));
      } else if (activeToolId === 'jpg-to-pdf' || activeToolId === 'scan-to-pdf') {
        const blob = await imagesOrScansToPdf(imageFiles, {
          pageSize: jpgPageSize,
          orientation: jpgOrientation,
          marginPt: jpgMargin,
          scanFilter: activeToolId === 'scan-to-pdf' ? scanFilter : 'original',
        }, onProgress);
        downloadPdfBlob(blob, activeToolId === 'scan-to-pdf' ? 'scanned-document.pdf' : 'images-to-pdf.pdf');
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'pdf-to-word') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await pdfToWordDocx(primaryPdf.bytes);
        downloadPdfBlob(blob, `${baseName}.docx`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'pdf-to-powerpoint') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await pdfToPowerPointPptx(primaryPdf.bytes, onProgress);
        downloadPdfBlob(blob, `${baseName}.pptx`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'pdf-to-excel') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const blob = await pdfToExcelExport(primaryPdf.bytes, excelOutFormat);
        downloadPdfBlob(blob, `${baseName}.${excelOutFormat}`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'pdf-to-markdown') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const md = textOutput || pdfPagesToMarkdownText(await extractStructuredPdfPages(primaryPdf.bytes));
        setTextOutput(md);
        downloadPdfBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${baseName}.md`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'word-to-pdf') {
        if (!officeFile) throw new Error(t.pdfStudio.common.errUploadWord);
        const blob = await wordDocxFileToPdf(officeFile);
        downloadPdfBlob(blob, `${stripPdfExtension(officeFile.name)}.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'powerpoint-to-pdf') {
        if (!officeFile) throw new Error(t.pdfStudio.common.errUploadPptx);
        const blob = await powerPointFileToPdf(officeFile);
        downloadPdfBlob(blob, `${stripPdfExtension(officeFile.name)}.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'excel-to-pdf') {
        if (!officeFile) throw new Error(t.pdfStudio.common.errUploadExcel);
        const blob = await excelFileToPdf(officeFile);
        downloadPdfBlob(blob, `${stripPdfExtension(officeFile.name)}.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'html-to-pdf') {
        const blob = await htmlAndCssToPdfBlob(htmlCode, cssCode, htmlPageSize, htmlOrientation);
        downloadPdfBlob(blob, 'webpage-export.pdf');
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      } else if (activeToolId === 'ocr-pdf') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const extracted = await extractStructuredPdfPages(primaryPdf.bytes);
        const hasAnyText = extracted.some((p) => p.plainText.trim().length > 0);
        const hasEmbeddedText = extracted.some((p) => p.plainText.trim().length > 20);

        const applyLocalOcrFallback = (customError?: string) => {
          const localPages = extracted.map((p) => ({ pageIndex: p.pageNumber - 1, text: p.plainText }));
          setOcrPages(localPages);
          setTextOutput(
            hasAnyText
              ? localPages
                  .map((p) => `--- ${t.pdfStudio.common.pageLabel} ${p.pageIndex + 1} ---\n${p.text}`)
                  .join('\n\n')
              : ''
          );
          if (!hasAnyText) {
            setErrorMessage(customError || t.pdfStudio.common.errOcrScannedOffline);
          } else {
            setStatusMessage(customError || t.pdfStudio.ui.ocrLocalExtractedStatus);
          }
        };

        if (effectiveOnline && (ocrUseAi || !hasEmbeddedText)) {
          try {
            const images: Array<{ pageIndex: number; base64Png: string }> = [];
            const count = Math.min(8, primaryPdf.pageCount);
            for (let i = 0; i < count; i++) {
              onProgress(i + 1, count);
              const rendered = await renderSinglePdfPageCanvas(primaryPdf.bytes, i, 1.35);
              images.push({ pageIndex: i, base64Png: rendered.dataUrl });
            }
            const resp = await fetch('/api/pdf/ai', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'ocr', images }),
            });
            const data = (await resp.json()) as {
              ok?: boolean;
              ocrPages?: Array<{ pageIndex: number; text: string }>;
              error?: string;
              errorCode?: string;
            };
            if (resp.ok && data.ok && data.ocrPages) {
              setOcrPages(data.ocrPages);
              setTextOutput(
                data.ocrPages
                  .map((p) => `--- ${t.pdfStudio.common.pageLabel} ${p.pageIndex + 1} ---\n${p.text}`)
                  .join('\n\n')
              );
              setStatusMessage(t.pdfStudio.ui.ocrExtractedStatus.replace('{count}', String(data.ocrPages.length)));
            } else {
              applyLocalOcrFallback(data.error || t.pdfStudio.common.onlineRequiredAi);
            }
          } catch {
            applyLocalOcrFallback(t.pdfStudio.common.onlineRequiredAi);
          }
        } else {
          applyLocalOcrFallback();
        }
      } else if (activeToolId === 'ai-summarizer') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const extracted = await extractStructuredPdfPages(primaryPdf.bytes);
        const fullText = extracted.map((p) => p.plainText).join('\n\n').trim();
        if (!fullText) throw new Error(t.pdfStudio.common.errNoTextLayer);

        if (effectiveOnline) {
          try {
            const resp = await fetch('/api/pdf/ai', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'summarize',
                text: fullText,
                summaryStyle,
                targetLanguage: targetLang,
              }),
            });
            const data = (await resp.json()) as { ok?: boolean; summary?: string; error?: string };
            if (resp.ok && data.ok && data.summary) {
              setTextOutput(data.summary);
              setStatusMessage(t.pdfStudio.ui.aiSummaryStatus);
            } else {
              setTextOutput(buildExtractiveOfflineSummary(fullText));
              setStatusMessage(t.pdfStudio.common.onlineRequiredAi);
            }
          } catch {
            setTextOutput(buildExtractiveOfflineSummary(fullText));
            setStatusMessage(t.pdfStudio.common.onlineRequiredAi);
          }
        } else {
          setTextOutput(buildExtractiveOfflineSummary(fullText));
          setStatusMessage(t.pdfStudio.common.onlineRequiredAi);
        }
      } else if (activeToolId === 'translate-pdf') {
        if (!primaryPdf) throw new Error(t.pdfStudio.common.errUploadPdfFirst);
        const extracted = await extractStructuredPdfPages(primaryPdf.bytes);
        const pagesText = extracted.map((p) => p.plainText.trim()).filter(Boolean);
        if (pagesText.length === 0) throw new Error(t.pdfStudio.common.errNoTextTranslate);

        if (!effectiveOnline) {
          setTranslatedPages(pagesText);
          setTextOutput(pagesText.join('\n\n'));
          throw new Error(t.pdfStudio.common.errTranslateOnline);
        }
        const resp = await fetch('/api/pdf/ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'translate',
            pages: pagesText,
            targetLanguage: targetLang,
          }),
        });
        const data = (await resp.json()) as { ok?: boolean; translatedPages?: string[]; error?: string };
        if (!resp.ok || !data.ok || !data.translatedPages) {
          throw new Error(data.error || t.pdfStudio.common.errTranslateFailed);
        }
        setTranslatedPages(data.translatedPages);
        setTextOutput(
          data.translatedPages
            .map((p, i) => `--- ${t.pdfStudio.common.pageLabel} ${i + 1} ---\n${p}`)
            .join('\n\n')
        );
        setStatusMessage(
          t.pdfStudio.ui.translatedPagesStatus
            .replace('{count}', String(data.translatedPages.length))
            .replace('{lang}', targetLang)
        );
      } else if (activeToolId === 'workflow-builder') {
        if (pdfFiles.length === 0) throw new Error(t.pdfStudio.common.errUploadOneWorkflow);
        if (workflowSteps.length === 0) throw new Error(t.pdfStudio.common.errAddWorkflowStep);
        const blob = await runPdfWorkflowPipeline(pdfFiles, workflowSteps, {
          watermarkText: wfWatermarkText,
          headerText: wfHeaderText,
          footerText: 'Processed with FikraLab',
          password: wfPassword,
        });
        downloadPdfBlob(blob, `${baseName}-workflow.pdf`);
        setStatusMessage(t.pdfStudio.common.exportSuccess);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t.pdfStudio.common.errOperationFailed);
    } finally {
      setBusy(false);
      setProgressInfo(null);
    }
  };

  // Filtered Catalog Tools
  const filteredCatalogTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PDF_STUDIO_TOOLS.filter((tool) => {
      if (activeCategory !== 'all' && tool.category !== activeCategory) return false;
      if (!q) return true;
      const copy = t.pdfStudio.tools[tool.id];
      return (
        copy.title.toLowerCase().includes(q) ||
        copy.description.toLowerCase().includes(q) ||
        tool.id.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchQuery, t]);

  const showWorkflowCard = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (activeCategory !== 'all' && activeCategory !== 'workflows') return false;
    if (!q) return true;
    return (
      t.pdfStudio.workflowCard.title.toLowerCase().includes(q) ||
      t.pdfStudio.workflowCard.description.toLowerCase().includes(q) ||
      'workflow automate'.includes(q)
    );
  }, [activeCategory, searchQuery, t]);

  // Helper to toggle selected page number & keep range expression synced
  const toggleSelectedPage = (pageNum: number) => {
    setSelectedPages((prev) => {
      const next = prev.includes(pageNum)
        ? prev.filter((p) => p !== pageNum).sort((a, b) => a - b)
        : [...prev, pageNum].sort((a, b) => a - b);
      if (activeToolId === 'extract-pages' || activeToolId === 'remove-pages') {
        setRangeExpression(formatPageSelection(next));
      }
      return next;
    });
  };

  // ============================================================================
  // VIEW 1: 37+ PDF STUDIO TOOLS CATALOG GRID
  // ============================================================================
  if (!activeToolId) {
    return (
      <div className="space-y-6">
        {/* Header & Search */}
        <section className="text-center max-w-3xl mx-auto space-y-3 pt-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
            <Scissors className="w-4 h-4" />
            <span>{t.pdfStudio.toolsCountLabel}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            {t.pdfStudio.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t.pdfStudio.subtitle}
          </p>

          <div className="max-w-lg mx-auto pt-1">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.pdfStudio.searchPlaceholder}
                aria-label={t.pdfStudio.searchPlaceholder}
                className="w-full ps-10 pe-9 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t.common.close}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute top-1/2 -translate-y-1/2 end-2.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Offline / Desktop Mode Readiness Strip */}
        {(!effectiveOnline || isDesktopApp) && (
          <div
            className={`px-4 py-3 rounded-xl border text-start flex items-start gap-3 ${
              !effectiveOnline
                ? 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
                : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            {!effectiveOnline ? (
              <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            )}
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-semibold">
                {t.pdfStudio.common.offlineDesktopTitle}
              </p>
              <p className="text-[11px] opacity-90 leading-relaxed">
                {t.pdfStudio.common.offlineNotice}
              </p>
            </div>
          </div>
        )}

        {/* Category Filter Tabs */}
        <section className="flex flex-nowrap overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap sm:justify-center items-center gap-1.5">
          {ALL_CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {t.pdfStudio.categories[cat]}
              </button>
            );
          })}
        </section>

        {/* Responsive 5-Column Catalog Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
          {filteredCatalogTools.map((tool) => {
            const copy = t.pdfStudio.tools[tool.id];
            const isOnlineOnlyTool = tool.id === 'translate-pdf';
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => resetToolWorkspace(tool.id)}
                className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/70 dark:hover:border-blue-500/70 rounded-xl p-4 flex flex-col justify-between gap-3 text-start transition-colors"
              >
                <div className="space-y-2.5 w-full">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${getCategoryIconBadgeClass(
                        tool.category
                      )}`}
                    >
                      {getToolIcon(tool.id)}
                    </span>
                    {!effectiveOnline ? (
                      <span
                        className={`text-[11px] font-medium ${
                          isOnlineOnlyTool
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {isOnlineOnlyTool
                          ? t.pdfStudio.common.onlineRequiredLabel
                          : t.pdfStudio.common.offlineReadyLabel}
                      </span>
                    ) : tool.isNew ? (
                      <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                        {t.pdfStudio.newTag}
                      </span>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {copy.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-3">
                      {copy.description}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}

          {showWorkflowCard && (
            <button
              type="button"
              onClick={() => resetToolWorkspace('workflow-builder')}
              className="group bg-amber-50/90 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 hover:border-amber-500 rounded-xl p-4 flex flex-col justify-between gap-4 text-start transition-colors sm:col-span-2"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center">
                  <Workflow className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {t.pdfStudio.workflowCard.title}
                </h3>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {t.pdfStudio.workflowCard.description}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 group-hover:underline">
                <span>{t.pdfStudio.workflowCard.cta}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </span>
            </button>
          )}
        </section>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: ACTIVE TOOL WORKBENCH
  // ============================================================================
  const activeCopy = t.pdfStudio.tools[activeToolId];
  const acceptsAttribute =
    activeToolMeta?.accepts === 'images' || activeToolMeta?.accepts === 'camera-or-images'
      ? 'image/*'
      : activeToolMeta?.accepts === 'word'
        ? '.docx,.doc,.txt'
        : activeToolMeta?.accepts === 'powerpoint'
          ? '.pptx,.ppt'
          : activeToolMeta?.accepts === 'excel'
            ? '.xlsx,.csv,.tsv'
            : 'application/pdf,.pdf';

  const hasLoadedInput =
    activeToolId === 'html-to-pdf'
      ? true
      : activeToolId === 'jpg-to-pdf' || activeToolId === 'scan-to-pdf'
        ? imageFiles.length > 0 || activeToolId === 'scan-to-pdf'
        : activeToolMeta?.accepts === 'word' ||
            activeToolMeta?.accepts === 'powerpoint' ||
            activeToolMeta?.accepts === 'excel'
          ? Boolean(officeFile)
          : activeToolId === 'compare-pdf'
            ? Boolean(primaryPdf && compareFileB)
            : Boolean(primaryPdf);

  const isIntelligenceOrDeferredExport =
    activeToolId === 'ai-summarizer' ||
    activeToolId === 'translate-pdf' ||
    activeToolId === 'ocr-pdf' ||
    activeToolId === 'compare-pdf';

  return (
    <div className="space-y-5">
      {/* Workbench Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => resetToolWorkspace(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            <span>{t.pdfStudio.backToTools}</span>
          </button>

          <div className="min-w-0 text-start">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate flex items-center gap-2">
              {activeCopy.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:block">
              {activeCopy.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <select
            value={activeToolId}
            aria-label={t.pdfStudio.switchTool}
            onChange={(e) => resetToolWorkspace(e.target.value as PdfToolId)}
            className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {PDF_STUDIO_TOOLS.map((item) => (
              <option key={item.id} value={item.id}>
                {t.pdfStudio.tools[item.id].title}
              </option>
            ))}
            <option value="workflow-builder">{t.pdfStudio.tools['workflow-builder'].title}</option>
          </select>

          {activeToolId !== 'html-to-pdf' &&
            activeToolMeta?.accepts !== 'word' &&
            activeToolMeta?.accepts !== 'powerpoint' &&
            activeToolMeta?.accepts !== 'excel' && (
              <button
                type="button"
                onClick={() => void handleLoadSample('report')}
                className="px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-lg transition-colors"
              >
                {t.pdfStudio.common.loadSample}
              </button>
            )}

          {(pdfFiles.length > 0 || imageFiles.length > 0 || officeFile || compareFileB) && (
            <button
              type="button"
              onClick={clearAllFiles}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
            >
              {t.pdfStudio.common.clearFiles}
            </button>
          )}
        </div>
      </div>

      {/* Offline Info Strip for Standard vs AI tools */}
      {!effectiveOnline && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
          <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            {activeToolId === 'html-to-pdf'
              ? t.pdfStudio.ui.htmlUrlOfflineHint
              : activeToolId === 'ai-summarizer' ||
                  activeToolId === 'translate-pdf' ||
                  activeToolId === 'ocr-pdf'
                ? t.pdfStudio.common.onlineRequiredAi
                : t.pdfStudio.common.offlineNotice}
          </span>
        </div>
      )}

      {/* Alerts */}
      {errorMessage && (
        <div className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/45 border border-red-200 dark:border-red-800 text-xs sm:text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </span>
          <button type="button" onClick={() => setErrorMessage(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </span>
          <button type="button" onClick={() => setStatusMessage(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept={acceptsAttribute}
        multiple={
          activeToolMeta?.accepts === 'pdf-multi' ||
          activeToolMeta?.accepts === 'images' ||
          activeToolMeta?.accepts === 'camera-or-images'
        }
        onChange={(e) => {
          void handleIncomingFiles(e.target.files, 'primary');
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={compareBInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          void handleIncomingFiles(e.target.files, 'compareB');
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Upload Dropzone when empty (or Dual Uploader for Compare PDF) */}
      {activeToolId === 'compare-pdf' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-5 flex items-center justify-between gap-4">
            <div className="min-w-0 text-start">
              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                {t.pdfStudio.ui.compareDocA}
              </p>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {primaryPdf ? `${primaryPdf.name} (${primaryPdf.pageCount}p)` : t.pdfStudio.common.emptyFileTitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shrink-0"
            >
              {t.pdfStudio.common.selectFiles}
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-5 flex items-center justify-between gap-4">
            <div className="min-w-0 text-start">
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                {t.pdfStudio.ui.compareDocB}
              </p>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {compareFileB ? `${compareFileB.name} (${compareFileB.pageCount}p)` : t.pdfStudio.common.emptyFileTitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => compareBInputRef.current?.click()}
              className="px-3.5 py-2 text-xs font-medium text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg shrink-0"
            >
              {t.pdfStudio.common.selectFiles}
            </button>
          </div>
        </div>
      ) : activeToolId !== 'html-to-pdf' && !hasLoadedInput ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleIncomingFiles(e.dataTransfer.files, 'primary');
          }}
          className="bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center space-y-4"
        >
          <div className="w-12 h-12 mx-auto rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Upload className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.pdfStudio.common.dropTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeToolMeta?.accepts === 'pdf-single' || activeToolMeta?.accepts === 'pdf-multi'
                ? t.pdfStudio.common.dropSubPdf
                : t.pdfStudio.common.dropSubAny}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>{t.pdfStudio.common.selectFiles}</span>
            </button>
            {activeToolMeta?.accepts !== 'word' &&
              activeToolMeta?.accepts !== 'powerpoint' &&
              activeToolMeta?.accepts !== 'excel' && (
                <button
                  type="button"
                  onClick={() => void handleLoadSample('report')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  <span>{t.pdfStudio.common.loadSample}</span>
                </button>
              )}
          </div>
        </div>
      ) : null}

      {/* ====================================================================
          MAIN TOOL-SPECIFIC CONTROLS + LIVE PREVIEW GRID
      ==================================================================== */}
      {hasLoadedInput && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT WORKBENCH STAGE (8 cols on lg) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Active Single File Info Banner */}
            {primaryPdf && activeToolId !== 'merge' && activeToolId !== 'compare-pdf' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 text-start">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {primaryPdf.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {primaryPdf.pageCount} {t.pdfStudio.common.pages} · {formatPdfBytes(primaryPdf.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                >
                  {t.pdfStudio.common.selectFiles}
                </button>
              </div>
            )}

            {/* MERGE / WORKFLOW MULTI-PDF LIST */}
            {(activeToolId === 'merge' || activeToolId === 'workflow-builder') && (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleIncomingFiles(e.dataTransfer.files, 'primary');
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-start">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {t.pdfStudio.ui.pdfQueue} ({pdfFiles.length})
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {t.pdfStudio.ui.totalPagesLabel}: {pdfFiles.reduce((acc, item) => acc + item.pageCount, 0)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {pdfFiles.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPdfFiles((prev) => [...prev].reverse())}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                        >
                          {t.pdfStudio.ui.reverseOrder}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPdfFiles((prev) => [...prev].sort((a, b) => a.name.localeCompare(b.name)))
                          }
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                        >
                          {t.pdfStudio.ui.sortAZ}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t.pdfStudio.common.addMore}</span>
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {pdfFiles.map((f, idx) => (
                    <div key={f.id} className="px-3 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 text-start">
                        <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {idx + 1}. {f.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {f.pageCount} {t.pdfStudio.common.pages} · {formatPdfBytes(f.size)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setPdfFiles((prev) => {
                              const copy = [...prev];
                              [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                              return copy;
                            })
                          }
                          title={t.pdfStudio.ui.moveUp}
                          aria-label={t.pdfStudio.ui.moveUp}
                          className="p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 rounded"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pdfFiles.length - 1}
                          onClick={() =>
                            setPdfFiles((prev) => {
                              const copy = [...prev];
                              [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                              return copy;
                            })
                          }
                          title={t.pdfStudio.ui.moveDown}
                          aria-label={t.pdfStudio.ui.moveDown}
                          className="p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 rounded"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPdfFiles((prev) => prev.filter((item) => item.id !== f.id))}
                          title={t.pdfStudio.ui.remove}
                          aria-label={t.pdfStudio.ui.remove}
                          className="p-2 text-red-500 hover:text-red-700 dark:text-red-400 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* VISUAL PAGE GRID: ORGANIZE / SPLIT / EXTRACT / REMOVE / ROTATE */}
            {(activeToolId === 'organize' ||
              activeToolId === 'split' ||
              activeToolId === 'extract-pages' ||
              activeToolId === 'remove-pages' ||
              activeToolId === 'rotate') && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                {activeToolId === 'organize' && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {organizeSlots.length} {t.pdfStudio.common.pages}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {organizeSlots.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setOrganizeSlots((prev) => [...prev].reverse())}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                        >
                          <span>{t.pdfStudio.ui.reverseOrder}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setOrganizeSlots((prev) => [
                            ...prev,
                            { id: crypto.randomUUID(), sourcePageIndex: -1, rotation: 0, isBlank: true },
                          ])
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/50"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        <span>{t.pdfStudio.ui.insertBlank}</span>
                      </button>
                    </div>
                  </div>
                )}

                {thumbsLoading && thumbs.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t.common.loading}
                  </div>
                ) : activeToolId === 'organize' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {organizeSlots.map((slot, idx) => {
                      const thumb = thumbs.find((th) => th.pageIndex === slot.sourcePageIndex);
                      return (
                        <div
                          key={slot.id}
                          className="border border-slate-200 dark:border-slate-800 rounded-xl p-2 bg-slate-50 dark:bg-slate-950 flex flex-col gap-2"
                        >
                          <div className="aspect-[3/4] bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center border border-slate-200 dark:border-slate-800">
                            {slot.isBlank || !thumb ? (
                              <span className="text-[11px] font-medium text-slate-400">
                                {t.pdfStudio.ui.blankPage}
                              </span>
                            ) : (
                              <img
                                src={thumb.dataUrl}
                                alt={`${t.pdfStudio.common.pageLabel} ${idx + 1}`}
                                style={{ transform: `rotate(${slot.rotation}deg)` }}
                                className="max-w-full max-h-full object-contain transition-transform"
                              />
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 dark:text-slate-300 px-1">
                            <span>#{idx + 1}</span>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  setOrganizeSlots((prev) => {
                                    const copy = [...prev];
                                    [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                    return copy;
                                  })
                                }
                                className="p-1.5 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                              >
                                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === organizeSlots.length - 1}
                                onClick={() =>
                                  setOrganizeSlots((prev) => {
                                    const copy = [...prev];
                                    [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                                    return copy;
                                  })
                                }
                                className="p-1.5 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                              >
                                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setOrganizeSlots((prev) =>
                                    prev.map((s) =>
                                      s.id === slot.id
                                        ? { ...s, rotation: ((s.rotation + 90) % 360) as 0 | 90 | 180 | 270 }
                                        : s
                                    )
                                  )
                                }
                                className="p-1.5 hover:text-blue-600 dark:hover:text-blue-400"
                                title={t.pdfStudio.ui.rotateRight}
                              >
                                <RotateCw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setOrganizeSlots((prev) => {
                                    const copy = [...prev];
                                    copy.splice(idx + 1, 0, { ...slot, id: crypto.randomUUID() });
                                    return copy;
                                  })
                                }
                                className="p-1.5 hover:text-emerald-600 dark:hover:text-emerald-400"
                                title={t.pdfStudio.ui.duplicatePage}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={organizeSlots.length <= 1}
                                onClick={() =>
                                  setOrganizeSlots((prev) => prev.filter((s) => s.id !== slot.id))
                                }
                                className="p-1.5 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30"
                                title={t.pdfStudio.ui.remove}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {thumbs.map((th) => {
                      const isSelected = selectedPages.includes(th.pageNumber);
                      return (
                        <button
                          key={th.pageNumber}
                          type="button"
                          onClick={() => toggleSelectedPage(th.pageNumber)}
                          className={`rounded-xl p-2 border transition-colors flex flex-col gap-1.5 text-start text-slate-800 dark:text-slate-100 ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/45'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="aspect-[3/4] w-full bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center">
                            <img
                              src={th.dataUrl}
                              alt={`${t.pdfStudio.common.pageLabel} ${th.pageNumber}`}
                              style={
                                activeToolId === 'rotate' && isSelected
                                  ? { transform: `rotate(${rotateAngle}deg)` }
                                  : undefined
                              }
                              className="max-w-full max-h-full object-contain transition-transform"
                            />
                          </div>
                          <div className="flex items-center justify-between w-full px-1 text-xs font-mono">
                            <span>
                              {t.pdfStudio.common.pageLabel} {th.pageNumber}
                            </span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* INTERACTIVE CANVAS TOOLS: CROP, REDACT, EDIT, SIGN, FORMS */}
            {primaryPdf &&
              (activeToolId === 'crop-pdf' ||
                activeToolId === 'redact-pdf' ||
                activeToolId === 'edit-pdf' ||
                activeToolId === 'sign-pdf' ||
                activeToolId === 'pdf-forms') && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <PdfInteractiveCanvas
                    bytes={primaryPdf.bytes}
                    pageCount={primaryPdf.pageCount}
                    pageIndex={canvasPageIndex}
                    onChangePageIndex={setCanvasPageIndex}
                    mode={
                      activeToolId === 'crop-pdf'
                        ? 'crop'
                        : activeToolId === 'redact-pdf'
                          ? 'redact'
                          : activeToolId === 'sign-pdf'
                            ? 'sign'
                            : activeToolId === 'pdf-forms'
                              ? 'form-add'
                              : (editMode as CanvasToolMode)
                    }
                    cropRect={cropRect}
                    onChangeCropRect={setCropRect}
                    redactions={redactions}
                    onAddRedaction={(box) => setRedactions((prev) => [...prev, box])}
                    onRemoveRedaction={(id) => setRedactions((prev) => prev.filter((b) => b.id !== id))}
                    annotations={annotations}
                    onAddAnnotation={(item) => setAnnotations((prev) => [...prev, item])}
                    onUpdateAnnotation={(id, patch) =>
                      setAnnotations((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))
                    }
                    onRemoveAnnotation={(id) => {
                      setAnnotations((prev) => prev.filter((a) => a.id !== id));
                      if (selectedAnnotationId === id) setSelectedAnnotationId(null);
                    }}
                    selectedAnnotationId={selectedAnnotationId}
                    onSelectAnnotation={setSelectedAnnotationId}
                    newFormFields={newFormFields}
                    onAddFormField={(x, y) =>
                      setNewFormFields((prev) => [
                        ...prev,
                        {
                          id: crypto.randomUUID(),
                          pageIndex: canvasPageIndex,
                          name: `${newFieldType}_${prev.length + 1}`,
                          type: newFieldType,
                          x,
                          y,
                          w: newFieldType === 'checkbox' ? 0.045 : 0.24,
                          h: newFieldType === 'checkbox' ? 0.032 : 0.045,
                        },
                      ])
                    }
                    onRemoveFormField={(id) => setNewFormFields((prev) => prev.filter((f) => f.id !== id))}
                    activeColor={editColor}
                    activeText={editText}
                    activeFontSize={editFontSize}
                    activeSignatureDataUrl={signatureDataUrl}
                    redactColor={redactColor}
                    renderingLabel={t.pdfStudio.common.renderingPage}
                    prevPageLabel={t.pdfStudio.common.prev}
                    nextPageLabel={t.pdfStudio.common.next}
                    removeLabel={t.pdfStudio.ui.remove}
                    helperText={
                      activeToolId === 'redact-pdf'
                        ? t.pdfStudio.ui.redactDragHint
                        : activeToolId === 'sign-pdf'
                          ? t.pdfStudio.ui.signDragResizeHint
                          : activeToolId === 'pdf-forms'
                            ? t.pdfStudio.ui.clickPageToPlace
                            : activeToolId === 'crop-pdf'
                              ? t.pdfStudio.tools['crop-pdf'].description
                              : t.pdfStudio.tools['edit-pdf'].description
                    }
                  />
                </div>
              )}

            {/* LIVE PREVIEW FOR WATERMARK / PAGE NUMBERS / HEADER-FOOTER */}
            {primaryPdf &&
              singlePagePreviewUrl &&
              (activeToolId === 'watermark' ||
                activeToolId === 'page-numbers' ||
                activeToolId === 'header-footer') && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {t.pdfStudio.ui.livePreviewLabel} ({t.pdfStudio.common.pageLabel} 1)
                    </span>
                  </div>
                  <div className="flex justify-center bg-slate-100 dark:bg-slate-950 rounded-xl p-3 sm:p-5">
                    <div className="relative inline-block overflow-hidden rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 bg-white">
                      <img
                        src={singlePagePreviewUrl}
                        alt="Live preview"
                        className="max-h-[55vh] w-auto object-contain block"
                      />

                      {activeToolId === 'watermark' && (
                        <div className="absolute inset-0 pointer-events-none overflow-hidden">
                          {wmPos === 'tile' ? (
                            <div className="grid grid-cols-3 grid-rows-3 w-full h-full place-items-center">
                              {Array.from({ length: 9 }).map((_, idx) => (
                                <span
                                  key={idx}
                                  style={{
                                    color: wmColor,
                                    opacity: wmOpacity,
                                    transform: `rotate(${-wmRotation}deg)`,
                                    fontSize: `${Math.max(10, Math.round(wmFontSize * 0.42))}px`,
                                  }}
                                  className="font-bold whitespace-nowrap select-none"
                                >
                                  {wmMode === 'image' && wmImageName ? `[${wmImageName}]` : wmText}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <div
                              className={`absolute inset-4 flex ${
                                wmPos === 'top-left'
                                  ? 'items-start justify-start'
                                  : wmPos === 'top-right'
                                    ? 'items-start justify-end'
                                    : wmPos === 'bottom-left'
                                      ? 'items-end justify-start'
                                      : wmPos === 'bottom-right'
                                        ? 'items-end justify-end'
                                        : 'items-center justify-center'
                              }`}
                            >
                              <span
                                style={{
                                  color: wmColor,
                                  opacity: wmOpacity,
                                  transform: `rotate(${-wmRotation}deg)`,
                                  fontSize: `${Math.max(12, Math.round(wmFontSize * 0.55))}px`,
                                }}
                                className="font-bold whitespace-nowrap select-none"
                              >
                                {wmMode === 'image' && wmImageName ? `[${wmImageName}]` : wmText}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {activeToolId === 'page-numbers' && !pnSkipFirst && (
                        <div
                          className={`absolute inset-x-4 pointer-events-none flex ${
                            pnPosition.startsWith('top') ? 'top-3' : 'bottom-3'
                          } ${
                            pnPosition.endsWith('left')
                              ? 'justify-start'
                              : pnPosition.endsWith('right')
                                ? 'justify-end'
                                : 'justify-center'
                          }`}
                        >
                          <span
                            style={{ color: pnColor, fontSize: `${Math.max(9, Math.round(pnFontSize * 0.9))}px` }}
                            className="font-semibold bg-white/85 text-slate-900 px-1.5 py-0.5 rounded"
                          >
                            {pnFormat === 'number'
                              ? String(pnStartFrom)
                              : pnFormat === 'dash'
                                ? `- ${pnStartFrom} -`
                                : `${t.pdfStudio.common.pageLabel} ${pnStartFrom} / ${primaryPdf.pageCount + pnStartFrom - 1}`}
                          </span>
                        </div>
                      )}

                      {activeToolId === 'header-footer' && (
                        <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3">
                          <div
                            style={{ color: hfColor, fontSize: `${Math.max(8, Math.round(hfFontSize * 0.9))}px` }}
                            className="flex items-center justify-between gap-3"
                          >
                            <span className="truncate bg-white/85 text-slate-900 px-1 rounded">{headerLeft}</span>
                            <span className="truncate bg-white/85 text-slate-900 px-1 rounded">{headerRight}</span>
                          </div>
                          <div
                            style={{ color: hfColor, fontSize: `${Math.max(8, Math.round(hfFontSize * 0.9))}px` }}
                            className="flex items-center justify-between gap-3"
                          >
                            <span className="truncate bg-white/85 text-slate-900 px-1 rounded">{footerLeft}</span>
                            <span className="truncate bg-white/85 text-slate-900 px-1 rounded">
                              {footerRight
                                .replace('{page}', '1')
                                .replace('{total}', String(primaryPdf.pageCount))}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

            {/* PDF TO EXCEL DETECTED TABLE PREVIEW */}
            {activeToolId === 'pdf-to-excel' && primaryPdf && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-start">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t.pdfStudio.ui.tablePreviewTitle}
                </p>
                {excelPreviewRows.length > 0 ? (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg max-h-72">
                    <table className="w-full text-xs border-collapse">
                      <tbody>
                        {excelPreviewRows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={
                              rIdx === 0
                                ? 'bg-slate-100 dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100'
                                : 'border-t border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                            }
                          >
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-2.5 py-1.5 border-e border-slate-200 dark:border-slate-800 last:border-e-0 whitespace-nowrap max-w-[220px] truncate">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.noTableDetected}</p>
                )}
              </div>
            )}

            {/* COMPARE PDF SIDE-BY-SIDE VIEW */}
            {activeToolId === 'compare-pdf' && primaryPdf && compareFileB && (
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {t.pdfStudio.ui.compareVisualSide}
                    </h3>
                    <div className="flex items-center gap-2 text-xs font-mono text-slate-700 dark:text-slate-200">
                      <button
                        type="button"
                        disabled={comparePageIndex <= 0}
                        onClick={() => setComparePageIndex((p) => Math.max(0, p - 1))}
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded disabled:opacity-40"
                      >
                        {t.pdfStudio.common.prev}
                      </button>
                      <span>
                        {comparePageIndex + 1} / {Math.max(primaryPdf.pageCount, compareFileB.pageCount)}
                      </span>
                      <button
                        type="button"
                        disabled={
                          comparePageIndex >= Math.max(primaryPdf.pageCount, compareFileB.pageCount) - 1
                        }
                        onClick={() => setComparePageIndex((p) => p + 1)}
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded disabled:opacity-40"
                      >
                        {t.pdfStudio.common.next}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-950">
                      <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 mb-1.5">
                        {t.pdfStudio.ui.compareDocA}
                      </p>
                      {comparePreviewA && <img src={comparePreviewA} alt="Doc A" className="w-full h-auto rounded" />}
                    </div>
                    <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-950">
                      <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 mb-1.5">
                        {t.pdfStudio.ui.compareDocB}
                      </p>
                      {comparePreviewB && <img src={comparePreviewB} alt="Doc B" className="w-full h-auto rounded" />}
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {t.pdfStudio.ui.compareDiffLines}
                      </h3>
                      <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        +{compareDiffLines.filter((d) => d.kind === 'added').length} {t.pdfStudio.ui.compareAdded}
                      </span>
                      <span className="text-[11px] font-mono text-red-600 dark:text-red-400">
                        -{compareDiffLines.filter((d) => d.kind === 'removed').length} {t.pdfStudio.ui.compareRemoved}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCompareOnlyChanges((v) => !v)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border ${
                        compareOnlyChanges
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {compareOnlyChanges ? t.pdfStudio.ui.compareOnlyChanges : t.pdfStudio.ui.compareAllLines}
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-1 font-mono text-xs text-start">
                    {(compareOnlyChanges
                      ? compareDiffLines.filter((d) => d.kind !== 'same')
                      : compareDiffLines
                    ).map((d, idx) => (
                      <div
                        key={idx}
                        className={`px-2.5 py-1 rounded ${
                          d.kind === 'added'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                            : d.kind === 'removed'
                              ? 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 line-through'
                              : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {d.kind === 'added' ? '+ ' : d.kind === 'removed' ? '- ' : '  '}
                        {d.text}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* IMAGES / SCAN TO PDF GALLERY + WEBCAM */}
            {(activeToolId === 'jpg-to-pdf' || activeToolId === 'scan-to-pdf') && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                {activeToolId === 'scan-to-pdf' && (
                  <div className="space-y-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {!cameraActive ? (
                        <button
                          type="button"
                          onClick={() => void startCamera()}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                        >
                          <Camera className="w-4 h-4" />
                          <span>{t.pdfStudio.ui.scanStartCamera}</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={captureCameraFrame}
                            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg"
                          >
                            <Camera className="w-4 h-4" />
                            <span>{t.pdfStudio.ui.scanCaptureFrame}</span>
                          </button>
                          <button
                            type="button"
                            onClick={stopCameraStream}
                            className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
                          >
                            {t.pdfStudio.ui.scanStopCamera}
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <ImagePlus className="w-4 h-4" />
                        <span>{t.pdfStudio.common.addMore}</span>
                      </button>
                    </div>

                    {cameraActive && (
                      <div className="rounded-xl overflow-hidden bg-slate-950 max-h-72 flex items-center justify-center">
                        <video ref={videoRef} playsInline muted className="max-h-72 w-auto" />
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {imageFiles.map((img, idx) => (
                    <div
                      key={img.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-xl p-2 bg-slate-50 dark:bg-slate-950 space-y-1.5"
                    >
                      <div className="aspect-[3/4] bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center">
                        <img
                          src={img.dataUrl}
                          alt={img.name}
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] px-1">
                        <span className="truncate font-medium">#{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => setImageFiles((prev) => prev.filter((item) => item.id !== img.id))}
                          className="text-red-500 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* HTML TO PDF EDITOR */}
            {activeToolId === 'html-to-pdf' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 text-start">
                <input
                  ref={htmlFileInputRef}
                  type="file"
                  accept=".html,.htm,text/html"
                  onChange={(e) => {
                    void handleLoadLocalHtmlFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {t.pdfStudio.ui.htmlLoadUrl}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={htmlUrl}
                      onChange={(e) => setHtmlUrl(e.target.value)}
                      placeholder="https://example.com"
                      disabled={!effectiveOnline}
                      className="flex-1 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={busy || !effectiveOnline}
                      onClick={() => void handleLoadPublicHtmlUrl()}
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 shrink-0"
                    >
                      {t.pdfStudio.ui.htmlLoadBtn}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => htmlFileInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg disabled:opacity-50 shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.pdfStudio.ui.htmlLoadLocalBtn}</span>
                    </button>
                  </div>
                  {!effectiveOnline && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      {t.pdfStudio.ui.htmlUrlOfflineHint}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {t.pdfStudio.ui.htmlCodeLabel}
                      </label>
                      <textarea
                        rows={10}
                        value={htmlCode}
                        onChange={(e) => setHtmlCode(e.target.value)}
                        className="w-full p-3 font-mono text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {t.pdfStudio.ui.cssCodeLabel}
                      </label>
                      <textarea
                        rows={3}
                        value={cssCode}
                        onChange={(e) => setCssCode(e.target.value)}
                        className="w-full p-3 font-mono text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {t.pdfStudio.ui.htmlLivePreview}
                    </label>
                    <div className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2 flex items-center justify-center min-h-[260px]">
                      {htmlPreviewDataUrl && (
                        <img
                          src={htmlPreviewDataUrl}
                          alt={t.pdfStudio.ui.htmlLivePreview}
                          className="max-w-full max-h-[340px] object-contain rounded shadow-sm bg-white"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* OFFICE FILE BANNER */}
            {officeFile &&
              (activeToolId === 'word-to-pdf' ||
                activeToolId === 'powerpoint-to-pdf' ||
                activeToolId === 'excel-to-pdf') && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <FileType2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 text-start">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {officeFile.name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">{formatPdfBytes(officeFile.size)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {t.pdfStudio.common.selectFiles}
                  </button>
                </div>
              )}

            {/* TEXT / MARKDOWN / OCR / AI SUMMARY / TRANSLATE OUTPUT WORKBENCH */}
            {(activeToolId === 'pdf-to-markdown' ||
              activeToolId === 'ocr-pdf' ||
              activeToolId === 'ai-summarizer' ||
              activeToolId === 'translate-pdf') && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-start">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {t.pdfStudio.ui.aiDetectedText}
                  </span>
                  {textOutput && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(textOutput);
                          setCopiedFlag(true);
                          window.setTimeout(() => setCopiedFlag(false), 1800);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
                      >
                        <ClipboardCopy className="w-3.5 h-3.5" />
                        <span>{copiedFlag ? t.pdfStudio.common.copied : t.pdfStudio.ui.aiCopyResult}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          downloadPdfBlob(
                            new Blob([textOutput], { type: 'text/plain;charset=utf-8' }),
                            `${stripPdfExtension(primaryPdf?.name || 'output')}.${
                              activeToolId === 'pdf-to-markdown' ? 'md' : 'txt'
                            }`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t.pdfStudio.ui.aiDownloadTxt}</span>
                      </button>

                      {(activeToolId === 'ai-summarizer' || activeToolId === 'translate-pdf') && (
                        <button
                          type="button"
                          onClick={async () => {
                            const blocks = (
                              activeToolId === 'translate-pdf' && translatedPages.length > 0
                                ? translatedPages.flatMap((pg, i) => [
                                    { text: `${t.pdfStudio.common.pageLabel} ${i + 1}`, heading: true, pageBreakBefore: i > 0 },
                                    ...pg.split(/\r?\n/).map((line) => ({ text: line })),
                                  ])
                                : textOutput.split(/\r?\n/).map((line) => ({
                                    text: line.replace(/^#+\s*/, ''),
                                    heading: line.startsWith('#'),
                                  }))
                            ).filter((b) => b.text.trim().length > 0);
                            const blob = await renderParagraphsToPdfBlob(
                              blocks,
                              `${stripPdfExtension(primaryPdf?.name || 'result')}-export`
                            );
                            downloadPdfBlob(blob, `${stripPdfExtension(primaryPdf?.name || 'result')}.pdf`);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{t.pdfStudio.ui.aiDownloadPdf}</span>
                        </button>
                      )}

                      {activeToolId === 'ocr-pdf' && primaryPdf && ocrPages.length > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            const blob = await buildSearchableOcrPdf(primaryPdf.bytes, ocrPages);
                            downloadPdfBlob(blob, `${stripPdfExtension(primaryPdf.name)}-ocr-searchable.pdf`);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{t.pdfStudio.ui.ocrBuildSearchablePdf}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <textarea
                  rows={14}
                  value={textOutput}
                  onChange={(e) => setTextOutput(e.target.value)}
                  placeholder={t.pdfStudio.ui.outputPlaceholder}
                  className="w-full p-3 font-mono text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg leading-relaxed"
                />
              </div>
            )}

            {/* PDF TO JPG GALLERY PREVIEW */}
            {activeToolId === 'pdf-to-jpg' && imgPreviews.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {imgPreviews.map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt={`${t.pdfStudio.common.pageLabel} ${idx + 1}`}
                    className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800"
                  />
                ))}
              </div>
            )}

            {/* WORKFLOW AUTOMATION BUILDER */}
            {activeToolId === 'workflow-builder' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 text-start">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={workflowName}
                    onChange={(e) => setWorkflowName(e.target.value)}
                    placeholder={t.pdfStudio.ui.workflowNamePlaceholder}
                    className="flex-1 min-w-[200px] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const wf: SavedPdfWorkflow = {
                        id: crypto.randomUUID(),
                        name: workflowName.trim() || 'Pipeline',
                        steps: [...workflowSteps],
                        watermarkText: wfWatermarkText,
                        headerText: wfHeaderText,
                        password: wfPassword || undefined,
                      };
                      setSavedWorkflows((prev) => [wf, ...prev]);
                      setStatusMessage(t.pdfStudio.ui.savedWorkflowStatus.replace('{name}', wf.name));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{t.pdfStudio.ui.workflowSaveBtn}</span>
                  </button>
                </div>

                {/* Ordered Pipeline Steps */}
                <div className="space-y-2">
                  {workflowSteps.map((step, idx) => (
                    <div
                      key={`${step}-${idx}`}
                      className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <span className="font-medium">
                        {idx + 1}. {t.pdfStudio.ui.workflowStepLabels[step]}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setWorkflowSteps((prev) => {
                              const copy = [...prev];
                              [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                              return copy;
                            })
                          }
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === workflowSteps.length - 1}
                          onClick={() =>
                            setWorkflowSteps((prev) => {
                              const copy = [...prev];
                              [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                              return copy;
                            })
                          }
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setWorkflowSteps((prev) => prev.filter((_, sIdx) => sIdx !== idx))
                          }
                          className="p-1.5 text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Step Buttons */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {t.pdfStudio.ui.workflowAddStep}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {WORKFLOW_STEPS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setWorkflowSteps((prev) => [...prev, st])}
                        className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        + {t.pdfStudio.ui.workflowStepLabels[st]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Saved Workflows */}
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {t.pdfStudio.ui.workflowSavedTitle}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {savedWorkflows.map((wf) => (
                      <div
                        key={wf.id}
                        className="inline-flex items-center rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setWorkflowName(wf.name);
                            setWorkflowSteps(wf.steps);
                            if (wf.watermarkText) setWfWatermarkText(wf.watermarkText);
                            if (wf.headerText) setWfHeaderText(wf.headerText);
                          }}
                          className="px-3 py-1.5 text-xs font-medium hover:bg-amber-100/70 dark:hover:bg-amber-900/50"
                        >
                          {wf.name} ({wf.steps.length})
                        </button>
                        {savedWorkflows.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setSavedWorkflows((prev) => prev.filter((item) => item.id !== wf.id))
                            }
                            aria-label={t.pdfStudio.ui.remove}
                            className="px-2 py-1.5 text-amber-700 dark:text-amber-300 hover:text-red-600 dark:hover:text-red-400 border-s border-amber-200 dark:border-amber-800"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT SETTINGS & ACTION PANEL (4 cols on lg) */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-start lg:sticky lg:top-20">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{activeCopy.title}</span>
            </h3>

            {/* SPLIT OPTIONS */}
            {activeToolId === 'split' && (
              <div className="space-y-3 text-xs text-slate-700 dark:text-slate-200">
                {(['every-page', 'fixed-chunk', 'custom-range'] as const).map((m) => (
                  <label key={m} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={splitMode === m}
                      onChange={() => setSplitMode(m)}
                    />
                    <span>
                      {m === 'every-page'
                        ? t.pdfStudio.ui.splitAllPages
                        : m === 'fixed-chunk'
                          ? t.pdfStudio.ui.splitEveryN
                          : t.pdfStudio.ui.splitRange}
                    </span>
                  </label>
                ))}
                {splitMode === 'fixed-chunk' && (
                  <div className="space-y-1">
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.everyNPages}</label>
                    <input
                      type="number"
                      min={1}
                      value={splitChunkSize}
                      onChange={(e) => setSplitChunkSize(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                )}
                {splitMode === 'custom-range' && (
                  <div className="space-y-1">
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.common.pageRangeLabel}</label>
                    <input
                      type="text"
                      value={rangeExpression}
                      onChange={(e) => setRangeExpression(e.target.value)}
                      placeholder={t.pdfStudio.common.pageRangeHint}
                      className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                )}
                {primaryPdf && (
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
                    {t.pdfStudio.ui.splitOutputPreview}:{' '}
                    {splitMode === 'every-page'
                      ? `${primaryPdf.pageCount} PDF (ZIP)`
                      : splitMode === 'fixed-chunk'
                        ? `${Math.ceil(primaryPdf.pageCount / Math.max(1, splitChunkSize))} PDF (ZIP)`
                        : `${parsePageRangeExpression(rangeExpression, primaryPdf.pageCount).length || 0} ${t.pdfStudio.common.pages} (PDF)`}
                  </p>
                )}
              </div>
            )}

            {/* EXTRACT / REMOVE / ROTATE CONTROLS */}
            {(activeToolId === 'extract-pages' ||
              activeToolId === 'remove-pages' ||
              activeToolId === 'rotate') && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const all = thumbs.map((th) => th.pageNumber);
                      setSelectedPages(all);
                      if (activeToolId !== 'rotate') setRangeExpression(formatPageSelection(all));
                    }}
                    className="py-1.5 px-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg font-medium"
                  >
                    {t.pdfStudio.ui.selectAll}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPages([]);
                      if (activeToolId !== 'rotate') setRangeExpression('');
                    }}
                    className="py-1.5 px-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg font-medium"
                  >
                    {t.pdfStudio.ui.clearSelection}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const odd = thumbs.map((th) => th.pageNumber).filter((n) => n % 2 === 1);
                      setSelectedPages(odd);
                      if (activeToolId !== 'rotate') setRangeExpression(formatPageSelection(odd));
                    }}
                    className="py-1.5 px-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg font-medium"
                  >
                    {t.pdfStudio.ui.oddPages}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const even = thumbs.map((th) => th.pageNumber).filter((n) => n % 2 === 0);
                      setSelectedPages(even);
                      if (activeToolId !== 'rotate') setRangeExpression(formatPageSelection(even));
                    }}
                    className="py-1.5 px-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg font-medium"
                  >
                    {t.pdfStudio.ui.evenPages}
                  </button>
                </div>

                {activeToolId === 'rotate' ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    {([270, 90, 180] as const).map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setRotateAngle(deg)}
                        className={`py-2 rounded-lg border font-medium ${
                          rotateAngle === deg
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {deg === 270
                          ? t.pdfStudio.ui.rotateLeft
                          : deg === 90
                            ? t.pdfStudio.ui.rotateRight
                            : t.pdfStudio.ui.rotate180}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.common.pageRangeLabel}</label>
                    <input
                      type="text"
                      value={rangeExpression}
                      onChange={(e) => {
                        setRangeExpression(e.target.value);
                        if (primaryPdf) {
                          setSelectedPages(parsePageRangeExpression(e.target.value, primaryPdf.pageCount));
                        }
                      }}
                      placeholder={t.pdfStudio.common.pageRangeHint}
                      className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                )}
              </div>
            )}

            {/* COMPRESS OPTIONS */}
            {activeToolId === 'compress' && (
              <div className="space-y-2 text-xs">
                {(['low', 'recommended', 'extreme'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setCompressLevel(lvl)}
                    className={`w-full px-3 py-2.5 rounded-lg border text-start font-medium ${
                      compressLevel === lvl
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {lvl === 'low'
                      ? t.pdfStudio.ui.compressLow
                      : lvl === 'recommended'
                        ? t.pdfStudio.ui.compressBalanced
                        : t.pdfStudio.ui.compressHigh}
                  </button>
                ))}
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">{t.pdfStudio.ui.compressNotice}</p>
              </div>
            )}

            {/* PDF/A TITLE */}
            {activeToolId === 'pdf-to-pdfa' && (
              <div className="space-y-1 text-xs">
                <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.metaTitle}</label>
                <input
                  type="text"
                  value={pdfaTitle}
                  onChange={(e) => setPdfaTitle(e.target.value)}
                  className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            )}

            {/* WATERMARK CONTROLS */}
            {activeToolId === 'watermark' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWmMode('text')}
                    className={`py-1.5 rounded-lg font-medium border ${
                      wmMode === 'text'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {t.pdfStudio.ui.editModeText}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWmMode('image')}
                    className={`py-1.5 rounded-lg font-medium border ${
                      wmMode === 'image'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {t.pdfStudio.ui.logoTab}
                  </button>
                </div>

                {wmMode === 'text' ? (
                  <div className="space-y-2">
                    <label className="block text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.watermarkText}</label>
                    <input
                      type="text"
                      value={wmText}
                      onChange={(e) => setWmText(e.target.value)}
                      className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.fontSize}</label>
                        <input
                          type="number"
                          min={10}
                          max={96}
                          value={wmFontSize}
                          onChange={(e) => setWmFontSize(Number(e.target.value) || 36)}
                          className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.color}</label>
                        <input
                          type="color"
                          value={wmColor}
                          onChange={(e) => setWmColor(e.target.value)}
                          className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <input
                      ref={watermarkImgRef}
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setWmImageBytes(new Uint8Array(await file.arrayBuffer()));
                        setWmImageMime(file.type);
                        setWmImageName(file.name);
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => watermarkImgRef.current?.click()}
                      className="w-full py-2 px-3 text-slate-700 dark:text-slate-200 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg hover:border-blue-500"
                    >
                      {wmImageName || t.pdfStudio.ui.uploadLogoBtn}
                    </button>
                  </div>
                )}

                <div>
                  <label className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>{t.pdfStudio.ui.opacity}</span>
                    <span>{Math.round(wmOpacity * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={wmOpacity}
                    onChange={(e) => setWmOpacity(Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.rotationDeg}</label>
                    <input
                      type="number"
                      value={wmRotation}
                      onChange={(e) => setWmRotation(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.position}</label>
                    <select
                      value={wmPos}
                      onChange={(e) => setWmPos(e.target.value as typeof wmPos)}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    >
                      <option value="center">{t.pdfStudio.ui.posCenter}</option>
                      <option value="tile">{t.pdfStudio.ui.posTileGrid}</option>
                      <option value="top-left">{t.pdfStudio.ui.posTopLeft}</option>
                      <option value="top-right">{t.pdfStudio.ui.posTopRight}</option>
                      <option value="bottom-left">{t.pdfStudio.ui.posBottomLeft}</option>
                      <option value="bottom-right">{t.pdfStudio.ui.posBottomRight}</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* PAGE NUMBERS */}
            {activeToolId === 'page-numbers' && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.position}</label>
                  <select
                    value={pnPosition}
                    onChange={(e) => setPnPosition(e.target.value as typeof pnPosition)}
                    className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="bottom-center">{t.pdfStudio.ui.posBottomCenter}</option>
                    <option value="bottom-right">{t.pdfStudio.ui.posBottomRight}</option>
                    <option value="bottom-left">{t.pdfStudio.ui.posBottomLeft}</option>
                    <option value="top-center">{t.pdfStudio.ui.posTopCenter}</option>
                    <option value="top-right">{t.pdfStudio.ui.posTopRight}</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.numberFormat}</label>
                  <select
                    value={pnFormat}
                    onChange={(e) => setPnFormat(e.target.value as typeof pnFormat)}
                    className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="page-of">{t.pdfStudio.ui.pnFormatPageOf}</option>
                    <option value="number">{t.pdfStudio.ui.pnFormatNumber}</option>
                    <option value="dash">{t.pdfStudio.ui.pnFormatDash}</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.startFrom}</label>
                    <input
                      type="number"
                      min={1}
                      value={pnStartFrom}
                      onChange={(e) => setPnStartFrom(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.fontSize}</label>
                    <input
                      type="number"
                      min={7}
                      max={24}
                      value={pnFontSize}
                      onChange={(e) => setPnFontSize(Number(e.target.value) || 10)}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.color}</label>
                    <input
                      type="color"
                      value={pnColor}
                      onChange={(e) => setPnColor(e.target.value)}
                      className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={pnSkipFirst}
                    onChange={(e) => setPnSkipFirst(e.target.checked)}
                  />
                  <span>{t.pdfStudio.ui.skipCoverPage}</span>
                </label>
              </div>
            )}

            {/* HEADER & FOOTER */}
            {activeToolId === 'header-footer' && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.headerText} (L)</label>
                  <input
                    type="text"
                    value={headerLeft}
                    onChange={(e) => setHeaderLeft(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.headerText} (R)</label>
                  <input
                    type="text"
                    value={headerRight}
                    onChange={(e) => setHeaderRight(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.footerText} (L)</label>
                  <input
                    type="text"
                    value={footerLeft}
                    onChange={(e) => setFooterLeft(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.footerText} (R)</label>
                  <input
                    type="text"
                    value={footerRight}
                    onChange={(e) => setFooterRight(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.fontSize}</label>
                    <input
                      type="number"
                      min={7}
                      max={20}
                      value={hfFontSize}
                      onChange={(e) => setHfFontSize(Number(e.target.value) || 9.5)}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.color}</label>
                    <input
                      type="color"
                      value={hfColor}
                      onChange={(e) => setHfColor(e.target.value)}
                      className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* CROP PDF */}
            {activeToolId === 'crop-pdf' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.cropLeft}</label>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      value={Math.round(cropRect.x * 100)}
                      onChange={(e) => {
                        const nx = Math.max(0, Math.min(0.8, Number(e.target.value) / 100));
                        setCropRect((r) => ({ ...r, x: nx, w: Math.min(r.w, 1 - nx) }));
                      }}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.cropTop}</label>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      value={Math.round(cropRect.y * 100)}
                      onChange={(e) => {
                        const ny = Math.max(0, Math.min(0.8, Number(e.target.value) / 100));
                        setCropRect((r) => ({ ...r, y: ny, h: Math.min(r.h, 1 - ny) }));
                      }}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.cropWidth}</label>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={Math.round(cropRect.w * 100)}
                      onChange={(e) => {
                        const nw = Math.max(0.1, Math.min(1 - cropRect.x, Number(e.target.value) / 100));
                        setCropRect((r) => ({ ...r, w: nw }));
                      }}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.cropHeight}</label>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={Math.round(cropRect.h * 100)}
                      onChange={(e) => {
                        const nh = Math.max(0.1, Math.min(1 - cropRect.y, Number(e.target.value) / 100));
                        setCropRect((r) => ({ ...r, h: nh }));
                      }}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCropRect({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 })}
                    className="py-1.5 px-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg font-medium"
                  >
                    {t.pdfStudio.ui.cropPresetTight}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCropRect({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 })}
                    className="py-1.5 px-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg font-medium"
                  >
                    {t.pdfStudio.ui.cropPresetStandard}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCropRect({ x: 0, y: 0, w: 1, h: 1 })}
                    className="py-1.5 px-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg font-medium"
                  >
                    {t.pdfStudio.ui.cropPresetReset}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={cropApplyAll}
                    onChange={(e) => setCropApplyAll(e.target.checked)}
                  />
                  <span>{t.pdfStudio.ui.applyAllPages}</span>
                </label>
              </div>
            )}

            {/* EDIT PDF */}
            {activeToolId === 'edit-pdf' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'edit-text', label: t.pdfStudio.ui.editModeText, icon: <FileText className="w-3.5 h-3.5" /> },
                    { id: 'edit-rect', label: t.pdfStudio.ui.editModeHighlight, icon: <Highlighter className="w-3.5 h-3.5" /> },
                    { id: 'edit-draw', label: t.pdfStudio.ui.editModeDraw, icon: <Paintbrush className="w-3.5 h-3.5" /> },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setEditMode(m.id as typeof editMode)}
                      className={`py-2 px-1.5 rounded-lg border flex flex-col items-center gap-1 font-medium ${
                        editMode === m.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {m.icon}
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>

                {editMode === 'edit-text' && (
                  <input
                    type="text"
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    placeholder={t.pdfStudio.ui.annotationTextPlaceholder}
                    className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.fontSize}</label>
                    <input
                      type="number"
                      min={8}
                      max={48}
                      value={editFontSize}
                      onChange={(e) => setEditFontSize(Number(e.target.value) || 14)}
                      className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.color}</label>
                    <input
                      type="color"
                      value={editColor}
                      onChange={(e) => setEditColor(e.target.value)}
                      className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent"
                    />
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={annotations.length === 0}
                    onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
                    className="flex-1 py-1.5 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg disabled:opacity-40"
                  >
                    {t.pdfStudio.ui.undoLast}
                  </button>
                  <button
                    type="button"
                    disabled={annotations.length === 0}
                    onClick={() => setAnnotations([])}
                    className="flex-1 py-1.5 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg disabled:opacity-40"
                  >
                    {t.pdfStudio.ui.clearPageEdits}
                  </button>
                </div>
              </div>
            )}

            {/* SIGN PDF */}
            {activeToolId === 'sign-pdf' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-1">
                  {(['draw', 'type', 'upload'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setSignSourceTab(tab)}
                      className={`py-1.5 rounded-lg border font-medium transition-colors ${
                        signSourceTab === tab
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {tab === 'draw'
                        ? t.pdfStudio.ui.signDraw
                        : tab === 'type'
                          ? t.pdfStudio.ui.signType
                          : t.pdfStudio.ui.signUpload}
                    </button>
                  ))}
                </div>

                {signSourceTab !== 'upload' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.inkColor}</span>
                    <div className="flex items-center gap-1.5">
                      {(['#0F172A', '#1D4ED8', '#DC2626'] as const).map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() => setSignColor(swatch)}
                          aria-label={`${t.pdfStudio.ui.inkColor} ${swatch}`}
                          className={`w-6 h-6 rounded-full border-2 transition-transform ${
                            signColor === swatch
                              ? 'border-blue-500 scale-110 ring-2 ring-blue-500/30'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                          style={{ backgroundColor: swatch }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {signSourceTab === 'draw' && (
                  <div className="space-y-2">
                    <canvas
                      ref={signCanvasRef}
                      width={320}
                      height={120}
                      onPointerDown={handleSignPointerDown}
                      onPointerMove={handleSignPointerMove}
                      onPointerUp={handleSignPointerUp}
                      className="w-full h-28 bg-white border border-slate-300 dark:border-slate-700 rounded-lg touch-none cursor-crosshair"
                    />
                    <button
                      type="button"
                      onClick={clearSignPad}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>{t.pdfStudio.ui.clearSignature}</span>
                    </button>
                  </div>
                )}

                {signSourceTab === 'type' && (
                  <input
                    type="text"
                    value={typedSignature}
                    onChange={(e) => setTypedSignature(e.target.value)}
                    placeholder={t.pdfStudio.ui.signaturePlaceholder}
                    className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                )}

                {signSourceTab === 'upload' && (
                  <>
                    <input
                      ref={signImgRef}
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) setSignatureDataUrl(await fileToDataUrl(file));
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => signImgRef.current?.click()}
                      className="w-full py-2 text-slate-700 dark:text-slate-200 border border-dashed border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg transition-colors"
                    >
                      {t.pdfStudio.ui.signUpload}
                    </button>
                  </>
                )}

                {signatureDataUrl && (
                  <div className="space-y-2.5">
                    <div className="p-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white text-center">
                      <img src={signatureDataUrl} alt={t.pdfStudio.ui.signDraw} className="max-h-14 mx-auto" />
                    </div>

                    {(() => {
                      const pageSignatures = annotations.filter(
                        (a) => a.kind === 'image' && a.pageIndex === canvasPageIndex
                      );
                      const activeSign =
                        pageSignatures.find((a) => a.id === selectedAnnotationId) ||
                        pageSignatures[pageSignatures.length - 1] ||
                        annotations.find((a) => a.id === selectedAnnotationId && a.kind === 'image');

                      return (
                        <>
                          {activeSign && (
                            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                                <span>{t.pdfStudio.ui.signSizeLabel}</span>
                                <span className="font-mono tabular-nums font-semibold">
                                  {Math.round((activeSign.w || 0.26) * 100)}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={8}
                                max={75}
                                value={Math.round((activeSign.w || 0.26) * 100)}
                                onChange={(e) => {
                                  const nextW = Math.max(0.08, Math.min(0.75, Number(e.target.value) / 100));
                                  const maxX = Math.max(0, 1 - nextW);
                                  setAnnotations((prev) =>
                                    prev.map((a) =>
                                      a.id === activeSign.id
                                        ? { ...a, w: nextW, x: Math.min(a.x, maxX) }
                                        : a
                                    )
                                  );
                                }}
                                className="w-full accent-blue-600"
                              />
                            </div>
                          )}

                          {primaryPdf && (
                            <button
                              type="button"
                              onClick={() => {
                                const id = crypto.randomUUID();
                                setAnnotations((prev) => [
                                  ...prev,
                                  {
                                    id,
                                    pageIndex: canvasPageIndex,
                                    kind: 'image',
                                    x: 0.37,
                                    y: 0.45,
                                    w: 0.26,
                                    imageDataUrl: signatureDataUrl,
                                    opacity: 1,
                                  },
                                ]);
                                setSelectedAnnotationId(id);
                              }}
                              className="w-full py-2 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-950 rounded-lg transition-colors"
                            >
                              {pageSignatures.length > 0
                                ? t.pdfStudio.ui.signAddAnother
                                : t.pdfStudio.ui.signPlaceOnPage}
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* PDF FORMS */}
            {activeToolId === 'pdf-forms' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-1">
                  {(['text', 'checkbox', 'dropdown'] as const).map((ft) => (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => setNewFieldType(ft)}
                      className={`py-1.5 px-1 rounded-lg border font-medium transition-colors ${
                        newFieldType === ft
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {ft === 'text'
                        ? t.pdfStudio.ui.formAddText
                        : ft === 'checkbox'
                          ? t.pdfStudio.ui.formAddCheckbox
                          : t.pdfStudio.ui.formAddDropdown}
                    </button>
                  ))}
                </div>

                {newFormFields.length > 0 && (
                  <div className="space-y-2 max-h-44 overflow-y-auto pt-1">
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {t.pdfStudio.ui.newPlacedFields} ({newFormFields.length})
                    </p>
                    {newFormFields.map((fld) => (
                      <div
                        key={fld.id}
                        className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      >
                        <span className="shrink-0 text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {t.pdfStudio.common.pageLabel} {fld.pageIndex + 1}
                        </span>
                        <input
                          type="text"
                          value={fld.name}
                          placeholder={t.pdfStudio.ui.fieldNamePlaceholder}
                          onChange={(e) =>
                            setNewFormFields((prev) =>
                              prev.map((item) => (item.id === fld.id ? { ...item, name: e.target.value } : item))
                            )
                          }
                          className="min-w-0 flex-1 px-2 py-1 text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => setNewFormFields((prev) => prev.filter((item) => item.id !== fld.id))}
                          aria-label={t.pdfStudio.ui.remove}
                          className="p-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {existingFields.length > 0 ? (
                  <div className="space-y-2 max-h-56 overflow-y-auto pt-1">
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {t.pdfStudio.ui.formExistingFields}
                    </p>
                    {existingFields.map((fld, idx) => (
                      <div key={fld.name} className="space-y-1">
                        <label className="block text-[11px] text-slate-500 dark:text-slate-400">{fld.name}</label>
                        {fld.type === 'checkbox' ? (
                          <input
                            type="checkbox"
                            checked={Boolean(fld.checked)}
                            onChange={(e) =>
                              setExistingFields((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, checked: e.target.checked } : item))
                              )
                            }
                          />
                        ) : (
                          <input
                            type="text"
                            value={fld.value}
                            onChange={(e) =>
                              setExistingFields((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.noFieldsFound}</p>
                )}

                <label className="flex items-center gap-2 pt-1 text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={flattenFormsOnSave}
                    onChange={(e) => setFlattenFormsOnSave(e.target.checked)}
                  />
                  <span>{t.pdfStudio.ui.formFlattenAfter}</span>
                </label>
              </div>
            )}

            {/* REDACT PDF */}
            {activeToolId === 'redact-pdf' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">
                    {t.pdfStudio.ui.redactBoxesCount}: <strong className="tabular-nums">{redactions.length}</strong>
                  </span>
                  <input
                    type="color"
                    value={redactColor}
                    onChange={(e) => setRedactColor(e.target.value)}
                    className="w-10 h-7 rounded border border-slate-200 dark:border-slate-800 bg-transparent"
                  />
                </div>
                {redactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRedactions([])}
                    className="w-full py-1.5 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    {t.pdfStudio.ui.clearPageEdits}
                  </button>
                )}
              </div>
            )}

            {/* PROTECT / UNLOCK */}
            {activeToolId === 'protect-pdf' && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.protectPassword}</label>
                  <input
                    type="password"
                    value={protectPassword}
                    onChange={(e) => setProtectPassword(e.target.value)}
                    className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.protectConfirm}</label>
                  <input
                    type="password"
                    value={protectConfirm}
                    onChange={(e) => setProtectConfirm(e.target.value)}
                    className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={allowPrinting}
                    onChange={(e) => setAllowPrinting(e.target.checked)}
                  />
                  <span>{t.pdfStudio.ui.allowPrinting}</span>
                </label>
                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={allowCopy}
                    onChange={(e) => setAllowCopy(e.target.checked)}
                  />
                  <span>{t.pdfStudio.ui.allowCopying}</span>
                </label>
              </div>
            )}

            {activeToolId === 'unlock-pdf' && (
              <div className="space-y-1.5 text-xs">
                <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.unlockPassword}</label>
                <input
                  type="password"
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  className="w-full px-3 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            )}

            {/* METADATA */}
            {activeToolId === 'pdf-metadata' && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.metaTitle}</label>
                  <input
                    type="text"
                    value={metaInfo.title}
                    onChange={(e) => setMetaInfo((m) => ({ ...m, title: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.metaAuthor}</label>
                  <input
                    type="text"
                    value={metaInfo.author}
                    onChange={(e) => setMetaInfo((m) => ({ ...m, author: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.metaSubject}</label>
                  <input
                    type="text"
                    value={metaInfo.subject}
                    onChange={(e) => setMetaInfo((m) => ({ ...m, subject: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.metaKeywords}</label>
                  <input
                    type="text"
                    value={metaInfo.keywords}
                    onChange={(e) => setMetaInfo((m) => ({ ...m, keywords: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || !primaryPdf}
                  onClick={async () => {
                    if (!primaryPdf) return;
                    setBusy(true);
                    try {
                      const blob = await updateOrStripPdfMetadata(primaryPdf.bytes, {}, true);
                      downloadPdfBlob(blob, `${stripPdfExtension(primaryPdf.name)}-clean-meta.pdf`);
                      setStatusMessage(t.pdfStudio.ui.metaStrippedStatus);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="w-full py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-950/60 rounded-lg transition-colors"
                >
                  {t.pdfStudio.ui.stripAllMeta}
                </button>
              </div>
            )}

            {/* PDF TO JPG / EXCEL / JPG TO PDF / SCAN TO PDF / HTML TO PDF OPTIONS */}
            {activeToolId === 'pdf-to-jpg' && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.imageFormatLabel}</label>
                  <select
                    value={imgOutFormat}
                    onChange={(e) => setImgOutFormat(e.target.value as typeof imgOutFormat)}
                    className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="jpg">JPG</option>
                    <option value="png">PNG</option>
                    <option value="webp">WEBP</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.dpiQuality}</label>
                  <select
                    value={imgRenderScale}
                    onChange={(e) => setImgRenderScale(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value={1.3}>{t.pdfStudio.ui.dpiStandard}</option>
                    <option value={1.8}>{t.pdfStudio.ui.dpiHigh}</option>
                    <option value={2.6}>{t.pdfStudio.ui.dpiUltra}</option>
                  </select>
                </div>
              </div>
            )}

            {activeToolId === 'pdf-to-excel' && (
              <div className="space-y-1.5 text-xs">
                <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.exportSpreadsheetFormat}</label>
                <select
                  value={excelOutFormat}
                  onChange={(e) => setExcelOutFormat(e.target.value as 'xlsx' | 'csv')}
                  className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  <option value="xlsx">Excel Workbook (.xlsx)</option>
                  <option value="csv">CSV (.csv)</option>
                </select>
              </div>
            )}

            {(activeToolId === 'jpg-to-pdf' || activeToolId === 'scan-to-pdf') && (
              <div className="space-y-3 text-xs">
                {activeToolId === 'scan-to-pdf' && (
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.scanEnhancement}</label>
                    <select
                      value={scanFilter}
                      onChange={(e) => setScanFilter(e.target.value as typeof scanFilter)}
                      className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    >
                      <option value="bw">{t.pdfStudio.ui.scanFilterBw}</option>
                      <option value="enhanced">{t.pdfStudio.ui.scanFilterEnhance}</option>
                      <option value="original">{t.pdfStudio.ui.scanFilterOriginal}</option>
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.pageSizeLabel}</label>
                    <select
                      value={jpgPageSize}
                      onChange={(e) => setJpgPageSize(e.target.value as typeof jpgPageSize)}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    >
                      <option value="a4">A4</option>
                      <option value="letter">{t.pdfStudio.ui.sizeUsLetter}</option>
                      <option value="fit">{t.pdfStudio.ui.sizeFitImage}</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.marginLabel}</label>
                    <input
                      type="number"
                      min={0}
                      max={72}
                      value={jpgMargin}
                      onChange={(e) => setJpgMargin(Number(e.target.value) || 0)}
                      className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.orientationLabel}</label>
                  <select
                    value={jpgOrientation}
                    onChange={(e) => setJpgOrientation(e.target.value as typeof jpgOrientation)}
                    className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="auto">{t.pdfStudio.ui.orientAuto}</option>
                    <option value="portrait">{t.pdfStudio.ui.orientPortrait}</option>
                    <option value="landscape">{t.pdfStudio.ui.orientLandscape}</option>
                  </select>
                </div>
              </div>
            )}

            {activeToolId === 'html-to-pdf' && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.pageSizeLabel}</label>
                  <select
                    value={htmlPageSize}
                    onChange={(e) => setHtmlPageSize(e.target.value as 'a4' | 'letter')}
                    className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="a4">A4</option>
                    <option value="letter">{t.pdfStudio.ui.sizeUsLetter}</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.orientationLabel}</label>
                  <select
                    value={htmlOrientation}
                    onChange={(e) => setHtmlOrientation(e.target.value as 'portrait' | 'landscape')}
                    className="w-full px-2 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="portrait">{t.pdfStudio.ui.orientPortrait}</option>
                    <option value="landscape">{t.pdfStudio.ui.orientLandscape}</option>
                  </select>
                </div>
              </div>
            )}

            {/* OCR / AI SUMMARIZER / TRANSLATE OPTIONS */}
            {activeToolId === 'ocr-pdf' && (
              <div className="space-y-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={effectiveOnline ? ocrUseAi : false}
                    disabled={!effectiveOnline}
                    onChange={(e) => setOcrUseAi(e.target.checked)}
                  />
                  <span className={!effectiveOnline ? 'opacity-60' : ''}>
                    {t.pdfStudio.ui.ocrUseAiVision}
                  </span>
                </label>
                {!effectiveOnline && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    {t.pdfStudio.common.onlineRequiredLabel}
                  </p>
                )}
              </div>
            )}

            {activeToolId === 'ai-summarizer' && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.aiSummarizeLength}</label>
                  <select
                    value={summaryStyle}
                    onChange={(e) => setSummaryStyle(e.target.value as typeof summaryStyle)}
                    className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="concise">{t.pdfStudio.ui.aiLengthBrief}</option>
                    <option value="detailed">{t.pdfStudio.ui.aiLengthDetailed}</option>
                    <option value="bullets">{t.pdfStudio.ui.aiLengthBullets}</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.aiTargetLang}</label>
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="English">English</option>
                    <option value="French">Français</option>
                    <option value="Spanish">Español</option>
                    <option value="Arabic">العربية</option>
                  </select>
                </div>
              </div>
            )}

            {activeToolId === 'translate-pdf' && (
              <div className="space-y-1.5 text-xs">
                <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.aiTargetLang}</label>
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  <option value="Arabic">العربية (Arabic)</option>
                  <option value="English">English</option>
                  <option value="French">Français (French)</option>
                  <option value="Spanish">Español (Spanish)</option>
                  <option value="German">Deutsch (German)</option>
                  <option value="Italian">Italiano (Italian)</option>
                </select>
              </div>
            )}

            {/* WORKFLOW PIPELINE PARAMETERS */}
            {activeToolId === 'workflow-builder' && (
              <div className="space-y-2.5 text-xs">
                {workflowSteps.includes('watermark') && (
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.watermarkText}</label>
                    <input
                      type="text"
                      value={wfWatermarkText}
                      onChange={(e) => setWfWatermarkText(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                )}
                {workflowSteps.includes('header-footer') && (
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.headerText}</label>
                    <input
                      type="text"
                      value={wfHeaderText}
                      onChange={(e) => setWfHeaderText(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                )}
                {workflowSteps.includes('protect') && (
                  <div>
                    <label className="text-slate-500 dark:text-slate-400">{t.pdfStudio.ui.protectPassword}</label>
                    <input
                      type="password"
                      value={wfPassword}
                      onChange={(e) => setWfPassword(e.target.value)}
                      placeholder={t.pdfStudio.ui.defaultPasswordHint}
                      className="w-full px-2.5 py-1.5 text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                )}
              </div>
            )}

            {/* LIVE PROGRESS BAR */}
            {busy && progressInfo && progressInfo.total > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>
                    {t.pdfStudio.common.processingPageOf
                      .replace('{current}', String(progressInfo.current))
                      .replace('{total}', String(progressInfo.total))}
                  </span>
                  <span>{Math.min(100, Math.round((progressInfo.current / progressInfo.total) * 100))}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.round((progressInfo.current / progressInfo.total) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* PRIMARY ACTION BUTTON */}
            {activeToolId !== 'compare-pdf' && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy || (activeToolId === 'translate-pdf' && !effectiveOnline)}
                  onClick={() => void handleRunToolAction()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-55 rounded-xl transition-colors"
                >
                  {activeToolId === 'workflow-builder' ? (
                    <Play className="w-4 h-4" />
                  ) : isIntelligenceOrDeferredExport ? (
                    <Wand2 className="w-4 h-4" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    {busy
                      ? t.pdfStudio.common.processing
                      : activeToolId === 'workflow-builder'
                        ? t.pdfStudio.ui.workflowRunBtn
                        : isIntelligenceOrDeferredExport
                          ? t.pdfStudio.ui.aiRunBtn
                          : t.pdfStudio.common.processDownload}
                  </span>
                </button>
                {activeToolId === 'translate-pdf' && !effectiveOnline && (
                  <p className="text-[11px] text-center text-amber-600 dark:text-amber-400">
                    {t.pdfStudio.common.errTranslateOnline}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
