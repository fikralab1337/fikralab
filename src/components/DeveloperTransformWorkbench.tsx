import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  Eye,
  FileCode2,
  Printer,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  CODE_TRANSFORMS,
  TRANSFORM_GROUP_LABELS,
  type CodeTransformDef,
  type TransformId,
  type TransformSourceGroup,
} from '../core/developerCatalog';
import { jsonToXmlString, runCodeTransform } from '../core/developerTransforms';
import { sanitizeHtmlMarkup } from '../core/imageEngine';
import { useI18n } from '../i18n';

export function downloadDevFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function DevCopyButton({ value, label }: { value: string; label?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!value}
      className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-amber-400 text-slate-700 dark:text-slate-200 disabled:opacity-40 transition-colors shrink-0"
    >
      {copied ? (
        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <Copy className="w-3.5 h-3.5" />
      )}
      <span>{copied ? t.developerStudio.ui.copied : (label ?? t.developerStudio.ui.copy)}</span>
    </button>
  );
}

interface TransformWorkbenchProps {
  activeTransformId: TransformId;
  onSelectTransform: (id: TransformId) => void;
  presetOnly?: boolean;
  isJsonToXmlMode?: boolean;
  launchSeed?: { token: number; value: string } | null;
}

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

export function DeveloperTransformWorkbench({
  activeTransformId,
  onSelectTransform,
  presetOnly = false,
  isJsonToXmlMode = false,
  launchSeed = null,
}: TransformWorkbenchProps) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;

  const activeDef: CodeTransformDef = useMemo(
    () => CODE_TRANSFORMS.find((x) => x.id === activeTransformId) ?? CODE_TRANSFORMS[0],
    [activeTransformId]
  );

  const [selectedGroup, setSelectedGroup] = useState<TransformSourceGroup>(activeDef.group);
  const [filterText, setFilterText] = useState('');
  const [input, setInput] = useState<string>(() => {
    if (launchSeed?.value) return launchSeed.value;
    return isJsonToXmlMode
      ? '{\n  "workspace": {\n    "@name": "FikraLab",\n    "service": {\n      "title": "Developer Studio",\n      "port": 3000\n    }\n  }\n}'
      : activeDef.sampleInput;
  });
  const [showMarkdownPreview, setShowMarkdownPreview] = useState(activeTransformId === 'markdown-to-html');
  const previewFrameRef = useRef<HTMLIFrameElement | null>(null);
  const consumedSeedTokenRef = useRef<number | null>(launchSeed?.token ?? null);

  useEffect(() => {
    setSelectedGroup(activeDef.group);
    setShowMarkdownPreview(activeDef.id === 'markdown-to-html');
    if (launchSeed && launchSeed.token !== consumedSeedTokenRef.current) {
      consumedSeedTokenRef.current = launchSeed.token;
      setInput(launchSeed.value);
      return;
    }
    if (!isJsonToXmlMode && !launchSeed) {
      setInput(activeDef.sampleInput);
    }
  }, [activeDef, isJsonToXmlMode, launchSeed]);

  const groupTransforms = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (q) {
      return CODE_TRANSFORMS.filter(
        (tr) =>
          tr.title.toLowerCase().includes(q) ||
          tr.sourceLabel.toLowerCase().includes(q) ||
          tr.targetLabel.toLowerCase().includes(q)
      );
    }
    return CODE_TRANSFORMS.filter((tr) => tr.group === selectedGroup);
  }, [selectedGroup, filterText]);

  const result = useMemo(() => {
    if (!input.trim()) return { output: '', error: '' };
    try {
      if (isJsonToXmlMode) {
        const parsed = JSON.parse(input);
        return {
          output: `<?xml version="1.0" encoding="UTF-8"?>\n${jsonToXmlString(parsed, 'root')}`,
          error: '',
        };
      }
      return { output: runCodeTransform(activeDef.id, input), error: '' };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }, [input, activeDef.id, isJsonToXmlMode]);

  const markdownPrintableDoc = useMemo(() => {
    if (activeDef.id !== 'markdown-to-html' || !result.output) return '';
    const safeBodyHtml = sanitizeHtmlMarkup(result.output);
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Markdown Export</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; color: #0f172a; padding: 24px; max-width: 780px; margin: 0 auto; }
  pre, code { font-family: ui-monospace, SFMono-Regular, monospace; background: #f1f5f9; border-radius: 6px; }
  pre { padding: 12px 14px; overflow-x: auto; }
  code { padding: 2px 5px; }
  h1, h2, h3 { color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
  blockquote { border-left: 3px solid #f59e0b; margin: 0; padding-left: 14px; color: #475569; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
</style>
</head>
<body>${safeBodyHtml}</body>
</html>`;
  }, [activeDef.id, result.output]);

  const handlePrintPdf = () => {
    if (!previewFrameRef.current?.contentWindow) return;
    try {
      previewFrameRef.current.contentWindow.focus();
      previewFrameRef.current.contentWindow.print();
    } catch {
      downloadDevFile('markdown-export.html', markdownPrintableDoc, 'text/html;charset=utf-8');
    }
  };

  return (
    <div className="space-y-4">
      {!presetOnly && !isJsonToXmlMode && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                {ui.transformCatalogLabel}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums">{CODE_TRANSFORMS.length}</span> {ui.transformsAvailable}
              </div>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={ui.filterTransformsPlaceholder}
                className="w-full min-h-[38px] ps-8 pe-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Source groups */}
          <div className="flex overflow-x-auto sm:flex-wrap gap-1.5 pb-1">
            {SOURCE_GROUPS.map((grp) => {
              const count = CODE_TRANSFORMS.filter((tr) => tr.group === grp).length;
              const isSelected = !filterText.trim() && selectedGroup === grp;
              return (
                <button
                  key={grp}
                  type="button"
                  onClick={() => {
                    setFilterText('');
                    setSelectedGroup(grp);
                    const first = CODE_TRANSFORMS.find((tr) => tr.group === grp);
                    if (first) onSelectTransform(first.id);
                  }}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-amber-500 border-amber-500 text-slate-950 font-semibold'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                  }`}
                >
                  {TRANSFORM_GROUP_LABELS[grp]} <span className="opacity-70 font-mono tabular-nums">({count})</span>
                </button>
              );
            })}
          </div>

          {/* Target conversions */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
            {groupTransforms.map((tr) => {
              const active = tr.id === activeDef.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => onSelectTransform(tr.id)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs border transition-colors ${
                    active
                      ? 'bg-slate-900 dark:bg-amber-400/15 border-slate-900 dark:border-amber-400 text-white dark:text-amber-300 font-semibold'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                  }`}
                >
                  {filterText.trim() ? tr.title : `→ ${tr.targetLabel}`}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Transform Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {isJsonToXmlMode ? 'JSON to XML' : activeDef.title}
          </span>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
            .{isJsonToXmlMode ? 'xml' : activeDef.outputExt}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setInput(
                isJsonToXmlMode
                  ? '{\n  "workspace": {\n    "@name": "FikraLab",\n    "service": {\n      "title": "Developer Studio",\n      "port": 3000\n    }\n  }\n}'
                  : activeDef.sampleInput
              )
            }
            className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-amber-400 text-slate-700 dark:text-slate-200 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{ui.loadSample}</span>
          </button>

          {!isJsonToXmlMode && ['json-to-yaml', 'yaml-to-json', 'json-to-toml', 'toml-to-json', 'yaml-to-toml', 'toml-to-yaml'].includes(activeDef.id) && (
            <button
              type="button"
              onClick={() => {
                const swapMap: Partial<Record<TransformId, TransformId>> = {
                  'json-to-yaml': 'yaml-to-json',
                  'yaml-to-json': 'json-to-yaml',
                  'json-to-toml': 'toml-to-json',
                  'toml-to-json': 'json-to-toml',
                  'yaml-to-toml': 'toml-to-yaml',
                  'toml-to-yaml': 'yaml-to-toml',
                };
                const target = swapMap[activeDef.id];
                if (target) {
                  if (result.output) setInput(result.output);
                  onSelectTransform(target);
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-amber-400 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{ui.swapDirection}</span>
            </button>
          )}

          {activeDef.id === 'markdown-to-html' && (
            <>
              <button
                type="button"
                onClick={() => setShowMarkdownPreview((v) => !v)}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  showMarkdownPreview
                    ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{ui.livePreview}</span>
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                disabled={!result.output}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-amber-400 text-slate-700 dark:text-slate-200 disabled:opacity-40 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{ui.printPdf}</span>
              </button>
            </>
          )}

          <DevCopyButton value={result.output} />
          <button
            type="button"
            disabled={!result.output}
            onClick={() =>
              downloadDevFile(
                isJsonToXmlMode ? 'converted.xml' : `${activeDef.id}.${activeDef.outputExt}`,
                activeDef.id === 'markdown-to-html' ? sanitizeHtmlMarkup(result.output) : result.output
              )
            }
            className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-amber-400 text-slate-700 dark:text-slate-200 disabled:opacity-40 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{ui.download}</span>
          </button>
        </div>
      </div>

      {/* Dual Pane Workspace */}
      <div className={`grid grid-cols-1 ${showMarkdownPreview && activeDef.id === 'markdown-to-html' ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} gap-4`}>
        {/* Input */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {ui.inputLabel} ({isJsonToXmlMode ? 'JSON' : activeDef.sourceLabel})
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {input.length} {ui.chars}
            </span>
          </div>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            dir="ltr"
            className="w-full flex-1 h-56 sm:h-72 lg:h-[390px] p-3.5 font-mono text-xs leading-relaxed bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none resize-y"
            placeholder={ui.pasteCodePlaceholder}
          />
        </div>

        {/* Output */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {ui.outputLabel} ({isJsonToXmlMode ? 'XML' : activeDef.targetLabel})
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {result.output.length} {ui.chars}
            </span>
          </div>
          {result.error ? (
            <div className="p-4 text-xs font-mono text-rose-600 dark:text-rose-400 bg-rose-50/60 dark:bg-rose-950/30 flex-1 overflow-auto">
              {result.error}
            </div>
          ) : (
            <textarea
              readOnly
              value={result.output}
              spellCheck={false}
              dir="ltr"
              className="w-full flex-1 h-56 sm:h-72 lg:h-[390px] p-3.5 font-mono text-xs leading-relaxed bg-slate-50/40 dark:bg-slate-950/40 text-slate-900 dark:text-emerald-300 focus:outline-none resize-y"
            />
          )}
        </div>

        {/* Rendered Markdown Preview + Print target */}
        {activeDef.id === 'markdown-to-html' && (
          <div className={`${showMarkdownPreview ? 'flex' : 'hidden'} rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex-col`}>
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{ui.livePreview}</span>
            </div>
            <iframe
              ref={previewFrameRef}
              title="Markdown HTML Preview"
              sandbox="allow-modals"
              srcDoc={markdownPrintableDoc}
              className="w-full flex-1 min-h-[380px] bg-white"
            />
          </div>
        )}
      </div>
    </div>
  );
}
