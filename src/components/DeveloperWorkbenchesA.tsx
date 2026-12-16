import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bold,
  CheckCircle2,
  Download,
  FileCheck2,
  Italic,
  KeyRound,
  Link2,
  List as ListIcon,
  Lock,
  RefreshCw,
  ShieldCheck,
  Underline,
  Upload,
} from 'lucide-react';
import { sanitizeWysiwygHtml } from '../core/imageEngine';
import {
  DEV_HASH_ALGOS,
  analyzePasswordStrength,
  arabicToRoman,
  asciiBinaryToText,
  base64ToUtf8,
  bcryptHashDev,
  bcryptVerifyDev,
  computeHmacDev,
  computeTotpCode,
  convertAllCases,
  decodeOutlookSafelink,
  decodeUlid,
  decryptClassicCipher,
  diffJsonObjects,
  encryptClassicCipher,
  entropyHexToBip39,
  escapeHtmlEntities,
  formatBigIntToBase,
  formatDateMulti,
  generateBip39Data,
  generateRandomBase32Secret,
  generateRsaKeyPairPem,
  generateTokens,
  generateUlidBatch,
  generateUuidBatch,
  hashTextDev,
  HTTP_STATUS_CODES,
  inspectBip39Mnemonic,
  inspectPdfSignatures,
  MIME_TYPE_DB,
  natoToText,
  parseBigIntInBase,
  parseColorString,
  parseFlexibleDate,
  parseUserAgentString,
  romanToArabic,
  slugifyText,
  textToAsciiBinary,
  textToNato,
  textToUnicodeFormats,
  transformListText,
  unescapeHtmlEntities,
  unicodeToText,
  utf8ToBase64,
  type Bip39Lang,
  type ClassicCipherAlgo,
  type DevHashAlgo,
  type HashOutputEncoding,
} from '../core/developerEngine';
import type { DevToolId } from '../core/developerCatalog';
import { decodeJwtToken, signJwtHs256, verifyJwtHmac } from '../core/securityEngine';
import { DevCopyButton, downloadDevFile } from './DeveloperTransformWorkbench';
import type { DevWorkbenchProps } from './DeveloperWorkbenchRouter';
import { useI18n } from '../i18n';

const CARD_CLS = 'rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 min-w-0';
const INPUT_CLS =
  'w-full min-h-[40px] sm:min-h-[38px] px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500';
const MONO_AREA =
  'w-full p-3 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500 resize-y';
const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shrink-0';
const BTN_GHOST =
  'inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-amber-400 text-slate-700 dark:text-slate-200 transition-colors shrink-0';

function useSeededInput(defaultValue: string, props?: DevWorkbenchProps, syncShared = false) {
  const [val, setVal] = useState<string>(() => {
    if (props?.launchSeed?.value) return props.launchSeed.value;
    if (syncShared && props?.sharedInput?.trim()) return props.sharedInput;
    return defaultValue;
  });

  useEffect(() => {
    if (props?.launchSeed?.value) {
      setVal(props.launchSeed.value);
    }
  }, [props?.launchSeed?.token, props?.launchSeed?.value]);

  const update = (next: string) => {
    setVal(next);
    if (syncShared) props?.onSharedInputChange?.(next);
  };

  return [val, update] as const;
}

// ---------------------------------------------------------------------------
// CRYPTO & SECURITY WORKBENCHES
// ---------------------------------------------------------------------------

export function TokenGeneratorBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [length, setLength] = useState(32);
  const [count, setCount] = useState(5);
  const [uppercase, setUppercase] = useState(true);
  const [lowercase, setLowercase] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(false);
  const [excludeSimilar, setExcludeSimilar] = useState(false);
  const [seed, setSeed] = useState(0);

  const tokens = useMemo(
    () => generateTokens({ length, count, uppercase, lowercase, numbers, symbols, excludeSimilar }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [length, count, uppercase, lowercase, numbers, symbols, excludeSimilar, seed]
  );

  return (
    <div className="space-y-4">
      <div className={CARD_CLS}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 space-y-1">
            <span>{ui.lengthLabel}: <strong className="font-mono tabular-nums">{length}</strong></span>
            <input type="range" min={6} max={128} value={length} onChange={(e) => setLength(Number(e.target.value))} className="w-full accent-amber-500" />
          </label>
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 space-y-1">
            <span>{ui.quantityLabel}</span>
            <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} className={INPUT_CLS} />
          </label>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-2">
            {([
              ['ABC', uppercase, setUppercase],
              ['abc', lowercase, setLowercase],
              ['123', numbers, setNumbers],
              ['!@#', symbols, setSymbols],
              ['0O1l', excludeSimilar, setExcludeSimilar],
            ] as const).map(([lbl, val, setter]) => (
              <label key={lbl} className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input type="checkbox" checked={val} onChange={(e) => setter(e.target.checked)} className="accent-amber-500" />
                <span className="font-mono">{lbl === '0O1l' ? 'No 0O1l' : lbl}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setSeed((s) => s + 1)} className={BTN_PRIMARY}>
            <RefreshCw className="w-3.5 h-3.5" /> {ui.regenerate}
          </button>
          <DevCopyButton value={tokens.join('\n')} />
        </div>
      </div>

      <div className={CARD_CLS}>
        <textarea readOnly rows={Math.min(12, Math.max(4, tokens.length + 1))} dir="ltr" value={tokens.join('\n')} className={MONO_AREA} />
      </div>
    </div>
  );
}

export function HashTextBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [text, setText] = useSeededInput('FikraLab Developer Studio', wb, true);
  const [encoding, setEncoding] = useState<HashOutputEncoding>('hex');

  const digests = useMemo(
    () => DEV_HASH_ALGOS.map((algo) => ({ algo, digest: hashTextDev(text, algo, encoding) })),
    [text, encoding]
  );

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' space-y-3'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{ui.inputLabel}</span>
          <select value={encoding} onChange={(e) => setEncoding(e.target.value as HashOutputEncoding)} className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200">
            <option value="hex">Hexadecimal (lowercase)</option>
            <option value="HEX">Hexadecimal (UPPERCASE)</option>
            <option value="base64">Base64</option>
            <option value="base64url">Base64url</option>
            <option value="binary">Binary (0101)</option>
          </select>
        </div>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className={MONO_AREA} placeholder={ui.pasteCodePlaceholder} />
      </div>

      <div className="grid grid-cols-1 gap-2">
        {digests.map(({ algo, digest }) => (
          <div key={algo} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-amber-600 dark:text-amber-400">{algo}</div>
              <div dir="ltr" className="font-mono text-xs text-slate-800 dark:text-slate-200 break-all mt-0.5">{digest}</div>
            </div>
            <DevCopyButton value={digest} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BcryptBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [plain, setPlain] = useSeededInput('my-super-secret-password', wb, true);
  const [rounds, setRounds] = useState(10);
  const [generatedHash, setGeneratedHash] = useState(() => bcryptHashDev(plain, 10));
  const [verifyPlain, setVerifyPlain] = useState(plain);
  const [verifyHash, setVerifyHash] = useState(() =>
    wb?.launchSeed?.value?.startsWith('$2') ? wb.launchSeed.value : generatedHash
  );

  useEffect(() => {
    if (wb?.launchSeed?.value?.startsWith('$2')) {
      setVerifyHash(wb.launchSeed.value);
    }
  }, [wb?.launchSeed]);

  const isMatch = useMemo(() => bcryptVerifyDev(verifyPlain, verifyHash), [verifyPlain, verifyHash]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className={CARD_CLS + ' space-y-3'}>
        <div className="text-sm font-semibold text-slate-900 dark:text-white">{ui.hashAction}</div>
        <input type="text" value={plain} onChange={(e) => setPlain(e.target.value)} className={INPUT_CLS} />
        <label className="block text-xs text-slate-600 dark:text-slate-300">
          {ui.saltRounds}: <strong className="font-mono tabular-nums">{rounds}</strong>
          <input type="range" min={4} max={12} value={rounds} onChange={(e) => setRounds(Number(e.target.value))} className="w-full accent-amber-500 mt-1" />
        </label>
        <button
          type="button"
          onClick={() => {
            const h = bcryptHashDev(plain, rounds);
            setGeneratedHash(h);
            setVerifyHash(h);
            setVerifyPlain(plain);
          }}
          className={BTN_PRIMARY}
        >
          <Lock className="w-3.5 h-3.5" /> {ui.generateBtn}
        </button>
        <div className="flex items-center gap-2">
          <input readOnly dir="ltr" value={generatedHash} className={INPUT_CLS + ' font-mono'} />
          <DevCopyButton value={generatedHash} />
        </div>
      </div>

      <div className={CARD_CLS + ' space-y-3'}>
        <div className="text-sm font-semibold text-slate-900 dark:text-white">{ui.verifyAction}</div>
        <input type="text" value={verifyPlain} onChange={(e) => setVerifyPlain(e.target.value)} placeholder={ui.plaintextPlaceholder} className={INPUT_CLS} />
        <input type="text" dir="ltr" value={verifyHash} onChange={(e) => setVerifyHash(e.target.value)} placeholder="$2a$10$..." className={INPUT_CLS + ' font-mono'} />
        <div className={`px-3 py-2.5 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
          isMatch
            ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
            : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
        }`}>
          {isMatch ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{isMatch ? ui.matchLabel : ui.noMatchLabel}</span>
        </div>
      </div>
    </div>
  );
}

export function UuidUlidBench({ mode }: { mode: 'uuid' | 'ulid' }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [version, setVersion] = useState<'v4' | 'v1' | 'nil'>('v4');
  const [count, setCount] = useState(5);
  const [seed, setSeed] = useState(0);
  const [inspectUlid, setInspectUlid] = useState('');

  const items = useMemo(
    () => (mode === 'uuid' ? generateUuidBatch(version, count) : generateUlidBatch(count)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, version, count, seed]
  );

  const decoded = useMemo(() => decodeUlid(inspectUlid || items[0] || ''), [inspectUlid, items]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap items-center gap-3'}>
        {mode === 'uuid' && (
          <select value={version} onChange={(e) => setVersion(e.target.value as 'v4' | 'v1' | 'nil')} className="min-h-[38px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
            <option value="v4">UUID v4 (Random)</option>
            <option value="v1">UUID v1 (Timestamp)</option>
            <option value="nil">NIL UUID</option>
          </select>
        )}
        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span>{ui.quantityLabel}:</span>
          <input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} className="w-20 min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums" />
        </label>
        <button type="button" onClick={() => setSeed((s) => s + 1)} className={BTN_PRIMARY}>
          <RefreshCw className="w-3.5 h-3.5" /> {ui.regenerate}
        </button>
        <DevCopyButton value={items.join('\n')} />
      </div>

      <div className={CARD_CLS}>
        <textarea readOnly dir="ltr" rows={Math.min(14, Math.max(5, items.length + 1))} value={items.join('\n')} className={MONO_AREA} />
      </div>

      {mode === 'ulid' && (
        <div className={CARD_CLS + ' space-y-2'}>
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{ui.decodeUlid}</div>
          <input type="text" dir="ltr" value={inspectUlid} onChange={(e) => setInspectUlid(e.target.value)} placeholder={items[0]} className={INPUT_CLS + ' font-mono'} />
          {decoded.valid && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono tabular-nums break-all">Unix ms: {decoded.timestampMs}</div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono break-all">ISO: {decoded.isoDate}</div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono break-all">Entropy: {decoded.randomPart}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function EncryptDecryptClassicBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [algo, setAlgo] = useState<ClassicCipherAlgo>('AES');
  const [secret, setSecret] = useState('fikralab-secret-key');
  const [plaintext, setPlaintext] = useSeededInput('Confidential API payload', wb, true);
  const [ciphertext, setCiphertext] = useState('');
  const [decrypted, setDecrypted] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      setError('');
      setCiphertext(encryptClassicCipher(algo, plaintext, secret));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [algo, plaintext, secret]);

  const handleDecrypt = () => {
    try {
      setError('');
      setDecrypted(decryptClassicCipher(algo, ciphertext, secret));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setDecrypted('');
    }
  };

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' grid grid-cols-1 sm:grid-cols-2 gap-3'}>
        <select value={algo} onChange={(e) => setAlgo(e.target.value as ClassicCipherAlgo)} className={INPUT_CLS}>
          <option value="AES">AES (CryptoJS OpenSSL Passphrase)</option>
          <option value="TripleDES">TripleDES</option>
          <option value="Rabbit">Rabbit Stream Cipher</option>
          <option value="RC4">RC4</option>
        </select>
        <input type="text" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={ui.secretPassphrase} className={INPUT_CLS + ' font-mono'} />
      </div>

      {error && <div className="text-xs font-mono text-rose-600 dark:text-rose-400 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={CARD_CLS + ' space-y-2'}>
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{ui.plaintextToEncrypted}</div>
          <textarea rows={4} value={plaintext} onChange={(e) => setPlaintext(e.target.value)} className={MONO_AREA} />
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{ui.ciphertext}</span>
            <DevCopyButton value={ciphertext} />
          </div>
          <textarea rows={4} dir="ltr" value={ciphertext} onChange={(e) => setCiphertext(e.target.value)} className={MONO_AREA} />
        </div>

        <div className={CARD_CLS + ' space-y-2'}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{ui.decryptAction}</span>
            <button type="button" onClick={handleDecrypt} className={BTN_PRIMARY}>
              {ui.decryptAction}
            </button>
          </div>
          <textarea rows={9} readOnly value={decrypted} className={MONO_AREA} placeholder={ui.decryptPlaceholder} />
        </div>
      </div>
    </div>
  );
}

export function Bip39Bench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [wordsCount, setWordsCount] = useState<12 | 15 | 18 | 21 | 24>(12);
  const [lang, setLang] = useState<Bip39Lang>('english');
  const [passphrase, setPassphrase] = useState('');
  const [mnemonic, setMnemonic] = useState(() => generateBip39Data(12, 'english').mnemonic);
  const [entropyInput, setEntropyInput] = useState('');
  const [err, setErr] = useState('');

  const inspected = useMemo(() => inspectBip39Mnemonic(mnemonic, lang, passphrase), [mnemonic, lang, passphrase]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap items-center gap-3'}>
        <select value={wordsCount} onChange={(e) => setWordsCount(Number(e.target.value) as 12 | 15 | 18 | 21 | 24)} className="min-h-[38px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
          {[12, 15, 18, 21, 24].map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
        <select value={lang} onChange={(e) => setLang(e.target.value as Bip39Lang)} className="min-h-[38px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
          <option value="english">English</option>
          <option value="french">Français</option>
          <option value="spanish">Español</option>
        </select>
        <input type="text" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder={ui.secretPassphrase} className="flex-1 min-w-[180px] min-h-[38px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
        <button
          type="button"
          onClick={() => {
            const gen = generateBip39Data(wordsCount, lang, passphrase);
            setMnemonic(gen.mnemonic);
            setEntropyInput(gen.entropyHex);
            setErr('');
          }}
          className={BTN_PRIMARY}
        >
          <RefreshCw className="w-3.5 h-3.5" /> {ui.generateBtn}
        </button>
      </div>

      <div className={CARD_CLS + ' space-y-3'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            {ui.mnemonicPhrase} ({inspected.valid ? ui.validChecksum : ui.invalidChecksum})
          </span>
          <DevCopyButton value={mnemonic} />
        </div>
        <textarea rows={3} dir="ltr" value={mnemonic} onChange={(e) => setMnemonic(e.target.value)} className={MONO_AREA} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-1">{ui.entropyHexLabel}</div>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={entropyInput || inspected.entropyHex}
                onChange={(e) => {
                  const val = e.target.value;
                  setEntropyInput(val);
                  try {
                    const out = entropyHexToBip39(val, lang, passphrase);
                    setMnemonic(out.mnemonic);
                    setErr('');
                  } catch (ex) {
                    setErr(ex instanceof Error ? ex.message : String(ex));
                  }
                }}
                className={INPUT_CLS + ' font-mono'}
              />
              <DevCopyButton value={inspected.entropyHex} />
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-1">{ui.seedHexLabel}</div>
            <div className="flex gap-2">
              <input readOnly dir="ltr" value={inspected.seedHex} className={INPUT_CLS + ' font-mono'} />
              <DevCopyButton value={inspected.seedHex} />
            </div>
          </div>
        </div>
        {err && <div className="text-xs text-amber-600 dark:text-amber-400 font-mono">{err}</div>}
      </div>
    </div>
  );
}

export function HmacBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [message, setMessage] = useSeededInput('payload=fikralab&ts=1734000000', wb, true);
  const [secret, setSecret] = useState('whsec_local_test_secret');
  const [algo, setAlgo] = useState<DevHashAlgo>('SHA256');
  const [encoding, setEncoding] = useState<HashOutputEncoding>('hex');

  const mac = useMemo(() => computeHmacDev(message, secret, algo, encoding), [message, secret, algo, encoding]);

  return (
    <div className={CARD_CLS + ' space-y-3'}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input type="text" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={ui.secretKey} className={INPUT_CLS + ' font-mono'} />
        <select value={algo} onChange={(e) => setAlgo(e.target.value as DevHashAlgo)} className={INPUT_CLS}>
          {DEV_HASH_ALGOS.map((a) => <option key={a} value={a}>HMAC-{a}</option>)}
        </select>
        <select value={encoding} onChange={(e) => setEncoding(e.target.value as HashOutputEncoding)} className={INPUT_CLS}>
          <option value="hex">Hex (lowercase)</option>
          <option value="HEX">Hex (UPPERCASE)</option>
          <option value="base64">Base64</option>
          <option value="base64url">Base64url</option>
        </select>
      </div>
      <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className={MONO_AREA} placeholder={ui.plaintextMessage} />
      <div className="flex items-center gap-2">
        <input readOnly dir="ltr" value={mac} className={INPUT_CLS + ' font-mono text-emerald-700 dark:text-emerald-300'} />
        <DevCopyButton value={mac} />
      </div>
    </div>
  );
}

export function RsaKeygenBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [bits, setBits] = useState<1024 | 2048 | 4096>(2048);
  const [busy, setBusy] = useState(false);
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string } | null>(null);

  const runGen = async () => {
    setBusy(true);
    try {
      const pair = await generateRsaKeyPairPem(bits);
      setKeys(pair);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void runGen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap items-center gap-3'}>
        <select value={bits} onChange={(e) => setBits(Number(e.target.value) as 1024 | 2048 | 4096)} className="min-h-[38px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
          <option value={1024}>1024 bits</option>
          <option value={2048}>2048 bits</option>
          <option value={4096}>4096 bits</option>
        </select>
        <button type="button" onClick={runGen} disabled={busy} className={BTN_PRIMARY}>
          <KeyRound className="w-3.5 h-3.5" /> {busy ? ui.generating : ui.generateBtn}
        </button>
      </div>

      {keys && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={CARD_CLS + ' space-y-2'}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{ui.publicKeyPem}</span>
              <div className="flex gap-2">
                <DevCopyButton value={keys.publicKey} />
                <button type="button" onClick={() => downloadDevFile('public.pem', keys.publicKey)} className={BTN_GHOST} aria-label={ui.download}>
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <textarea readOnly rows={10} dir="ltr" value={keys.publicKey} className={MONO_AREA} />
          </div>
          <div className={CARD_CLS + ' space-y-2'}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{ui.privateKeyPem}</span>
              <div className="flex gap-2">
                <DevCopyButton value={keys.privateKey} />
                <button type="button" onClick={() => downloadDevFile('private.pem', keys.privateKey)} className={BTN_GHOST} aria-label={ui.download}>
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <textarea readOnly rows={10} dir="ltr" value={keys.privateKey} className={MONO_AREA} />
          </div>
        </div>
      )}
    </div>
  );
}

export function PasswordStrengthBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [pw, setPw] = useSeededInput('Correct-Horse-Battery-99!', wb, true);
  const report = useMemo(() => analyzePasswordStrength(pw), [pw]);
  const barColors = ['bg-rose-500', 'bg-orange-500', 'bg-amber-500', 'bg-teal-500', 'bg-emerald-500'];

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' space-y-3'}>
        <input type="text" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={ui.passwordPlaceholder} className={INPUT_CLS + ' font-mono text-base'} />
        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className={`h-full transition-all ${barColors[report.score]}`} style={{ width: `${Math.max(5, (report.score + 1) * 20)}%` }} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <span className="text-slate-900 dark:text-white font-mono tabular-nums">{report.label} ({report.score}/4)</span>
          <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {report.entropyBits} {ui.entropyBits} · {ui.charsetLabel} {report.charsetSize}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          [ui.onlineThrottled, report.crackTimeOnline],
          [ui.offlineSlowHash, report.crackTimeOfflineSlow],
          [ui.gpuClusterFast, report.crackTimeOfflineFast],
        ].map(([label, time]) => (
          <div key={label} className={CARD_CLS}>
            <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">{time}</div>
          </div>
        ))}
      </div>

      {report.warnings.length > 0 && (
        <div className={CARD_CLS + ' border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'}>
          <ul className="text-xs text-amber-800 dark:text-amber-300 space-y-1 list-disc ps-4">
            {report.warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

export function PdfSignatureCheckerBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [fileName, setFileName] = useState('');
  const [report, setReport] = useState<ReturnType<typeof inspectPdfSignatures> | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (file: File) => {
    setFileName(file.name);
    const buf = await file.arrayBuffer();
    setReport(inspectPdfSignatures(buf));
  };

  return (
    <div className="space-y-4">
      <div
        onClick={() => inputRef.current?.click()}
        className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-amber-500 bg-white dark:bg-slate-900 p-8 text-center cursor-pointer transition-colors"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
        <FileCheck2 className="w-8 h-8 mx-auto text-amber-500 mb-2" />
        <div className="text-sm font-semibold text-slate-900 dark:text-white">
          {fileName || ui.dropPdfPrompt}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          {ui.pdfScanHint}
        </div>
      </div>

      {report && (
        <div className={CARD_CLS + ' space-y-3'}>
          {!report.isPdf ? (
            <div className="text-xs text-rose-600 font-semibold">{ui.notValidPdf}</div>
          ) : report.signatureCount === 0 ? (
            <div className="text-xs text-slate-600 dark:text-slate-300">{ui.noSignaturesFound}</div>
          ) : (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {ui.foundSignatures}: <span className="font-mono tabular-nums">{report.signatureCount}</span>
              </div>
              {report.signatures.map((sig) => (
                <div key={sig.index} className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs space-y-1 font-mono break-all">
                  <div className="font-bold text-slate-900 dark:text-white">#{sig.index} — {sig.subFilter}</div>
                  {sig.signerCn && <div>CN: {sig.signerCn}</div>}
                  {sig.issuerCn && <div>Issuer: {sig.issuerCn}</div>}
                  {sig.validFrom && <div>Valid: {sig.validFrom} → {sig.validTo}</div>}
                  {sig.byteRange && <div>ByteRange: [{sig.byteRange.join(', ')}]</div>}
                  {sig.reason && <div>Reason: {sig.reason}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// CONVERTERS WORKBENCHES
// ---------------------------------------------------------------------------

export function DateTimeConverterBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [input, setInput] = useSeededInput(new Date().toISOString(), wb, false);
  const [mode, setMode] = useState<'auto' | 'iso' | 'unix-s' | 'unix-ms' | 'objectid'>('auto');
  const parsed = useMemo(() => parseFlexibleDate(input, mode), [input, mode]);
  const formatted = useMemo(() => (parsed ? formatDateMulti(parsed) : null), [parsed]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap gap-2'}>
        <input type="text" dir="ltr" value={input} onChange={(e) => setInput(e.target.value)} className="flex-1 min-w-[200px] min-h-[40px] px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
        <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
          <option value="auto">{ui.autoDetect}</option>
          <option value="iso">ISO / Date</option>
          <option value="unix-s">Unix Seconds</option>
          <option value="unix-ms">Unix Milliseconds</option>
          <option value="objectid">MongoDB ObjectId</option>
        </select>
        <button type="button" onClick={() => setInput(new Date().toISOString())} className={BTN_PRIMARY}>{ui.nowBtn}</button>
      </div>

      {formatted ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {Object.entries(formatted).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-500">{k}</div>
                <div dir="ltr" className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 truncate">{v}</div>
              </div>
              <DevCopyButton value={v} />
            </div>
          ))}
        </div>
      ) : (
        <div className={CARD_CLS + ' text-xs text-rose-600'}>{ui.invalidDate}</div>
      )}
    </div>
  );
}

export function IntegerBaseConverterBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [rawVal, setRawVal] = useState('255');
  const [fromBase, setFromBase] = useState(10);
  const [customBase, setCustomBase] = useState(36);

  const parsed = useMemo(() => {
    try {
      return { value: parseBigIntInBase(rawVal, fromBase), error: '' };
    } catch (e) {
      return { value: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [rawVal, fromBase]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap gap-3 items-center'}>
        <input type="text" dir="ltr" value={rawVal} onChange={(e) => setRawVal(e.target.value)} className="flex-1 min-w-[180px] min-h-[40px] px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
        <select value={fromBase} onChange={(e) => setFromBase(Number(e.target.value))} className="min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
          <option value={2}>Binary (2)</option>
          <option value={8}>Octal (8)</option>
          <option value={10}>Decimal (10)</option>
          <option value={16}>Hex (16)</option>
          <option value={64}>Base64</option>
          <option value={36}>Base 36</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs">
          <span>{ui.customTargetBase}:</span>
          <input type="number" min={2} max={36} value={customBase} onChange={(e) => setCustomBase(Math.max(2, Math.min(36, Number(e.target.value) || 2)))} className="w-16 min-h-[38px] px-2 py-1.5 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
        </label>
      </div>
      {parsed.error ? (
        <div className={CARD_CLS + ' text-xs text-rose-600 font-mono'}>{parsed.error}</div>
      ) : parsed.value !== null && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {[
            ['Binary (2)', formatBigIntToBase(parsed.value, 2)],
            ['Octal (8)', formatBigIntToBase(parsed.value, 8)],
            ['Decimal (10)', formatBigIntToBase(parsed.value, 10)],
            ['Hex (16)', formatBigIntToBase(parsed.value, 16)],
            ['Base64', formatBigIntToBase(parsed.value, 64)],
            [`Base ${customBase}`, formatBigIntToBase(parsed.value, customBase)],
          ].map(([label, val]) => (
            <div key={label} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-500">{label}</div>
                <div dir="ltr" className="font-mono text-xs break-all text-slate-900 dark:text-white">{val}</div>
              </div>
              <DevCopyButton value={val} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RomanNumeralBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [arabic, setArabic] = useState('2026');
  const [roman, setRoman] = useState('MMXXVI');

  const toRoman = useMemo(() => {
    try { return { v: arabicToRoman(Number(arabic)), err: '' }; }
    catch (e) { return { v: '', err: e instanceof Error ? e.message : '' }; }
  }, [arabic]);

  const toArabic = useMemo(() => {
    try { return { v: String(romanToArabic(roman)), err: '' }; }
    catch (e) { return { v: '', err: e instanceof Error ? e.message : '' }; }
  }, [roman]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className={CARD_CLS + ' space-y-2'}>
        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{ui.arabicToRoman}</div>
        <input type="number" min={1} max={3999} value={arabic} onChange={(e) => setArabic(e.target.value)} className={INPUT_CLS + ' font-mono'} />
        <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-sm">
          <span>{toRoman.err || toRoman.v}</span>
          <DevCopyButton value={toRoman.v} />
        </div>
      </div>
      <div className={CARD_CLS + ' space-y-2'}>
        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{ui.romanToArabic}</div>
        <input type="text" dir="ltr" value={roman} onChange={(e) => setRoman(e.target.value)} className={INPUT_CLS + ' font-mono'} />
        <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums">
          <span>{toArabic.err || toArabic.v}</span>
          <DevCopyButton value={toArabic.v} />
        </div>
      </div>
    </div>
  );
}

export function Base64StringBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [plain, setPlain] = useSeededInput('FikraLab Offline Developer Studio', wb, true);
  const [urlSafe, setUrlSafe] = useState(false);
  const [b64, setB64] = useState(() => utf8ToBase64(plain, false));
  const [error, setError] = useState('');

  useEffect(() => {
    setB64(utf8ToBase64(plain, urlSafe));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plain]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className={CARD_CLS + ' space-y-2'}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold">{ui.utf8String}</span>
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
            <input type="checkbox" checked={urlSafe} onChange={(e) => { setUrlSafe(e.target.checked); setB64(utf8ToBase64(plain, e.target.checked)); }} className="accent-amber-500" />
            {ui.urlSafe}
          </label>
        </div>
        <textarea
          rows={8}
          value={plain}
          onChange={(e) => {
            setPlain(e.target.value);
            setError('');
            setB64(utf8ToBase64(e.target.value, urlSafe));
          }}
          className={MONO_AREA}
        />
        <DevCopyButton value={plain} />
      </div>

      <div className={CARD_CLS + ' space-y-2'}>
        <div className="text-xs font-semibold">{ui.base64Encoded}</div>
        <textarea
          rows={8}
          dir="ltr"
          value={b64}
          onChange={(e) => {
            setB64(e.target.value);
            try {
              setPlain(base64ToUtf8(e.target.value));
              setError('');
            } catch {
              setError(ui.invalidBase64);
            }
          }}
          className={MONO_AREA}
        />
        {error && <div className="text-xs text-rose-600">{error}</div>}
        <DevCopyButton value={b64} />
      </div>
    </div>
  );
}

export function Base64FileBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [dataUrl, setDataUrl] = useState('');
  const [fileName, setFileName] = useState('decoded-file.bin');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const onPickFile = (f: File) => {
    setFileName(f.name);
    const reader = new FileReader();
    reader.onload = () => setDataUrl(String(reader.result ?? ''));
    reader.readAsDataURL(f);
  };

  const handleDownloadDecoded = () => {
    if (!dataUrl) return;
    const url = dataUrl.startsWith('data:') ? dataUrl : `data:application/octet-stream;base64,${dataUrl.trim()}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'decoded-file.bin';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap items-center justify-between gap-3'}>
        <input ref={fileRef} type="file" className="hidden" onChange={(e) => e.target.files?.[0] && onPickFile(e.target.files[0])} />
        <button type="button" onClick={() => fileRef.current?.click()} className={BTN_PRIMARY}>
          <Upload className="w-3.5 h-3.5" /> {ui.fileToBase64}
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <input type="text" value={fileName} onChange={(e) => setFileName(e.target.value)} className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          <button type="button" onClick={handleDownloadDecoded} disabled={!dataUrl} className={BTN_GHOST}>
            <Download className="w-3.5 h-3.5" /> {ui.base64ToFile}
          </button>
        </div>
      </div>

      <div className={CARD_CLS + ' space-y-2'}>
        <div className="flex justify-between items-center">
          <span className="text-xs font-semibold">Base64 / Data URL</span>
          <DevCopyButton value={dataUrl} />
        </div>
        <textarea rows={8} dir="ltr" value={dataUrl} onChange={(e) => setDataUrl(e.target.value)} placeholder={ui.pickFileOrPaste} className={MONO_AREA} />
        {dataUrl.startsWith('data:image/') && (
          <img src={dataUrl} alt="Base64 preview" className="max-h-48 rounded-lg border border-slate-200 dark:border-slate-700" />
        )}
      </div>
    </div>
  );
}

export function ColorConverterBench({ wb }: { wb?: DevWorkbenchProps }) {
  const [colorInput, setColorInput] = useSeededInput('#f59e0b', wb, false);
  const parsed = useMemo(() => parseColorString(colorInput), [colorInput]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap items-center gap-3'}>
        <input
          type="color"
          value={parsed?.hex ?? '#f59e0b'}
          onChange={(e) => setColorInput(e.target.value)}
          className="w-12 h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0"
        />
        <input
          type="text"
          dir="ltr"
          value={colorInput}
          onChange={(e) => setColorInput(e.target.value)}
          placeholder="#f59e0b, rgb(245,158,11), hsl(38,92%,50%), coral..."
          className="flex-1 min-w-[200px] min-h-[40px] px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        />
      </div>

      {parsed && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {[
            ['HEX', parsed.hex],
            ['HEX8', parsed.hex8],
            ['RGB', parsed.rgb],
            ['RGBA', parsed.rgba],
            ['HSL', parsed.hsl],
            ['HWB', parsed.hwb],
            ['CSS', parsed.cssName],
          ].map(([lbl, val]) => (
            <div key={lbl} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-500">{lbl}</div>
                <div dir="ltr" className="font-mono text-xs font-semibold text-slate-900 dark:text-white truncate">{val}</div>
              </div>
              <DevCopyButton value={val} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CaseConverterBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [text, setText] = useSeededInput('fikraLab developer studio offline', wb, true);
  const cases = useMemo(() => convertAllCases(text), [text]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS}>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={ui.plaintextPlaceholder} className={MONO_AREA} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {Object.entries(cases).map(([name, val]) => (
          <div key={name} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">{name}</div>
              <div dir="ltr" className="font-mono text-xs truncate text-slate-900 dark:text-white">{val}</div>
            </div>
            <DevCopyButton value={val} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BidirectionalPairBench({ mode, wb }: { mode: 'nato' | 'binary' | 'url' | 'html-entities' | 'slug'; wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const defaultTxt =
    mode === 'nato'
      ? 'FikraLab 2026'
      : mode === 'binary'
      ? 'Hello'
      : mode === 'url'
      ? 'https://fikralab.dev/search?q=offline studio&lang=en'
      : mode === 'html-entities'
      ? '<div class="card">5 > 3 & "safe"</div>'
      : 'FikraLab Developer Studio: 100% Offline!';

  const [left, setLeft] = useSeededInput(defaultTxt, wb, true);
  const [right, setRight] = useState('');
  const [separator, setSeparator] = useState('-');

  useEffect(() => {
    if (mode === 'nato') setRight(textToNato(left));
    else if (mode === 'binary') setRight(textToAsciiBinary(left));
    else if (mode === 'url') setRight(encodeURIComponent(left));
    else if (mode === 'html-entities') setRight(escapeHtmlEntities(left));
    else setRight(slugifyText(left, separator));
  }, [left, mode, separator]);

  const handleRightChange = (val: string) => {
    setRight(val);
    try {
      if (mode === 'nato') setLeft(natoToText(val));
      else if (mode === 'binary') setLeft(asciiBinaryToText(val));
      else if (mode === 'url') setLeft(decodeURIComponent(val));
      else if (mode === 'html-entities') setLeft(unescapeHtmlEntities(val));
    } catch {
      // partial edit
    }
  };

  return (
    <div className="space-y-3">
      {mode === 'slug' && (
        <div className={CARD_CLS + ' flex flex-wrap items-center gap-3'}>
          <span className="text-xs font-semibold">{ui.separatorLabel}:</span>
          {['-', '_', '.'].map((s) => (
            <button key={s} type="button" onClick={() => setSeparator(s)} className={separator === s ? BTN_PRIMARY : BTN_GHOST}>
              <code className="font-mono">{s}</code>
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={CARD_CLS + ' space-y-2'}>
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold">{ui.inputLabel}</span>
            <DevCopyButton value={left} />
          </div>
          <textarea rows={7} value={left} onChange={(e) => setLeft(e.target.value)} className={MONO_AREA} />
        </div>
        <div className={CARD_CLS + ' space-y-2'}>
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold">{ui.outputLabel}</span>
            <DevCopyButton value={right} />
          </div>
          <textarea rows={7} readOnly={mode === 'slug'} dir="ltr" value={right} onChange={(e) => handleRightChange(e.target.value)} className={MONO_AREA} />
        </div>
      </div>
    </div>
  );
}

export function UnicodeConverterBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [text, setText] = useSeededInput('FikraLab 🚀 العربية', wb, true);
  const [rawUnicode, setRawUnicode] = useState('');
  const formats = useMemo(() => textToUnicodeFormats(text), [text]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={CARD_CLS + ' space-y-2'}>
          <span className="text-xs font-semibold">{ui.textToUnicode}</span>
          <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className={MONO_AREA} />
        </div>
        <div className={CARD_CLS + ' space-y-2'}>
          <span className="text-xs font-semibold">{ui.unicodeToText}</span>
          <textarea
            rows={4}
            dir="ltr"
            value={rawUnicode}
            onChange={(e) => {
              setRawUnicode(e.target.value);
              setText(unicodeToText(e.target.value));
            }}
            placeholder="\u0046\u0069\u006b\u0072\u0061 or U+1F680"
            className={MONO_AREA}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {Object.entries(formats).map(([k, v]) => (
          <div key={k} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-slate-500">{k}</div>
              <div dir="ltr" className="font-mono text-xs break-all text-slate-900 dark:text-white">{v}</div>
            </div>
            <DevCopyButton value={v} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ListConverterBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [input, setInput] = useSeededInput('react\ntypescript\nreact\nvite\ntailwind\njson', wb, true);
  const [trimItems, setTrimItems] = useState(true);
  const [removeEmpty, setRemoveEmpty] = useState(true);
  const [dedupe, setDedupe] = useState(true);
  const [lowercase, setLowercase] = useState(false);
  const [uppercase, setUppercase] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [transposeColumns, setTransposeColumns] = useState(false);
  const [sortMode, setSortMode] = useState<'none' | 'asc' | 'desc' | 'numeric-asc' | 'length'>('asc');
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [truncateLen, setTruncateLen] = useState(0);
  const [joinDelimiter, setJoinDelimiter] = useState('\n');

  const output = useMemo(
    () =>
      transformListText(input, {
        trimItems, removeEmpty, dedupe, lowercase, uppercase, reverse,
        transposeColumns, sortMode, prefix, suffix, truncateLen, joinDelimiter,
      }),
    [input, trimItems, removeEmpty, dedupe, lowercase, uppercase, reverse, transposeColumns, sortMode, prefix, suffix, truncateLen, joinDelimiter]
  );

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' space-y-3'}>
        <div className="flex flex-wrap gap-3 text-xs">
          {[
            [ui.trimLabel, trimItems, setTrimItems],
            [ui.removeEmptyLabel, removeEmpty, setRemoveEmpty],
            [ui.dedupeLabel, dedupe, setDedupe],
            [ui.lowercaseLabel, lowercase, setLowercase],
            [ui.uppercaseLabel, uppercase, setUppercase],
            [ui.reverseLabel, reverse, setReverse],
            [ui.transposeLabel, transposeColumns, setTransposeColumns],
          ].map(([label, val, setter]) => (
            <label key={String(label)} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={Boolean(val)} onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)} className="accent-amber-500" />
              <span>{String(label)}</span>
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <select value={sortMode} onChange={(e) => setSortMode(e.target.value as typeof sortMode)} className={INPUT_CLS}>
            <option value="none">{ui.noSort}</option>
            <option value="asc">{ui.sortAsc}</option>
            <option value="desc">{ui.sortDesc}</option>
            <option value="numeric-asc">{ui.sortNum}</option>
            <option value="length">{ui.sortLength}</option>
          </select>
          <input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder={ui.prefixPlaceholder} className={INPUT_CLS + ' font-mono'} />
          <input type="text" value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder={ui.suffixPlaceholder} className={INPUT_CLS + ' font-mono'} />
          <input type="number" min={0} value={truncateLen} onChange={(e) => setTruncateLen(Math.max(0, Number(e.target.value) || 0))} placeholder={ui.truncatePlaceholder} className={INPUT_CLS + ' font-mono'} />
          <select value={joinDelimiter} onChange={(e) => setJoinDelimiter(e.target.value)} className={INPUT_CLS}>
            <option value={'\n'}>Newline (\n)</option>
            <option value=", ">Comma (, )</option>
            <option value=";">Semicolon (;)</option>
            <option value={'\t'}>Tab (\t)</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={CARD_CLS}>
          <textarea rows={10} value={input} onChange={(e) => setInput(e.target.value)} className={MONO_AREA} />
        </div>
        <div className={CARD_CLS + ' space-y-2'}>
          <div className="flex justify-end"><DevCopyButton value={output} /></div>
          <textarea rows={9} readOnly value={output} className={MONO_AREA} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// WEB & MARKUP WORKBENCHES
// ---------------------------------------------------------------------------

export function UrlParserBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [rawUrl, setRawUrl] = useSeededInput('https://studio:secret@fikralab.dev:8443/tools/dev?tab=transforms&offline=true#top', wb, false);

  const parsed = useMemo(() => {
    try {
      const u = new URL(rawUrl.trim());
      const params: [string, string][] = [];
      u.searchParams.forEach((v, k) => params.push([k, v]));
      return { ok: true as const, u, params };
    } catch {
      return { ok: false as const };
    }
  }, [rawUrl]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS}>
        <input type="text" dir="ltr" value={rawUrl} onChange={(e) => setRawUrl(e.target.value)} className={INPUT_CLS + ' font-mono'} />
      </div>
      {parsed.ok ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {[
              ['Protocol', parsed.u.protocol],
              ['Origin', parsed.u.origin],
              ['Hostname', parsed.u.hostname],
              ['Port', parsed.u.port || '—'],
              ['Pathname', parsed.u.pathname],
              [ui.username, parsed.u.username || '—'],
              [ui.password, parsed.u.password || '—'],
              ['Hash', parsed.u.hash || '—'],
            ].map(([k, v]) => (
              <div key={k} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">{k}</div>
                  <div dir="ltr" className="font-mono text-xs truncate text-slate-900 dark:text-white">{v}</div>
                </div>
                <DevCopyButton value={v} />
              </div>
            ))}
          </div>
          {parsed.params.length > 0 && (
            <div className={CARD_CLS + ' space-y-2'}>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{ui.queryParams}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {parsed.params.map(([k, v], i) => (
                  <div key={`${k}-${i}`} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-xs flex justify-between gap-2 min-w-0">
                    <span className="text-amber-600 dark:text-amber-400 shrink-0">{k}</span>
                    <span className="truncate">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className={CARD_CLS + ' text-xs text-rose-600'}>{ui.invalidUrlMsg}</div>
      )}
    </div>
  );
}

export function DeviceInfoBench() {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const rows: [string, string][] = [
    ['Viewport Size', `${size.w} × ${size.h} px`],
    ['Screen Resolution', `${window.screen.width} × ${window.screen.height} px`],
    ['Device Pixel Ratio', `${window.devicePixelRatio}x`],
    ['Color Depth', `${window.screen.colorDepth}-bit`],
    ['Timezone', Intl.DateTimeFormat().resolvedOptions().timeZone],
    ['Languages', nav?.languages?.join(', ') || nav?.language || 'en'],
    ['Hardware Concurrency', `${nav?.hardwareConcurrency ?? 'N/A'}`],
    ['Max Touch Points', `${nav?.maxTouchPoints ?? 0}`],
    ['Online', nav?.onLine ? 'true' : 'false'],
    ['User Agent', nav?.userAgent ?? 'Unavailable'],
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
      {rows.map(([k, v]) => (
        <div key={k} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500">{k}</div>
            <div dir="ltr" className="font-mono text-xs text-slate-900 dark:text-white break-all">{v}</div>
          </div>
          <DevCopyButton value={v} />
        </div>
      ))}
    </div>
  );
}

export function BasicAuthBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [user, setUser] = useState('fikralab');
  const [pass, setPass] = useState('s3cr3t-token');
  const token = useMemo(() => utf8ToBase64(`${user}:${pass}`), [user, pass]);
  const header = `Authorization: Basic ${token}`;

  return (
    <div className={CARD_CLS + ' space-y-3'}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input type="text" value={user} onChange={(e) => setUser(e.target.value)} placeholder={ui.username} className={INPUT_CLS} />
        <input type="text" value={pass} onChange={(e) => setPass(e.target.value)} placeholder={ui.password} className={INPUT_CLS} />
      </div>
      <div className="flex items-center gap-2">
        <input readOnly dir="ltr" value={header} className={INPUT_CLS + ' font-mono'} />
        <DevCopyButton value={header} />
      </div>
      <div className="flex items-center gap-2">
        <input
          type="text"
          dir="ltr"
          placeholder={ui.decodeBasicPlaceholder}
          onChange={(e) => {
            try {
              const raw = e.target.value.replace(/^Authorization:\s*Basic\s+/i, '').replace(/^Basic\s+/i, '').trim();
              if (!raw) return;
              const decoded = base64ToUtf8(raw);
              const idx = decoded.indexOf(':');
              if (idx >= 0) {
                setUser(decoded.slice(0, idx));
                setPass(decoded.slice(idx + 1));
              }
            } catch { /* ignore while typing */ }
          }}
          className={INPUT_CLS + ' font-mono'}
        />
      </div>
    </div>
  );
}

export function OpenGraphBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [title, setTitle] = useState('FikraLab Developer Studio');
  const [desc, setDesc] = useState('100+ offline code transforms, encoders, validators & developer utilities.');
  const [url, setUrl] = useState('https://fikralab.dev/developer-studio');
  const [image, setImage] = useState('https://fikralab.dev/og-preview.png');
  const [type, setType] = useState('website');
  const [twitterCard, setTwitterCard] = useState('summary_large_image');

  const htmlTags = `<meta property="og:type" content="${escapeHtmlEntities(type)}" />
<meta property="og:title" content="${escapeHtmlEntities(title)}" />
<meta property="og:description" content="${escapeHtmlEntities(desc)}" />
<meta property="og:url" content="${escapeHtmlEntities(url)}" />
<meta property="og:image" content="${escapeHtmlEntities(image)}" />
<meta name="twitter:card" content="${escapeHtmlEntities(twitterCard)}" />
<meta name="twitter:title" content="${escapeHtmlEntities(title)}" />
<meta name="twitter:description" content="${escapeHtmlEntities(desc)}" />
<meta name="twitter:image" content="${escapeHtmlEntities(image)}" />`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className={CARD_CLS + ' space-y-2.5'}>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={ui.pageTitle} className={INPUT_CLS} />
        <textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={ui.descriptionLabel} className={MONO_AREA} />
        <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={ui.canonicalUrl} className={INPUT_CLS} />
        <input type="text" value={image} onChange={(e) => setImage(e.target.value)} placeholder={ui.ogImageUrl} className={INPUT_CLS} />
        <div className="grid grid-cols-2 gap-2">
          <select value={type} onChange={(e) => setType(e.target.value)} className={INPUT_CLS}>
            <option value="website">og:type website</option>
            <option value="article">og:type article</option>
            <option value="product">og:type product</option>
          </select>
          <select value={twitterCard} onChange={(e) => setTwitterCard(e.target.value)} className={INPUT_CLS}>
            <option value="summary_large_image">summary_large_image</option>
            <option value="summary">summary</option>
          </select>
        </div>
      </div>

      <div className={CARD_CLS + ' space-y-2'}>
        <div className="flex justify-between items-center">
          <span className="text-xs font-semibold">{ui.generatedMetaTags}</span>
          <DevCopyButton value={htmlTags} />
        </div>
        <textarea readOnly rows={11} dir="ltr" value={htmlTags} className={MONO_AREA} />
      </div>
    </div>
  );
}

export function OtpGeneratorBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [secret, setSecret] = useState(() => generateRandomBase32Secret(20));
  const [digits, setDigits] = useState<6 | 8>(6);
  const [period] = useState(30);
  const [algo, setAlgo] = useState<'SHA1' | 'SHA256' | 'SHA512'>('SHA1');
  const [tick, setTick] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const totp = useMemo(() => computeTotpCode(secret, digits, period, algo, tick), [secret, digits, period, algo, tick]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' grid grid-cols-1 sm:grid-cols-4 gap-3'}>
        <div className="sm:col-span-2 flex gap-2">
          <input type="text" dir="ltr" value={secret} onChange={(e) => setSecret(e.target.value.toUpperCase())} className={INPUT_CLS + ' font-mono'} />
          <button type="button" onClick={() => setSecret(generateRandomBase32Secret(20))} className={BTN_PRIMARY}>{ui.newSecretBtn}</button>
        </div>
        <select value={digits} onChange={(e) => setDigits(Number(e.target.value) as 6 | 8)} className={INPUT_CLS}>
          <option value={6}>6 digits</option>
          <option value={8}>8 digits</option>
        </select>
        <select value={algo} onChange={(e) => setAlgo(e.target.value as 'SHA1' | 'SHA256' | 'SHA512')} className={INPUT_CLS}>
          <option value="SHA1">SHA1 (RFC 6238)</option>
          <option value="SHA256">SHA256</option>
          <option value="SHA512">SHA512</option>
        </select>
      </div>

      <div className={CARD_CLS + ' flex flex-col sm:flex-row sm:items-center justify-between gap-4'}>
        <div>
          <div className="text-xs text-slate-500">{ui.currentTotp}</div>
          <div dir="ltr" className="text-3xl font-bold font-mono tabular-nums tracking-widest text-amber-600 dark:text-amber-400">
            {totp.code}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">{ui.refreshesIn}: {totp.remainingSec}s ({period}s)</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <DevCopyButton value={totp.code} label={ui.copyCode} />
          <DevCopyButton value={totp.uri} label={ui.copyUri} />
        </div>
      </div>
    </div>
  );
}

export function MimeTypesBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MIME_TYPE_DB;
    return MIME_TYPE_DB.filter(
      (m) => m.ext.includes(q) || m.mime.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-3">
      <div className={CARD_CLS}>
        <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={ui.mimeSearchPlaceholder} className={INPUT_CLS} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {filtered.map((row) => (
          <div key={row.ext} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
            <div className="min-w-0 truncate">
              <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">{row.ext}</span>
              <span className="text-xs text-slate-400 mx-2">·</span>
              <span className="font-mono text-xs text-slate-800 dark:text-slate-200">{row.mime}</span>
            </div>
            <DevCopyButton value={row.mime} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function JwtParserBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const defaultJwt = signJwtHs256(
    { alg: 'HS256', typ: 'JWT' },
    { sub: 'dev-1337', name: 'FikraLab', role: 'admin', iat: Math.floor(Date.now() / 1000) },
    'local-secret'
  );
  const [token, setToken] = useSeededInput(defaultJwt, wb, false);
  const [secret, setSecret] = useState('local-secret');
  const [verifyState, setVerifyState] = useState<string>('');
  const decodedState = useMemo(() => {
    try {
      return { ok: true as const, data: decodeJwtToken(token) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [token]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' space-y-2'}>
        <textarea rows={3} dir="ltr" value={token} onChange={(e) => setToken(e.target.value)} className={MONO_AREA} />
        <div className="flex flex-wrap gap-2">
          <input type="text" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={ui.secretKey} className="flex-1 min-w-[180px] min-h-[38px] px-3 py-1.5 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          <button
            type="button"
            onClick={async () => {
              try {
                const ok = await verifyJwtHmac(token, secret);
                setVerifyState(ok ? ui.signatureVerified : ui.signatureMismatch);
              } catch (e) {
                setVerifyState(e instanceof Error ? e.message : ui.signatureMismatch);
              }
            }}
            className={BTN_PRIMARY}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> {ui.verifyHs256}
          </button>
          {verifyState && <span className="text-xs font-semibold self-center text-amber-600 dark:text-amber-400">{verifyState}</span>}
        </div>
      </div>

      {!decodedState.ok ? (
        <div className={CARD_CLS + ' text-xs text-rose-600 font-mono'}>{decodedState.error}</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={CARD_CLS + ' space-y-2'}>
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold">{ui.headerLabel} ({decodedState.data.alg})</span>
              <DevCopyButton value={JSON.stringify(decodedState.data.header, null, 2)} />
            </div>
            <pre dir="ltr" className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-xs overflow-auto">{JSON.stringify(decodedState.data.header, null, 2)}</pre>
          </div>
          <div className={CARD_CLS + ' space-y-2'}>
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold">{ui.payloadLabel}</span>
              <DevCopyButton value={JSON.stringify(decodedState.data.payload, null, 2)} />
            </div>
            <pre dir="ltr" className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-xs overflow-auto">{JSON.stringify(decodedState.data.payload, null, 2)}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

export function KeycodeInfoBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [info, setInfo] = useState<{
    key: string;
    code: string;
    keyCode: number;
    location: number;
    modifiers: string[];
  }>({ key: 'Enter', code: 'Enter', keyCode: 13, location: 0, modifiers: [] });

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const mods: string[] = [];
      if (e.ctrlKey) mods.push('Ctrl');
      if (e.shiftKey) mods.push('Shift');
      if (e.altKey) mods.push('Alt');
      if (e.metaKey) mods.push('Meta');
      setInfo({ key: e.key, code: e.code, keyCode: e.keyCode, location: e.location, modifiers: mods });
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <div className="space-y-4">
      <div
        tabIndex={0}
        onKeyDown={(e) => {
          e.preventDefault();
          const mods: string[] = [];
          if (e.ctrlKey) mods.push('Ctrl');
          if (e.shiftKey) mods.push('Shift');
          if (e.altKey) mods.push('Alt');
          if (e.metaKey) mods.push('Meta');
          setInfo({ key: e.key, code: e.code, keyCode: e.keyCode, location: e.location, modifiers: mods });
        }}
        className="rounded-xl border-2 border-dashed border-amber-400 bg-amber-50/40 dark:bg-amber-950/20 p-8 text-center focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
      >
        <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
          {ui.pressAnyKey}
        </div>
        <div className="text-4xl font-bold font-mono text-slate-900 dark:text-white mt-2">
          {info.key === ' ' ? '(Space)' : info.key}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['event.key', info.key === ' ' ? "' '" : info.key],
          ['event.code', info.code],
          ['event.keyCode', String(info.keyCode)],
          [ui.modifiersLabel, info.modifiers.length ? info.modifiers.join(' + ') : ui.noneLabel],
        ].map(([k, v]) => (
          <div key={k} className={CARD_CLS}>
            <div className="text-[11px] text-slate-500">{k}</div>
            <div dir="ltr" className="font-mono text-sm font-semibold text-slate-900 dark:text-white mt-1 truncate">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HtmlWysiwygBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [html, setHtml] = useState('<h2>FikraLab Offline Editor</h2><p>Edit <strong>formatted content</strong> and grab clean semantic HTML.</p>');

  useEffect(() => {
    const clean = sanitizeWysiwygHtml(html);
    if (editorRef.current && editorRef.current.innerHTML !== clean) {
      editorRef.current.innerHTML = clean;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncFromEditor = () => {
    if (!editorRef.current) return;
    const raw = editorRef.current.innerHTML;
    const clean = sanitizeWysiwygHtml(raw);
    if (raw !== clean) {
      editorRef.current.innerHTML = clean;
    }
    setHtml(clean);
  };

  const exec = (cmd: string, val?: string) => {
    document.execCommand(cmd, false, val);
    syncFromEditor();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className={CARD_CLS + ' space-y-3'}>
        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
          <button type="button" onClick={() => exec('bold')} className={BTN_GHOST}><Bold className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => exec('italic')} className={BTN_GHOST}><Italic className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => exec('underline')} className={BTN_GHOST}><Underline className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => exec('insertUnorderedList')} className={BTN_GHOST}><ListIcon className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => exec('formatBlock', 'h2')} className={BTN_GHOST}>H2</button>
          <button type="button" onClick={() => exec('formatBlock', 'p')} className={BTN_GHOST}>P</button>
          <button type="button" onClick={() => exec('createLink', 'https://fikralab.dev')} className={BTN_GHOST}><Link2 className="w-3.5 h-3.5" /></button>
        </div>
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={syncFromEditor}
          className="min-h-[240px] p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
        />
      </div>

      <div className={CARD_CLS + ' space-y-2'}>
        <div className="flex justify-between items-center">
          <span className="text-xs font-semibold">{ui.htmlSource}</span>
          <DevCopyButton value={html} />
        </div>
        <textarea
          rows={12}
          dir="ltr"
          value={html}
          onChange={(e) => {
            const clean = sanitizeWysiwygHtml(e.target.value);
            setHtml(clean);
            if (editorRef.current) editorRef.current.innerHTML = clean;
          }}
          className={MONO_AREA}
        />
      </div>
    </div>
  );
}

export function UserAgentParserBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [ua, setUa] = useState(() => (typeof navigator !== 'undefined' ? navigator.userAgent : ''));
  const parsed = useMemo(() => parseUserAgentString(ua), [ua]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' space-y-2'}>
        <textarea rows={3} dir="ltr" value={ua} onChange={(e) => setUa(e.target.value)} className={MONO_AREA} />
        <button type="button" onClick={() => setUa(navigator.userAgent)} className={BTN_GHOST}>{ui.useBrowserUa}</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          ['Browser', parsed.browser],
          ['OS', parsed.os],
          ['Engine', parsed.engine],
          ['Device', parsed.deviceType],
          ['CPU Arch', parsed.cpu],
        ].map(([k, v]) => (
          <div key={k} className={CARD_CLS}>
            <div className="text-[11px] text-slate-500">{k}</div>
            <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white mt-1">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HttpStatusCodesBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HTTP_STATUS_CODES;
    return HTTP_STATUS_CODES.filter(
      (s) => String(s.code).includes(q) || s.title.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-3">
      <div className={CARD_CLS}>
        <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={ui.httpSearchPlaceholder} className={INPUT_CLS} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {filtered.map((st) => (
          <div key={st.code} className={CARD_CLS + ' space-y-1'}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">{st.code} — {st.title}</span>
              <span className="text-[11px] font-mono text-slate-400">{st.group}</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{st.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function JsonDiffBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [left, setLeft] = useState('{\n  "name": "FikraLab",\n  "version": 1,\n  "features": ["pdf", "security"],\n  "deprecated": true\n}');
  const [right, setRight] = useState('{\n  "name": "FikraLab",\n  "version": 2,\n  "features": ["pdf", "security", "developer"],\n  "offline": true\n}');

  const diffResult = useMemo(() => {
    try {
      return { entries: diffJsonObjects(JSON.parse(left), JSON.parse(right)), error: '' };
    } catch (e) {
      return { entries: [], error: e instanceof Error ? e.message : String(e) };
    }
  }, [left, right]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={CARD_CLS + ' space-y-1'}>
          <div className="text-xs font-semibold">{ui.leftJson}</div>
          <textarea rows={8} dir="ltr" value={left} onChange={(e) => setLeft(e.target.value)} className={MONO_AREA} />
        </div>
        <div className={CARD_CLS + ' space-y-1'}>
          <div className="text-xs font-semibold">{ui.rightJson}</div>
          <textarea rows={8} dir="ltr" value={right} onChange={(e) => setRight(e.target.value)} className={MONO_AREA} />
        </div>
      </div>

      <div className={CARD_CLS + ' space-y-2'}>
        <div className="text-xs font-semibold">
          {ui.structuralDiff} (<span className="font-mono tabular-nums">{diffResult.entries.length}</span> {ui.changesCount})
        </div>
        {diffResult.error ? (
          <div className="text-xs font-mono text-rose-600">{diffResult.error}</div>
        ) : diffResult.entries.length === 0 ? (
          <div className="text-xs text-emerald-600 font-semibold">{ui.objectsIdentical}</div>
        ) : (
          <div className="space-y-1.5 overflow-x-auto">
            {diffResult.entries.map((d, idx) => (
              <div key={`${d.path}-${idx}`} dir="ltr" className={`p-2 rounded-lg border font-mono text-xs break-all ${
                d.type === 'added'
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : d.type === 'removed'
                  ? 'border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
                  : 'border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
              }`}>
                <strong>{d.type.toUpperCase()}</strong> {d.path}
                {d.left !== undefined && <span className="ms-2">- {JSON.stringify(d.left)}</span>}
                {d.right !== undefined && <span className="ms-2">+ {JSON.stringify(d.right)}</span>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function OutlookSafelinkBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [raw, setRaw] = useSeededInput('https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Ffikralab.dev%2Fdocs%3Fref%3Demail&data=05%7C01&sdata=abc&reserved=0', wb, false);

  const decoded = useMemo(() => {
    try { return { ok: true as const, res: decodeOutlookSafelink(raw) }; }
    catch (e) { return { ok: false as const, err: e instanceof Error ? e.message : String(e) }; }
  }, [raw]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS}>
        <textarea rows={3} dir="ltr" value={raw} onChange={(e) => setRaw(e.target.value)} className={MONO_AREA} />
      </div>
      <div className={CARD_CLS + ' space-y-2'}>
        {decoded.ok ? (
          <>
            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{ui.extractedUrl}</div>
            <div className="flex items-center gap-2">
              <input readOnly dir="ltr" value={decoded.res.targetUrl} className={INPUT_CLS + ' font-mono'} />
              <DevCopyButton value={decoded.res.targetUrl} />
            </div>
          </>
        ) : (
          <div className="text-xs text-rose-600 font-mono">{decoded.err}</div>
        )}
      </div>
    </div>
  );
}

export function renderWorkbenchPartA(toolId: DevToolId, wb?: DevWorkbenchProps) {
  switch (toolId) {
    case 'token-generator': return <TokenGeneratorBench />;
    case 'hash-text': return <HashTextBench wb={wb} />;
    case 'bcrypt': return <BcryptBench wb={wb} />;
    case 'uuid-generator': return <UuidUlidBench mode="uuid" />;
    case 'ulid-generator': return <UuidUlidBench mode="ulid" />;
    case 'encrypt-decrypt': return <EncryptDecryptClassicBench wb={wb} />;
    case 'bip39-generator': return <Bip39Bench />;
    case 'hmac-generator': return <HmacBench wb={wb} />;
    case 'rsa-keygen': return <RsaKeygenBench />;
    case 'password-strength': return <PasswordStrengthBench wb={wb} />;
    case 'pdf-signature-checker': return <PdfSignatureCheckerBench />;
    case 'datetime-converter': return <DateTimeConverterBench wb={wb} />;
    case 'integer-base-converter': return <IntegerBaseConverterBench />;
    case 'roman-numeral-converter': return <RomanNumeralBench />;
    case 'base64-string': return <Base64StringBench wb={wb} />;
    case 'base64-file': return <Base64FileBench />;
    case 'color-converter': return <ColorConverterBench wb={wb} />;
    case 'case-converter': return <CaseConverterBench wb={wb} />;
    case 'nato-alphabet': return <BidirectionalPairBench mode="nato" wb={wb} />;
    case 'text-to-binary': return <BidirectionalPairBench mode="binary" wb={wb} />;
    case 'text-to-unicode': return <UnicodeConverterBench wb={wb} />;
    case 'list-converter': return <ListConverterBench wb={wb} />;
    case 'url-encoder': return <BidirectionalPairBench mode="url" wb={wb} />;
    case 'html-entities': return <BidirectionalPairBench mode="html-entities" wb={wb} />;
    case 'slugify': return <BidirectionalPairBench mode="slug" wb={wb} />;
    case 'url-parser': return <UrlParserBench wb={wb} />;
    case 'device-info': return <DeviceInfoBench />;
    case 'basic-auth': return <BasicAuthBench />;
    case 'open-graph-meta': return <OpenGraphBench />;
    case 'otp-generator': return <OtpGeneratorBench />;
    case 'mime-types': return <MimeTypesBench />;
    case 'jwt-parser': return <JwtParserBench wb={wb} />;
    case 'keycode-info': return <KeycodeInfoBench />;
    case 'html-wysiwyg': return <HtmlWysiwygBench />;
    case 'user-agent-parser': return <UserAgentParserBench />;
    case 'http-status-codes': return <HttpStatusCodesBench />;
    case 'json-diff': return <JsonDiffBench />;
    case 'outlook-safelink': return <OutlookSafelinkBench wb={wb} />;
    default: return null;
  }
}
