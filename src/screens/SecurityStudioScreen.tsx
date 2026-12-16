import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Binary,
  BookOpen,
  Clock,
  Code2,
  FileSpreadsheet,
  Flag,
  GraduationCap,
  Hash,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Pin,
  Search,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Terminal,
  Wand2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  CATEGORY_HUB_CARDS,
  CIPHER_VARIANTS,
  ENCODING_LIST,
  HASH_ALGORITHMS,
  MOST_USED_TOOL_IDS,
  SECURITY_PERSONAS,
  SECURITY_TOOLS,
  TOTAL_CATALOG_COUNT,
  type EncodingDef,
  type SecurityCategoryId,
  type SecurityPersonaId,
  type SecurityToolEntry,
} from '../core/securityCatalog';
import { detectSmartInput, type SmartDetectionMatch } from '../core/securityEngine';
import { useI18n } from '../i18n';
import { SecurityWorkbench } from '../components/SecurityWorkbenches';

interface SecurityStudioScreenProps {
  isOnline?: boolean;
}

type DirectoryTab = 'tools' | 'hashes' | 'ciphers' | 'encodings';

const STORAGE_KEY = 'fikralab.securityStudio.state.v1';

interface PersistedSecurityState {
  sharedInput?: string;
  activeHashId?: string;
  activeCipherId?: string;
  activeEncodingId?: EncodingDef['id'];
  selectedPersona?: SecurityPersonaId;
  recentToolIds?: string[];
  pinnedToolIds?: string[];
}

function loadPersistedState(): PersistedSecurityState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PersistedSecurityState;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const CATEGORY_ICON_STYLE: Record<SecurityCategoryId, { bg: string; icon: ReactNode }> = {
  decrypt: { bg: 'bg-amber-700 text-white', icon: <KeyRound className="w-4 h-4" /> },
  encrypt: { bg: 'bg-indigo-600 text-white', icon: <Lock className="w-4 h-4" /> },
  hash: { bg: 'bg-orange-600 text-white', icon: <Hash className="w-4 h-4" /> },
  encode: { bg: 'bg-emerald-700 text-white', icon: <Code2 className="w-4 h-4" /> },
  devtools: { bg: 'bg-teal-700 text-white', icon: <Terminal className="w-4 h-4" /> },
  files: { bg: 'bg-blue-600 text-white', icon: <FileSpreadsheet className="w-4 h-4" /> },
};

const PERSONA_ICON_MAP: Record<SecurityPersonaId, ReactNode> = {
  everyone: <HelpCircle className="w-4 h-4" />,
  developers: <Code2 className="w-4 h-4" />,
  devops: <Server className="w-4 h-4" />,
  learners: <BookOpen className="w-4 h-4" />,
  students: <GraduationCap className="w-4 h-4" />,
  kids: <Star className="w-4 h-4" />,
  geocachers: <MapPin className="w-4 h-4" />,
  ctf: <Flag className="w-4 h-4" />,
};

const QUICK_CARD_STYLE: Record<string, { bg: string; icon: ReactNode }> = {
  'aes-encrypt': { bg: 'bg-indigo-600 text-white', icon: <Lock className="w-4 h-4" /> },
  'md5-decrypt': { bg: 'bg-amber-700 text-white', icon: <KeyRound className="w-4 h-4" /> },
  'sha256-generator': { bg: 'bg-orange-600 text-white', icon: <Hash className="w-4 h-4" /> },
  'base64-encode': { bg: 'bg-emerald-700 text-white', icon: <Code2 className="w-4 h-4" /> },
  'jwt-decoder': { bg: 'bg-blue-600 text-white', icon: <Shield className="w-4 h-4" /> },
  'pgp-encrypt-decrypt': { bg: 'bg-violet-700 text-white', icon: <Mail className="w-4 h-4" /> },
  'binary-translator': { bg: 'bg-teal-700 text-white', icon: <Binary className="w-4 h-4" /> },
  'csv-tools': { bg: 'bg-yellow-700 text-white', icon: <FileSpreadsheet className="w-4 h-4" /> },
};

export function SecurityStudioScreen({ isOnline = true }: SecurityStudioScreenProps) {
  const { t } = useI18n();
  const ss = t.securityStudio;

  const initialPersisted = useMemo(() => loadPersistedState(), []);

  const [browserOnline, setBrowserOnline] = useState<boolean>(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return isOnline;
  });

  useEffect(() => {
    setBrowserOnline(
      typeof navigator !== 'undefined' ? isOnline && navigator.onLine : isOnline
    );
  }, [isOnline]);

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const [activeTool, setActiveTool] = useState<SecurityToolEntry | null>(null);
  const [selectedPersona, setSelectedPersona] = useState<SecurityPersonaId>(
    initialPersisted.selectedPersona &&
      SECURITY_PERSONAS.some((p) => p.id === initialPersisted.selectedPersona)
      ? initialPersisted.selectedPersona
      : 'everyone'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [smartDetectorInput, setSmartDetectorInput] = useState('');
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [directoryTab, setDirectoryTab] = useState<DirectoryTab>('tools');
  const [directoryCatFilter, setDirectoryCatFilter] = useState<SecurityCategoryId | 'all'>('all');

  // Shared state preserved cleanly across tool switches + saved offline in localStorage
  const [sharedInput, setSharedInput] = useState(
    typeof initialPersisted.sharedInput === 'string' && initialPersisted.sharedInput.length > 0
      ? initialPersisted.sharedInput
      : 'Hello FikraLab'
  );
  const [activeHashId, setActiveHashId] = useState(
    initialPersisted.activeHashId &&
      HASH_ALGORITHMS.some((h) => h.id === initialPersisted.activeHashId)
      ? initialPersisted.activeHashId
      : 'sha256'
  );
  const [activeCipherId, setActiveCipherId] = useState(
    initialPersisted.activeCipherId &&
      CIPHER_VARIANTS.some((c) => c.id === initialPersisted.activeCipherId)
      ? initialPersisted.activeCipherId
      : 'aes-256-cbc-pkcs7'
  );
  const [activeEncodingId, setActiveEncodingId] = useState<EncodingDef['id']>(
    initialPersisted.activeEncodingId &&
      ENCODING_LIST.some((e) => e.id === initialPersisted.activeEncodingId)
      ? initialPersisted.activeEncodingId
      : 'base64'
  );
  const [recentToolIds, setRecentToolIds] = useState<string[]>(
    Array.isArray(initialPersisted.recentToolIds)
      ? initialPersisted.recentToolIds.filter((id) =>
          SECURITY_TOOLS.some((toolItem) => toolItem.id === id)
        )
      : []
  );
  const [pinnedToolIds, setPinnedToolIds] = useState<string[]>(
    Array.isArray(initialPersisted.pinnedToolIds)
      ? initialPersisted.pinnedToolIds.filter((id) =>
          SECURITY_TOOLS.some((toolItem) => toolItem.id === id)
        )
      : []
  );

  // Persist user working state locally for seamless offline sessions
  useEffect(() => {
    try {
      const payload: PersistedSecurityState = {
        sharedInput: sharedInput.length <= 20000 ? sharedInput : sharedInput.slice(0, 20000),
        activeHashId,
        activeCipherId,
        activeEncodingId,
        selectedPersona,
        recentToolIds: recentToolIds.slice(0, 6),
        pinnedToolIds: pinnedToolIds.slice(0, 12),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* ignore quota/private mode errors */
    }
  }, [
    sharedInput,
    activeHashId,
    activeCipherId,
    activeEncodingId,
    selectedPersona,
    recentToolIds,
    pinnedToolIds,
  ]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const directoryRef = useRef<HTMLElement | null>(null);

  // Global "/" shortcut to focus instant search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      if (activeTool) {
        setActiveTool(null);
      }
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 30);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool]);

  const getToolTitle = (entry: SecurityToolEntry) => ss.tools[entry.id]?.title ?? entry.title;
  const getToolSubtitle = (entry: SecurityToolEntry) => ss.tools[entry.id]?.subtitle ?? entry.subtitle;
  const getEncLabel = (enc: EncodingDef) => ss.encodings[enc.id]?.label ?? enc.label;
  const getEncDesc = (enc: EncodingDef) => ss.encodings[enc.id]?.shortDesc ?? enc.shortDesc;

  const openToolEntry = (entry: SecurityToolEntry, seedInput?: string, presetOverride?: string) => {
    if (typeof seedInput === 'string' && seedInput.trim().length > 0) {
      setSharedInput(seedInput);
    }
    const targetPreset = presetOverride ?? entry.presetId;
    if (entry.workbench === 'hash-generator' && targetPreset) {
      setActiveHashId(targetPreset);
    } else if (entry.workbench === 'cipher-suite' && targetPreset) {
      setActiveCipherId(targetPreset);
    } else if (entry.workbench === 'encode-decode' && targetPreset) {
      setActiveEncodingId(targetPreset as EncodingDef['id']);
    }
    setRecentToolIds((prev) => [entry.id, ...prev.filter((id) => id !== entry.id)].slice(0, 6));
    setActiveTool(entry);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openSmartMatch = (match: SmartDetectionMatch, rawSource: string) => {
    const targetTool =
      SECURITY_TOOLS.find((item) => item.id === match.toolId) ?? SECURITY_TOOLS[0];
    openToolEntry(targetTool, rawSource, match.presetId);
  };

  const togglePinTool = (toolId: string) => {
    setPinnedToolIds((prev) =>
      prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [toolId, ...prev]
    );
  };

  const openDirectoryWith = (tab: DirectoryTab, categoryFilter: SecurityCategoryId | 'all' = 'all') => {
    setDirectoryTab(tab);
    setDirectoryCatFilter(categoryFilter);
    setDirectoryOpen(true);
    window.setTimeout(() => {
      directoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const smartMatches = useMemo(
    () => detectSmartInput(smartDetectorInput),
    [smartDetectorInput]
  );

  const searchSmartMatches = useMemo(
    () => (searchQuery.trim().length >= 6 ? detectSmartInput(searchQuery) : []),
    [searchQuery]
  );

  const normalizedQ = searchQuery.trim().toLowerCase();

  const searchMatches = useMemo(() => {
    if (!normalizedQ) {
      return { tools: [], hashes: [], ciphers: [], encodings: [] };
    }
    return {
      tools: SECURITY_TOOLS.filter((item) => {
        const localTitle = (ss.tools[item.id]?.title ?? item.title).toLowerCase();
        const localSub = (ss.tools[item.id]?.subtitle ?? item.subtitle).toLowerCase();
        return (
          item.title.toLowerCase().includes(normalizedQ) ||
          item.subtitle.toLowerCase().includes(normalizedQ) ||
          localTitle.includes(normalizedQ) ||
          localSub.includes(normalizedQ) ||
          item.tags.some((tg) => tg.includes(normalizedQ))
        );
      }),
      hashes: HASH_ALGORITHMS.filter(
        (h) =>
          h.label.toLowerCase().includes(normalizedQ) ||
          h.family.toLowerCase().includes(normalizedQ) ||
          h.note.toLowerCase().includes(normalizedQ)
      ),
      ciphers: CIPHER_VARIANTS.filter(
        (c) =>
          c.label.toLowerCase().includes(normalizedQ) ||
          c.algorithm.toLowerCase().includes(normalizedQ) ||
          c.description.toLowerCase().includes(normalizedQ)
      ).slice(0, 24),
      encodings: ENCODING_LIST.filter((e) => {
        const localLabel = (ss.encodings[e.id]?.label ?? e.label).toLowerCase();
        const localDesc = (ss.encodings[e.id]?.shortDesc ?? e.shortDesc).toLowerCase();
        return (
          e.label.toLowerCase().includes(normalizedQ) ||
          e.shortDesc.toLowerCase().includes(normalizedQ) ||
          localLabel.includes(normalizedQ) ||
          localDesc.includes(normalizedQ)
        );
      }),
    };
  }, [normalizedQ, ss.tools, ss.encodings]);

  const totalSearchHits =
    searchMatches.tools.length +
    searchMatches.hashes.length +
    searchMatches.ciphers.length +
    searchMatches.encodings.length +
    searchSmartMatches.length;

  const activePersonaDef =
    SECURITY_PERSONAS.find((p) => p.id === selectedPersona) ?? SECURITY_PERSONAS[0];

  const personaTools = useMemo(
    () =>
      activePersonaDef.recommendedToolIds
        .map((id) => SECURITY_TOOLS.find((item) => item.id === id))
        .filter((item): item is SecurityToolEntry => Boolean(item)),
    [activePersonaDef]
  );

  const mostUsedTools = useMemo(
    () =>
      MOST_USED_TOOL_IDS.map((id) => SECURITY_TOOLS.find((item) => item.id === id)).filter(
        (item): item is SecurityToolEntry => Boolean(item)
      ),
    []
  );

  const pinnedTools = useMemo(
    () =>
      pinnedToolIds
        .map((id) => SECURITY_TOOLS.find((item) => item.id === id))
        .filter((item): item is SecurityToolEntry => Boolean(item)),
    [pinnedToolIds]
  );

  const recentTools = useMemo(
    () =>
      recentToolIds
        .map((id) => SECURITY_TOOLS.find((item) => item.id === id))
        .filter((item): item is SecurityToolEntry => Boolean(item)),
    [recentToolIds]
  );

  // ==========================================================================
  // ACTIVE WORKBENCH SCREEN
  // ==========================================================================
  if (activeTool) {
    const isPinned = pinnedToolIds.includes(activeTool.id);
    const activeCatLabel = ss.categoryCards[activeTool.category]?.title ?? activeTool.category;

    return (
      <div className="space-y-5 min-w-0">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-amber-400 text-slate-800 dark:text-slate-100 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              <span>{ss.backToHub}</span>
            </button>

            <div className="min-w-0 text-start">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>{ss.title}</span>
                <span aria-hidden="true">/</span>
                <span>{activeCatLabel}</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-950 dark:text-white truncate">
                {getToolTitle(activeTool)}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => togglePinTool(activeTool.id)}
              title={isPinned ? ss.unpinTool : ss.pinTool}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                isPinned
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400'
              }`}
            >
              <Pin className="w-3 h-3" />
              <span>{isPinned ? ss.unpinTool : ss.pinTool}</span>
            </button>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>{ss.localBadge}</span>
            </span>

            {!browserOnline && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300">
                <WifiOff className="w-3 h-3 shrink-0" />
                <span>{ss.offlineActiveBadge}</span>
              </span>
            )}
          </div>
        </div>

        <SecurityWorkbench
          tool={activeTool}
          sharedInput={sharedInput}
          onSharedInputChange={setSharedInput}
          activeHashId={activeHashId}
          onActiveHashChange={setActiveHashId}
          activeCipherId={activeCipherId}
          onActiveCipherChange={setActiveCipherId}
          activeEncodingId={activeEncodingId}
          onActiveEncodingChange={setActiveEncodingId}
        />

        {/* Quick Related Switcher inside Workbench */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            {ss.quickSwitchLabel}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {mostUsedTools.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openToolEntry(item)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border transition-colors ${
                  item.id === activeTool.id
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500 font-semibold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                }`}
              >
                {getToolTitle(item)}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // HUB DISCOVERY VIEW
  // ==========================================================================
  return (
    <div className="space-y-10 pb-8 min-w-0">
      {/* Offline-Capable / Active Offline Strip */}
      <div
        className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs ${
          !browserOnline
            ? 'border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
        }`}
      >
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 text-start">
          {!browserOnline ? (
            <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
          )}
          <span className="leading-snug">{ss.offlineReadyBanner}</span>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold shrink-0 self-start sm:self-auto ${
            !browserOnline
              ? 'border-amber-300 dark:border-amber-700 bg-amber-100/80 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200'
              : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
          }`}
        >
          {!browserOnline ? ss.offlineActiveBadge : ss.localBadge}
        </span>
      </div>

      {/* SECTION 1: THE TOOLBOX + SMART DETECTOR + 6-CATEGORY DISCOVERY GRID + SEARCH BAR */}
      <section className="space-y-7">
        <div className="text-center max-w-2xl mx-auto space-y-2.5 px-1">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-indigo-600 dark:text-indigo-400">
            {ss.eyebrow}
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            {ss.heading}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {ss.subheading}
          </p>
        </div>

        {/* Smart Auto-Detector Card */}
        <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/70 rounded-2xl p-4 sm:p-5 space-y-3 text-start">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Wand2 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {ss.smartDetectTitle}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ss.smartDetectSubtitle}
                </p>
              </div>
            </div>
            {smartDetectorInput && (
              <button
                type="button"
                onClick={() => setSmartDetectorInput('')}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 self-end sm:self-auto"
              >
                {ss.clear}
              </button>
            )}
          </div>

          <textarea
            value={smartDetectorInput}
            onChange={(e) => setSmartDetectorInput(e.target.value)}
            rows={2}
            placeholder={ss.smartDetectPlaceholder}
            aria-label={ss.smartDetectTitle}
            className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
          />

          {smartDetectorInput.trim().length > 0 && (
            <div className="space-y-2">
              {smartMatches.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ss.smartDetectNoMatch}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {smartMatches.map((match) => {
                    const matchedTool = SECURITY_TOOLS.find((tItem) => tItem.id === match.toolId);
                    if (!matchedTool) return null;
                    return (
                      <div
                        key={`${match.toolId}-${match.reasonKey}`}
                        className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/50 dark:bg-indigo-950/25 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-950 dark:text-white">
                              {getToolTitle(matchedTool)}
                            </span>
                            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300">
                              {match.detail}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {ss.smartDetectReasons[match.reasonKey]}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openSmartMatch(match, smartDetectorInput)}
                          className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center justify-center gap-1.5 shrink-0"
                        >
                          <span>{ss.smartDetectOpenBtn}</span>
                          <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pinned & Recent Quick Strip */}
        {(pinnedTools.length > 0 || recentTools.length > 0) && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 text-start">
            {pinnedTools.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <Pin className="w-3.5 h-3.5" />
                  <span>{ss.pinnedToolsLabel}:</span>
                </span>
                {pinnedTools.map((toolItem) => (
                  <div
                    key={toolItem.id}
                    className="inline-flex items-center rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => openToolEntry(toolItem)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40"
                    >
                      {getToolTitle(toolItem)}
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePinTool(toolItem.id)}
                      aria-label={ss.unpinTool}
                      className="px-1.5 py-1.5 text-amber-700 dark:text-amber-400 hover:text-amber-950 dark:hover:text-white border-s border-amber-200 dark:border-amber-800"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {recentTools.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{ss.recentToolsLabel}:</span>
                </span>
                {recentTools.map((toolItem) => (
                  <button
                    key={toolItem.id}
                    type="button"
                    onClick={() => openToolEntry(toolItem)}
                    className="min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-400 text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    {getToolTitle(toolItem)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 6 Category Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CATEGORY_HUB_CARDS.map((card) => {
            const style = CATEGORY_ICON_STYLE[card.id];
            const catUi = ss.categoryCards[card.id];
            const cardTools = card.previewToolIds
              .map((id) => SECURITY_TOOLS.find((tItem) => tItem.id === id))
              .filter((tItem): tItem is SecurityToolEntry => Boolean(tItem));

            const footerButtons: { label: string; target: 'category' | 'hashes' | 'ciphers' | 'encodings' | 'devtools' | 'devops' }[] = [];
            if (card.footerLinks[0] && catUi.cta1) {
              const count =
                card.footerLinks[0].target === 'ciphers'
                  ? CIPHER_VARIANTS.length
                  : card.footerLinks[0].target === 'hashes'
                    ? HASH_ALGORITHMS.length
                    : card.footerLinks[0].target === 'encodings'
                      ? ENCODING_LIST.length
                      : SECURITY_TOOLS.length;
              footerButtons.push({
                label: catUi.cta1.replace('{count}', String(count)),
                target: card.footerLinks[0].target,
              });
            }
            if (card.footerLinks[1] && catUi.cta2) {
              footerButtons.push({
                label: catUi.cta2,
                target: card.footerLinks[1].target,
              });
            }

            return (
              <div
                key={card.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 text-start hover:border-slate-300 dark:hover:border-slate-700 transition-colors min-w-0"
              >
                <div className="space-y-4">
                  <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${style.bg}`}
                    >
                      {style.icon}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-950 dark:text-white">
                        {catUi.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{catUi.subtitle}</p>
                    </div>
                  </div>

                  <ul className="space-y-1">
                    {cardTools.map((toolItem) => (
                      <li key={toolItem.id}>
                        <button
                          type="button"
                          onClick={() => openToolEntry(toolItem)}
                          className="w-full min-h-[34px] py-1 text-start text-sm text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-amber-400 transition-colors flex items-center justify-between gap-2 group"
                        >
                          <span className="truncate">{getToolTitle(toolItem)}</span>
                          <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity rtl:rotate-180 shrink-0 text-slate-400" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {footerButtons.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-4 gap-y-1.5">
                    {footerButtons.map((lnk) => (
                      <button
                        key={lnk.target}
                        type="button"
                        onClick={() => {
                          if (lnk.target === 'hashes') openDirectoryWith('hashes');
                          else if (lnk.target === 'ciphers') openDirectoryWith('ciphers');
                          else if (lnk.target === 'encodings') openDirectoryWith('encodings');
                          else if (lnk.target === 'devtools' || lnk.target === 'devops') {
                            openDirectoryWith('tools', 'devtools');
                          } else {
                            openDirectoryWith('tools', card.id);
                          }
                        }}
                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline min-h-[28px]"
                      >
                        {lnk.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Centered Search Bar + Browse Full List */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <div className="relative w-full max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={ss.searchPlaceholder.replace('{count}', String(TOTAL_CATALOG_COUNT))}
              aria-label={ss.searchPlaceholder.replace('{count}', String(TOTAL_CATALOG_COUNT))}
              className="w-full min-h-[42px] ps-10 pe-16 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={ss.clear}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <kbd className="absolute end-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                /
              </kbd>
            )}
          </div>

          <button
            type="button"
            onClick={() => openDirectoryWith('tools', 'all')}
            className="inline-flex items-center gap-1.5 min-h-[38px] text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-amber-400 whitespace-nowrap"
          >
            <span>{ss.browseFullList}</span>
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Live Search Results Panel */}
        {normalizedQ && (
          <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/70 rounded-2xl p-4 sm:p-5 space-y-4 text-start">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {ss.searchResultsFor
                  .replace('{query}', searchQuery)
                  .replace('{count}', String(totalSearchHits))}
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                {ss.clear}
              </button>
            </div>

            {totalSearchHits === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{ss.noSearchHits}</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {searchSmartMatches.map((match) => {
                  const matchedTool = SECURITY_TOOLS.find((tItem) => tItem.id === match.toolId);
                  if (!matchedTool) return null;
                  return (
                    <button
                      key={`smart-${match.toolId}-${match.reasonKey}`}
                      type="button"
                      onClick={() => openSmartMatch(match, searchQuery)}
                      className="p-3 rounded-xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 hover:border-indigo-500 text-start transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-indigo-700 dark:text-indigo-300 truncate">
                          {getToolTitle(matchedTool)}
                        </p>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 shrink-0">
                          {match.detail}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                        {ss.smartDetectReasons[match.reasonKey]}
                      </p>
                    </button>
                  );
                })}

                {searchMatches.tools.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openToolEntry(item)}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-start bg-slate-50/70 dark:bg-slate-950/50 transition-colors min-w-0"
                  >
                    <p className="text-xs font-bold text-slate-950 dark:text-white truncate">
                      {getToolTitle(item)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {getToolSubtitle(item)}
                    </p>
                  </button>
                ))}

                {searchMatches.encodings.map((enc) => (
                  <button
                    key={enc.id}
                    type="button"
                    onClick={() => {
                      setActiveEncodingId(enc.id);
                      openToolEntry(
                        SECURITY_TOOLS.find((tItem) => tItem.workbench === 'encode-decode') ??
                          SECURITY_TOOLS[0]
                      );
                    }}
                    className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 hover:border-emerald-500 text-start bg-emerald-50/40 dark:bg-emerald-950/20 min-w-0"
                  >
                    <p className="text-xs font-bold text-slate-950 dark:text-white truncate">
                      {getEncLabel(enc)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {getEncDesc(enc)}
                    </p>
                  </button>
                ))}

                {searchMatches.hashes.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setActiveHashId(h.id);
                      openToolEntry(
                        SECURITY_TOOLS.find((tItem) => tItem.workbench === 'hash-generator') ??
                          SECURITY_TOOLS[0]
                      );
                    }}
                    className="p-3 rounded-xl border border-orange-200 dark:border-orange-900/60 hover:border-orange-500 text-start bg-orange-50/40 dark:bg-orange-950/20 min-w-0"
                  >
                    <p className="text-xs font-bold text-slate-950 dark:text-white truncate">
                      {h.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {h.note}
                    </p>
                  </button>
                ))}

                {searchMatches.ciphers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveCipherId(c.id);
                      openToolEntry(
                        SECURITY_TOOLS.find((tItem) => tItem.workbench === 'cipher-suite') ??
                          SECURITY_TOOLS[0]
                      );
                    }}
                    className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 hover:border-indigo-500 text-start bg-indigo-50/40 dark:bg-indigo-950/20 min-w-0"
                  >
                    <p className="text-xs font-bold text-slate-950 dark:text-white truncate">
                      {c.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {c.description}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: PICK YOUR STARTING POINT (8 PERSONAS) */}
      <section className="space-y-5">
        <div className="text-center space-y-1.5">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-indigo-600 dark:text-indigo-400">
            {ss.startingEyebrow}
          </p>
          <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            {ss.startingHeading}
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {SECURITY_PERSONAS.map((persona) => {
            const active = persona.id === selectedPersona;
            const pText = ss.personas[persona.id];
            return (
              <button
                key={persona.id}
                type="button"
                onClick={() => setSelectedPersona(persona.id)}
                className={`p-3.5 rounded-2xl border text-center flex flex-col items-center justify-center gap-2 transition-colors min-w-0 ${
                  active
                    ? persona.borderClass
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${persona.accentBg}`}>
                  {PERSONA_ICON_MAP[persona.id]}
                </span>
                <div className="space-y-0.5 min-w-0 w-full">
                  <p className={`text-xs font-bold truncate ${active ? persona.accentText : 'text-slate-900 dark:text-slate-100'}`}>
                    {pText.label}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
                    {pText.tagline}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Persona Curated Strip */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-start">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
            {ss.recommendedFor}{' '}
            <span className={activePersonaDef.accentText}>{ss.personas[activePersonaDef.id].label}</span>:
          </div>
          <div className="flex flex-wrap gap-2">
            {personaTools.map((toolItem) => (
              <button
                key={toolItem.id}
                type="button"
                onClick={() => openToolEntry(toolItem)}
                className="min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-400 text-slate-800 dark:text-slate-200 transition-colors"
              >
                {getToolTitle(toolItem)}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: MOST USED TOOLS (8-CARD GRID) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-slate-950 dark:text-white">{ss.mostUsedHeading}</h3>
          <button
            type="button"
            onClick={() => openDirectoryWith('tools', 'all')}
            className="text-xs sm:text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
          >
            {ss.allToolsCountBtn.replace('{count}', String(TOTAL_CATALOG_COUNT))}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {mostUsedTools.map((toolItem) => {
            const cardStyle = QUICK_CARD_STYLE[toolItem.id] ?? {
              bg: 'bg-slate-800 text-white',
              icon: <Shield className="w-4 h-4" />,
            };
            return (
              <button
                key={toolItem.id}
                type="button"
                onClick={() => openToolEntry(toolItem)}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-indigo-400 text-start flex items-start gap-3 transition-colors group min-w-0"
              >
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${cardStyle.bg}`}>
                  {cardStyle.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-950 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-amber-400 transition-colors">
                    {getToolTitle(toolItem)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {getToolSubtitle(toolItem)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>{ss.tipPrefix}</span>
            <kbd className="px-1.5 py-0.5 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              /
            </kbd>
            <span>{ss.tipSuffix}</span>
          </div>
          <span>{ss.browserNativeFooter}</span>
        </div>
      </section>

      {/* SECTION 4: EXPANDABLE FULL CATALOG DIRECTORY (TOOLS / 60 HASHES / 174 CIPHERS / 7 ENCODINGS) */}
      <section ref={directoryRef} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                {
                  id: 'tools',
                  label: ss.directoryTabs.tools.replace('{count}', String(SECURITY_TOOLS.length)),
                },
                {
                  id: 'hashes',
                  label: ss.directoryTabs.hashes.replace('{count}', String(HASH_ALGORITHMS.length)),
                },
                {
                  id: 'ciphers',
                  label: ss.directoryTabs.ciphers.replace('{count}', String(CIPHER_VARIANTS.length)),
                },
                {
                  id: 'encodings',
                  label: ss.directoryTabs.encodings.replace('{count}', String(ENCODING_LIST.length)),
                },
              ] as const
            ).map((tItem) => (
              <button
                key={tItem.id}
                type="button"
                onClick={() => {
                  setDirectoryTab(tItem.id);
                  setDirectoryOpen(true);
                }}
                className={`min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                  directoryOpen && directoryTab === tItem.id
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                {tItem.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setDirectoryOpen((prev) => !prev)}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline self-start sm:self-auto"
          >
            {directoryOpen ? ss.collapseDirectory : ss.expandDirectory}
          </button>
        </div>

        {directoryOpen && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            {directoryTab === 'tools' && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'decrypt', 'encrypt', 'hash', 'encode', 'devtools', 'files'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDirectoryCatFilter(cat)}
                        className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg border ${
                          directoryCatFilter === cat
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cat === 'all' ? t.common.all : ss.categoryCards[cat].title}
                      </button>
                    )
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {SECURITY_TOOLS.filter(
                    (item) => directoryCatFilter === 'all' || item.category === directoryCatFilter
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openToolEntry(item)}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-start transition-colors min-w-0"
                    >
                      <p className="text-sm font-bold text-slate-950 dark:text-white truncate">
                        {getToolTitle(item)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {getToolSubtitle(item)}
                      </p>
                    </button>
                  ))}
                </div>
              </>
            )}

            {directoryTab === 'hashes' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                {HASH_ALGORITHMS.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setActiveHashId(h.id);
                      openToolEntry(
                        SECURITY_TOOLS.find((tItem) => tItem.workbench === 'hash-generator') ??
                          SECURITY_TOOLS[0]
                      );
                    }}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-400 text-start min-w-0"
                  >
                    <p className="text-xs font-bold text-slate-950 dark:text-white truncate">
                      {h.label}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {h.bits}-bit · {h.family}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {directoryTab === 'ciphers' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[460px] overflow-y-auto pe-1">
                {CIPHER_VARIANTS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveCipherId(c.id);
                      openToolEntry(
                        SECURITY_TOOLS.find((tItem) => tItem.workbench === 'cipher-suite') ??
                          SECURITY_TOOLS[0]
                      );
                    }}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-start min-w-0"
                  >
                    <p className="text-xs font-bold font-mono text-slate-950 dark:text-white truncate">
                      {c.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {c.description}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {directoryTab === 'encodings' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {ENCODING_LIST.map((enc) => (
                  <button
                    key={enc.id}
                    type="button"
                    onClick={() => {
                      setActiveEncodingId(enc.id);
                      openToolEntry(
                        SECURITY_TOOLS.find((tItem) => tItem.workbench === 'encode-decode') ??
                          SECURITY_TOOLS[0]
                      );
                    }}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 text-start min-w-0"
                  >
                    <p className="text-sm font-bold text-slate-950 dark:text-white truncate">
                      {getEncLabel(enc)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {getEncDesc(enc)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
