import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Binary,
  Calculator,
  Clock,
  Code2,
  FileCode2,
  Globe,
  KeyRound,
  Pin,
  QrCode,
  Search,
  Server,
  Sparkles,
  Type,
  Wand2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  CODE_TRANSFORMS,
  DEV_CATEGORIES,
  DEV_TOOLS,
  TRANSFORM_GROUP_LABELS,
  detectDeveloperInput,
  type DevCategoryId,
  type DevToolEntry,
  type DevToolId,
  type TransformId,
  type TransformSourceGroup,
} from '../core/developerCatalog';
import { computeSmartQuickPreview, SMART_SAMPLES } from '../core/developerSmartPreview';
import { DevCopyButton } from '../components/DeveloperTransformWorkbench';
import { DeveloperWorkbenchRouter } from '../components/DeveloperWorkbenchRouter';
import { useI18n } from '../i18n';

interface DeveloperStudioScreenProps {
  isOnline?: boolean;
}

const STORAGE_KEY = 'fikralab.developerStudio.state.v1';

interface PersistedDevState {
  activeToolId?: DevToolId;
  activeTransformId?: TransformId;
  sharedInput?: string;
  smartInput?: string;
  recentToolIds?: DevToolId[];
  pinnedToolIds?: DevToolId[];
}

function loadPersistedDevState(): PersistedDevState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PersistedDevState;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const CATEGORY_ICON: Record<DevCategoryId, typeof Code2> = {
  transforms: FileCode2,
  crypto: KeyRound,
  converters: Binary,
  web: Globe,
  media: QrCode,
  devops: Server,
  math: Calculator,
  text: Type,
};

const SOURCE_GROUPS: TransformSourceGroup[] = [
  'svg',
  'html',
  'json',
  'json-schema',
  'css',
  'javascript',
  'graphql',
  'jsonld',
  'typescript',
  'flow',
  'others',
];

const SHARED_SCRATCHPAD_TOOL_IDS = new Set<DevToolId>([
  'hash-text',
  'bcrypt',
  'encrypt-decrypt',
  'hmac-generator',
  'password-strength',
  'base64-string',
  'case-converter',
  'nato-alphabet',
  'text-to-binary',
  'text-to-unicode',
  'list-converter',
  'url-encoder',
  'html-entities',
  'slugify',
  'email-normalizer',
  'text-statistics',
  'string-obfuscator',
  'numeronym-generator',
  'ascii-art',
]);

export function DeveloperStudioScreen({ isOnline = true }: DeveloperStudioScreenProps) {
  const { t } = useI18n();
  const ds = t.developerStudio;
  const ui = ds.ui;

  const initialPersisted = useMemo(() => loadPersistedDevState(), []);

  const [browserOnline, setBrowserOnline] = useState<boolean>(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return isOnline;
  });

  useEffect(() => {
    setBrowserOnline(typeof navigator !== 'undefined' ? isOnline && navigator.onLine : isOnline);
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

  const [activeToolId, setActiveToolId] = useState<DevToolId | null>(null);
  const [activeTransformId, setActiveTransformId] = useState<TransformId>(
    initialPersisted.activeTransformId && CODE_TRANSFORMS.some((x) => x.id === initialPersisted.activeTransformId)
      ? initialPersisted.activeTransformId
      : 'json-to-typescript'
  );
  const [sharedInput, setSharedInput] = useState<string>(initialPersisted.sharedInput ?? '');
  const [smartInput, setSmartInput] = useState<string>(initialPersisted.smartInput ?? '');
  const [launchSeed, setLaunchSeed] = useState<{ token: number; value: string } | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<DevCategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showTransformTree, setShowTransformTree] = useState(false);

  const [recentToolIds, setRecentToolIds] = useState<DevToolId[]>(
    Array.isArray(initialPersisted.recentToolIds) ? initialPersisted.recentToolIds : []
  );
  const [pinnedToolIds, setPinnedToolIds] = useState<DevToolId[]>(
    Array.isArray(initialPersisted.pinnedToolIds)
      ? initialPersisted.pinnedToolIds
      : ['code-transforms', 'jwt-parser', 'regex-tester', 'docker-run-compose', 'sql-prettify']
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const payload: PersistedDevState = {
        activeToolId: activeToolId ?? undefined,
        activeTransformId,
        sharedInput: sharedInput.slice(0, 12000),
        smartInput: smartInput.slice(0, 12000),
        recentToolIds,
        pinnedToolIds,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // storage full or private mode
    }
  }, [activeToolId, activeTransformId, sharedInput, smartInput, recentToolIds, pinnedToolIds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === '/' && !inEditable && !activeToolId) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && searchQuery && !inEditable) {
        setSearchQuery('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeToolId, searchQuery]);

  const activeTool: DevToolEntry | null = useMemo(
    () => (activeToolId ? DEV_TOOLS.find((item) => item.id === activeToolId) ?? null : null),
    [activeToolId]
  );

  const openTool = (id: DevToolId, transformId?: TransformId, carryText?: string) => {
    if (transformId) setActiveTransformId(transformId);
    if (carryText !== undefined && carryText.trim()) {
      setLaunchSeed({ token: Date.now(), value: carryText });
      if (SHARED_SCRATCHPAD_TOOL_IDS.has(id)) {
        setSharedInput(carryText);
      }
    } else {
      setLaunchSeed(null);
    }
    setActiveToolId(id);
    setRecentToolIds((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 8));
  };

  const togglePin = (id: DevToolId) => {
    setPinnedToolIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev].slice(0, 10)));
  };

  const smartMatches = useMemo(() => detectDeveloperInput(smartInput), [smartInput]);
  const smartPreview = useMemo(
    () => computeSmartQuickPreview(smartInput, smartMatches[0]),
    [smartInput, smartMatches]
  );

  const getLocalizedToolTitle = (tool: DevToolEntry) => ds.tools[tool.id]?.title ?? tool.title;
  const getLocalizedToolSubtitle = (tool: DevToolEntry) => ds.tools[tool.id]?.subtitle ?? tool.subtitle;

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return DEV_TOOLS.filter((tool) => {
      if (selectedCategory !== 'all' && tool.category !== selectedCategory) return false;
      if (!q) return true;
      const locTitle = getLocalizedToolTitle(tool).toLowerCase();
      const locSub = getLocalizedToolSubtitle(tool).toLowerCase();
      return (
        locTitle.includes(q) ||
        locSub.includes(q) ||
        tool.id.toLowerCase().includes(q) ||
        tool.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory, searchQuery, ds.tools]);

  const matchingTransforms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return CODE_TRANSFORMS.filter(
      (tr) =>
        tr.title.toLowerCase().includes(q) ||
        tr.sourceLabel.toLowerCase().includes(q) ||
        tr.targetLabel.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const pinnedTools = useMemo(
    () => pinnedToolIds.map((id) => DEV_TOOLS.find((x) => x.id === id)).filter((x): x is DevToolEntry => Boolean(x)),
    [pinnedToolIds]
  );

  const recentTools = useMemo(
    () => recentToolIds.map((id) => DEV_TOOLS.find((x) => x.id === id)).filter((x): x is DevToolEntry => Boolean(x)),
    [recentToolIds]
  );

  // -------------------------------------------------------------------------
  // ACTIVE WORKBENCH VIEW
  // -------------------------------------------------------------------------
  if (activeTool) {
    const Icon = CATEGORY_ICON[activeTool.category] ?? Code2;
    const isPinned = pinnedToolIds.includes(activeTool.id);
    const usesScratchpad = SHARED_SCRATCHPAD_TOOL_IDS.has(activeTool.id);

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="max-w-7xl mx-auto space-y-4">
          {/* Header Breadcrumb */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveToolId(null)}
                className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-400 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                <span>{ds.backToHub}</span>
              </button>
              <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  {getLocalizedToolTitle(activeTool)}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {getLocalizedToolSubtitle(activeTool)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!browserOnline && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  <WifiOff className="w-3.5 h-3.5" />
                  {ds.offlineActive}
                </span>
              )}
              <button
                type="button"
                onClick={() => togglePin(activeTool.id)}
                className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  isPinned
                    ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
                <span>{isPinned ? ui.pinned : ui.pinTool}</span>
              </button>
            </div>
          </div>

          {usesScratchpad && sharedInput.trim().length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300">
              <span>{ds.carriedInputBanner}</span>
              <button
                type="button"
                onClick={() => setSharedInput('')}
                className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
              >
                {ds.clearScratchpad}
              </button>
            </div>
          )}

          <DeveloperWorkbenchRouter
            tool={activeTool}
            activeTransformId={activeTransformId}
            onSelectTransform={setActiveTransformId}
            sharedInput={sharedInput}
            onSharedInputChange={setSharedInput}
            launchSeed={launchSeed}
          />
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // STUDIO HUB VIEW
  // -------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Studio Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <Code2 className="w-4 h-4 shrink-0" />
              <span>{ds.kicker}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
              {ds.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              {ds.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!browserOnline && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                <WifiOff className="w-3.5 h-3.5" />
                {ds.offlineActive}
              </span>
            )}
            <button
              type="button"
              onClick={() => openTool('code-transforms', activeTransformId)}
              className="inline-flex items-center gap-2 min-h-[44px] sm:min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors whitespace-nowrap"
            >
              <FileCode2 className="w-4 h-4 shrink-0" />
              <span>{ds.openTransformStudioBtn}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
            </button>
          </div>
        </div>

        {/* Smart Detector + Search Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Smart Input Auto-Detector with Instant Preview */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-xs font-semibold text-slate-900 dark:text-white">{ds.smartDetectTitle}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400 hidden sm:inline">{ds.smartSampleLabel}</span>
                {SMART_SAMPLES.map((smp) => (
                  <button
                    key={smp.id}
                    type="button"
                    onClick={() => setSmartInput(smp.value)}
                    className="px-2 py-1 text-[11px] font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-400 text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    {smp.label}
                  </button>
                ))}
                {smartInput && (
                  <button
                    type="button"
                    onClick={() => setSmartInput('')}
                    className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {ui.clear}
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={3}
              dir="ltr"
              value={smartInput}
              onChange={(e) => setSmartInput(e.target.value)}
              placeholder={ds.smartDetectPlaceholder}
              className="w-full p-2.5 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500 resize-y"
            />

            {smartMatches.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  {smartMatches.map((m, idx) => {
                    const targetTool = DEV_TOOLS.find((item) => item.id === m.toolId);
                    const trDef = m.transformId ? CODE_TRANSFORMS.find((tr) => tr.id === m.transformId) : undefined;
                    return (
                      <button
                        key={`${m.toolId}-${idx}`}
                        type="button"
                        onClick={() => openTool(m.toolId, m.transformId, smartInput)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-800 dark:text-amber-300 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>{ds.smartDetectReasons[m.reasonKey] ?? m.detail}:</span>
                        <span>{trDef ? trDef.title : (targetTool ? getLocalizedToolTitle(targetTool) : m.toolId)}</span>
                        <ArrowRight className="w-3 h-3 rtl:rotate-180 shrink-0" />
                      </button>
                    );
                  })}
                </div>

                {smartPreview && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {ds.smartPreviewLabel} · <span className="font-mono text-amber-600 dark:text-amber-400">{smartPreview.title}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <DevCopyButton value={smartPreview.copyValue} />
                        <button
                          type="button"
                          onClick={() => openTool(smartMatches[0].toolId, smartMatches[0].transformId, smartInput)}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors"
                        >
                          <span>{ds.openWithInputBtn}</span>
                          <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                        </button>
                      </div>
                    </div>
                    <pre
                      dir="ltr"
                      className="font-mono text-[11px] leading-relaxed text-slate-800 dark:text-emerald-300 max-h-36 overflow-auto whitespace-pre-wrap break-words"
                    >
                      {smartPreview.preview}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Search & Clean Tabular Summary */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={ds.searchPlaceholder}
                  className="w-full min-h-[44px] ps-9 pe-10 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={ui.clear}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-block absolute end-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono rounded border border-slate-300 dark:border-slate-700 text-slate-400">
                    /
                  </kbd>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {ds.offlineReadyNote}
              </p>
            </div>

            {/* Unboxed Tabular Summary Strip */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {CODE_TRANSFORMS.length}
                </span>
                <span className="text-slate-500 dark:text-slate-400">{ds.statsTransforms}</span>
              </div>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {DEV_TOOLS.length}
                </span>
                <span className="text-slate-500 dark:text-slate-400">{ds.statsUtilities}</span>
              </div>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  100%
                </span>
                <span className="text-slate-500 dark:text-slate-400">{ds.statsOffline}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Polyglot Code Transforms Explorer (Expandable 11-Group x 64 Matrix) */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">{ds.transformMatrixTitle}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{ds.transformMatrixSubtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowTransformTree((v) => !v)}
              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-400 transition-colors shrink-0"
            >
              {showTransformTree ? ds.collapseTransforms : ds.expandTransforms}
            </button>
          </div>

          <div
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 ${
              showTransformTree ? '' : 'max-h-[260px] overflow-hidden'
            }`}
          >
            {SOURCE_GROUPS.map((grp) => {
              const items = CODE_TRANSFORMS.filter((tr) => tr.group === grp);
              return (
                <div
                  key={grp}
                  className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {TRANSFORM_GROUP_LABELS[grp]}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">{items.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {items.map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => openTool('code-transforms', tr.id, smartInput || undefined)}
                        className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-500 text-slate-700 dark:text-slate-300 transition-colors"
                      >
                        {tr.targetLabel}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pinned & Recent Quick Access */}
        {!searchQuery.trim() && selectedCategory === 'all' && (pinnedTools.length > 0 || recentTools.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {pinnedTools.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <Pin className="w-3.5 h-3.5 text-amber-500" />
                  <span>{ds.pinnedTitle}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {pinnedTools.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => openTool(tool.id, tool.transformPresetId)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-400 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                    >
                      {getLocalizedToolTitle(tool)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {recentTools.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  <span>{ds.recentTitle}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentTools.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => openTool(tool.id, tool.transformPresetId)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-400 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                    >
                      {getLocalizedToolTitle(tool)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Matching 64-Transform Quick Results when Searching */}
        {matchingTransforms.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2">
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              {ds.matchingTransformsLabel} (<span className="font-mono tabular-nums">{matchingTransforms.length}</span>)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {matchingTransforms.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => openTool('code-transforms', tr.id)}
                  className="min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium border border-amber-500/30 bg-white dark:bg-slate-900 hover:border-amber-500 text-slate-800 dark:text-slate-200 transition-colors"
                >
                  {tr.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Category Filter Bar (Scrollable on Mobile, Wrapping on Tablet/Laptop) */}
        <div className="flex overflow-x-auto sm:flex-wrap gap-2 pb-1">
          {DEV_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[40px] sm:min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-amber-500 border-slate-900 dark:border-amber-500 text-white dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                }`}
              >
                {ds.categories[cat.id] ?? cat.label}
              </button>
            );
          })}
        </div>

        {/* All Tools Grid */}
        {filteredTools.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
            {ds.noMatches}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredTools.map((tool) => {
              const Icon = CATEGORY_ICON[tool.category] ?? Code2;
              const isPinned = pinnedToolIds.includes(tool.id);
              return (
                <div
                  key={tool.id}
                  className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-400 dark:hover:border-amber-500/70 p-4 flex flex-col justify-between gap-3 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => openTool(tool.id, tool.transformPresetId)}
                    className="text-start flex-1 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-400 truncate">
                        {ds.categories[tool.category]}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                        {getLocalizedToolTitle(tool)}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {getLocalizedToolSubtitle(tool)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => openTool(tool.id, tool.transformPresetId)}
                      className="min-h-[32px] text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>{ds.openToolBtn}</span>
                      <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePin(tool.id)}
                      aria-label={isPinned ? ui.pinned : ui.pinTool}
                      className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        isPinned ? 'text-amber-500' : 'text-slate-400'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
