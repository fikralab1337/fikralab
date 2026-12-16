import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  AppWindow,
  AtSign,
  Bitcoin,
  BookmarkCheck,
  Calendar,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileAudio,
  FileText,
  Film,
  FolderOpen,
  Globe,
  Grid,
  HardDrive,
  Image as ImageIcon,
  Images,
  LayoutTemplate,
  Link2,
  MapPin,
  MessageSquare,
  MessageSquareHeart,
  Minus,
  Paintbrush,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Type,
  Upload,
  UserSquare2,
  Wifi,
  X,
} from 'lucide-react';
import {
  QR_LOGO_PRESETS,
  QR_TEMPLATES,
  buildDynamicQrUrl,
  buildQrMatrixPayload,
  buildQrPayload,
  createDefaultQrConfig,
  createDefaultQrFields,
  createQrId,
  exportQrEps,
  exportQrPng,
  exportQrPdf,
  exportQrSvg,
  getDynamicQrBaseUrl,
  normalizeQrType,
  presetToDataUrl,
} from '../core/qrEngine';
import {
  compressQrLogoToDataUrl,
  deleteQrCodeFromLibrary,
  loadSavedQrCodes,
  normalizeLoadedQrConfig,
  saveQrCodeToLibrary,
} from '../core/qrStorage';
import {
  MORE_QR_TYPES,
  PRIMARY_QR_TYPES,
  type QrBodyShape,
  type QrColorConfig,
  type QrContentFields,
  type QrContentType,
  type QrDesignConfig,
  type QrErrorCorrection,
  type QrEyeBallShape,
  type QrEyeFrameShape,
  type QrStudioConfig,
  type QrTemplatePreset,
} from '../core/qrTypes';
import type { UserProfile } from '../core/types';
import { useI18n } from '../i18n';
import {
  deleteDynamicQr,
  fetchUserDynamicQrs,
  saveDynamicQr,
} from '../services/firebase/dataService';
import { LocationMapPicker } from '../components/LocationMapPicker';
import { QrPreviewSvg } from '../components/QrPreviewSvg';

interface QrStudioScreenProps {
  user: UserProfile;
  initialDynamicQrId?: string | null;
  onClearInitialDynamicQr?: () => void;
  onOpenPublicQrPreview?: (qrId: string) => void;
}

type AccordionSectionId = 'content' | 'colors' | 'logo' | 'design';
type SavedLibraryTab = 'dynamic' | 'local';

const TYPE_ICONS: Record<QrContentType, React.ReactNode> = {
  url: <Globe className="w-4 h-4 shrink-0" />,
  text: <Type className="w-4 h-4 shrink-0" />,
  email: <AtSign className="w-4 h-4 shrink-0" />,
  phone: <Phone className="w-4 h-4 shrink-0" />,
  sms: <MessageSquare className="w-4 h-4 shrink-0" />,
  vcard: <UserSquare2 className="w-4 h-4 shrink-0" />,
  mecard: <UserSquare2 className="w-4 h-4 shrink-0" />,
  location: <MapPin className="w-4 h-4 shrink-0" />,
  facebook: <Share2 className="w-4 h-4 shrink-0" />,
  twitter: <Share2 className="w-4 h-4 shrink-0" />,
  youtube: <Film className="w-4 h-4 shrink-0" />,
  wifi: <Wifi className="w-4 h-4 shrink-0" />,
  event: <Calendar className="w-4 h-4 shrink-0" />,
  bitcoin: <Bitcoin className="w-4 h-4 shrink-0" />,
  mp3: <FileAudio className="w-4 h-4 shrink-0" />,
  video: <Film className="w-4 h-4 shrink-0" />,
  pdf: <FileText className="w-4 h-4 shrink-0" />,
  social: <Share2 className="w-4 h-4 shrink-0" />,
  appstore: <AppWindow className="w-4 h-4 shrink-0" />,
  gallery: <Images className="w-4 h-4 shrink-0" />,
  rating: <Star className="w-4 h-4 shrink-0" />,
  feedback: <MessageSquareHeart className="w-4 h-4 shrink-0" />,
};

const QUICK_COLOR_SWATCHES = [
  '#0F172A',
  '#1E293B',
  '#2563EB',
  '#1D4ED8',
  '#D97706',
  '#059669',
  '#DC2626',
  '#7C3AED',
];

type BodyShapeLabels = {
  square: string;
  dots: string;
  rounded: string;
  extraRounded: string;
  classy: string;
  classyRounded: string;
  diamond: string;
};

const BODY_SHAPES: { id: QrBodyShape; labelKey: keyof BodyShapeLabels }[] = [
  { id: 'square', labelKey: 'square' },
  { id: 'dots', labelKey: 'dots' },
  { id: 'rounded', labelKey: 'rounded' },
  { id: 'extra-rounded', labelKey: 'extraRounded' },
  { id: 'classy', labelKey: 'classy' },
  { id: 'classy-rounded', labelKey: 'classyRounded' },
  { id: 'diamond', labelKey: 'diamond' },
];

type EyeFrameLabels = {
  square: string;
  rounded: string;
  circle: string;
  extraRounded: string;
  leaf: string;
};

const EYE_FRAME_SHAPES: { id: QrEyeFrameShape; labelKey: keyof EyeFrameLabels }[] = [
  { id: 'square', labelKey: 'square' },
  { id: 'rounded', labelKey: 'rounded' },
  { id: 'circle', labelKey: 'circle' },
  { id: 'extra-rounded', labelKey: 'extraRounded' },
  { id: 'leaf', labelKey: 'leaf' },
];

type EyeBallLabels = {
  square: string;
  rounded: string;
  circle: string;
  diamond: string;
};

const EYE_BALL_SHAPES: { id: QrEyeBallShape; labelKey: keyof EyeBallLabels }[] = [
  { id: 'square', labelKey: 'square' },
  { id: 'rounded', labelKey: 'rounded' },
  { id: 'circle', labelKey: 'circle' },
  { id: 'diamond', labelKey: 'diamond' },
];

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return 0;
  const rgb = [(num >> 16) & 255, (num >> 8) & 255, num & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

export function QrStudioScreen({
  user,
  initialDynamicQrId,
  onClearInitialDynamicQr,
  onOpenPublicQrPreview,
}: QrStudioScreenProps) {
  const { t } = useI18n();

  const [config, setConfig] = useState<QrStudioConfig>(() => createDefaultQrConfig());
  const [savedQrs, setSavedQrs] = useState<QrStudioConfig[]>(() => loadSavedQrCodes(user.uid));
  const [dynamicQrs, setDynamicQrs] = useState<QrStudioConfig[]>([]);
  const [editingDynamicId, setEditingDynamicId] = useState<string | null>(null);
  const [savingDynamic, setSavingDynamic] = useState(false);

  const [openSection, setOpenSection] = useState<AccordionSectionId | null>('content');
  const [editHighlight, setEditHighlight] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [savedTab, setSavedTab] = useState<SavedLibraryTab>('dynamic');
  const [savedSearch, setSavedSearch] = useState('');

  const [exportingFormat, setExportingFormat] = useState<'png' | 'svg' | 'pdf' | 'eps' | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [createPulse, setCreatePulse] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const moreRef = useRef<HTMLDivElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);
  const contentSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSavedQrs(loadSavedQrCodes(user.uid));
    let active = true;
    fetchUserDynamicQrs(user.uid)
      .then((list) => {
        if (!active) return;
        setDynamicQrs(list);
      })
      .catch(() => {
        // Non-blocking fallback when offline
      });
    return () => {
      active = false;
    };
  }, [user.uid]);

  useEffect(() => {
    if (!initialDynamicQrId || dynamicQrs.length === 0) return;
    const match = dynamicQrs.find((item) => item.id === initialDynamicQrId);
    if (match) {
      const normalized = normalizeLoadedQrConfig(match);
      setConfig({
        ...normalized,
        isDynamic: true,
      });
      setEditingDynamicId(normalized.id);
      setSavedModalOpen(false);
      setOpenSection('content');
      setEditHighlight(true);
      window.setTimeout(() => setEditHighlight(false), 2200);
      onClearInitialDynamicQr?.();
    }
  }, [initialDynamicQrId, dynamicQrs, onClearInitialDynamicQr]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [moreMenuOpen]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  const activeType = normalizeQrType(config.type);

  const rawContentPayload = useMemo(
    () => buildQrPayload(activeType, config.fields, config.editableTracking),
    [activeType, config.fields, config.editableTracking]
  );

  const encodedPayload = useMemo(() => buildQrMatrixPayload(config), [config]);

  const permanentDynamicUrl = useMemo(
    () => buildDynamicQrUrl(config.id, config.dynamicBaseUrl),
    [config.id, config.dynamicBaseUrl]
  );

  const lowContrastWarning = useMemo(() => {
    if (config.colors.transparentBg) return false;
    return contrastRatio(config.colors.foregroundColor, config.colors.backgroundColor) < 3.0;
  }, [config.colors.foregroundColor, config.colors.backgroundColor, config.colors.transparentBg]);

  const isMoreTypeActive = MORE_QR_TYPES.includes(activeType);
  const totalSavedCount = dynamicQrs.length + savedQrs.length;

  const updateFields = <K extends keyof QrContentFields>(key: K, value: QrContentFields[K]) => {
    setConfig((prev) => ({
      ...prev,
      fields: {
        ...prev.fields,
        [key]: value,
      },
    }));
  };

  const addCustomSocialLink = () => {
    setConfig((prev) => {
      const current = Array.isArray(prev.fields.socialCustomLinks)
        ? prev.fields.socialCustomLinks
        : [];
      if (current.length >= 15) return prev;
      const newEntry = {
        id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        label: '',
        url: '',
      };
      return {
        ...prev,
        fields: {
          ...prev.fields,
          socialCustomLinks: [...current, newEntry],
        },
      };
    });
  };

  const updateCustomSocialLink = (id: string, patch: { label?: string; url?: string }) => {
    setConfig((prev) => {
      const current = Array.isArray(prev.fields.socialCustomLinks)
        ? prev.fields.socialCustomLinks
        : [];
      return {
        ...prev,
        fields: {
          ...prev.fields,
          socialCustomLinks: current.map((item) =>
            item.id === id ? { ...item, ...patch } : item
          ),
        },
      };
    });
  };

  const removeCustomSocialLink = (id: string) => {
    setConfig((prev) => {
      const current = Array.isArray(prev.fields.socialCustomLinks)
        ? prev.fields.socialCustomLinks
        : [];
      return {
        ...prev,
        fields: {
          ...prev.fields,
          socialCustomLinks: current.filter((item) => item.id !== id),
        },
      };
    });
  };

  const updateColors = <K extends keyof QrColorConfig>(key: K, value: QrColorConfig[K]) => {
    setConfig((prev) => ({
      ...prev,
      colors: {
        ...prev.colors,
        [key]: value,
      },
    }));
  };

  const updateDesign = <K extends keyof QrDesignConfig>(key: K, value: QrDesignConfig[K]) => {
    setConfig((prev) => ({
      ...prev,
      design: {
        ...prev.design,
        [key]: value,
      },
    }));
  };

  const handleSelectType = (nextType: QrContentType) => {
    setConfig((prev) => ({
      ...prev,
      type: normalizeQrType(nextType),
    }));
    setMoreMenuOpen(false);
    setOpenSection('content');
  };

  const handleLogoUpload = async (file: File) => {
    try {
      const dataUrl = await compressQrLogoToDataUrl(file);
      setConfig((prev) => ({
        ...prev,
        logo: {
          ...prev.logo,
          src: dataUrl,
          presetId: null,
        },
        design: {
          ...prev.design,
          errorCorrection: 'H',
        },
      }));
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      showNotice(
        'error',
        code === 'LOGO_TOO_LARGE' ? t.qrStudio.logoTooLarge : t.qrStudio.logoInvalidType
      );
    }
  };

  const handleSelectPresetLogo = (presetId: string) => {
    const preset = QR_LOGO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setConfig((prev) => ({
      ...prev,
      logo: {
        ...prev.logo,
        src: presetToDataUrl(preset),
        presetId: preset.id,
      },
      design: {
        ...prev.design,
        errorCorrection: 'H',
      },
    }));
  };

  const handleRemoveLogo = () => {
    setConfig((prev) => ({
      ...prev,
      logo: {
        ...prev.logo,
        src: '',
        presetId: null,
      },
    }));
  };

  const getLocalizedTemplateText = (tpl: QrTemplatePreset) => {
    const key = tpl.id as keyof typeof t.qrStudio.templateNames;
    return t.qrStudio.templateNames[key] ?? { name: tpl.name, description: tpl.description };
  };

  const getLocalizedPresetLabel = (presetId: string, fallback: string) => {
    const key = presetId as keyof typeof t.qrStudio.presetLabels;
    return t.qrStudio.presetLabels[key] ?? fallback;
  };

  const handleApplyTemplate = (tpl: QrTemplatePreset) => {
    const presetLogo = tpl.logoPresetId
      ? QR_LOGO_PRESETS.find((p) => p.id === tpl.logoPresetId)
      : null;

    setConfig((prev) => ({
      ...prev,
      type: tpl.recommendedType ?? prev.type,
      colors: { ...tpl.colors },
      design: { ...tpl.design },
      logo: presetLogo
        ? {
            ...prev.logo,
            src: presetToDataUrl(presetLogo),
            presetId: presetLogo.id,
          }
        : {
            ...prev.logo,
            src: '',
            presetId: null,
          },
    }));
    setTemplatesModalOpen(false);
    const localized = getLocalizedTemplateText(tpl);
    showNotice('success', `${t.qrStudio.templateApplied}: ${localized.name}`);
  };

  const handleCreateOrUpdateQr = async () => {
    const fallbackName = `${t.qrStudio.types[activeType]} · ${rawContentPayload.slice(0, 28)}`;
    const resolvedName = config.name.trim() || fallbackName;
    const toSave: QrStudioConfig = {
      ...config,
      type: activeType,
      name: resolvedName,
      dynamicBaseUrl: config.dynamicBaseUrl || getDynamicQrBaseUrl(),
      updatedAt: new Date().toISOString(),
    };

    if (config.isDynamic) {
      setSavingDynamic(true);
      try {
        const existsInCloud =
          editingDynamicId === toSave.id || dynamicQrs.some((item) => item.id === toSave.id);
        const saved = await saveDynamicQr(user.uid, toSave, !existsInCloud);
        setConfig(saved);
        setEditingDynamicId(saved.id);
        setDynamicQrs((prev) => {
          const rest = prev.filter((item) => item.id !== saved.id);
          return [saved, ...rest];
        });
        setCreatePulse(true);
        window.setTimeout(() => setCreatePulse(false), 550);
        showNotice(
          'success',
          existsInCloud ? t.qrStudio.dynamic.updatedSuccess : t.qrStudio.createdAndSaved
        );
      } catch {
        showNotice('error', t.qrStudio.dynamic.syncError);
      } finally {
        setSavingDynamic(false);
      }
      return;
    }

    setConfig(toSave);
    const updatedList = saveQrCodeToLibrary(user.uid, toSave);
    setSavedQrs(updatedList);
    setCreatePulse(true);
    window.setTimeout(() => setCreatePulse(false), 550);
    showNotice('success', t.qrStudio.createdAndSaved);
  };

  const handleLoadDynamicQr = (item: QrStudioConfig) => {
    const normalized = normalizeLoadedQrConfig(item);
    setConfig({
      ...normalized,
      isDynamic: true,
    });
    setEditingDynamicId(normalized.id);
    setSavedModalOpen(false);
    setOpenSection('content');
    setEditHighlight(true);
    showNotice('success', `${t.qrStudio.dynamic.editingBannerTitle}: ${normalized.name}`);
    window.setTimeout(() => {
      setEditHighlight(false);
    }, 2200);
    window.setTimeout(() => {
      contentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      const firstInput = contentSectionRef.current?.querySelector<
        HTMLInputElement | HTMLTextAreaElement
      >(
        '[data-qr-content-fields] input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), [data-qr-content-fields] textarea'
      );
      firstInput?.focus();
    }, 120);
  };

  const handleToggleDynamicActive = async (item: QrStudioConfig) => {
    const nextItem: QrStudioConfig = {
      ...item,
      active: !item.active,
      updatedAt: new Date().toISOString(),
    };
    try {
      const saved = await saveDynamicQr(user.uid, nextItem, false);
      setDynamicQrs((prev) => prev.map((q) => (q.id === saved.id ? saved : q)));
      if (config.id === saved.id) {
        setConfig(saved);
      }
    } catch {
      showNotice('error', t.qrStudio.dynamic.syncError);
    }
  };

  const handleDeleteDynamicQr = async (qrId: string) => {
    try {
      await deleteDynamicQr(qrId, user.uid);
      setDynamicQrs((prev) => prev.filter((q) => q.id !== qrId));
      if (editingDynamicId === qrId) {
        setEditingDynamicId(null);
      }
    } catch {
      showNotice('error', t.qrStudio.dynamic.syncError);
    }
  };

  const handleExport = async (format: 'png' | 'svg' | 'pdf' | 'eps') => {
    setExportingFormat(format);
    try {
      if (format === 'png') {
        await exportQrPng(config);
      } else if (format === 'svg') {
        exportQrSvg(config);
      } else if (format === 'pdf') {
        await exportQrPdf(config);
      } else {
        exportQrEps(config);
      }
      showNotice('success', t.qrStudio.exportSuccess);
    } catch {
      showNotice('error', t.qrStudio.exportError);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleQuickFilePicked = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    let targetType: QrContentType = activeType;
    if (ext === 'mp3' || ext === 'wav' || ext === 'm4a' || file.type.startsWith('audio/')) {
      targetType = 'mp3';
    } else if (ext === 'pdf' || file.type === 'application/pdf') {
      targetType = 'pdf';
    } else if (ext === 'mp4' || ext === 'mov' || ext === 'webm' || file.type.startsWith('video/')) {
      targetType = 'video';
    } else if (file.type.startsWith('image/')) {
      targetType = 'gallery';
    }
    setConfig((prev) => ({
      ...prev,
      type: targetType,
      fields: {
        ...prev.fields,
        mediaFileName: file.name,
        mediaTitle: prev.fields.mediaTitle || file.name.replace(/\.[^.]+$/, ''),
      },
    }));
    setOpenSection('content');
    showNotice('success', t.qrStudio.fileAttachedHint);
  };

  const handleResetStudio = () => {
    setEditingDynamicId(null);
    setConfig({
      ...createDefaultQrConfig(),
      id: createQrId(),
      fields: createDefaultQrFields(),
    });
    setOpenSection('content');
  };

  const filteredDynamicQrs = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    if (!q) return dynamicQrs;
    return dynamicQrs.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        t.qrStudio.types[normalizeQrType(item.type)].toLowerCase().includes(q) ||
        item.fields.wifiSsid.toLowerCase().includes(q) ||
        item.fields.url.toLowerCase().includes(q)
    );
  }, [dynamicQrs, savedSearch, t.qrStudio.types]);

  const filteredLocalQrs = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    if (!q) return savedQrs;
    return savedQrs.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        t.qrStudio.types[normalizeQrType(item.type)].toLowerCase().includes(q)
    );
  }, [savedQrs, savedSearch, t.qrStudio.types]);

  const inputCls =
    'w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-colors';

  const labelCls = 'block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1';

  const renderContentForm = () => {
    const f = config.fields;

    switch (activeType) {
      case 'url':
        return (
          <div className="space-y-3">
            <div>
              <label className={labelCls} htmlFor="qr-url-input">
                {t.qrStudio.fields.yourUrl}
              </label>
              <input
                id="qr-url-input"
                type="url"
                value={f.url}
                onChange={(e) => updateFields('url', e.target.value)}
                placeholder="https://www.example.com"
                className={inputCls}
              />
            </div>
          </div>
        );

      case 'text':
        return (
          <div>
            <label className={labelCls} htmlFor="qr-text-input">
              {t.qrStudio.fields.textContent}
            </label>
            <textarea
              id="qr-text-input"
              rows={4}
              value={f.text}
              onChange={(e) => updateFields('text', e.target.value)}
              placeholder={t.qrStudio.fields.textPlaceholder}
              className={inputCls}
            />
          </div>
        );

      case 'email':
        return (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>{t.qrStudio.fields.emailAddress}</label>
              <input
                type="email"
                value={f.emailTo}
                onChange={(e) => updateFields('emailTo', e.target.value)}
                placeholder="name@company.com"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.subject}</label>
              <input
                type="text"
                value={f.emailSubject}
                onChange={(e) => updateFields('emailSubject', e.target.value)}
                placeholder={t.qrStudio.fields.subjectPlaceholder}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.message}</label>
              <textarea
                rows={3}
                value={f.emailBody}
                onChange={(e) => updateFields('emailBody', e.target.value)}
                placeholder={t.qrStudio.fields.messagePlaceholder}
                className={inputCls}
              />
            </div>
          </div>
        );

      case 'phone':
        return (
          <div>
            <label className={labelCls}>{t.qrStudio.fields.phoneNumber}</label>
            <input
              type="tel"
              value={f.phone}
              onChange={(e) => updateFields('phone', e.target.value)}
              placeholder="+212 600 000 000"
              className={inputCls}
            />
          </div>
        );

      case 'sms':
        return (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>{t.qrStudio.fields.phoneNumber}</label>
              <input
                type="tel"
                value={f.smsPhone}
                onChange={(e) => updateFields('smsPhone', e.target.value)}
                placeholder="+212 600 000 000"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.message}</label>
              <textarea
                rows={3}
                value={f.smsMessage}
                onChange={(e) => updateFields('smsMessage', e.target.value)}
                placeholder={t.qrStudio.fields.messagePlaceholder}
                className={inputCls}
              />
            </div>
          </div>
        );

      case 'vcard':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{t.qrStudio.fields.firstName}</label>
              <input
                type="text"
                value={f.vcFirstName}
                onChange={(e) => updateFields('vcFirstName', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.lastName}</label>
              <input
                type="text"
                value={f.vcLastName}
                onChange={(e) => updateFields('vcLastName', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.mobile}</label>
              <input
                type="tel"
                value={f.vcMobile}
                onChange={(e) => updateFields('vcMobile', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.phoneNumber}</label>
              <input
                type="tel"
                value={f.vcPhone}
                onChange={(e) => updateFields('vcPhone', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.emailAddress}</label>
              <input
                type="email"
                value={f.vcEmail}
                onChange={(e) => updateFields('vcEmail', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.company}</label>
              <input
                type="text"
                value={f.vcCompany}
                onChange={(e) => updateFields('vcCompany', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.jobTitle}</label>
              <input
                type="text"
                value={f.vcJobTitle}
                onChange={(e) => updateFields('vcJobTitle', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.website}</label>
              <input
                type="url"
                value={f.vcWebsite}
                onChange={(e) => updateFields('vcWebsite', e.target.value)}
                placeholder="https://"
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>{t.qrStudio.fields.street}</label>
              <input
                type="text"
                value={f.vcStreet}
                onChange={(e) => updateFields('vcStreet', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.city}</label>
              <input
                type="text"
                value={f.vcCity}
                onChange={(e) => updateFields('vcCity', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.zip}</label>
              <input
                type="text"
                value={f.vcZip}
                onChange={(e) => updateFields('vcZip', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.state}</label>
              <input
                type="text"
                value={f.vcState}
                onChange={(e) => updateFields('vcState', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.country}</label>
              <input
                type="text"
                value={f.vcCountry}
                onChange={(e) => updateFields('vcCountry', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        );

      case 'mecard':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{t.qrStudio.fields.firstName}</label>
              <input
                type="text"
                value={f.mcFirstName}
                onChange={(e) => updateFields('mcFirstName', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.lastName}</label>
              <input
                type="text"
                value={f.mcLastName}
                onChange={(e) => updateFields('mcLastName', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.phoneNumber}</label>
              <input
                type="tel"
                value={f.mcPhone}
                onChange={(e) => updateFields('mcPhone', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.emailAddress}</label>
              <input
                type="email"
                value={f.mcEmail}
                onChange={(e) => updateFields('mcEmail', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.website}</label>
              <input
                type="url"
                value={f.mcUrl}
                onChange={(e) => updateFields('mcUrl', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.address}</label>
              <input
                type="text"
                value={f.mcAddress}
                onChange={(e) => updateFields('mcAddress', e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>{t.qrStudio.fields.note}</label>
              <input
                type="text"
                value={f.mcNote}
                onChange={(e) => updateFields('mcNote', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        );

      case 'location':
        return (
          <div className="space-y-4">
            <LocationMapPicker
              latitude={f.locLat}
              longitude={f.locLng}
              onSelectLocation={(lat, lng, label) => {
                setConfig((prev) => ({
                  ...prev,
                  fields: {
                    ...prev.fields,
                    locLat: lat,
                    locLng: lng,
                    locLabel: label !== undefined ? label : prev.fields.locLabel,
                  },
                }));
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{t.qrStudio.fields.latitude}</label>
                <input
                  type="text"
                  value={f.locLat}
                  onChange={(e) => updateFields('locLat', e.target.value)}
                  placeholder="33.5731"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.longitude}</label>
                <input
                  type="text"
                  value={f.locLng}
                  onChange={(e) => updateFields('locLng', e.target.value)}
                  placeholder="-7.5898"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>{t.qrStudio.fields.locationLabel}</label>
                <input
                  type="text"
                  value={f.locLabel}
                  onChange={(e) => updateFields('locLabel', e.target.value)}
                  placeholder="Casablanca Studio"
                  className={inputCls}
                />
              </div>
            </div>

            {!config.isDynamic && (
              <div className="space-y-1.5">
                <span className={labelCls}>{t.qrStudio.fields.locOutputMode}</span>
                <div className="inline-flex flex-wrap rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => updateFields('locOutputMode', 'maps')}
                    className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                      f.locOutputMode === 'maps'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.qrStudio.fields.locOutputMaps}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateFields('locOutputMode', 'geo')}
                    className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                      f.locOutputMode === 'geo'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.qrStudio.fields.locOutputGeo}
                  </button>
                </div>
              </div>
            )}
          </div>
        );

      case 'social': {
        const customLinks = Array.isArray(f.socialCustomLinks) ? f.socialCustomLinks : [];
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialFacebook}</label>
                <input
                  type="url"
                  value={f.facebookUrl}
                  onChange={(e) => updateFields('facebookUrl', e.target.value)}
                  placeholder="https://facebook.com/yourpage"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialYoutube}</label>
                <input
                  type="url"
                  value={f.youtubeUrl}
                  onChange={(e) => updateFields('youtubeUrl', e.target.value)}
                  placeholder="https://youtube.com/@channel"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialInstagram}</label>
                <input
                  type="text"
                  value={f.socialInstagram}
                  onChange={(e) => updateFields('socialInstagram', e.target.value)}
                  placeholder="@username"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialTiktok}</label>
                <input
                  type="text"
                  value={f.socialTiktok}
                  onChange={(e) => updateFields('socialTiktok', e.target.value)}
                  placeholder="@username"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialLinkedin}</label>
                <input
                  type="url"
                  value={f.socialLinkedin}
                  onChange={(e) => updateFields('socialLinkedin', e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialWhatsapp}</label>
                <input
                  type="tel"
                  value={f.socialWhatsapp}
                  onChange={(e) => updateFields('socialWhatsapp', e.target.value)}
                  placeholder="+212600000000"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialTelegram}</label>
                <input
                  type="text"
                  value={f.socialTelegram}
                  onChange={(e) => updateFields('socialTelegram', e.target.value)}
                  placeholder="@username or t.me/..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialDiscord}</label>
                <input
                  type="text"
                  value={f.socialDiscord}
                  onChange={(e) => updateFields('socialDiscord', e.target.value)}
                  placeholder="https://discord.gg/..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialKick}</label>
                <input
                  type="text"
                  value={f.socialKick}
                  onChange={(e) => updateFields('socialKick', e.target.value)}
                  placeholder="@username or kick.com/..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialTwitch}</label>
                <input
                  type="text"
                  value={f.socialTwitch}
                  onChange={(e) => updateFields('socialTwitch', e.target.value)}
                  placeholder="@username or twitch.tv/..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialGithub}</label>
                <input
                  type="text"
                  value={f.socialGithub}
                  onChange={(e) => updateFields('socialGithub', e.target.value)}
                  placeholder="@username or github.com/..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialLinktree}</label>
                <input
                  type="text"
                  value={f.socialLinktree}
                  onChange={(e) => updateFields('socialLinktree', e.target.value)}
                  placeholder="@username or linktr.ee/..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialBehance}</label>
                <input
                  type="text"
                  value={f.socialBehance}
                  onChange={(e) => updateFields('socialBehance', e.target.value)}
                  placeholder="@username or behance.net/..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.socialReddit}</label>
                <input
                  type="text"
                  value={f.socialReddit}
                  onChange={(e) => updateFields('socialReddit', e.target.value)}
                  placeholder="u/username or r/community"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>{t.qrStudio.fields.socialWebsite}</label>
                <input
                  type="url"
                  value={f.socialWebsite}
                  onChange={(e) => updateFields('socialWebsite', e.target.value)}
                  placeholder="https://..."
                  className={inputCls}
                />
              </div>
            </div>

            {/* X / Twitter Profile or Tweet */}
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t.qrStudio.fields.socialTwitter}
                </span>
                <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => updateFields('twitterMode', 'profile')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                      f.twitterMode === 'profile'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.qrStudio.fields.twitterProfile}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateFields('twitterMode', 'tweet')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                      f.twitterMode === 'tweet'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.qrStudio.fields.twitterPost}
                  </button>
                </div>
              </div>

              {f.twitterMode === 'profile' ? (
                <input
                  type="text"
                  value={f.twitterUsername}
                  onChange={(e) => updateFields('twitterUsername', e.target.value)}
                  placeholder="@username"
                  className={inputCls}
                />
              ) : (
                <textarea
                  rows={2}
                  value={f.twitterTweet}
                  onChange={(e) => updateFields('twitterTweet', e.target.value)}
                  placeholder={t.qrStudio.fields.tweetText}
                  className={inputCls}
                />
              )}
            </div>

            {/* Custom Social Media & Links Repeater */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {t.qrStudio.fields.customLinksTitle}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {customLinks.length}/15
                  </span>
                </div>
                <button
                  type="button"
                  onClick={addCustomSocialLink}
                  disabled={customLinks.length >= 15}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed text-white transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.qrStudio.fields.addCustomLink}</span>
                </button>
              </div>

              {customLinks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t.qrStudio.fields.noCustomLinksHint}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {customLinks.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2 items-end"
                    >
                      <div>
                        <label className={labelCls}>{t.qrStudio.fields.customLinkName}</label>
                        <input
                          type="text"
                          value={item.label}
                          maxLength={60}
                          onChange={(e) =>
                            updateCustomSocialLink(item.id, { label: e.target.value })
                          }
                          placeholder={t.qrStudio.fields.customLinkNamePlaceholder}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>{t.qrStudio.fields.customLinkUrl}</label>
                        <input
                          type="url"
                          value={item.url}
                          maxLength={500}
                          onChange={(e) =>
                            updateCustomSocialLink(item.id, { url: e.target.value })
                          }
                          placeholder="https://..."
                          className={inputCls}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCustomSocialLink(item.id)}
                        aria-label={t.qrStudio.fields.removeCustomLink}
                        title={t.qrStudio.fields.removeCustomLink}
                        className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      }

      case 'wifi':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{t.qrStudio.fields.wifiSsid}</label>
                <input
                  type="text"
                  value={f.wifiSsid}
                  onChange={(e) => updateFields('wifiSsid', e.target.value)}
                  placeholder="Cafe-Guest-WiFi"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.wifiEncryption}</label>
                <select
                  value={f.wifiEncryption}
                  onChange={(e) =>
                    updateFields('wifiEncryption', e.target.value as QrContentFields['wifiEncryption'])
                  }
                  className={inputCls}
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">{t.qrStudio.fields.wifiNoPassword}</option>
                </select>
              </div>
            </div>
            {f.wifiEncryption !== 'nopass' && (
              <div>
                <label className={labelCls}>{t.qrStudio.fields.wifiPassword}</label>
                <input
                  type="text"
                  value={f.wifiPassword}
                  onChange={(e) => updateFields('wifiPassword', e.target.value)}
                  className={inputCls}
                />
              </div>
            )}
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={f.wifiHidden}
                onChange={(e) => updateFields('wifiHidden', e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>{t.qrStudio.fields.wifiHidden}</span>
            </label>
          </div>
        );

      case 'event':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{t.qrStudio.fields.eventTitle}</label>
                <input
                  type="text"
                  value={f.eventTitle}
                  onChange={(e) => updateFields('eventTitle', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.eventLocation}</label>
                <input
                  type="text"
                  value={f.eventLocation}
                  onChange={(e) => updateFields('eventLocation', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.eventStart}</label>
                <input
                  type="datetime-local"
                  value={f.eventStart}
                  onChange={(e) => updateFields('eventStart', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.eventEnd}</label>
                <input
                  type="datetime-local"
                  value={f.eventEnd}
                  onChange={(e) => updateFields('eventEnd', e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.description}</label>
              <textarea
                rows={2}
                value={f.eventDescription}
                onChange={(e) => updateFields('eventDescription', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        );

      case 'bitcoin':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{t.qrStudio.fields.cryptoCoin}</label>
                <select
                  value={f.cryptoCoin}
                  onChange={(e) =>
                    updateFields('cryptoCoin', e.target.value as QrContentFields['cryptoCoin'])
                  }
                  className={inputCls}
                >
                  <option value="bitcoin">Bitcoin (BTC)</option>
                  <option value="bitcoincash">Bitcoin Cash (BCH)</option>
                  <option value="ethereum">Ethereum (ETH)</option>
                  <option value="litecoin">Litecoin (LTC)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.cryptoAmount}</label>
                <input
                  type="text"
                  value={f.cryptoAmount}
                  onChange={(e) => updateFields('cryptoAmount', e.target.value)}
                  placeholder="0.005"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.cryptoAddress}</label>
              <input
                type="text"
                value={f.cryptoAddress}
                onChange={(e) => updateFields('cryptoAddress', e.target.value)}
                placeholder="1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa"
                className={`${inputCls} font-mono text-xs`}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{t.qrStudio.fields.label}</label>
                <input
                  type="text"
                  value={f.cryptoLabel}
                  onChange={(e) => updateFields('cryptoLabel', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t.qrStudio.fields.message}</label>
                <input
                  type="text"
                  value={f.cryptoMessage}
                  onChange={(e) => updateFields('cryptoMessage', e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        );

      case 'mp3':
      case 'video':
      case 'pdf':
      case 'gallery':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{t.qrStudio.fields.mediaTitle}</label>
                <input
                  type="text"
                  value={f.mediaTitle}
                  onChange={(e) => updateFields('mediaTitle', e.target.value)}
                  placeholder={t.qrStudio.types[activeType]}
                  className={inputCls}
                />
              </div>
              {activeType === 'mp3' && (
                <div>
                  <label className={labelCls}>{t.qrStudio.fields.artist}</label>
                  <input
                    type="text"
                    value={f.mediaArtist}
                    onChange={(e) => updateFields('mediaArtist', e.target.value)}
                    className={inputCls}
                  />
                </div>
              )}
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.fileUrl}</label>
              <input
                type="url"
                value={f.mediaUrl}
                onChange={(e) => updateFields('mediaUrl', e.target.value)}
                placeholder="https://example.com/file"
                className={inputCls}
              />
              {f.mediaFileName && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {t.qrStudio.selectedFileLabel}: <span className="font-mono">{f.mediaFileName}</span>
                </p>
              )}
            </div>
          </div>
        );

      case 'appstore':
        return (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>{t.qrStudio.fields.appName}</label>
              <input
                type="text"
                value={f.appStoreName}
                onChange={(e) => updateFields('appStoreName', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.appleAppStore}</label>
              <input
                type="url"
                value={f.appStoreIos}
                onChange={(e) => updateFields('appStoreIos', e.target.value)}
                placeholder="https://apps.apple.com/..."
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.googlePlayStore}</label>
              <input
                type="url"
                value={f.appStoreAndroid}
                onChange={(e) => updateFields('appStoreAndroid', e.target.value)}
                placeholder="https://play.google.com/store/apps/..."
                className={inputCls}
              />
            </div>
          </div>
        );

      case 'rating':
        return (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>{t.qrStudio.fields.businessName}</label>
              <input
                type="text"
                value={f.ratingBusinessName}
                onChange={(e) => updateFields('ratingBusinessName', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.reviewUrl}</label>
              <input
                type="url"
                value={f.ratingTargetUrl}
                onChange={(e) => updateFields('ratingTargetUrl', e.target.value)}
                placeholder="https://g.page/r/..."
                className={inputCls}
              />
            </div>
          </div>
        );

      case 'feedback':
      default:
        return (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>{t.qrStudio.fields.feedbackUrl}</label>
              <input
                type="url"
                value={f.feedbackUrl}
                onChange={(e) => updateFields('feedbackUrl', e.target.value)}
                placeholder="https://forms.example.com/feedback"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.emailAddress}</label>
              <input
                type="email"
                value={f.feedbackEmail}
                onChange={(e) => updateFields('feedbackEmail', e.target.value)}
                placeholder="feedback@company.com"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t.qrStudio.fields.feedbackPrompt}</label>
              <input
                type="text"
                value={f.feedbackPrompt}
                onChange={(e) => updateFields('feedbackPrompt', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        );
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 text-start">
      {/* Studio Sub-Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.qrStudio.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {t.qrStudio.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notice && (
            <span
              role="status"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                notice.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {notice.type === 'error' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Check className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{notice.text}</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => setSavedModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{t.qrStudio.savedCodes}</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">
              ({totalSavedCount})
            </span>
          </button>

          <button
            type="button"
            onClick={handleResetStudio}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.qrStudio.reset}</span>
          </button>
        </div>
      </div>

      {/* Editing Dynamic QR Live Banner */}
      {config.isDynamic && editingDynamicId === config.id && (
        <div className="p-3.5 sm:p-4 rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/80 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.qrStudio.dynamic.editingBannerTitle}: {config.name}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {t.qrStudio.dynamic.editingBannerSub}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={savingDynamic}
              onClick={() => void handleCreateOrUpdateQr()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${savingDynamic ? 'animate-spin' : ''}`} />
              <span>{t.qrStudio.dynamic.updateQrData}</span>
            </button>
            {onOpenPublicQrPreview && (
              <button
                type="button"
                onClick={() => onOpenPublicQrPreview(config.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-blue-600 dark:text-blue-400 hover:border-blue-500 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t.qrStudio.dynamic.previewLivePage}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleResetStudio}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 hover:opacity-90 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.qrStudio.dynamic.switchToNewQr}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main QR Studio Container */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-visible">
        {/* Redesigned Responsive QR Type Selector Header */}
        <div
          ref={moreRef}
          className="relative bg-slate-100/90 dark:bg-slate-950/90 border-b border-slate-200 dark:border-slate-800 rounded-t-xl p-2.5 sm:p-3"
        >
          {/* Mobile Header (< 640px): Active Type Selector + Quick Swipe Strip */}
          <div className="sm:hidden space-y-2">
            <button
              type="button"
              aria-expanded={moreMenuOpen}
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5 text-start transition-colors hover:border-blue-400 dark:hover:border-blue-500"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                  {TYPE_ICONS[activeType]}
                </span>
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {t.qrStudio.types[activeType]}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                <span>{t.qrStudio.more}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-150 ${
                    moreMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </button>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {PRIMARY_QR_TYPES.map((typeId) => {
                const active = activeType === typeId;
                return (
                  <button
                    key={typeId}
                    type="button"
                    onClick={() => handleSelectType(typeId)}
                    className={`relative min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500'
                    }`}
                  >
                    <span className={active ? 'text-amber-300' : 'text-slate-400 dark:text-slate-500'}>
                      {TYPE_ICONS[typeId]}
                    </span>
                    <span>{t.qrStudio.types[typeId]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tablet (640px-1279px) Balanced Grid & Laptop/Desktop (1280px+) Edge-to-Edge Bar */}
          <div className="hidden sm:grid sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 xl:flex xl:flex-wrap xl:items-center gap-1.5">
            {PRIMARY_QR_TYPES.map((typeId) => {
              const active = activeType === typeId;
              return (
                <button
                  key={typeId}
                  type="button"
                  onClick={() => handleSelectType(typeId)}
                  className={`relative xl:flex-1 xl:min-w-fit min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:text-blue-700 dark:hover:text-white'
                  }`}
                >
                  <span
                    className={
                      active
                        ? 'text-amber-300'
                        : 'text-slate-400 dark:text-slate-500'
                    }
                  >
                    {TYPE_ICONS[typeId]}
                  </span>
                  <span className="truncate">{t.qrStudio.types[typeId]}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-0.5 h-0.5 bg-amber-400 rounded-full"
                    />
                  )}
                </button>
              );
            })}

            {/* MORE Dropdown Trigger */}
            <button
              type="button"
              aria-expanded={moreMenuOpen}
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              className={`xl:flex-1 xl:min-w-fit min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                isMoreTypeActive || moreMenuOpen
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'bg-white dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500'
              }`}
            >
              {isMoreTypeActive && (
                <span className="text-slate-950">{TYPE_ICONS[activeType]}</span>
              )}
              <span className="truncate">
                {isMoreTypeActive ? t.qrStudio.types[activeType] : t.qrStudio.more}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                  moreMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* Responsive Popover Menu (All Types Grid on Mobile, More Types Grid on Tablet/Laptop) */}
          <AnimatePresence>
            {moreMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                className="absolute inset-x-2.5 sm:inset-x-auto sm:end-3 top-full mt-2 sm:w-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-2 z-40 max-h-[70vh] overflow-y-auto"
              >
                <div className="sm:hidden grid grid-cols-2 gap-1.5 pb-2 mb-2 border-b border-slate-200 dark:border-slate-800">
                  {PRIMARY_QR_TYPES.map((pType) => {
                    const active = activeType === pType;
                    return (
                      <button
                        key={pType}
                        type="button"
                        onClick={() => handleSelectType(pType)}
                        className={`min-h-[42px] px-2.5 py-2 flex items-center gap-2 text-xs font-semibold rounded-lg text-start transition-colors ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className={active ? 'text-amber-300' : 'text-slate-400'}>
                          {TYPE_ICONS[pType]}
                        </span>
                        <span className="truncate">{t.qrStudio.types[pType]}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {MORE_QR_TYPES.map((mType) => {
                    const active = activeType === mType;
                    return (
                      <button
                        key={mType}
                        type="button"
                        onClick={() => handleSelectType(mType)}
                        className={`min-h-[42px] px-2.5 py-2 flex items-center gap-2 text-xs font-semibold rounded-lg text-start transition-colors ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className={active ? 'text-amber-300' : 'text-slate-400'}>
                          {TYPE_ICONS[mType]}
                        </span>
                        <span className="truncate">{t.qrStudio.types[mType]}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Responsive 2-Column Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT: Accordions & Configuration */}
          <div className="lg:col-span-7 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 sm:p-5 lg:p-6 flex flex-col justify-between gap-5 border-b lg:border-b-0 lg:border-e border-slate-200 dark:border-slate-800">
            <div className="space-y-3">
              {/* 1. ENTER CONTENT */}
              <div
                ref={contentSectionRef}
                className={`rounded-xl border bg-white dark:bg-slate-900 overflow-hidden transition-all ${
                  editHighlight
                    ? 'border-amber-500 ring-2 ring-amber-400/50'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={openSection === 'content'}
                  onClick={() => setOpenSection(openSection === 'content' ? null : 'content')}
                  className="w-full flex items-center justify-between gap-3 text-start hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 h-11 flex items-center justify-center bg-blue-600 text-white shrink-0">
                      {TYPE_ICONS[activeType]}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold tracking-wide text-slate-800 dark:text-slate-100 uppercase truncate">
                      {t.qrStudio.sections.enterContent}
                    </span>
                  </div>
                  <span className="pe-4 text-slate-400 shrink-0">
                    {openSection === 'content' ? (
                      <Minus className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {openSection === 'content' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16 }}
                      className="overflow-hidden border-t border-slate-200 dark:border-slate-800"
                    >
                      <div className="p-4 sm:p-5 space-y-4">
                        {/* Static vs Dynamic (Editable Data) Mode Card */}
                        <div className="p-3 sm:p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                              {t.qrStudio.dynamic.modeLabel}
                            </span>
                            <div className="grid grid-cols-2 rounded-lg bg-slate-200/80 dark:bg-slate-800 p-0.5 text-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  setConfig((prev) => ({
                                    ...prev,
                                    isDynamic: false,
                                  }))
                                }
                                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                                  !config.isDynamic
                                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                <HardDrive className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{t.qrStudio.dynamic.staticMode}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfig((prev) => ({
                                    ...prev,
                                    isDynamic: true,
                                    dynamicBaseUrl: prev.dynamicBaseUrl || getDynamicQrBaseUrl(),
                                  }))
                                }
                                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                                  config.isDynamic
                                    ? 'bg-blue-600 text-white shadow-2xs'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                <Cloud className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{t.qrStudio.dynamic.dynamicMode}</span>
                              </button>
                            </div>
                          </div>

                          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                            {config.isDynamic
                              ? t.qrStudio.dynamic.dynamicHint
                              : t.qrStudio.dynamic.staticHint}
                          </p>

                          {config.isDynamic && (
                            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                              <div>
                                <label className={labelCls}>{t.qrStudio.qrNameLabel}</label>
                                <input
                                  type="text"
                                  value={config.name}
                                  onChange={(e) =>
                                    setConfig((prev) => ({ ...prev, name: e.target.value }))
                                  }
                                  placeholder="e.g. Café Menu Wi-Fi"
                                  className={inputCls}
                                />
                              </div>
                              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
                                <span className="font-mono text-blue-600 dark:text-blue-400 truncate">
                                  {permanentDynamicUrl}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText('dynLink', permanentDynamicUrl)}
                                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 font-medium shrink-0"
                                >
                                  {copiedKey === 'dynLink' ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                      <span>{t.qrStudio.dynamic.linkCopied}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Link2 className="w-3.5 h-3.5" />
                                      <span>{t.qrStudio.dynamic.copyLink}</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        <div data-qr-content-fields="true">{renderContentForm()}</div>

                        {/* Statistics & Editability Toggle */}
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={config.editableTracking}
                              onClick={() =>
                                setConfig((prev) => ({
                                  ...prev,
                                  editableTracking: !prev.editableTracking,
                                }))
                              }
                              className="inline-flex items-center gap-3 text-start group"
                            >
                              <span
                                className={`relative inline-flex items-center w-14 h-7 rounded-full transition-colors p-1 shrink-0 ${
                                  config.editableTracking
                                    ? 'bg-blue-600'
                                    : 'bg-slate-200 dark:bg-slate-800'
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 rounded-full bg-white shadow-2xs transition-transform ${
                                    config.editableTracking ? 'translate-x-7 rtl:-translate-x-7' : ''
                                  }`}
                                />
                                <span
                                  className={`absolute text-[10px] font-bold uppercase ${
                                    config.editableTracking
                                      ? 'start-2 text-white'
                                      : 'end-2 text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {config.editableTracking ? t.qrStudio.on : t.qrStudio.off}
                                </span>
                              </span>
                              <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                                {t.qrStudio.statisticsEditability}
                              </span>
                            </button>
                          </div>

                          {config.editableTracking && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                              {!config.isDynamic && (
                                <div className="sm:col-span-2">
                                  <label className={labelCls}>{t.qrStudio.qrNameLabel}</label>
                                  <input
                                    type="text"
                                    value={config.name}
                                    onChange={(e) =>
                                      setConfig((prev) => ({ ...prev, name: e.target.value }))
                                    }
                                    placeholder="e.g. Packaging Insert QR"
                                    className={inputCls}
                                  />
                                </div>
                              )}
                              <div>
                                <label className={labelCls}>utm_source</label>
                                <input
                                  type="text"
                                  value={config.fields.utmSource}
                                  onChange={(e) => updateFields('utmSource', e.target.value)}
                                  className={`${inputCls} font-mono text-xs`}
                                />
                              </div>
                              <div>
                                <label className={labelCls}>utm_campaign</label>
                                <input
                                  type="text"
                                  value={config.fields.utmCampaign}
                                  onChange={(e) => updateFields('utmCampaign', e.target.value)}
                                  placeholder="spring_launch"
                                  className={`${inputCls} font-mono text-xs`}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 2. SET COLORS */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <button
                  type="button"
                  aria-expanded={openSection === 'colors'}
                  onClick={() => setOpenSection(openSection === 'colors' ? null : 'colors')}
                  className="w-full flex items-center justify-between gap-3 text-start hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-11 h-11 flex items-center justify-center shrink-0 transition-colors ${
                        openSection === 'colors'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Paintbrush className="w-4 h-4" />
                    </span>
                    <span className="text-xs sm:text-sm font-semibold tracking-wide text-slate-800 dark:text-slate-100 uppercase truncate">
                      {t.qrStudio.sections.setColors}
                    </span>
                  </div>
                  <span className="pe-4 text-slate-400 shrink-0">
                    {openSection === 'colors' ? (
                      <Minus className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {openSection === 'colors' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16 }}
                      className="overflow-hidden border-t border-slate-200 dark:border-slate-800"
                    >
                      <div className="p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {t.qrStudio.colors.foregroundColor}
                          </span>
                          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                            <button
                              type="button"
                              onClick={() => updateColors('mode', 'single')}
                              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                                config.colors.mode === 'single'
                                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {t.qrStudio.colors.singleColor}
                            </button>
                            <button
                              type="button"
                              onClick={() => updateColors('mode', 'gradient')}
                              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                                config.colors.mode === 'gradient'
                                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {t.qrStudio.colors.colorGradient}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {QUICK_COLOR_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => updateColors('foregroundColor', hex)}
                              aria-label={hex}
                              style={{ backgroundColor: hex }}
                              className={`w-6 h-6 rounded-md border transition-transform ${
                                config.colors.foregroundColor.toLowerCase() === hex.toLowerCase()
                                  ? 'scale-110 ring-2 ring-blue-600 border-white'
                                  : 'border-slate-300 dark:border-slate-700 hover:scale-105'
                              }`}
                            />
                          ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className={labelCls}>
                              {config.colors.mode === 'gradient'
                                ? t.qrStudio.colors.gradientStart
                                : t.qrStudio.colors.primaryColor}
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={config.colors.foregroundColor}
                                onChange={(e) => updateColors('foregroundColor', e.target.value)}
                                className="w-10 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent p-0.5 shrink-0"
                              />
                              <input
                                type="text"
                                value={config.colors.foregroundColor}
                                onChange={(e) => updateColors('foregroundColor', e.target.value)}
                                className={`${inputCls} font-mono text-xs uppercase`}
                              />
                            </div>
                          </div>

                          {config.colors.mode === 'gradient' && (
                            <div>
                              <label className={labelCls}>{t.qrStudio.colors.gradientEnd}</label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  value={config.colors.gradientColor2}
                                  onChange={(e) => updateColors('gradientColor2', e.target.value)}
                                  className="w-10 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent p-0.5 shrink-0"
                                />
                                <input
                                  type="text"
                                  value={config.colors.gradientColor2}
                                  onChange={(e) => updateColors('gradientColor2', e.target.value)}
                                  className={`${inputCls} font-mono text-xs uppercase`}
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {config.colors.mode === 'gradient' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className={labelCls}>{t.qrStudio.colors.gradientType}</label>
                              <select
                                value={config.colors.gradientType}
                                onChange={(e) =>
                                  updateColors(
                                    'gradientType',
                                    e.target.value as 'linear' | 'radial'
                                  )
                                }
                                className={inputCls}
                              >
                                <option value="linear">{t.qrStudio.colors.linear}</option>
                                <option value="radial">{t.qrStudio.colors.radial}</option>
                              </select>
                            </div>
                            {config.colors.gradientType === 'linear' && (
                              <div>
                                <label className={labelCls}>
                                  {t.qrStudio.colors.gradientAngle} ({config.colors.gradientAngle}°)
                                </label>
                                <input
                                  type="range"
                                  min={0}
                                  max={315}
                                  step={45}
                                  value={config.colors.gradientAngle}
                                  onChange={(e) =>
                                    updateColors('gradientAngle', Number(e.target.value))
                                  }
                                  className="w-full accent-blue-600 mt-2"
                                />
                              </div>
                            )}
                          </div>
                        )}

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={config.colors.customEyeColor}
                              onChange={(e) => updateColors('customEyeColor', e.target.checked)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                            />
                            <span>{t.qrStudio.colors.customEyeColor}</span>
                          </label>

                          {config.colors.customEyeColor && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className={labelCls}>{t.qrStudio.colors.eyeFrameColor}</label>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={config.colors.eyeFrameColor}
                                    onChange={(e) => updateColors('eyeFrameColor', e.target.value)}
                                    className="w-10 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent p-0.5 shrink-0"
                                  />
                                  <input
                                    type="text"
                                    value={config.colors.eyeFrameColor}
                                    onChange={(e) => updateColors('eyeFrameColor', e.target.value)}
                                    className={`${inputCls} font-mono text-xs uppercase`}
                                  />
                                </div>
                              </div>
                              <div>
                                <label className={labelCls}>{t.qrStudio.colors.eyeBallColor}</label>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={config.colors.eyeBallColor}
                                    onChange={(e) => updateColors('eyeBallColor', e.target.value)}
                                    className="w-10 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent p-0.5 shrink-0"
                                  />
                                  <input
                                    type="text"
                                    value={config.colors.eyeBallColor}
                                    onChange={(e) => updateColors('eyeBallColor', e.target.value)}
                                    className={`${inputCls} font-mono text-xs uppercase`}
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              {t.qrStudio.colors.backgroundColor}
                            </span>
                            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                              <input
                                type="checkbox"
                                checked={config.colors.transparentBg}
                                onChange={(e) => updateColors('transparentBg', e.target.checked)}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                              />
                              <span>{t.qrStudio.colors.transparentBg}</span>
                            </label>
                          </div>

                          {!config.colors.transparentBg && (
                            <div className="flex items-center gap-2 max-w-xs">
                              <input
                                type="color"
                                value={config.colors.backgroundColor}
                                onChange={(e) => updateColors('backgroundColor', e.target.value)}
                                className="w-10 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent p-0.5 shrink-0"
                              />
                              <input
                                type="text"
                                value={config.colors.backgroundColor}
                                onChange={(e) => updateColors('backgroundColor', e.target.value)}
                                className={`${inputCls} font-mono text-xs uppercase`}
                              />
                            </div>
                          )}

                          {lowContrastWarning && (
                            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                              <span>{t.qrStudio.colors.lowContrastWarning}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 3. ADD LOGO IMAGE */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <button
                  type="button"
                  aria-expanded={openSection === 'logo'}
                  onClick={() => setOpenSection(openSection === 'logo' ? null : 'logo')}
                  className="w-full flex items-center justify-between gap-3 text-start hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-11 h-11 flex items-center justify-center shrink-0 transition-colors ${
                        openSection === 'logo'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <ImageIcon className="w-4 h-4" />
                    </span>
                    <span className="text-xs sm:text-sm font-semibold tracking-wide text-slate-800 dark:text-slate-100 uppercase truncate">
                      {t.qrStudio.sections.addLogo}
                    </span>
                  </div>
                  <span className="pe-4 text-slate-400 shrink-0">
                    {openSection === 'logo' ? (
                      <Minus className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {openSection === 'logo' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16 }}
                      className="overflow-hidden border-t border-slate-200 dark:border-slate-800"
                    >
                      <div className="p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            ref={logoInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleLogoUpload(file);
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => logoInputRef.current?.click()}
                            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>{t.qrStudio.logo.uploadImage}</span>
                          </button>

                          {config.logo.src && (
                            <button
                              type="button"
                              onClick={handleRemoveLogo}
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{t.qrStudio.logo.removeLogo}</span>
                            </button>
                          )}
                        </div>

                        {config.logo.src && (
                          <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                            <img
                              src={config.logo.src}
                              alt={t.qrStudio.sections.addLogo}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-lg object-contain border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shrink-0"
                            />
                            <div className="flex-1 min-w-[180px] space-y-2">
                              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                                <input
                                  type="checkbox"
                                  checked={config.logo.removeBackground}
                                  onChange={(e) =>
                                    setConfig((prev) => ({
                                      ...prev,
                                      logo: {
                                        ...prev.logo,
                                        removeBackground: e.target.checked,
                                      },
                                    }))
                                  }
                                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                                />
                                <span>{t.qrStudio.logo.removeBgBehindLogo}</span>
                              </label>
                              <div>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                  <span>{t.qrStudio.logo.logoSize}</span>
                                  <span className="font-mono tabular-nums">
                                    {config.logo.sizePercent}%
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={14}
                                  max={30}
                                  step={1}
                                  value={config.logo.sizePercent}
                                  onChange={(e) =>
                                    setConfig((prev) => ({
                                      ...prev,
                                      logo: {
                                        ...prev.logo,
                                        sizePercent: Number(e.target.value),
                                      },
                                    }))
                                  }
                                  className="w-full accent-blue-600"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="space-y-2">
                          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            {t.qrStudio.logo.presetIcons}
                          </p>
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                            {QR_LOGO_PRESETS.map((preset) => {
                              const active = config.logo.presetId === preset.id;
                              const presetLabel = getLocalizedPresetLabel(preset.id, preset.label);
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => handleSelectPresetLogo(preset.id)}
                                  title={presetLabel}
                                  className={`p-2 rounded-lg border flex flex-col items-center gap-1 transition-all ${
                                    active
                                      ? 'border-blue-600 ring-2 ring-blue-500/20 bg-blue-50/40 dark:bg-blue-950/30'
                                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 bg-slate-50/60 dark:bg-slate-950/60'
                                  }`}
                                >
                                  <img
                                    src={presetToDataUrl(preset)}
                                    alt={presetLabel}
                                    referrerPolicy="no-referrer"
                                    className="w-7 h-7 object-contain"
                                  />
                                  <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 truncate max-w-full">
                                    {presetLabel}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 4. CUSTOMIZE DESIGN */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <button
                  type="button"
                  aria-expanded={openSection === 'design'}
                  onClick={() => setOpenSection(openSection === 'design' ? null : 'design')}
                  className="w-full flex items-center justify-between gap-3 text-start hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-11 h-11 flex items-center justify-center shrink-0 transition-colors ${
                        openSection === 'design'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Grid className="w-4 h-4" />
                    </span>
                    <span className="text-xs sm:text-sm font-semibold tracking-wide text-slate-800 dark:text-slate-100 uppercase truncate">
                      {t.qrStudio.sections.customizeDesign}
                    </span>
                  </div>
                  <span className="pe-4 text-slate-400 shrink-0">
                    {openSection === 'design' ? (
                      <Minus className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {openSection === 'design' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16 }}
                      className="overflow-hidden border-t border-slate-200 dark:border-slate-800"
                    >
                      <div className="p-4 sm:p-5 space-y-4">
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {t.qrStudio.design.bodyShape}
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {BODY_SHAPES.map((s) => {
                              const active = config.design.bodyShape === s.id;
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => updateDesign('bodyShape', s.id)}
                                  className={`px-3 py-2 rounded-lg border text-xs font-medium text-start transition-colors ${
                                    active
                                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  {t.qrStudio.design.bodyShapes[s.labelKey]}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {t.qrStudio.design.eyeFrameShape}
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            {EYE_FRAME_SHAPES.map((s) => {
                              const active = config.design.eyeFrameShape === s.id;
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => updateDesign('eyeFrameShape', s.id)}
                                  className={`px-3 py-2 rounded-lg border text-xs font-medium text-start transition-colors ${
                                    active
                                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  {t.qrStudio.design.eyeFrameShapes[s.labelKey]}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {t.qrStudio.design.eyeBallShape}
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {EYE_BALL_SHAPES.map((s) => {
                              const active = config.design.eyeBallShape === s.id;
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => updateDesign('eyeBallShape', s.id)}
                                  className={`px-3 py-2 rounded-lg border text-xs font-medium text-start transition-colors ${
                                    active
                                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  {t.qrStudio.design.eyeBallShapes[s.labelKey]}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                          <div>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-medium text-slate-700 dark:text-slate-200">
                                {t.qrStudio.design.quietZone}
                              </span>
                              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {config.design.margin}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={5}
                              step={1}
                              value={config.design.margin}
                              onChange={(e) => updateDesign('margin', Number(e.target.value))}
                              className="w-full accent-blue-600"
                            />
                          </div>

                          <div>
                            <label className={labelCls}>{t.qrStudio.design.errorCorrection}</label>
                            <select
                              value={config.logo.src ? 'H' : config.design.errorCorrection}
                              disabled={Boolean(config.logo.src)}
                              onChange={(e) =>
                                updateDesign('errorCorrection', e.target.value as QrErrorCorrection)
                              }
                              className={inputCls}
                            >
                              <option value="L">L (7%)</option>
                              <option value="M">M (15%)</option>
                              <option value="Q">Q (25%)</option>
                              <option value="H">H (30%)</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Bottom Upload MP3, PDF or any file callout */}
            <div className="pt-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              <input
                ref={quickFileInputRef}
                type="file"
                accept=".mp3,.wav,.m4a,.pdf,.mp4,.mov,.webm,image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleQuickFilePicked(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => quickFileInputRef.current?.click()}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline text-start"
              >
                {t.qrStudio.uploadAnyFileLink}
              </button>
              <span>{t.qrStudio.uploadAnyFileRest}</span>
            </div>
          </div>

          {/* RIGHT: Sticky Live QR Preview, Quality Slider, Save & Export Actions */}
          <div className="lg:col-span-5 lg:sticky lg:top-6 self-start p-4 sm:p-6 flex flex-col items-center justify-between gap-5 bg-white dark:bg-slate-900 rounded-b-xl lg:rounded-b-none lg:rounded-ee-xl">
            <div className="w-full max-w-[320px] space-y-3">
              <motion.div
                animate={createPulse ? { scale: [1, 1.03, 1] } : undefined}
                transition={{ duration: 0.35 }}
                className={`aspect-square w-full rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-center overflow-hidden ${
                  config.colors.transparentBg
                    ? 'bg-slate-100 dark:bg-slate-800/80'
                    : ''
                }`}
                style={
                  config.colors.transparentBg
                    ? {
                        backgroundImage:
                          'linear-gradient(45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.22) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.22) 75%)',
                        backgroundSize: '16px 16px',
                        backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                      }
                    : { backgroundColor: config.colors.backgroundColor }
                }
              >
                <QrPreviewSvg config={config} className="w-full h-full" />
              </motion.div>

              {/* Encoded Payload Strip (+ Live Target Data when Dynamic) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-mono truncate">{encodedPayload}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('payload', encodedPayload)}
                    title={t.qrStudio.copyPayload}
                    className="p-1 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                  >
                    {copiedKey === 'payload' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                {config.isDynamic && (
                  <div className="px-3 py-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-[11px] text-slate-700 dark:text-slate-300 text-start">
                    <span className="font-semibold text-amber-800 dark:text-amber-300">
                      {t.qrStudio.dynamic.targetDataLabel}:{' '}
                    </span>
                    <span className="font-mono break-all line-clamp-2">{rawContentPayload}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Quality / Resolution Slider */}
            <div className="w-full max-w-[320px] space-y-2">
              <input
                type="range"
                min={200}
                max={2000}
                step={100}
                value={config.sizePx}
                aria-label={t.qrStudio.resolutionLabel}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, sizePx: Number(e.target.value) }))
                }
                className="w-full accent-blue-600"
              />
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{t.qrStudio.lowQuality}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                  {config.sizePx} x {config.sizePx} Px
                </span>
                <span>{t.qrStudio.highQuality}</span>
              </div>
            </div>

            {/* Action Buttons: Create / Update + Download PNG + Vector formats */}
            <div className="w-full max-w-[320px] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={savingDynamic}
                  onClick={() => void handleCreateOrUpdateQr()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {config.isDynamic && editingDynamicId === config.id ? (
                    <RefreshCw className={`w-4 h-4 shrink-0 ${savingDynamic ? 'animate-spin' : ''}`} />
                  ) : (
                    <BookmarkCheck className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">
                    {config.isDynamic && editingDynamicId === config.id
                      ? t.qrStudio.dynamic.updateQrData
                      : t.qrStudio.createQrCode}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={exportingFormat === 'png'}
                  onClick={() => void handleExport('png')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.qrStudio.downloadPng}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={exportingFormat === 'svg'}
                  onClick={() => void handleExport('svg')}
                  className="py-2 px-3 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg transition-colors font-mono"
                >
                  .SVG
                </button>
                <button
                  type="button"
                  disabled={exportingFormat === 'pdf'}
                  onClick={() => void handleExport('pdf')}
                  className="py-2 px-3 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg transition-colors font-mono"
                >
                  .PDF*
                </button>
                <button
                  type="button"
                  disabled={exportingFormat === 'eps'}
                  onClick={() => void handleExport('eps')}
                  className="py-2 px-3 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg transition-colors font-mono"
                >
                  .EPS*
                </button>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                * {t.qrStudio.noGradientSupportNote}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Centered "QR Code Templates" Button */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={() => setTemplatesModalOpen(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500 dark:hover:border-amber-500 rounded-xl shadow-xs transition-colors"
        >
          <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>{t.qrStudio.templatesButton}</span>
        </button>
      </div>

      {/* QR CODE TEMPLATES MODAL */}
      <AnimatePresence>
        {templatesModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setTemplatesModalOpen(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden text-start"
            >
              <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <LayoutTemplate className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {t.qrStudio.templatesModalTitle}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.qrStudio.templatesModalSubtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTemplatesModalOpen(false)}
                  aria-label={t.common.close}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {QR_TEMPLATES.map((tpl) => {
                  const localized = getLocalizedTemplateText(tpl);
                  const previewConfig: QrStudioConfig = {
                    ...config,
                    id: `tpl_${tpl.id}`,
                    colors: tpl.colors,
                    design: tpl.design,
                    logo: tpl.logoPresetId
                      ? {
                          ...config.logo,
                          src: presetToDataUrl(
                            QR_LOGO_PRESETS.find((p) => p.id === tpl.logoPresetId)!
                          ),
                          presetId: tpl.logoPresetId,
                        }
                      : { ...config.logo, src: '', presetId: null },
                  };
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleApplyTemplate(tpl)}
                      className="group p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-500 flex flex-col gap-3 text-start transition-colors"
                    >
                      <div
                        className="aspect-square w-full rounded-lg border border-slate-200 dark:border-slate-800 p-2 flex items-center justify-center"
                        style={{ backgroundColor: tpl.colors.backgroundColor }}
                      >
                        <QrPreviewSvg config={previewConfig} className="w-full h-full" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                          {localized.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {localized.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SAVED QR CODES MODAL (Cloud Dynamic QRs + Local Static QRs) */}
      <AnimatePresence>
        {savedModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSavedModalOpen(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden text-start"
            >
              <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <QrCode className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {t.qrStudio.savedCodes}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {savedTab === 'dynamic'
                        ? t.qrStudio.dynamic.dynamicHint
                        : t.qrStudio.savedLocallySub}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSavedModalOpen(false)}
                  aria-label={t.common.close}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs & Search */}
              <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="inline-flex rounded-lg bg-slate-200/80 dark:bg-slate-800 p-0.5 text-xs self-start">
                  <button
                    type="button"
                    onClick={() => setSavedTab('dynamic')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors ${
                      savedTab === 'dynamic'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>{t.qrStudio.dynamic.cloudSavedTab}</span>
                    <span className="font-mono tabular-nums text-[11px] opacity-80">
                      ({dynamicQrs.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSavedTab('local')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors ${
                      savedTab === 'local'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>{t.qrStudio.dynamic.localSnapshotsTab}</span>
                    <span className="font-mono tabular-nums text-[11px] opacity-80">
                      ({savedQrs.length})
                    </span>
                  </button>
                </div>

                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                  <input
                    type="text"
                    value={savedSearch}
                    onChange={(e) => setSavedSearch(e.target.value)}
                    placeholder={t.common.search}
                    className="w-full ps-8 pe-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="p-4 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                {savedTab === 'dynamic' ? (
                  filteredDynamicQrs.length === 0 ? (
                    <div className="py-10 text-center space-y-2">
                      <Cloud className="w-7 h-7 text-slate-400 mx-auto" />
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {t.qrStudio.noSavedTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                        {t.qrStudio.dynamic.dynamicHint}
                      </p>
                    </div>
                  ) : (
                    filteredDynamicQrs.map((item) => {
                      const itemUrl = buildDynamicQrUrl(item.id, item.dynamicBaseUrl);
                      return (
                        <div
                          key={item.id}
                          className="py-3.5 px-1 sm:px-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-800 bg-white p-1 shrink-0">
                              <QrPreviewSvg config={item} className="w-full h-full" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {item.name}
                                </p>
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded-md ${
                                    item.active
                                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  {item.active
                                    ? t.qrStudio.dynamic.statusActive
                                    : t.qrStudio.dynamic.statusPaused}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {t.qrStudio.types[normalizeQrType(item.type)]}
                                <span aria-hidden="true"> · </span>
                                <span className="font-mono">{item.id}</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleLoadDynamicQr(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>{t.qrStudio.dynamic.editDataAction}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopyText(`copy-${item.id}`, itemUrl)}
                              title={t.qrStudio.dynamic.copyLink}
                              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-blue-500 transition-colors"
                            >
                              {copiedKey === `copy-${item.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Link2 className="w-3.5 h-3.5" />
                              )}
                            </button>

                            {onOpenPublicQrPreview && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSavedModalOpen(false);
                                  onOpenPublicQrPreview(item.id);
                                }}
                                title={t.qrStudio.dynamic.previewLivePage}
                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-blue-500 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleToggleDynamicActive(item)}
                              title={
                                item.active
                                  ? t.qrStudio.dynamic.pauseQr
                                  : t.qrStudio.dynamic.resumeQr
                              }
                              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-amber-500 transition-colors"
                            >
                              {item.active ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleDeleteDynamicQr(item.id)}
                              aria-label={t.common.delete}
                              className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : filteredLocalQrs.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <Sparkles className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t.qrStudio.noSavedTitle}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.qrStudio.noSavedSub}
                    </p>
                  </div>
                ) : (
                  filteredLocalQrs.map((item) => (
                    <div
                      key={item.id}
                      className="py-3 px-1 sm:px-2 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDynamicId(null);
                          setConfig(normalizeLoadedQrConfig(item));
                          setSavedModalOpen(false);
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 text-start group"
                      >
                        <div className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-800 bg-white p-1 shrink-0">
                          <QrPreviewSvg config={item} className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                            {item.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {t.qrStudio.types[normalizeQrType(item.type)]}
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">{item.sizePx}px</span>
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const next = deleteQrCodeFromLibrary(user.uid, item.id);
                          setSavedQrs(next);
                        }}
                        aria-label={t.common.delete}
                        className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
