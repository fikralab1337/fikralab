import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Hash,
  KeyRound,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Unlock,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  CIPHER_VARIANTS,
  ENCODING_LIST,
  HASH_ALGORITHMS,
  type CipherBaseAlgorithm,
  type EncodingDef,
  type SecurityToolEntry,
} from '../core/securityCatalog';
import {
  analyzeAndLookupHash,
  analyzeEmailHeaders,
  calculateStringMetrics,
  computeHashDigest,
  computeHmacDigest,
  computeSshFingerprint,
  convertK8sSecretYaml,
  convertPfxToPem,
  decodeCiscoType7,
  decodeJwtToken,
  decodeX509CertificatePem,
  decryptPgpMessage,
  detectCsvDelimiter,
  embedTextInImageFile,
  encodeCiscoType7,
  encryptPgpMessage,
  extractTextFromImageFile,
  generateHtpasswdLine,
  generatePgpKeyPair,
  generateRandomSecret,
  generateSampleCarrierPngFile,
  generateSampleX509CertificatePem,
  getImageStegoCapacityBytes,
  inspectInvisibleCharacters,
  inspectOrDecryptSops,
  parseCsvGrid,
  peelCtfChain,
  playMorseAudio,
  repairGarbledMojibake,
  runAnsibleVault,
  runCipherOperation,
  runEncoding,
  runJasypt,
  serializeCsvGrid,
  signJwtHs256,
  testHtaccessRules,
  verifyJwtHmac,
} from '../core/securityEngine';
import { useI18n } from '../i18n';

const CUSTOM_RAINBOW_KEY = 'fikralab.securityStudio.customWords.v1';

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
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

export function CopyButton({ value, label }: { value: string; label?: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard blocked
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
      <span>{copied ? wb.copied : (label ?? wb.copy)}</span>
    </button>
  );
}

interface WorkbenchProps {
  tool: SecurityToolEntry;
  sharedInput: string;
  onSharedInputChange: (val: string) => void;
  activeHashId: string;
  onActiveHashChange: (id: string) => void;
  activeCipherId: string;
  onActiveCipherChange: (id: string) => void;
  activeEncodingId: EncodingDef['id'];
  onActiveEncodingChange: (id: EncodingDef['id']) => void;
}

export function SecurityWorkbench({
  tool,
  sharedInput,
  onSharedInputChange,
  activeHashId,
  onActiveHashChange,
  activeCipherId,
  onActiveCipherChange,
  activeEncodingId,
  onActiveEncodingChange,
}: WorkbenchProps) {
  switch (tool.workbench) {
    case 'hash-generator':
      return (
        <HashGeneratorBench
          sharedInput={sharedInput}
          onSharedInputChange={onSharedInputChange}
          activeHashId={activeHashId}
          onActiveHashChange={onActiveHashChange}
        />
      );
    case 'hash-lookup':
      return (
        <HashLookupBench
          presetAlgo={tool.presetId}
          initialHash={sharedInput}
        />
      );
    case 'cipher-suite':
      return (
        <CipherSuiteBench
          sharedInput={sharedInput}
          onSharedInputChange={onSharedInputChange}
          activeCipherId={activeCipherId}
          onActiveCipherChange={onActiveCipherChange}
          defaultDirection={tool.category === 'decrypt' ? 'decrypt' : 'encrypt'}
        />
      );
    case 'encode-decode':
      return (
        <EncodingBench
          sharedInput={sharedInput}
          onSharedInputChange={onSharedInputChange}
          activeEncodingId={activeEncodingId}
          onActiveEncodingChange={onActiveEncodingChange}
          defaultDirection={tool.id.includes('decode') ? 'decode' : 'encode'}
        />
      );
    case 'ctf-chain':
      return <CtfChainBench sharedInput={sharedInput} onSharedInputChange={onSharedInputChange} />;
    case 'pgp-suite':
      return (
        <PgpSuiteBench
          defaultTab={(tool.presetId as 'encrypt' | 'decrypt' | 'keygen') || 'encrypt'}
          sharedInput={sharedInput}
        />
      );
    case 'jasypt':
      return <JasyptBench sharedInput={sharedInput} />;
    case 'ansible-vault':
      return <AnsibleVaultBench sharedInput={sharedInput} />;
    case 'sops':
      return <SopsBench sharedInput={sharedInput} />;
    case 'pfx-pem':
      return <PfxPemBench />;
    case 'cisco-type7':
      return <CiscoType7Bench sharedInput={sharedInput} />;
    case 'jwt-decoder':
      return <JwtDecoderBench sharedInput={sharedInput} />;
    case 'hmac-generator':
      return <HmacGeneratorBench sharedInput={sharedInput} onSharedInputChange={onSharedInputChange} />;
    case 'k8s-secrets':
      return <K8sSecretsBench sharedInput={sharedInput} />;
    case 'cert-decoder':
      return <CertDecoderBench sharedInput={sharedInput} />;
    case 'ssh-fingerprint':
      return <SshFingerprintBench sharedInput={sharedInput} />;
    case 'htpasswd':
      return <HtpasswdBench />;
    case 'htaccess':
      return <HtaccessBench sharedInput={sharedInput} />;
    case 'csv-tools':
      return <CsvToolsBench sharedInput={sharedInput} />;
    case 'email-headers':
      return <EmailHeadersBench sharedInput={sharedInput} />;
    case 'steganography':
      return <SteganographyBench />;
    case 'invisible-chars':
      return <InvisibleCharsBench sharedInput={sharedInput} onSharedInputChange={onSharedInputChange} />;
    case 'fix-garbled':
      return <FixGarbledBench sharedInput={sharedInput} onSharedInputChange={onSharedInputChange} />;
    case 'string-size':
      return <StringSizeBench sharedInput={sharedInput} onSharedInputChange={onSharedInputChange} />;
  }
}

// ============================================================================
// 1. 60 HASH GENERATOR (TEXT STAYS INTACT ON SWITCH + RANDOM GENERATOR)
// ============================================================================

function HashGeneratorBench({
  sharedInput,
  onSharedInputChange,
  activeHashId,
  onActiveHashChange,
}: {
  sharedInput: string;
  onSharedInputChange: (v: string) => void;
  activeHashId: string;
  onActiveHashChange: (id: string) => void;
}) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const [algoFilter, setAlgoFilter] = useState('');
  const [compareTarget, setCompareTarget] = useState('');
  const [batchLines, setBatchLines] = useState(false);

  const selectedDef = HASH_ALGORITHMS.find((h) => h.id === activeHashId) ?? HASH_ALGORITHMS[0];

  const digest = useMemo(
    () => computeHashDigest(selectedDef.id, sharedInput),
    [selectedDef.id, sharedInput]
  );

  const metrics = useMemo(() => calculateStringMetrics(sharedInput), [sharedInput]);

  const batchResults = useMemo(() => {
    if (!batchLines) return [];
    return sharedInput
      .split(/\r?\n/)
      .slice(0, 100)
      .map((line) => ({ line, hex: computeHashDigest(selectedDef.id, line).hex }));
  }, [batchLines, selectedDef.id, sharedInput]);

  const filteredAlgos = useMemo(() => {
    const q = algoFilter.trim().toLowerCase();
    if (!q) return HASH_ALGORITHMS;
    return HASH_ALGORITHMS.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.family.toLowerCase().includes(q) ||
        a.note.toLowerCase().includes(q)
    );
  }, [algoFilter]);

  const matchesCompare =
    compareTarget.trim().length > 0 &&
    (compareTarget.trim().toLowerCase() === digest.hex ||
      compareTarget.trim() === digest.base64 ||
      (digest.formatted && compareTarget.trim().toLowerCase() === digest.formatted.toLowerCase()));

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-950 dark:text-white flex flex-wrap items-center gap-2">
              <Hash className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
              <span>{selectedDef.label}</span>
              <span className="text-xs font-mono font-normal text-slate-500 dark:text-slate-400">
                ({selectedDef.bits}-bit · {selectedDef.family})
              </span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {wb.hashCarryHint.replace('{count}', String(HASH_ALGORITHMS.length))}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSharedInputChange(generateRandomSecret(24, 'utf8'))}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-400 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <Wand2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{wb.randomTextBtn}</span>
            </button>
            <label className="inline-flex items-center gap-2 min-h-[36px] text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={batchLines}
                onChange={(e) => setBatchLines(e.target.checked)}
                className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              <span>{wb.hashEachLine}</span>
            </label>
          </div>
        </div>

        {/* Switcher across all 60 */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="text"
              value={algoFilter}
              onChange={(e) => setAlgoFilter(e.target.value)}
              placeholder={wb.filterHashesPlaceholder.replace('{count}', String(HASH_ALGORITHMS.length))}
              className="flex-1 min-h-[40px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {filteredAlgos.length}/{HASH_ALGORITHMS.length} {wb.algorithmsCount}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
            {filteredAlgos.map((alg) => {
              const active = alg.id === selectedDef.id;
              return (
                <button
                  key={alg.id}
                  type="button"
                  onClick={() => onActiveHashChange(alg.id)}
                  title={alg.note}
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400'
                  }`}
                >
                  {alg.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Input */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{wb.inputPreservedLabel}</span>
            <span className="font-mono tabular-nums">
              {metrics.codePoints} {wb.chars} · {metrics.shannonEntropy} bits
            </span>
          </div>
          <textarea
            rows={4}
            value={sharedInput}
            onChange={(e) => onSharedInputChange(e.target.value)}
            className="w-full px-3 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        {/* Outputs */}
        {!batchLines ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <OutputRow label="Hex (lowercase)" value={digest.hex} />
            <OutputRow label="Hex (UPPERCASE)" value={digest.hexUpper} />
            <OutputRow label="Base64" value={digest.base64} />
            <OutputRow
              label={digest.formatted ? 'Formatted Output' : 'Binary'}
              value={digest.formatted ?? digest.binary.slice(0, 96) + (digest.binary.length > 96 ? '...' : '')}
            />
          </div>
        ) : (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-medium">
              <span>{selectedDef.label}</span>
              <CopyButton value={batchResults.map((r) => `${r.hex}  ${r.line}`).join('\n')} label={wb.copyAll} />
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 font-mono text-xs">
              {batchResults.map((r, i) => (
                <div key={i} className="px-3 py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400 truncate max-w-[35%]">{r.line || '—'}</span>
                  <span className="text-slate-900 dark:text-slate-100 break-all text-end">{r.hex}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Verify / Compare */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2">
          <input
            type="text"
            value={compareTarget}
            onChange={(e) => setCompareTarget(e.target.value)}
            placeholder={wb.compareHashPlaceholder}
            className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          {compareTarget.trim() && (
            <span
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border shrink-0 ${
                matchesCompare
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
              }`}
            >
              {matchesCompare ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
              <span>{matchesCompare ? wb.exactMatch : wb.mismatch}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. HASH DECRYPTER / LOOKUP (HONEST ANSWER + BATCH LOOKUP + LOCAL DICTIONARY)
// ============================================================================

function HashLookupBench({ presetAlgo, initialHash }: { presetAlgo?: string; initialHash?: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const isHexDigestLike = (v: string) =>
    /^[0-9a-fA-F]{8,128}$/.test(v.trim()) || /^\*[0-9a-fA-F]{40}$/.test(v.trim()) || /^\$2[aby]\$/.test(v.trim());

  const [hashInput, setHashInput] = useState(() =>
    initialHash && isHexDigestLike(initialHash)
      ? initialHash.trim()
      : presetAlgo === 'sha1'
        ? 'aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d'
        : '5d41402abc4b2a76b9719d911017c592'
  );
  const [candidate, setCandidate] = useState('');
  const [batchMode, setBatchMode] = useState(false);
  const [customWord, setCustomWord] = useState('');
  const [customWords, setCustomWords] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_RAINBOW_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (initialHash && isHexDigestLike(initialHash)) {
      setHashInput(initialHash.trim());
    } else if (presetAlgo === 'sha1' && hashInput === '5d41402abc4b2a76b9719d911017c592') {
      setHashInput('aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d');
    } else if (presetAlgo === 'md5' && hashInput === 'aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d') {
      setHashInput('5d41402abc4b2a76b9719d911017c592');
    }
  }, [presetAlgo, initialHash]);

  const analysis = useMemo(
    () => analyzeAndLookupHash(hashInput, candidate, customWords),
    [hashInput, candidate, customWords]
  );

  const batchRows = useMemo(() => {
    if (!batchMode) return [];
    return hashInput
      .split(/\r?\n/)
      .map((h) => h.trim())
      .filter(Boolean)
      .slice(0, 50)
      .map((h) => ({ hash: h, res: analyzeAndLookupHash(h, candidate, customWords) }));
  }, [batchMode, hashInput, candidate, customWords]);

  const handleAddLocalWord = () => {
    const trimmed = customWord.trim();
    if (!trimmed) return;
    const next = [...new Set([trimmed, ...customWords])].slice(0, 500);
    setCustomWords(next);
    setCustomWord('');
    try {
      localStorage.setItem(CUSTOM_RAINBOW_KEY, JSON.stringify(next));
    } catch { /* ignore */ }
  };

  return (
    <div className="space-y-4">
      <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
        <strong>{wb.honestHashTitle}</strong> {wb.honestHashBody}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={batchMode}
              onChange={(e) => setBatchMode(e.target.checked)}
              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            <span>{wb.batchLookupToggle}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {wb.targetHashLabel}
            </label>
            <textarea
              rows={3}
              value={hashInput}
              onChange={(e) => setHashInput(e.target.value)}
              placeholder={wb.targetHashPlaceholder}
              className="w-full px-3 py-2 text-xs sm:text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {wb.verifyCandidateLabel}
            </label>
            <textarea
              rows={3}
              value={candidate}
              onChange={(e) => setCandidate(e.target.value)}
              placeholder={wb.verifyCandidatePlaceholder}
              className="w-full px-3 py-2 text-xs sm:text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        {batchMode ? (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
              <span>{wb.batchLookupResults} ({batchRows.length})</span>
              <CopyButton
                value={batchRows
                  .map((r) => `${r.hash} -> ${r.res.matchedPlaintext ?? '(no match)'}`)
                  .join('\n')}
                label={wb.copyAll}
              />
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 font-mono text-xs">
              {batchRows.map((row, idx) => (
                <div key={idx} className="px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <span className="text-slate-500 dark:text-slate-400 break-all sm:max-w-[55%]">{row.hash}</span>
                  <span
                    className={
                      row.res.matchedPlaintext !== null
                        ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                        : 'text-slate-400'
                    }
                  >
                    {row.res.matchedPlaintext !== null
                      ? `${row.res.matchedPlaintext} (${row.res.matchedAlgorithm})`
                      : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div
              className={`p-4 rounded-xl border ${
                analysis.matchedPlaintext !== null
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50'
              }`}
            >
              {analysis.matchedPlaintext !== null ? (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {wb.matchVerified} ({analysis.matchedAlgorithm})
                    </p>
                    <p className="text-base font-mono font-bold text-slate-950 dark:text-white break-all">
                      {analysis.matchedPlaintext || '""'}
                    </p>
                  </div>
                  <CopyButton value={analysis.matchedPlaintext} label={wb.copyMatch} />
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400">{wb.noHashMatch}</p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {wb.matchingSignatures} ({analysis.candidates.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {analysis.candidates.length > 0 ? (
                  analysis.candidates.map((c) => (
                    <span
                      key={c.id}
                      className="px-2.5 py-1 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      {c.label} · {c.bits}-bit
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">{wb.pasteValidHashHint}</span>
                )}
              </div>
            </div>
          </>
        )}

        {/* Local Offline Dictionary Saver */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={customWord}
            onChange={(e) => setCustomWord(e.target.value)}
            placeholder={wb.addLocalPhrasePlaceholder}
            className="flex-1 min-h-[40px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={handleAddLocalWord}
            className="min-h-[40px] px-4 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 whitespace-nowrap"
          >
            {wb.saveToOfflineList} ({customWords.length})
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. 174 CIPHERS ENCRYPT & DECRYPT SUITE (WITH RANDOM KEY / IV GENERATORS)
// ============================================================================

function CipherSuiteBench({
  sharedInput,
  onSharedInputChange,
  activeCipherId,
  onActiveCipherChange,
  defaultDirection,
}: {
  sharedInput: string;
  onSharedInputChange: (v: string) => void;
  activeCipherId: string;
  onActiveCipherChange: (id: string) => void;
  defaultDirection: 'encrypt' | 'decrypt';
}) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const [direction, setDirection] = useState<'encrypt' | 'decrypt'>(defaultDirection);
  const [familyFilter, setFamilyFilter] = useState<'ALL' | CipherBaseAlgorithm>('ALL');
  const [cipherSearch, setCipherSearch] = useState('');
  const [secretKey, setSecretKey] = useState('my-32-char-secret-passphrase-key');
  const [keyFormat, setKeyFormat] = useState<'utf8' | 'hex'>('utf8');
  const [ivText, setIvText] = useState('1234567890abcdef');
  const [ivFormat, setIvFormat] = useState<'utf8' | 'hex'>('utf8');
  const [outputFormat, setOutputFormat] = useState<'base64' | 'hex'>('base64');
  const [showKey, setShowKey] = useState(true);
  const [resultText, setResultText] = useState('');
  const [effectiveMeta, setEffectiveMeta] = useState<{ keyHex: string; ivHex: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setDirection(defaultDirection);
  }, [defaultDirection]);

  const currentCipher =
    CIPHER_VARIANTS.find((c) => c.id === activeCipherId) ?? CIPHER_VARIANTS[0];

  const filteredCiphers = useMemo(() => {
    const q = cipherSearch.trim().toLowerCase();
    return CIPHER_VARIANTS.filter((c) => {
      if (familyFilter !== 'ALL' && c.algorithm !== familyFilter) return false;
      if (!q) return true;
      return (
        c.label.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.mode.toLowerCase().includes(q)
      );
    });
  }, [familyFilter, cipherSearch]);

  useEffect(() => {
    let cancelled = false;
    const execute = async () => {
      try {
        const res = await runCipherOperation({
          cipherId: currentCipher.id,
          direction,
          input: sharedInput,
          secretKey,
          keyFormat,
          ivText,
          ivFormat,
          outputFormat,
        });
        if (!cancelled) {
          setResultText(res.output);
          setEffectiveMeta({ keyHex: res.effectiveKeyHex, ivHex: res.effectiveIvHex });
          setErr(null);
        }
      } catch (e) {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : 'Cipher execution failed.');
          setResultText('');
        }
      }
    };
    void execute();
    return () => {
      cancelled = true;
    };
  }, [currentCipher.id, direction, sharedInput, secretKey, keyFormat, ivText, ivFormat, outputFormat]);

  const swapTextAndToggle = () => {
    if (!resultText) return;
    onSharedInputChange(resultText);
    setDirection((prev) => (prev === 'encrypt' ? 'decrypt' : 'encrypt'));
  };

  const keyBytesNeeded = Math.max(8, Math.ceil((currentCipher.keyBits || 128) / 8));
  const ivBytesNeeded = currentCipher.engine === 'webcrypto-gcm' ? 12 : currentCipher.algorithm === 'AES' ? 16 : 8;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
            {direction === 'encrypt' ? (
              <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            ) : (
              <Unlock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            )}
            <span className="truncate">{currentCipher.label}</span>
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {currentCipher.description} — {wb.cipherCarryHint.replace('{count}', String(CIPHER_VARIANTS.length))}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setDirection('encrypt')}
              className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                direction === 'encrypt'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {wb.encrypt}
            </button>
            <button
              type="button"
              onClick={() => setDirection('decrypt')}
              className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                direction === 'decrypt'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {wb.decrypt}
            </button>
          </div>
          <button
            type="button"
            onClick={swapTextAndToggle}
            disabled={!resultText}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-400 disabled:opacity-40"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{wb.roundTrip}</span>
          </button>
        </div>
      </div>

      {/* 174 Cipher Browser */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'AES', 'TripleDES', 'DES', 'Blowfish', 'RC2', 'RC4', 'Rabbit', 'OpenSSL', 'Classic'] as const).map(
            (fam) => (
              <button
                key={fam}
                type="button"
                onClick={() => setFamilyFilter(fam)}
                className={`min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                  familyFilter === fam
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                }`}
              >
                {fam}
              </button>
            )
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={cipherSearch}
            onChange={(e) => setCipherSearch(e.target.value)}
            placeholder={wb.searchCiphersPlaceholder.replace('{count}', String(CIPHER_VARIANTS.length))}
            className="sm:col-span-5 min-h-[40px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <select
            aria-label={currentCipher.label}
            value={currentCipher.id}
            onChange={(e) => onActiveCipherChange(e.target.value)}
            className="sm:col-span-7 min-h-[40px] px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            {filteredCiphers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Secret Key, IV & Encoding Options */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 space-y-1">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-medium text-slate-700 dark:text-slate-300 truncate">{wb.secretKeyLabel}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSecretKey(generateRandomSecret(keyBytesNeeded, keyFormat))}
                className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
              >
                <KeyRound className="w-3 h-3" />
                <span>{wb.generateKey}</span>
              </button>
              <select
                value={keyFormat}
                onChange={(e) => setKeyFormat(e.target.value as 'utf8' | 'hex')}
                className="text-[11px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 font-mono"
              >
                <option value="utf8">UTF-8</option>
                <option value="hex">Hex</option>
              </select>
              <button type="button" onClick={() => setShowKey((s) => !s)} className="text-slate-400 hover:text-slate-600">
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          <input
            type={showKey ? 'text' : 'password'}
            value={secretKey}
            onChange={(e) => setSecretKey(e.target.value)}
            className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="md:col-span-5 space-y-1">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-medium text-slate-700 dark:text-slate-300 truncate">{wb.ivLabel}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={currentCipher.mode === 'ECB' || currentCipher.engine === 'openssl'}
                onClick={() => setIvText(generateRandomSecret(ivBytesNeeded, ivFormat))}
                className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-40"
              >
                {wb.generateIv}
              </button>
              <select
                value={ivFormat}
                onChange={(e) => setIvFormat(e.target.value as 'utf8' | 'hex')}
                className="text-[11px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 font-mono"
              >
                <option value="utf8">UTF-8</option>
                <option value="hex">Hex</option>
              </select>
            </div>
          </div>
          <input
            type="text"
            value={ivText}
            onChange={(e) => setIvText(e.target.value)}
            disabled={currentCipher.mode === 'ECB' || currentCipher.engine === 'openssl'}
            className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-50"
          />
        </div>

        <div className="md:col-span-2 space-y-1">
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{wb.ciphertextFormatLabel}</span>
          <select
            value={outputFormat}
            onChange={(e) => setOutputFormat(e.target.value as 'base64' | 'hex')}
            className="w-full min-h-[40px] px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="base64">Base64</option>
            <option value="hex">Hex</option>
          </select>
        </div>
      </div>

      {/* Text Areas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {direction === 'encrypt' ? wb.plaintextInput : wb.ciphertextInput}
          </label>
          <textarea
            rows={5}
            value={sharedInput}
            onChange={(e) => onSharedInputChange(e.target.value)}
            className="w-full px-3 py-2.5 text-xs sm:text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {direction === 'encrypt' ? wb.encryptedOutput : wb.decryptedPlaintext}
            </label>
            <CopyButton value={resultText} />
          </div>
          <textarea
            readOnly
            rows={5}
            value={err ? '' : resultText}
            placeholder={err ?? ''}
            className={`w-full px-3 py-2.5 text-xs sm:text-sm font-mono rounded-xl border bg-slate-50 dark:bg-slate-950/60 ${
              err
                ? 'border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
            }`}
          />
          {err && <p className="text-xs text-rose-600 dark:text-rose-400">{err}</p>}
        </div>
      </div>

      {effectiveMeta && (
        <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-x-6 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span className="truncate">{wb.derivedKey}: {effectiveMeta.keyHex}</span>
          <span className="truncate">IV: {effectiveMeta.ivHex}</span>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. 7 ENCODINGS SWITCHER (WITH WEB AUDIO MORSE BEEP PLAYER)
// ============================================================================

function EncodingBench({
  sharedInput,
  onSharedInputChange,
  activeEncodingId,
  onActiveEncodingChange,
  defaultDirection,
}: {
  sharedInput: string;
  onSharedInputChange: (v: string) => void;
  activeEncodingId: EncodingDef['id'];
  onActiveEncodingChange: (id: EncodingDef['id']) => void;
  defaultDirection: 'encode' | 'decode';
}) {
  const { t } = useI18n();
  const ss = t.securityStudio;
  const wb = ss.workbenches;

  const [direction, setDirection] = useState<'encode' | 'decode'>(defaultDirection);
  const [urlSafeB64, setUrlSafeB64] = useState(false);
  const [spacedHex, setSpacedHex] = useState(true);
  const [playingMorse, setPlayingMorse] = useState(false);
  const stopAudioRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setDirection(defaultDirection);
  }, [defaultDirection]);

  useEffect(() => {
    return () => {
      stopAudioRef.current?.();
    };
  }, []);

  const current = ENCODING_LIST.find((e) => e.id === activeEncodingId) ?? ENCODING_LIST[0];
  const localizedEnc = ss.encodings[current.id];

  const { out, error } = useMemo(() => {
    try {
      return {
        out: runEncoding(current.id, direction, sharedInput, {
          base64UrlSafe: urlSafeB64,
          spaceDelimitedHex: spacedHex,
        }),
        error: null,
      };
    } catch (e) {
      return { out: '', error: e instanceof Error ? e.message : 'Invalid encoded input.' };
    }
  }, [current.id, direction, sharedInput, urlSafeB64, spacedHex]);

  const morseStringToPlay = direction === 'encode' ? out : sharedInput;

  const toggleMorseAudio = () => {
    if (playingMorse) {
      stopAudioRef.current?.();
      stopAudioRef.current = null;
      setPlayingMorse(false);
      return;
    }
    if (!morseStringToPlay.trim()) return;
    setPlayingMorse(true);
    stopAudioRef.current = playMorseAudio(morseStringToPlay, () => {
      setPlayingMorse(false);
      stopAudioRef.current = null;
    });
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-950 dark:text-white">{localizedEnc.label}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {wb.encodingCarryHint.replace('{count}', String(ENCODING_LIST.length))}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setDirection('encode')}
              className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg ${
                direction === 'encode'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {wb.encode}
            </button>
            <button
              type="button"
              onClick={() => setDirection('decode')}
              className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg ${
                direction === 'decode'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {wb.decode}
            </button>
          </div>

          <button
            type="button"
            disabled={!out}
            onClick={() => {
              onSharedInputChange(out);
              setDirection((d) => (d === 'encode' ? 'decode' : 'encode'));
            }}
            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-400 disabled:opacity-40"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{wb.swap}</span>
          </button>

          {current.id === 'morse' && (
            <button
              type="button"
              onClick={toggleMorseAudio}
              disabled={!morseStringToPlay.trim()}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-40"
            >
              {playingMorse ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{playingMorse ? wb.stopMorse : wb.playMorse}</span>
            </button>
          )}
        </div>
      </div>

      {/* 7 Encodings Strip */}
      <div className="flex flex-wrap gap-1.5">
        {ENCODING_LIST.map((enc) => (
          <button
            key={enc.id}
            type="button"
            onClick={() => onActiveEncodingChange(enc.id)}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              enc.id === current.id
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
            }`}
          >
            {ss.encodings[enc.id].label}
          </button>
        ))}
      </div>

      {current.id === 'base64' && (
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" checked={urlSafeB64} onChange={(e) => setUrlSafeB64(e.target.checked)} />
          <span>{wb.urlSafeBase64}</span>
        </label>
      )}
      {current.id === 'hex' && (
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" checked={spacedHex} onChange={(e) => setSpacedHex(e.target.checked)} />
          <span>{wb.spaceDelimitedHex}</span>
        </label>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{wb.input}</span>
            <button
              type="button"
              onClick={() => onSharedInputChange(direction === 'encode' ? current.exampleIn : current.exampleOut)}
              className="text-amber-700 dark:text-amber-400 hover:underline"
            >
              {wb.loadExample}
            </button>
          </div>
          <textarea
            rows={5}
            value={sharedInput}
            onChange={(e) => onSharedInputChange(e.target.value)}
            className="w-full px-3 py-2.5 text-xs sm:text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{wb.output}</span>
            <CopyButton value={out} />
          </div>
          <textarea
            readOnly
            rows={5}
            value={error ? '' : out}
            placeholder={error ?? ''}
            className={`w-full px-3 py-2.5 text-xs sm:text-sm font-mono rounded-xl border bg-slate-50 dark:bg-slate-950/60 ${
              error ? 'border-rose-300 dark:border-rose-800' : 'border-slate-200 dark:border-slate-700'
            }`}
          />
          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. CTF CHAIN AUTO-DECODER
// ============================================================================

function CtfChainBench({
  sharedInput,
  onSharedInputChange,
}: {
  sharedInput: string;
  onSharedInputChange: (v: string) => void;
}) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const [raw, setRaw] = useState(() => sharedInput || '4e5459304f475a6b4e6a453d');
  const steps = useMemo(() => peelCtfChain(raw), [raw]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
            <span>{wb.ctfTitle}</span>
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">{wb.ctfSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            const sample = 'NTY0ODQ3NjU2YzZjNmYyMDQ2Njk2Yjc2NjE0YzYxNjI=';
            setRaw(sample);
            onSharedInputChange(sample);
          }}
          className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-violet-400"
        >
          {wb.loadMultiLayerSample}
        </button>
      </div>

      <textarea
        rows={3}
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value);
          onSharedInputChange(e.target.value);
        }}
        placeholder={wb.ctfPlaceholder}
        className="w-full px-3 py-2.5 text-xs sm:text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
      />

      <div className="space-y-2.5">
        {steps.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{wb.noCtfLayer}</p>
        ) : (
          steps.map((s) => (
            <div key={s.layer} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-violet-700 dark:text-violet-400 font-mono">
                  {wb.layerLabel} {s.layer} · {s.detectedType}
                </span>
                <CopyButton value={s.output} />
              </div>
              <pre className="text-xs font-mono text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-all">
                {s.output}
              </pre>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 6. OPENPGP ENCRYPT, DECRYPT & KEYPAIR GENERATOR
// ============================================================================

function PgpSuiteBench({ defaultTab, sharedInput }: { defaultTab: 'encrypt' | 'decrypt' | 'keygen'; sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const isPgpBlock = sharedInput.includes('-----BEGIN PGP');
  const [tab, setTab] = useState<'encrypt' | 'decrypt' | 'keygen'>(defaultTab);
  const [plain, setPlain] = useState(() => (!isPgpBlock && sharedInput.trim() ? sharedInput : 'Confidential payload signed locally in FikraLab'));
  const [pubKey, setPubKey] = useState(() => (sharedInput.includes('PGP PUBLIC KEY') ? sharedInput : ''));
  const [privKey, setPrivKey] = useState(() => (sharedInput.includes('PGP PRIVATE KEY') ? sharedInput : ''));
  const [passphrase, setPassphrase] = useState('');
  const [armoredMsg, setArmoredMsg] = useState(() => (sharedInput.includes('PGP MESSAGE') ? sharedInput : ''));
  const [output, setOutput] = useState('');
  const [kgName, setKgName] = useState('Security Team');
  const [kgEmail, setKgEmail] = useState('sec@company.local');
  const [kgType, setKgType] = useState<'ecc' | 'rsa'>('ecc');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const handleRun = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (tab === 'keygen') {
        const res = await generatePgpKeyPair({ name: kgName, email: kgEmail, passphrase, type: kgType });
        setPubKey(res.publicKey);
        setPrivKey(res.privateKey);
        setOutput(`Generated ${kgType.toUpperCase()} OpenPGP keypair.\nFingerprint: ${res.fingerprint}`);
      } else if (tab === 'encrypt') {
        const enc = await encryptPgpMessage({ plaintext: plain, publicKeyArmored: pubKey, passphrase });
        setArmoredMsg(enc);
        setOutput(enc);
      } else {
        const dec = await decryptPgpMessage({ armoredMessage: armoredMsg, privateKeyArmored: privKey, passphrase });
        setOutput(dec);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'OpenPGP operation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
          {(['encrypt', 'decrypt', 'keygen'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setTab(mode);
                setErr(null);
              }}
              className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg ${
                tab === mode ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-2xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {mode === 'keygen' ? wb.pgpKeygenTab : mode === 'encrypt' ? wb.encrypt : wb.decrypt}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleRun}
          disabled={busy}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{busy ? wb.pgpWorking : tab === 'keygen' ? wb.pgpGenerateBtn : tab === 'encrypt' ? wb.pgpEncryptBtn : wb.pgpDecryptBtn}</span>
        </button>
      </div>

      {tab === 'keygen' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input value={kgName} onChange={(e) => setKgName(e.target.value)} placeholder="Name" className="min-h-[40px] px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={kgEmail} onChange={(e) => setKgEmail(e.target.value)} placeholder="Email" className="min-h-[40px] px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder="Passphrase" className="min-h-[40px] px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={kgType} onChange={(e) => setKgType(e.target.value as 'ecc' | 'rsa')} className="min-h-[40px] px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="ecc">ECC (Curve25519)</option>
              <option value="rsa">RSA-2048</option>
            </select>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold">{wb.pgpPublicKey}</span>
                <div className="flex gap-1.5">
                  <CopyButton value={pubKey} />
                  {pubKey && (
                    <button type="button" onClick={() => downloadTextFile('public.asc', pubKey)} className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700">
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <textarea readOnly rows={7} value={pubKey} className="w-full p-2.5 text-[11px] font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold">{wb.pgpPrivateKey}</span>
                <div className="flex gap-1.5">
                  <CopyButton value={privKey} />
                  {privKey && (
                    <button type="button" onClick={() => downloadTextFile('private.asc', privKey)} className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700">
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <textarea readOnly rows={7} value={privKey} className="w-full p-2.5 text-[11px] font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tab === 'encrypt' ? wb.plaintextInput : 'PGP Message'}
              </label>
              <textarea
                rows={5}
                value={tab === 'encrypt' ? plain : armoredMsg}
                onChange={(e) => (tab === 'encrypt' ? setPlain(e.target.value) : setArmoredMsg(e.target.value))}
                placeholder={tab === 'decrypt' ? '-----BEGIN PGP MESSAGE-----...' : ''}
                className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tab === 'encrypt' ? wb.pgpPublicKey : wb.pgpPrivateKey}
              </label>
              <textarea
                rows={4}
                value={tab === 'encrypt' ? pubKey : privKey}
                onChange={(e) => (tab === 'encrypt' ? setPubKey(e.target.value) : setPrivKey(e.target.value))}
                placeholder={tab === 'encrypt' ? '-----BEGIN PGP PUBLIC KEY BLOCK-----' : '-----BEGIN PGP PRIVATE KEY BLOCK-----'}
                className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder={wb.secretKeyLabel}
              className="w-full min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold">{wb.output}</span>
              <CopyButton value={output} />
            </div>
            <textarea
              readOnly
              rows={11}
              value={output}
              placeholder={err ?? ''}
              className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
        </div>
      )}

      {err && <p className="text-xs text-rose-600 dark:text-rose-400">{err}</p>}
    </div>
  );
}

// ============================================================================
// 7. CONFIG & SECRETS WORKBENCHES
// ============================================================================

function JasyptBench({ sharedInput }: { sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const looksEnc = /ENC\(/.test(sharedInput);

  const [mode, setMode] = useState<'decrypt' | 'encrypt'>(looksEnc ? 'decrypt' : 'encrypt');
  const [algo, setAlgo] = useState<'PBEWithMD5AndDES' | 'PBEWithHMACSHA512AndAES_256'>('PBEWithHMACSHA512AndAES_256');
  const [password, setPassword] = useState('spring-boot-secret');
  const [input, setInput] = useState(() => (looksEnc ? sharedInput.trim() : 'jdbc:postgresql://localhost:5432/prod'));
  const [output, setOutput] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const handleExecute = () => {
    try {
      setOutput(runJasypt({ mode, algorithm: algo, text: input, password }));
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Jasypt error');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <select value={mode} onChange={(e) => setMode(e.target.value as 'decrypt' | 'encrypt')} className="min-h-[40px] px-3 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="encrypt">{wb.encrypt} → ENC(...)</option>
            <option value="decrypt">{wb.decrypt} ENC(...)</option>
          </select>
          <select value={algo} onChange={(e) => setAlgo(e.target.value as 'PBEWithMD5AndDES' | 'PBEWithHMACSHA512AndAES_256')} className="min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="PBEWithHMACSHA512AndAES_256">PBEWithHMACSHA512AndAES_256 (Boot 3)</option>
            <option value="PBEWithMD5AndDES">PBEWithMD5AndDES (Legacy)</option>
          </select>
        </div>
        <button type="button" onClick={handleExecute} className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700">
          {wb.jasyptRun}
        </button>
      </div>
      <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder={wb.secretKeyLabel} className="w-full min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="space-y-1">
          <div className="flex justify-end"><CopyButton value={output} /></div>
          <textarea readOnly rows={4} value={output} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
        </div>
      </div>
      {err && <p className="text-xs text-rose-600">{err}</p>}
    </div>
  );
}

function AnsibleVaultBench({ sharedInput }: { sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const looksVault = sharedInput.trim().startsWith('$ANSIBLE_VAULT;');

  const [mode, setMode] = useState<'encrypt' | 'decrypt'>(looksVault ? 'decrypt' : 'encrypt');
  const [password, setPassword] = useState('vault-pass-123');
  const [input, setInput] = useState(() => (looksVault ? sharedInput.trim() : 'db_password: s3cr3t-production-token\napi_key: sk_live_demo'));
  const [res, setRes] = useState<{ output: string; details: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleRun = () => {
    try {
      setRes(runAnsibleVault({ mode, text: input, password }));
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Ansible Vault error');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select value={mode} onChange={(e) => setMode(e.target.value as 'encrypt' | 'decrypt')} className="min-h-[40px] px-3 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="encrypt">{wb.encrypt} ($ANSIBLE_VAULT;1.1;AES256)</option>
          <option value="decrypt">{wb.decrypt} + HMAC</option>
        </select>
        <button type="button" onClick={handleRun} className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700">
          {wb.ansibleRun}
        </button>
      </div>
      <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder={wb.secretKeyLabel} className="w-full min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea rows={6} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-emerald-700 dark:text-emerald-400 truncate">{res?.details ?? ''}</span>
            <CopyButton value={res?.output ?? ''} />
          </div>
          <textarea readOnly rows={6} value={res?.output ?? ''} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
        </div>
      </div>
      {err && <p className="text-xs text-rose-600">{err}</p>}
    </div>
  );
}

function SopsBench({ sharedInput }: { sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const looksSops = /ENC\[AES256_GCM,/.test(sharedInput);

  const [payload, setPayload] = useState(() =>
    looksSops
      ? sharedInput
      : `apiKey: ENC[AES256_GCM,data:aGVsbG8=,iv:MTIzNDU2Nzg5MDEy,tag:MTIzNDU2Nzg5MDEyMzQ1Ng==,type:str]\nsops:\n  version: 3.8.1`
  );
  const [dataKey, setDataKey] = useState('');
  const [result, setResult] = useState<{ summary: string; output: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleInspect = async () => {
    try {
      setErr(null);
      const r = await inspectOrDecryptSops({ payload, dataKeyHexOrBase64: dataKey });
      setResult(r);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'SOPS parsing error');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600 dark:text-slate-400">{wb.sopsDesc}</p>
        <button type="button" onClick={handleInspect} className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700">
          {wb.sopsRun}
        </button>
      </div>
      <input value={dataKey} onChange={(e) => setDataKey(e.target.value)} placeholder={wb.secretKeyLabel} className="w-full min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea rows={6} value={payload} onChange={(e) => setPayload(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <textarea readOnly rows={6} value={result ? `${result.summary}\n\n${result.output}` : ''} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
      </div>
      {err && <p className="text-xs text-rose-600">{err}</p>}
    </div>
  );
}

function PfxPemBench() {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const [password, setPassword] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [pfxBytes, setPfxBytes] = useState<Uint8Array | null>(null);
  const [out, setOut] = useState<{ privateKeysPem: string; certificatesPem: string; summary: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setFileName(file.name);
    const buf = new Uint8Array(await file.arrayBuffer());
    setPfxBytes(buf);
    try {
      setErr(null);
      setOut(convertPfxToPem(buf, password));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Enter the .pfx/.p12 password and click Extract PEM.');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <label className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer hover:border-amber-400">
          <Upload className="w-3.5 h-3.5" />
          <span className="truncate">{fileName ?? wb.pfxChooseFile}</span>
          <input type="file" accept=".pfx,.p12" className="hidden" onChange={(e) => void handleFile(e.target.files?.[0])} />
        </label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={wb.secretKeyLabel} className="flex-1 min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button
          type="button"
          disabled={!pfxBytes}
          onClick={() => {
            if (!pfxBytes) return;
            try {
              setErr(null);
              setOut(convertPfxToPem(pfxBytes, password));
            } catch (e) {
              setErr(e instanceof Error ? e.message : 'Failed to extract PKCS#12');
            }
          }}
          className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white disabled:opacity-40"
        >
          {wb.pfxExtractBtn}
        </button>
      </div>
      {out && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{out.summary}</p>}
      {err && <p className="text-xs text-rose-600">{err}</p>}
      {out && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex justify-between items-center text-xs font-semibold gap-2">
              <span>{wb.pfxCertsPem}</span>
              <div className="flex gap-1.5">
                <CopyButton value={out.certificatesPem} />
                {out.certificatesPem && (
                  <button type="button" onClick={() => downloadTextFile('certificates.pem', out.certificatesPem)} className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700">
                    {wb.downloadPem}
                  </button>
                )}
              </div>
            </div>
            <textarea readOnly rows={8} value={out.certificatesPem} className="w-full p-2.5 text-[11px] font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between items-center text-xs font-semibold gap-2">
              <span>{wb.pfxKeysPem}</span>
              <div className="flex gap-1.5">
                <CopyButton value={out.privateKeysPem} />
                {out.privateKeysPem && (
                  <button type="button" onClick={() => downloadTextFile('private-key.pem', out.privateKeysPem)} className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700">
                    {wb.downloadPem}
                  </button>
                )}
              </div>
            </div>
            <textarea readOnly rows={8} value={out.privateKeysPem} className="w-full p-2.5 text-[11px] font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          </div>
        </div>
      )}
    </div>
  );
}

function CiscoType7Bench({ sharedInput }: { sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const looksType7 = /^\d{2}([0-9A-Fa-f]{2}){2,}$/.test(sharedInput.trim());

  const [mode, setMode] = useState<'decode' | 'encode'>('decode');
  const [input, setInput] = useState(() => (looksType7 ? sharedInput.trim() : '0822455D0A16'));
  const { out, error } = useMemo(() => {
    try {
      return { out: mode === 'decode' ? decodeCiscoType7(input) : encodeCiscoType7(input), error: null };
    } catch (e) {
      return { out: '', error: e instanceof Error ? e.message : 'Invalid Type 7 string' };
    }
  }, [mode, input]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
        <button type="button" onClick={() => setMode('decode')} className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg ${mode === 'decode' ? 'bg-white dark:bg-slate-900' : ''}`}>{wb.ciscoDecode}</button>
        <button type="button" onClick={() => setMode('encode')} className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg ${mode === 'encode' ? 'bg-white dark:bg-slate-900' : ''}`}>{wb.ciscoEncode}</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <input value={input} onChange={(e) => setInput(e.target.value)} className="min-h-[42px] px-3 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="flex items-center gap-2">
          <input readOnly value={error ?? out} className="flex-1 min-h-[42px] px-3 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          <CopyButton value={out} />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 8. DEVELOPERS & DEVOPS TOOLS (INCLUDING OFFLINE HS256 JWT SIGNING)
// ============================================================================

function JwtDecoderBench({ sharedInput }: { sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const looksJwt = /^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\./.test(sharedInput.trim());

  const [token, setToken] = useState(() =>
    looksJwt
      ? sharedInput.trim()
      : 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzQyIiwibmFtZSI6IkZpa3JhTGFiIERldiIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc1MDAwMDAwMH0.dummy_signature'
  );
  const [secret, setSecret] = useState('your-256-bit-secret');
  const [sigStatus, setSigStatus] = useState<'unchecked' | 'valid' | 'invalid'>('unchecked');

  const decoded = useMemo(() => {
    try {
      return { data: decodeJwtToken(token), error: null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid JWT' };
    }
  }, [token]);

  const handleVerify = async () => {
    try {
      const ok = await verifyJwtHmac(token, secret);
      setSigStatus(ok ? 'valid' : 'invalid');
    } catch {
      setSigStatus('invalid');
    }
  };

  const handleMintSignedJwt = () => {
    const now = Math.floor(Date.now() / 1000);
    const signed = signJwtHs256(
      decoded.data?.header ?? { alg: 'HS256', typ: 'JWT' },
      decoded.data?.payload ?? { sub: 'user_42', role: 'admin', iat: now, exp: now + 3600 },
      secret || 'your-256-bit-secret'
    );
    setToken(signed);
    setSigStatus('valid');
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{wb.jwtLabel}</label>
          <CopyButton value={token} />
        </div>
        <textarea
          rows={3}
          value={token}
          onChange={(e) => {
            setToken(e.target.value);
            setSigStatus('unchecked');
          }}
          className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
      </div>

      {decoded.error ? (
        <p className="text-xs text-rose-600">{decoded.error}</p>
      ) : decoded.data ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold">{wb.jwtHeader} ({decoded.data.alg})</span>
              <CopyButton value={JSON.stringify(decoded.data.header, null, 2)} />
            </div>
            <pre className="p-3 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-auto">{JSON.stringify(decoded.data.header, null, 2)}</pre>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold">
                {wb.jwtPayload} {decoded.data.expired === true ? `· ${wb.jwtExpired}` : decoded.data.expired === false ? `· ${wb.jwtActive}` : ''}
              </span>
              <CopyButton value={JSON.stringify(decoded.data.payload, null, 2)} />
            </div>
            <pre className="p-3 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-auto">{JSON.stringify(decoded.data.payload, null, 2)}</pre>
            {(decoded.data.iatIso || decoded.data.expIso) && (
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {decoded.data.iatIso ? `iat: ${decoded.data.iatIso} ` : ''}
                {decoded.data.expIso ? `· exp: ${decoded.data.expIso}` : ''}
              </p>
            )}
          </div>
        </div>
      ) : null}

      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row flex-wrap gap-2">
        <input
          value={secret}
          onChange={(e) => {
            setSecret(e.target.value);
            setSigStatus('unchecked');
          }}
          placeholder={wb.secretKeyLabel}
          className="flex-1 min-w-[180px] min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
        <button type="button" onClick={handleVerify} className="min-h-[40px] px-4 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700">
          {wb.jwtVerifyBtn}
        </button>
        <button type="button" onClick={handleMintSignedJwt} className="min-h-[40px] px-4 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-400 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
          {wb.jwtMintBtn}
        </button>
        {sigStatus !== 'unchecked' && (
          <span
            className={`inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg border ${
              sigStatus === 'valid'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            {sigStatus === 'valid' ? wb.jwtValid : wb.jwtInvalid}
          </span>
        )}
      </div>
    </div>
  );
}

function HmacGeneratorBench({ sharedInput, onSharedInputChange }: { sharedInput: string; onSharedInputChange: (v: string) => void }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const [alg, setAlg] = useState<'sha256' | 'sha512' | 'sha384' | 'sha1' | 'md5' | 'sha3-256'>('sha256');
  const [secret, setSecret] = useState('webhook-signing-secret');
  const out = useMemo(() => computeHmacDigest(alg, sharedInput, secret), [alg, sharedInput, secret]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <select value={alg} onChange={(e) => setAlg(e.target.value as typeof alg)} className="sm:col-span-4 min-h-[40px] px-3 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="sha256">HMAC-SHA256</option>
          <option value="sha512">HMAC-SHA512</option>
          <option value="sha384">HMAC-SHA384</option>
          <option value="sha3-256">HMAC-SHA3-256</option>
          <option value="sha1">HMAC-SHA1</option>
          <option value="md5">HMAC-MD5</option>
        </select>
        <input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={wb.secretKeyLabel} className="sm:col-span-6 min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button type="button" onClick={() => setSecret(generateRandomSecret(32, 'hex'))} className="sm:col-span-2 min-h-[40px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-400">
          {wb.generateKey}
        </button>
      </div>
      <textarea rows={4} value={sharedInput} onChange={(e) => onSharedInputChange(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <OutputRow label="HMAC Hex" value={out.hex} />
        <OutputRow label="HMAC Base64" value={out.base64} />
      </div>
    </div>
  );
}

function K8sSecretsBench({ sharedInput }: { sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const looksYaml = sharedInput.includes('kind: Secret');

  const [mode, setMode] = useState<'decode' | 'encode'>('decode');
  const [yamlText, setYamlText] = useState(() =>
    looksYaml
      ? sharedInput
      : `apiVersion: v1\nkind: Secret\nmetadata:\n  name: app-credentials\ntype: Opaque\ndata:\n  DB_USER: cG9zdGdyZXM=\n  DB_PASS: UzNjcjN0UGFzc3dvcmQh`
  );
  const out = useMemo(() => convertK8sSecretYaml(yamlText, mode), [yamlText, mode]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
          <button type="button" onClick={() => setMode('decode')} className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg ${mode === 'decode' ? 'bg-white dark:bg-slate-900' : ''}`}>{wb.k8sDecode}</button>
          <button type="button" onClick={() => setMode('encode')} className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg ${mode === 'encode' ? 'bg-white dark:bg-slate-900' : ''}`}>{wb.k8sEncode}</button>
        </div>
        <div className="flex gap-2">
          <CopyButton value={out} label={wb.copyYaml} />
          <button type="button" onClick={() => downloadTextFile('k8s-secret.yaml', out, 'text/yaml')} className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-400">
            <Download className="w-3.5 h-3.5" />
            <span>{wb.download}</span>
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea rows={9} value={yamlText} onChange={(e) => setYamlText(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <textarea readOnly rows={9} value={out} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
      </div>
    </div>
  );
}

function CertDecoderBench({ sharedInput }: { sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const looksCert = sharedInput.includes('-----BEGIN CERTIFICATE-----');

  const [pem, setPem] = useState(() => (looksCert ? sharedInput : ''));
  const info = useMemo(() => {
    if (!pem.trim()) return null;
    try {
      return { data: decodeX509CertificatePem(pem), error: null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid X.509 PEM certificate.' };
    }
  }, [pem]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-600 dark:text-slate-400">
          {wb.certHint} (<code className="font-mono">-----BEGIN CERTIFICATE-----</code>)
        </span>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPem(generateSampleX509CertificatePem())} className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-400">
            {wb.certGenerateSample}
          </button>
          {pem.trim() && (
            <button type="button" onClick={() => downloadTextFile('certificate.pem', pem)} className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-400">
              {wb.downloadPem}
            </button>
          )}
        </div>
      </div>
      <textarea rows={6} value={pem} onChange={(e) => setPem(e.target.value)} placeholder="-----BEGIN CERTIFICATE-----..." className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      {info?.error && <p className="text-xs text-rose-600">{info.error}</p>}
      {info?.data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <OutputRow label="Subject" value={info.data.subject} />
          <OutputRow label="Issuer" value={info.data.issuer} />
          <OutputRow label="Validity" value={`${info.data.validFrom} -> ${info.data.validTo} (${info.data.daysRemaining}d)`} />
          <OutputRow label="SANs / Signature" value={`${info.data.sans.join(', ') || '(none)'} · ${info.data.sigAlg}`} />
          <OutputRow label="SHA-256 Fingerprint" value={info.data.sha256Fingerprint} />
          <OutputRow label="SHA-1 Fingerprint" value={info.data.sha1Fingerprint} />
        </div>
      )}
    </div>
  );
}

function SshFingerprintBench({ sharedInput }: { sharedInput: string }) {
  const looksSsh = /^(ssh-|ecdsa-sha2)/.test(sharedInput.trim());
  const [line, setLine] = useState(() =>
    looksSsh
      ? sharedInput.trim()
      : 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl deploy@prod'
  );
  const res = useMemo(() => {
    try {
      return { data: computeSshFingerprint(line), error: null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid SSH public key' };
    }
  }, [line]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <textarea rows={3} value={line} onChange={(e) => setLine(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      {res.error && <p className="text-xs text-rose-600">{res.error}</p>}
      {res.data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <OutputRow label="SHA256 Fingerprint" value={res.data.sha256Fingerprint} />
          <OutputRow label="MD5 Legacy Fingerprint" value={res.data.md5Fingerprint} />
          <OutputRow label="Key Type" value={res.data.keyType} />
          <OutputRow label="Comment" value={res.data.comment} />
        </div>
      )}
    </div>
  );
}

function HtpasswdBench() {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('s3cr3t!');
  const [fmt, setFmt] = useState<'sha1' | 'pbkdf2-sha256' | 'md5-apr1'>('sha1');
  const line = useMemo(() => generateHtpasswdLine(username, password, fmt), [username, password, fmt]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" className="min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder={wb.secretKeyLabel} className="min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <select value={fmt} onChange={(e) => setFmt(e.target.value as typeof fmt)} className="min-h-[40px] px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="sha1">{'{SHA}'} (Apache / Nginx)</option>
          <option value="pbkdf2-sha256">PBKDF2-SHA256</option>
          <option value="md5-apr1">$apr1$ MD5 Salted</option>
        </select>
      </div>
      <OutputRow label=".htpasswd" value={line} />
    </div>
  );
}

function HtaccessBench({ sharedInput }: { sharedInput: string }) {
  const looksRules = /Rewrite(Rule|Cond)/i.test(sharedInput);
  const [rules, setRules] = useState(() =>
    looksRules
      ? sharedInput
      : `RewriteCond %{HTTP_HOST} !^www\\.\nRewriteRule ^blog/([0-9]+)/(.*)$ /articles?id=$1&slug=$2 [R=301,L]\nRewriteRule ^old-page$ /new-page [R=302,L]`
  );
  const [testUrl, setTestUrl] = useState('https://example.com/blog/42/security-guide');
  const sim = useMemo(() => testHtaccessRules(rules, testUrl), [rules, testUrl]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <input value={testUrl} onChange={(e) => setTestUrl(e.target.value)} placeholder="https://example.com/blog/42/security-guide" className="w-full min-h-[40px] px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea rows={6} value={rules} onChange={(e) => setRules(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2 text-xs">
          <p className="font-semibold text-slate-900 dark:text-white">
            HTTP <span className="font-mono text-teal-700 dark:text-teal-400">{sim.statusCode} → {sim.finalTarget}</span>
          </p>
          <ul className="space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
            {sim.trace.map((tr, i) => <li key={i}>• {tr}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 9. FILES & TEXT TOOLS (SMART CSV UPLOAD/DEDUPE/DOWNLOAD, STEGO GENERATOR, ETC.)
// ============================================================================

function CsvToolsBench({ sharedInput }: { sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const looksCsv = sharedInput.includes('\n') && (sharedInput.includes(',') || sharedInput.includes(';') || sharedInput.includes('\t'));

  const [rawCsv, setRawCsv] = useState(() =>
    looksCsv
      ? sharedInput
      : `name,role,city,score\nAmine,Developer,Casablanca,98\nSara,DevOps,Paris,94\nLina,Analyst,Madrid,91\nOmar,Security,Rabat,99`
  );
  const [delimiter, setDelimiter] = useState<string>(() => (looksCsv ? detectCsvDelimiter(sharedInput) : ','));
  const [filterQ, setFilterQ] = useState('');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortAsc, setSortAsc] = useState(true);

  const grid = useMemo(() => parseCsvGrid(rawCsv, delimiter), [rawCsv, delimiter]);
  const processedRows = useMemo(() => {
    const q = filterQ.trim().toLowerCase();
    let rows = q ? grid.rows.filter((r) => r.some((cell) => cell.toLowerCase().includes(q))) : [...grid.rows];
    if (sortCol !== null) {
      rows = rows.sort((a, b) => {
        const av = a[sortCol] ?? '';
        const bv = b[sortCol] ?? '';
        const an = Number(av);
        const bn = Number(bv);
        const cmp = Number.isFinite(an) && Number.isFinite(bn) ? an - bn : av.localeCompare(bv);
        return sortAsc ? cmp : -cmp;
      });
    }
    return rows;
  }, [grid.rows, filterQ, sortCol, sortAsc]);

  const cleanExport = useMemo(
    () => serializeCsvGrid(grid.headers, processedRows, delimiter),
    [grid.headers, processedRows, delimiter]
  );

  const jsonExport = useMemo(
    () =>
      JSON.stringify(
        processedRows.map((r) => Object.fromEntries(grid.headers.map((h, i) => [h || `col_${i + 1}`, r[i] ?? '']))),
        null,
        2
      ),
    [grid.headers, processedRows]
  );

  const handleCsvUpload = async (file?: File) => {
    if (!file) return;
    const text = await file.text();
    setDelimiter(detectCsvDelimiter(text));
    setRawCsv(text);
    setSortCol(null);
  };

  const handleDedupe = () => {
    const seen = new Set<string>();
    const uniqueRows = grid.rows.filter((r) => {
      const k = JSON.stringify(r);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    setRawCsv(serializeCsvGrid(grid.headers, uniqueRows, delimiter));
  };

  const handleTrim = () => {
    const trimmedHeaders = grid.headers.map((h) => h.trim());
    const trimmedRows = grid.rows.map((r) => r.map((c) => c.trim()));
    setRawCsv(serializeCsvGrid(trimmedHeaders, trimmedRows, delimiter));
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer hover:border-amber-400">
          <Upload className="w-3.5 h-3.5" />
          <span>{wb.csvUploadBtn}</span>
          <input type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={(e) => void handleCsvUpload(e.target.files?.[0])} />
        </label>
        <select value={delimiter} onChange={(e) => setDelimiter(e.target.value)} className="min-h-[38px] px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value=",">CSV (,)</option>
          <option value=";">CSV (;)</option>
          <option value={'\t'}>TSV (Tab)</option>
        </select>
        <button type="button" onClick={handleTrim} className="min-h-[38px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-400">
          {wb.csvTrimBtn}
        </button>
        <button type="button" onClick={handleDedupe} className="min-h-[38px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-400">
          {wb.csvDedupeBtn}
        </button>
        <input value={filterQ} onChange={(e) => setFilterQ(e.target.value)} placeholder={wb.csvFilterPlaceholder} className="flex-1 min-w-[160px] min-h-[38px] px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <CopyButton value={cleanExport} label={wb.copyCsv} />
        <CopyButton value={jsonExport} label={wb.copyJson} />
        <button type="button" onClick={() => downloadTextFile('cleaned-export.csv', cleanExport, 'text/csv')} className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-400">
          <Download className="w-3.5 h-3.5" />
          <span>{wb.downloadCsv}</span>
        </button>
        <button type="button" onClick={() => downloadTextFile('export.json', jsonExport, 'application/json')} className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-400">
          <Download className="w-3.5 h-3.5" />
          <span>{wb.downloadJson}</span>
        </button>
      </div>

      <textarea rows={4} value={rawCsv} onChange={(e) => setRawCsv(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />

      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
        <table className="w-full text-xs text-start">
          <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
            <tr>
              {grid.headers.map((h, idx) => (
                <th key={idx} className="px-3 py-2 font-semibold text-start whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => {
                      if (sortCol === idx) setSortAsc((s) => !s);
                      else { setSortCol(idx); setSortAsc(true); }
                    }}
                    className="hover:text-amber-600"
                  >
                    {h || `Col ${idx + 1}`} {sortCol === idx ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
            {processedRows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3 py-2 text-slate-800 dark:text-slate-200">{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EmailHeadersBench({ sharedInput }: { sharedInput: string }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const looksHeaders = /^(From|Received|Authentication-Results):/im.test(sharedInput);

  const [raw, setRaw] = useState(() =>
    looksHeaders
      ? sharedInput
      : `From: security@example.org\nTo: admin@fikralab.app\nSubject: Security Alert Digest\nDate: Fri, 12 Dec 2026 10:15:00 +0000\nMessage-ID: <msg-901@example.org>\nAuthentication-Results: mx.fikralab.app; spf=pass; dkim=pass; dmarc=pass\nReceived: from relay2.mail.org ([198.51.100.44]) by mx.fikralab.app; Fri, 12 Dec 2026 10:15:04 +0000\nReceived: from smtp1.example.org ([203.0.113.10]) by relay2.mail.org; Fri, 12 Dec 2026 10:15:00 +0000`
  );
  const info = useMemo(() => analyzeEmailHeaders(raw), [raw]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <OutputRow label={wb.emailSpf} value={info.spf} />
        <OutputRow label={wb.emailDkim} value={info.dkim} />
        <OutputRow label={wb.emailDmarc} value={info.dmarc} />
      </div>
      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{wb.emailHops} ({info.hops.length})</p>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
          {info.hops.map((hop) => (
            <div key={hop.index} className="p-3 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 font-mono">
              <span className="font-semibold text-slate-900 dark:text-white break-all">
                #{hop.index}: {hop.host} {hop.ip ? `[${hop.ip}]` : ''}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {hop.delaySec !== null ? `+${hop.delaySec}s` : 'Origin'} · {hop.timestamp ?? ''}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SteganographyBench() {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const [mode, setMode] = useState<'embed' | 'extract'>('embed');
  const [secretText, setSecretText] = useState('Hidden FikraLab payload');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [capacity, setCapacity] = useState<{ width: number; height: number; maxBytes: number } | null>(null);
  const [outputPngUrl, setOutputPngUrl] = useState<string | null>(null);
  const [extracted, setExtracted] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      setCapacity(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    void getImageStegoCapacityBytes(file).then(setCapacity).catch(() => setCapacity(null));
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const handleGenerateCarrier = async () => {
    try {
      const sample = await generateSampleCarrierPngFile();
      setFile(sample);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to generate carrier PNG.');
    }
  };

  const handleRun = async () => {
    if (!file) return;
    setErr(null);
    try {
      if (mode === 'embed') {
        const url = await embedTextInImageFile(file, secretText);
        setOutputPngUrl(url);
        setExtracted('');
      } else {
        const txt = await extractTextFromImageFile(file);
        setExtracted(txt);
        setOutputPngUrl(null);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Steganography operation failed.');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
          <button type="button" onClick={() => setMode('embed')} className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg ${mode === 'embed' ? 'bg-white dark:bg-slate-900' : ''}`}>{wb.stegoEmbedTab}</button>
          <button type="button" onClick={() => setMode('extract')} className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg ${mode === 'extract' ? 'bg-white dark:bg-slate-900' : ''}`}>{wb.stegoExtractTab}</button>
        </div>
        <button type="button" onClick={handleRun} disabled={!file} className="min-h-[38px] px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white disabled:opacity-40">
          {mode === 'embed' ? wb.stegoEncodeBtn : wb.stegoExtractBtn}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer">
          <FolderOpen className="w-3.5 h-3.5" />
          <span>{file ? `${file.name} (${Math.round(file.size / 1024)} KB)` : wb.stegoPickImage}</span>
          <input type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <button type="button" onClick={handleGenerateCarrier} className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-400">
          {wb.stegoSampleImage}
        </button>
        {capacity && (
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {capacity.width}×{capacity.height} · {wb.stegoCapacity}: {capacity.maxBytes} B
          </span>
        )}
      </div>

      {previewUrl && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-2 bg-slate-50 dark:bg-slate-950/50 inline-block">
          <img src={previewUrl} alt={file?.name ?? 'Carrier'} className="max-h-40 rounded-lg object-contain" />
        </div>
      )}

      {mode === 'embed' && (
        <textarea rows={3} value={secretText} onChange={(e) => setSecretText(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      )}

      {err && <p className="text-xs text-rose-600">{err}</p>}

      {outputPngUrl && (
        <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">{wb.stegoReady}</span>
          <a href={outputPngUrl} download="stego-output.png" className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white">
            <Download className="w-3.5 h-3.5" />
            <span>{wb.downloadPng}</span>
          </a>
        </div>
      )}

      {extracted && <OutputRow label={wb.stegoExtractedLabel} value={extracted} />}
    </div>
  );
}

function InvisibleCharsBench({ sharedInput, onSharedInputChange }: { sharedInput: string; onSharedInputChange: (v: string) => void }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const [text, setText] = useState(() => sharedInput || 'Hello\u200BWorld\uFEFF!');
  const report = useMemo(() => inspectInvisibleCharacters(text), [text]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {wb.invisibleDetected}: <span className="font-mono text-amber-600">{report.totalCount}</span>
        </span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setText(report.cleaned); onSharedInputChange(report.cleaned); }} className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 text-white">
            <Trash2 className="w-3.5 h-3.5" />
            <span>{wb.invisibleStripBtn}</span>
          </button>
          <CopyButton value={report.cleaned} label={wb.copyClean} />
        </div>
      </div>

      <textarea rows={4} value={text} onChange={(e) => { setText(e.target.value); onSharedInputChange(e.target.value); }} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <OutputRow label={wb.invisibleHighlighted} value={report.highlighted} />
      {report.findings.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {report.findings.map((f) => (
            <span key={f.codePoint} className="px-2.5 py-1 text-xs font-mono rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30">
              {f.codePoint} · {f.name} (×{f.count})
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function FixGarbledBench({ sharedInput, onSharedInputChange }: { sharedInput: string; onSharedInputChange: (v: string) => void }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;

  const [text, setText] = useState(() => sharedInput || 'CafÃ© & RÃ©sumÃ© â€” FikraLab');
  const fixed = useMemo(() => repairGarbledMojibake(text), [text]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <textarea rows={4} value={text} onChange={(e) => { setText(e.target.value); onSharedInputChange(e.target.value); }} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <div className="grid grid-cols-1 gap-3">
        <OutputRow label={wb.mojibakeBest} value={fixed.bestSuggestion} />
        <OutputRow label="Windows-1252 → UTF-8" value={fixed.cp1252ToUtf8} />
        <OutputRow label="Latin-1 (ISO-8859-1) → UTF-8" value={fixed.latin1ToUtf8} />
        <OutputRow label="Double UTF-8" value={fixed.doubleUtf8} />
      </div>
    </div>
  );
}

function StringSizeBench({ sharedInput, onSharedInputChange }: { sharedInput: string; onSharedInputChange: (v: string) => void }) {
  const { t } = useI18n();
  const wb = t.securityStudio.workbenches;
  const metrics = useMemo(() => calculateStringMetrics(sharedInput), [sharedInput]);
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <textarea rows={5} value={sharedInput} onChange={(e) => onSharedInputChange(e.target.value)} className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricBox label={wb.metricUtf8} value={metrics.utf8Bytes} />
        <MetricBox label={wb.metricUtf16} value={metrics.utf16CodeUnits} />
        <MetricBox label={wb.metricCodePoints} value={metrics.codePoints} />
        <MetricBox label={wb.metricWords} value={metrics.words} />
        <MetricBox label={wb.metricLines} value={metrics.lines} />
        <MetricBox label={wb.metricEntropy} value={metrics.shannonEntropy} />
      </div>
    </div>
  );
}

// ============================================================================
// SMALL PURE UI HELPERS
// ============================================================================

function OutputRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1.5 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">{label}</span>
        <CopyButton value={value} />
      </div>
      <p className="text-xs font-mono text-slate-900 dark:text-slate-100 break-all select-all">{value || '—'}</p>
    </div>
  );
}

function MetricBox({ label, value }: { label: string; value: number }) {
  return (
    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="text-lg font-bold font-mono tabular-nums text-slate-950 dark:text-white mt-0.5">{value}</p>
    </div>
  );
}
