import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import * as yaml from 'js-yaml';
import {
  Camera,
  Download,
  Flag,
  Play,
  RefreshCw,
  Square,
  Video,
} from 'lucide-react';
import {
  EMOJI_CATALOG,
  GIT_CHEATSHEET,
  calculateIpv4Subnet,
  convertDockerRunToCompose,
  convertIpv4Formats,
  convertJsonToCsv,
  convertTemperatures,
  diffTextLines,
  evaluateMathSafe,
  formatSqlQuery,
  formatXmlText,
  generateIpv6Ula,
  generateLoremIpsumText,
  generateMacAddresses,
  ipv4RangeToCidrs,
  lookupMacVendor,
  normalizeEmailAddresses,
  parseCronExpression,
  parsePhoneNumberOffline,
  renderAsciiArt,
  validateAndParseIban,
} from '../core/developerEngine';
import type { DevToolId } from '../core/developerCatalog';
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

function useSeededInputB(defaultValue: string, props?: DevWorkbenchProps, syncShared = false) {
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
// MEDIA & QR WORKBENCHES
// ---------------------------------------------------------------------------

export function QrCodeBench({ wifi, wb }: { wifi: boolean; wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [text, setText] = useSeededInputB('https://fikralab.dev', wb, false);
  const [ssid, setSsid] = useState('FikraLab_Guest');
  const [password, setPassword] = useState('StudioOffline2026');
  const [encryption, setEncryption] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [hidden, setHidden] = useState(false);
  const [fgColor, setFgColor] = useState('#0f172a');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [ecl, setEcl] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [pngUrl, setPngUrl] = useState('');
  const [svgStr, setSvgStr] = useState('');

  const payload = useMemo(() => {
    if (!wifi) return text;
    const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
    return `WIFI:T:${encryption};S:${esc(ssid)};P:${encryption === 'nopass' ? '' : esc(password)};H:${hidden ? 'true' : 'false'};;`;
  }, [wifi, text, ssid, password, encryption, hidden]);

  useEffect(() => {
    if (!payload) return;
    let alive = true;
    void (async () => {
      try {
        const png = await QRCode.toDataURL(payload, {
          errorCorrectionLevel: ecl,
          margin: 2,
          width: 320,
          color: { dark: fgColor, light: bgColor },
        });
        const svg = await QRCode.toString(payload, {
          type: 'svg',
          errorCorrectionLevel: ecl,
          margin: 2,
          color: { dark: fgColor, light: bgColor },
        });
        if (alive) {
          setPngUrl(png);
          setSvgStr(svg);
        }
      } catch {
        // invalid qr payload
      }
    })();
    return () => { alive = false; };
  }, [payload, fgColor, bgColor, ecl]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className={CARD_CLS + ' space-y-3'}>
        {wifi ? (
          <>
            <input type="text" value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder={ui.ssidPlaceholder} className={INPUT_CLS} />
            <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} disabled={encryption === 'nopass'} placeholder={ui.wifiPasswordPlaceholder} className={INPUT_CLS} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select value={encryption} onChange={(e) => setEncryption(e.target.value as 'WPA' | 'WEP' | 'nopass')} className={INPUT_CLS}>
                <option value="WPA">WPA / WPA2 / WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">Open</option>
              </select>
              <label className="inline-flex items-center gap-2 text-xs px-2 min-h-[38px] cursor-pointer">
                <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="accent-amber-500" />
                {ui.hiddenSsid}
              </label>
            </div>
          </>
        ) : (
          <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={ui.pasteCodePlaceholder} className={MONO_AREA} />
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-center">
          <label className="text-xs flex items-center gap-2">
            {ui.foregroundLabel}
            <input type="color" value={fgColor} onChange={(e) => setFgColor(e.target.value)} className="w-8 h-8 rounded cursor-pointer shrink-0" />
          </label>
          <label className="text-xs flex items-center gap-2">
            {ui.backgroundLabel}
            <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-8 h-8 rounded cursor-pointer shrink-0" />
          </label>
          <select value={ecl} onChange={(e) => setEcl(e.target.value as 'L' | 'M' | 'Q' | 'H')} className={INPUT_CLS + ' col-span-2 sm:col-span-1'}>
            <option value="L">ECL: L (7%)</option>
            <option value="M">ECL: M (15%)</option>
            <option value="Q">ECL: Q (25%)</option>
            <option value="H">ECL: H (30%)</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {pngUrl && (
            <a href={pngUrl} download={wifi ? 'wifi-qr.png' : 'qrcode.png'} className={BTN_PRIMARY}>
              <Download className="w-3.5 h-3.5" /> PNG
            </a>
          )}
          {svgStr && (
            <button type="button" onClick={() => downloadDevFile(wifi ? 'wifi-qr.svg' : 'qrcode.svg', svgStr, 'image/svg+xml')} className={BTN_GHOST}>
              <Download className="w-3.5 h-3.5" /> SVG
            </button>
          )}
          <DevCopyButton value={payload} label={ui.copyPayload} />
        </div>
      </div>

      <div className={CARD_CLS + ' flex flex-col items-center justify-center min-h-[260px]'}>
        {pngUrl && <img src={pngUrl} alt="QR Code preview" className="w-56 h-56 rounded-lg border border-slate-200 dark:border-slate-700" />}
        <div dir="ltr" className="font-mono text-[11px] text-slate-500 mt-2 break-all text-center">{payload}</div>
      </div>
    </div>
  );
}

export function SvgPlaceholderBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [w, setW] = useState(640);
  const [h, setH] = useState(360);
  const [bg, setBg] = useState('#1e293b');
  const [fg, setFg] = useState('#f8fafc');
  const [label, setLabel] = useState('');
  const [fontSize, setFontSize] = useState(28);

  const svg = useMemo(() => {
    const safeLabel = (label || `${w} × ${h}`).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="${bg}" />
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${fg}" font-family="system-ui, sans-serif" font-size="${fontSize}" font-weight="600">${safeLabel}</text>
</svg>`;
  }, [w, h, bg, fg, label, fontSize]);

  const dataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className={CARD_CLS + ' space-y-3'}>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-xs">{ui.widthLabel}<input type="number" min={16} max={4096} value={w} onChange={(e) => setW(Number(e.target.value) || 300)} className={INPUT_CLS} /></label>
          <label className="text-xs">{ui.heightLabel}<input type="number" min={16} max={4096} value={h} onChange={(e) => setH(Number(e.target.value) || 200)} className={INPUT_CLS} /></label>
          <label className="text-xs">{ui.fontSizeLabel}<input type="number" min={8} max={200} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value) || 24)} className={INPUT_CLS} /></label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs flex items-center gap-2">{ui.backgroundLabel} <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
          <label className="text-xs flex items-center gap-2">{ui.foregroundLabel} <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
        </div>
        <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={`${ui.customLabelPlaceholder} (${w} × ${h})`} className={INPUT_CLS} />
        <div className="flex flex-wrap gap-2">
          <DevCopyButton value={svg} label={ui.copySvg} />
          <DevCopyButton value={dataUri} label={ui.copyDataUri} />
          <button type="button" onClick={() => downloadDevFile(`placeholder-${w}x${h}.svg`, svg, 'image/svg+xml')} className={BTN_PRIMARY}>
            <Download className="w-3.5 h-3.5" /> {ui.downloadSvg}
          </button>
        </div>
      </div>

      <div className={CARD_CLS + ' flex items-center justify-center'}>
        <img src={dataUri} alt="SVG Placeholder" className="max-w-full max-h-64 rounded-lg border border-slate-200 dark:border-slate-700" />
      </div>
    </div>
  );
}

export function CameraRecorderBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [active, setActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [snapshotUrl, setSnapshotUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [error, setError] = useState('');

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
    setRecording(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setActive(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Camera permission unavailable');
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      setSnapshotUrl(canvas.toDataURL('image/png'));
    }
  };

  const toggleRecording = () => {
    if (!streamRef.current) return;
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
    } else {
      chunksRef.current = [];
      const rec = new MediaRecorder(streamRef.current);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        setVideoUrl(URL.createObjectURL(blob));
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    }
  };

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap gap-2'}>
        {!active ? (
          <button type="button" onClick={startCamera} className={BTN_PRIMARY}>
            <Camera className="w-3.5 h-3.5" /> {ui.startCamera}
          </button>
        ) : (
          <>
            <button type="button" onClick={capturePhoto} className={BTN_PRIMARY}><Camera className="w-3.5 h-3.5" /> {ui.takeSnapshot}</button>
            <button type="button" onClick={toggleRecording} className={BTN_GHOST}>
              <Video className="w-3.5 h-3.5" /> {recording ? ui.stopRecording : ui.recordWebm}
            </button>
            <button type="button" onClick={stopCamera} className={BTN_GHOST}><Square className="w-3.5 h-3.5" /> {ui.stopCamera}</button>
          </>
        )}
      </div>

      {error && <div className={CARD_CLS + ' text-xs text-rose-600 font-mono'}>{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={CARD_CLS}>
          <video ref={videoRef} autoPlay playsInline muted className="w-full rounded-lg bg-slate-950 aspect-video object-cover" />
        </div>
        <div className={CARD_CLS + ' space-y-3'}>
          {snapshotUrl && (
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-semibold">
                <span>{ui.snapshotLabel}</span>
                <a href={snapshotUrl} download="snapshot.png" className={BTN_GHOST}><Download className="w-3.5 h-3.5" /> PNG</a>
              </div>
              <img src={snapshotUrl} alt="Snapshot" className="w-full rounded-lg border border-slate-200 dark:border-slate-700" />
            </div>
          )}
          {videoUrl && (
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-semibold">
                <span>{ui.recordedVideoLabel}</span>
                <a href={videoUrl} download="recording.webm" className={BTN_GHOST}><Download className="w-3.5 h-3.5" /> WebM</a>
              </div>
              <video src={videoUrl} controls className="w-full rounded-lg" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// DEVOPS, FORMATTERS & NETWORK WORKBENCHES
// ---------------------------------------------------------------------------

export function GitCheatsheetBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GIT_CHEATSHEET;
    return GIT_CHEATSHEET.filter((g) => g.command.toLowerCase().includes(q) || g.desc.toLowerCase().includes(q) || g.section.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className="space-y-3">
      <div className={CARD_CLS}>
        <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={ui.searchGitPlaceholder} className={INPUT_CLS} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {filtered.map((item) => (
          <div key={item.command} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-slate-400">{item.section}</div>
              <div dir="ltr" className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 truncate">{item.command}</div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{item.desc}</div>
            </div>
            <DevCopyButton value={item.command} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function RandomPortBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [port, setPort] = useState(() => 1024 + (crypto.getRandomValues(new Uint32Array(1))[0] % (65535 - 1024)));
  const roll = () => setPort(1024 + (crypto.getRandomValues(new Uint32Array(1))[0] % (65535 - 1024)));

  return (
    <div className={CARD_CLS + ' flex flex-col sm:flex-row items-center justify-between gap-4'}>
      <div>
        <div className="text-xs text-slate-500">{ui.generatedPortLabel}</div>
        <div dir="ltr" className="text-4xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">{port}</div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={roll} className={BTN_PRIMARY}><RefreshCw className="w-3.5 h-3.5" /> {ui.newPortBtn}</button>
        <DevCopyButton value={String(port)} />
      </div>
    </div>
  );
}

export function CrontabBench({ wb }: { wb?: DevWorkbenchProps }) {
  const [expr, setExpr] = useSeededInputB('*/15 * * * 1-5', wb, false);
  const parsed = useMemo(() => parseCronExpression(expr, 6), [expr]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' space-y-3'}>
        <input type="text" dir="ltr" value={expr} onChange={(e) => setExpr(e.target.value)} className={INPUT_CLS + ' font-mono text-base'} />
        <div className="flex flex-wrap gap-1.5">
          {['* * * * *', '0 * * * *', '0 0 * * *', '*/15 * * * 1-5', '0 9 * * 1', '@daily'].map((preset) => (
            <button key={preset} type="button" onClick={() => setExpr(preset)} className={BTN_GHOST}>
              <code className="font-mono">{preset}</code>
            </button>
          ))}
        </div>
      </div>

      <div className={CARD_CLS + ' space-y-3'}>
        <div className={`text-sm font-semibold ${parsed.valid ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}`}>
          {parsed.summary}
        </div>
        {parsed.nextRuns.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {parsed.nextRuns.map((run) => (
              <div key={run} dir="ltr" className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-xs tabular-nums">
                {run}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function DataFormatterBench({
  mode,
  wb,
}: {
  mode: 'json-pretty' | 'json-minify' | 'json-csv' | 'sql' | 'xml' | 'yaml' | 'docker';
  wb?: DevWorkbenchProps;
}) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const defaultVal =
    mode === 'sql'
      ? 'select u.id, u.email, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = true group by u.id order by orders desc;'
      : mode === 'xml'
      ? '<workspace name="FikraLab"><service id="1"><port>3000</port></service></workspace>'
      : mode === 'yaml'
      ? 'name:   FikraLab\ntags: [offline, dev,   ts]\nport: 3000'
      : mode === 'docker'
      ? 'docker run -d --name fikralab-api -p 8080:3000 -e NODE_ENV=production -v ./data:/app/data --restart unless-stopped node:20-alpine'
      : mode === 'json-csv'
      ? '[\n  {"id": 1, "name": "Alice", "meta": {"role": "admin"}},\n  {"id": 2, "name": "Bob", "meta": {"role": "dev"}}\n]'
      : '{"name":"FikraLab","version":2,"offline":true,"tags":["dev","crypto"]}';

  const [input, setInput] = useSeededInputB(defaultVal, wb, false);
  const [indent, setIndent] = useState(2);
  const [sortKeys, setSortKeys] = useState(false);
  const [dialect, setDialect] = useState<'sql' | 'postgresql' | 'mysql' | 'sqlite' | 'tsql'>('postgresql');
  const [minifyXml, setMinifyXml] = useState(false);

  const result = useMemo(() => {
    try {
      if (mode === 'json-pretty') {
        const parsed = JSON.parse(input);
        const sortObj = (v: unknown): unknown => {
          if (!sortKeys || v === null || typeof v !== 'object') return v;
          if (Array.isArray(v)) return v.map(sortObj);
          return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortObj((v as Record<string, unknown>)[k])]));
        };
        return { out: JSON.stringify(sortObj(parsed), null, indent), err: '' };
      }
      if (mode === 'json-minify') return { out: JSON.stringify(JSON.parse(input)), err: '' };
      if (mode === 'json-csv') return { out: convertJsonToCsv(input), err: '' };
      if (mode === 'sql') return { out: formatSqlQuery(input, dialect), err: '' };
      if (mode === 'xml') return { out: formatXmlText(input, minifyXml), err: '' };
      if (mode === 'yaml') return { out: yaml.dump(yaml.load(input), { indent, sortKeys }), err: '' };
      return { out: convertDockerRunToCompose(input), err: '' };
    } catch (e) {
      return { out: '', err: e instanceof Error ? e.message : String(e) };
    }
  }, [input, mode, indent, sortKeys, dialect, minifyXml]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap items-center gap-3'}>
        {(mode === 'json-pretty' || mode === 'yaml') && (
          <>
            <label className="text-xs flex items-center gap-2">
              {ui.indentLabel}:
              <input type="number" min={1} max={8} value={indent} onChange={(e) => setIndent(Number(e.target.value) || 2)} className="w-14 min-h-[36px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </label>
            <label className="text-xs inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={sortKeys} onChange={(e) => setSortKeys(e.target.checked)} className="accent-amber-500" />
              {ui.sortKeysLabel}
            </label>
          </>
        )}
        {mode === 'sql' && (
          <select value={dialect} onChange={(e) => setDialect(e.target.value as typeof dialect)} className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
            <option value="postgresql">PostgreSQL</option>
            <option value="mysql">MySQL</option>
            <option value="sqlite">SQLite</option>
            <option value="tsql">T-SQL</option>
            <option value="sql">Standard SQL</option>
          </select>
        )}
        {mode === 'xml' && (
          <label className="text-xs inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={minifyXml} onChange={(e) => setMinifyXml(e.target.checked)} className="accent-amber-500" />
            {ui.minifyXmlLabel}
          </label>
        )}
        <DevCopyButton value={result.out} />
        <button type="button" onClick={() => downloadDevFile(`output.${mode === 'json-csv' ? 'csv' : mode === 'sql' ? 'sql' : mode === 'docker' || mode === 'yaml' ? 'yaml' : mode === 'xml' ? 'xml' : 'json'}`, result.out)} disabled={!result.out} className={BTN_GHOST}>
          <Download className="w-3.5 h-3.5" /> {ui.download}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={CARD_CLS}>
          <textarea dir="ltr" value={input} onChange={(e) => setInput(e.target.value)} className={MONO_AREA + ' h-56 sm:h-72'} />
        </div>
        <div className={CARD_CLS}>
          {result.err ? (
            <div className="text-xs font-mono text-rose-600">{result.err}</div>
          ) : (
            <textarea readOnly dir="ltr" value={result.out} className={MONO_AREA + ' h-56 sm:h-72'} />
          )}
        </div>
      </div>
    </div>
  );
}

export function ChmodCalculatorBench() {
  const [owner, setOwner] = useState({ r: true, w: true, x: true });
  const [group, setGroup] = useState({ r: true, w: false, x: true });
  const [others, setOthers] = useState({ r: true, w: false, x: true });

  const digit = (p: { r: boolean; w: boolean; x: boolean }) => (p.r ? 4 : 0) + (p.w ? 2 : 0) + (p.x ? 1 : 0);
  const sym = (p: { r: boolean; w: boolean; x: boolean }) => `${p.r ? 'r' : '-'}${p.w ? 'w' : '-'}${p.x ? 'x' : '-'}`;
  const octal = `${digit(owner)}${digit(group)}${digit(others)}`;
  const symbolic = `-${sym(owner)}${sym(group)}${sym(others)}`;

  const groups = [
    ['Owner (u)', owner, setOwner],
    ['Group (g)', group, setGroup],
    ['Others (o)', others, setOthers],
  ] as const;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {groups.map(([title, state, setter]) => (
          <div key={title} className={CARD_CLS + ' space-y-2'}>
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">{title}</div>
            {(['r', 'w', 'x'] as const).map((k) => (
              <label key={k} className="flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={state[k]} onChange={(e) => setter({ ...state, [k]: e.target.checked })} className="accent-amber-500" />
                <span>{k === 'r' ? 'Read (4)' : k === 'w' ? 'Write (2)' : 'Execute (1)'}</span>
              </label>
            ))}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          ['Octal', octal],
          ['Symbolic', symbolic],
          ['CLI', `chmod ${octal} target-file`],
        ].map(([k, v]) => (
          <div key={k} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">{k}</div>
              <div dir="ltr" className="font-mono text-base font-bold text-amber-600 dark:text-amber-400 truncate">{v}</div>
            </div>
            <DevCopyButton value={v} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmailNormalizerBench({ wb }: { wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [raw, setRaw] = useSeededInputB('Alice.Smith+work@gmail.com\nbob.jones@Company.COM\nalice.smith@gmail.com', wb, true);
  const [collapseGmail, setCollapseGmail] = useState(true);
  const [stripPlus, setStripPlus] = useState(true);
  const [dedupe, setDedupe] = useState(true);

  const normalized = useMemo(() => {
    const list = normalizeEmailAddresses(raw, collapseGmail, stripPlus);
    return (dedupe ? Array.from(new Set(list)) : list).join('\n');
  }, [raw, collapseGmail, stripPlus, dedupe]);

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap items-center gap-4 text-xs'}>
        <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={collapseGmail} onChange={(e) => setCollapseGmail(e.target.checked)} className="accent-amber-500" /> {ui.stripGmailDots}</label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={stripPlus} onChange={(e) => setStripPlus(e.target.checked)} className="accent-amber-500" /> {ui.stripPlusTags}</label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} className="accent-amber-500" /> {ui.dedupeLabel}</label>
        <DevCopyButton value={normalized} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={CARD_CLS}><textarea rows={8} dir="ltr" value={raw} onChange={(e) => setRaw(e.target.value)} className={MONO_AREA} /></div>
        <div className={CARD_CLS}><textarea rows={8} readOnly dir="ltr" value={normalized} className={MONO_AREA} /></div>
      </div>
    </div>
  );
}

export function RegexTesterBench({ cheatsheet, wb }: { cheatsheet?: boolean; wb?: DevWorkbenchProps }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [pattern, setPattern] = useState('([a-z0-9._%+-]+)@([a-z0-9.-]+\\.[a-z]{2,})');
  const [flags, setFlags] = useState('gi');
  const [sample, setSample] = useSeededInputB('Contact studio@fikralab.dev or admin@example.org for offline builds.', wb, false);

  const result = useMemo(() => {
    try {
      const re = new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`);
      const matches = [...sample.matchAll(re)].map((m) => ({
        full: m[0],
        index: m.index ?? 0,
        groups: m.slice(1),
      }));
      return { matches, err: '' };
    } catch (e) {
      return { matches: [], err: e instanceof Error ? e.message : String(e) };
    }
  }, [pattern, flags, sample]);

  const cheats = [
    ['Email', '([a-z0-9._%+-]+)@([a-z0-9.-]+\\.[a-z]{2,})'],
    ['ISO Date', '\\b(\\d{4})-(\\d{2})-(\\d{2})\\b'],
    ['IPv4', '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b'],
    ['HEX Color', '#(?:[0-9a-fA-F]{3}){1,2}\\b'],
    ['JWT', 'eyJ[A-Za-z0-9_-]+\\.eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]*'],
    ['UUID v4', '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'],
  ];

  return (
    <div className="space-y-4">
      {cheatsheet && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {cheats.map(([lbl, pat]) => (
            <button key={lbl} type="button" onClick={() => setPattern(pat)} className={CARD_CLS + ' text-start hover:border-amber-400 transition-colors'}>
              <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">{lbl}</div>
              <div dir="ltr" className="font-mono text-[11px] truncate text-slate-600 dark:text-slate-300 mt-0.5">{pat}</div>
            </button>
          ))}
        </div>
      )}

      <div className={CARD_CLS + ' flex flex-wrap gap-2'}>
        <input type="text" dir="ltr" value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder={ui.regexPatternPlaceholder} className="flex-1 min-w-[200px] min-h-[40px] px-3 py-2 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
        <input type="text" dir="ltr" value={flags} onChange={(e) => setFlags(e.target.value)} placeholder={ui.regexFlagsPlaceholder} className="w-24 min-h-[40px] px-3 py-2 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
      </div>

      <div className={CARD_CLS}>
        <textarea rows={4} value={sample} onChange={(e) => setSample(e.target.value)} className={MONO_AREA} />
      </div>

      <div className={CARD_CLS + ' space-y-2'}>
        <div className="text-xs font-semibold">
          {ui.matchesLabel} (<span className="font-mono tabular-nums">{result.matches.length}</span>)
        </div>
        {result.err ? (
          <div className="text-xs font-mono text-rose-600">{result.err}</div>
        ) : (
          <div className="space-y-1.5 overflow-x-auto">
            {result.matches.map((m, idx) => (
              <div key={idx} dir="ltr" className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-xs break-all">
                <strong>#{idx + 1} @{m.index}:</strong> {m.full}
                {m.groups.length > 0 && <span className="text-amber-600 dark:text-amber-400 ms-2">{JSON.stringify(m.groups)}</span>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function NetworkToolsBench({
  mode,
  wb,
}: {
  mode: 'subnet' | 'ipv4-conv' | 'ipv4-range' | 'mac-lookup' | 'mac-gen' | 'ipv6-ula';
  wb?: DevWorkbenchProps;
}) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [cidr, setCidr] = useSeededInputB('192.168.10.42/24', wb, false);
  const [ipConv, setIpConv] = useState('192.168.1.1');
  const [rangeStart, setRangeStart] = useState('192.168.1.0');
  const [rangeEnd, setRangeEnd] = useState('192.168.1.127');
  const [macInput, setMacInput] = useSeededInputB('00:50:56:C0:00:08', wb, false);
  const [macPrefix, setMacPrefix] = useState('02:42');
  const [macCount, setMacCount] = useState(5);
  const [macSeed, setMacSeed] = useState(0);
  const [ula, setUla] = useState(() => generateIpv6Ula());

  if (mode === 'subnet') {
    let res: ReturnType<typeof calculateIpv4Subnet> | null = null;
    let err = '';
    try { res = calculateIpv4Subnet(cidr); } catch (e) { err = e instanceof Error ? e.message : ''; }
    return (
      <div className="space-y-4">
        <div className={CARD_CLS}><input type="text" dir="ltr" value={cidr} onChange={(e) => setCidr(e.target.value)} className={INPUT_CLS + ' font-mono'} /></div>
        {err ? <div className={CARD_CLS + ' text-xs text-rose-600'}>{err}</div> : res && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {Object.entries(res).map(([k, v]) => (
              <div key={k} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
                <div className="min-w-0"><div className="text-[11px] text-slate-500">{k}</div><div dir="ltr" className="font-mono text-xs font-semibold tabular-nums truncate">{String(v)}</div></div>
                <DevCopyButton value={String(v)} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'ipv4-conv') {
    let res: ReturnType<typeof convertIpv4Formats> | null = null;
    let err = '';
    try { res = convertIpv4Formats(ipConv); } catch (e) { err = e instanceof Error ? e.message : ''; }
    return (
      <div className="space-y-4">
        <div className={CARD_CLS}><input type="text" dir="ltr" value={ipConv} onChange={(e) => setIpConv(e.target.value)} className={INPUT_CLS + ' font-mono'} /></div>
        {err ? <div className={CARD_CLS + ' text-xs text-rose-600'}>{err}</div> : res && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Object.entries(res).map(([k, v]) => (
              <div key={k} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
                <div className="min-w-0"><div className="text-[11px] text-slate-500">{k}</div><div dir="ltr" className="font-mono text-xs font-semibold break-all">{v}</div></div>
                <DevCopyButton value={v} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'ipv4-range') {
    let res: { cidrs: string[]; count: number } | null = null;
    let err = '';
    try { res = ipv4RangeToCidrs(rangeStart, rangeEnd); } catch (e) { err = e instanceof Error ? e.message : ''; }
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' grid grid-cols-1 sm:grid-cols-2 gap-3'}>
          <input type="text" dir="ltr" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} placeholder={ui.startIp} className={INPUT_CLS + ' font-mono'} />
          <input type="text" dir="ltr" value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} placeholder={ui.endIp} className={INPUT_CLS + ' font-mono'} />
        </div>
        {err ? <div className={CARD_CLS + ' text-xs text-rose-600'}>{err}</div> : res && (
          <div className={CARD_CLS + ' space-y-2'}>
            <div className="flex flex-wrap justify-between items-center gap-2 text-xs font-semibold">
              <span>{ui.coveringCidrs} (<span className="font-mono tabular-nums">{res.cidrs.length} · {res.count} IPs</span>)</span>
              <DevCopyButton value={res.cidrs.join('\n')} />
            </div>
            <textarea readOnly rows={5} dir="ltr" value={res.cidrs.join('\n')} className={MONO_AREA} />
          </div>
        )}
      </div>
    );
  }

  if (mode === 'mac-lookup') {
    const info = lookupMacVendor(macInput);
    return (
      <div className="space-y-4">
        <div className={CARD_CLS}><input type="text" dir="ltr" value={macInput} onChange={(e) => setMacInput(e.target.value)} placeholder="00:50:56:C0:00:08" className={INPUT_CLS + ' font-mono'} /></div>
        {info.valid ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              ['Normalized', info.normalized],
              ['OUI Prefix', info.oui],
              ['Vendor', info.vendor],
              ['Type', `${info.administration} · ${info.cast}`],
            ].map(([k, v]) => (
              <div key={k} className={CARD_CLS}><div className="text-[11px] text-slate-500">{k}</div><div className="font-mono text-xs font-semibold mt-0.5">{v}</div></div>
            ))}
          </div>
        ) : <div className={CARD_CLS + ' text-xs text-rose-600'}>{ui.invalidMacMsg}</div>}
      </div>
    );
  }

  if (mode === 'mac-gen') {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const list = useMemo(() => generateMacAddresses(macCount, macPrefix, ':', true), [macCount, macPrefix, macSeed]);
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' flex flex-wrap gap-3 items-center'}>
          <input type="text" dir="ltr" value={macPrefix} onChange={(e) => setMacPrefix(e.target.value)} placeholder={ui.prefixPlaceholderOpt} className="w-44 min-h-[38px] px-3 py-1.5 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          <input type="number" min={1} max={50} value={macCount} onChange={(e) => setMacCount(Number(e.target.value) || 5)} className="w-20 min-h-[38px] px-3 py-1.5 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          <button type="button" onClick={() => setMacSeed((s) => s + 1)} className={BTN_PRIMARY}><RefreshCw className="w-3.5 h-3.5" /> {ui.generateBtn}</button>
          <DevCopyButton value={list.join('\n')} />
        </div>
        <div className={CARD_CLS}><textarea readOnly rows={6} dir="ltr" value={list.join('\n')} className={MONO_AREA} /></div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-wrap items-center justify-between gap-2'}>
        <span className="text-xs font-semibold">RFC 4193 IPv6 ULA</span>
        <button type="button" onClick={() => setUla(generateIpv6Ula())} className={BTN_PRIMARY}><RefreshCw className="w-3.5 h-3.5" /> {ui.generateUla}</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {Object.entries(ula).map(([k, v]) => (
          <div key={k} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
            <div className="min-w-0"><div className="text-[11px] text-slate-500">{k}</div><div dir="ltr" className="font-mono text-xs font-semibold truncate">{v}</div></div>
            <DevCopyButton value={v} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// MATH & TIMERS WORKBENCHES
// ---------------------------------------------------------------------------

export function MathEtaPercentBench({ mode }: { mode: 'math' | 'eta' | 'percent' | 'temp' | 'bench' }) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [mathExpr, setMathExpr] = useState('sqrt(144) + pow(2, 8) * cos(0) + (pi * 2)');
  const [totalSizeMb, setTotalSizeMb] = useState(4096);
  const [speedMbps, setSpeedMbps] = useState(25);
  const [pctA, setPctA] = useState(20);
  const [pctB, setPctB] = useState(250);
  const [tempVal, setTempVal] = useState(25);
  const [tempUnit, setTempUnit] = useState<'C' | 'K' | 'F' | 'R' | 'De' | 'N' | 'Re' | 'Ro'>('C');
  const [suiteA, setSuiteA] = useState('12.4, 11.9, 12.1, 13.0, 11.8');
  const [suiteB, setSuiteB] = useState('28.5, 29.1, 27.9, 30.2, 28.4');

  if (mode === 'math') {
    let val: number | null = null;
    let err = '';
    try { val = evaluateMathSafe(mathExpr); } catch (e) { err = e instanceof Error ? e.message : ''; }
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' space-y-2'}>
          <input type="text" dir="ltr" value={mathExpr} onChange={(e) => setMathExpr(e.target.value)} className={INPUT_CLS + ' font-mono text-base'} />
          <div className="text-[11px] text-slate-500">{ui.mathHint}</div>
        </div>
        <div className={CARD_CLS + ' flex items-center justify-between gap-2'}>
          <div className="min-w-0">
            <div className="text-xs text-slate-500">{ui.resultLabel}</div>
            <div dir="ltr" className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 break-all">
              {err || (val !== null ? Number(val.toFixed(10)) : '')}
            </div>
          </div>
          {val !== null && <DevCopyButton value={String(val)} />}
        </div>
      </div>
    );
  }

  if (mode === 'eta') {
    const seconds = speedMbps > 0 ? totalSizeMb / speedMbps : 0;
    const mins = Math.floor(seconds / 60);
    const hrs = Math.floor(mins / 60);
    const etaDate = new Date(Date.now() + seconds * 1000).toLocaleTimeString();
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' grid grid-cols-1 sm:grid-cols-2 gap-3'}>
          <label className="text-xs">{ui.totalAmount}<input type="number" min={0} value={totalSizeMb} onChange={(e) => setTotalSizeMb(Number(e.target.value) || 0)} className={INPUT_CLS} /></label>
          <label className="text-xs">{ui.transferRate}<input type="number" min={0.01} step="0.5" value={speedMbps} onChange={(e) => setSpeedMbps(Number(e.target.value) || 0.01)} className={INPUT_CLS} /></label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className={CARD_CLS}><div className="text-xs text-slate-500">{ui.durationLabel}</div><div className="font-mono text-lg font-bold tabular-nums">{hrs}h {mins % 60}m {Math.round(seconds % 60)}s</div></div>
          <div className={CARD_CLS}><div className="text-xs text-slate-500">{ui.totalSeconds}</div><div className="font-mono text-lg font-bold tabular-nums">{Math.round(seconds)}s</div></div>
          <div className={CARD_CLS}><div className="text-xs text-slate-500">{ui.estimatedFinish}</div><div className="font-mono text-lg font-bold tabular-nums">{etaDate}</div></div>
        </div>
      </div>
    );
  }

  if (mode === 'percent') {
    const whatIsPct = (pctA / 100) * pctB;
    const ratioPct = pctB !== 0 ? (pctA / pctB) * 100 : 0;
    const deltaPct = pctA !== 0 ? ((pctB - pctA) / pctA) * 100 : 0;
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' grid grid-cols-1 sm:grid-cols-2 gap-3'}>
          <label className="text-xs">{ui.valueX}<input type="number" value={pctA} onChange={(e) => setPctA(Number(e.target.value) || 0)} className={INPUT_CLS} /></label>
          <label className="text-xs">{ui.valueY}<input type="number" value={pctB} onChange={(e) => setPctB(Number(e.target.value) || 0)} className={INPUT_CLS} /></label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className={CARD_CLS}><div className="text-xs text-slate-500">{pctA}% → {pctB}</div><div className="font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">{whatIsPct.toFixed(2)}</div></div>
          <div className={CARD_CLS}><div className="text-xs text-slate-500">{pctA} / {pctB} (%)</div><div className="font-mono text-xl font-bold tabular-nums">{ratioPct.toFixed(2)}%</div></div>
          <div className={CARD_CLS}><div className="text-xs text-slate-500">Δ {pctA} → {pctB}</div><div className="font-mono text-xl font-bold tabular-nums">{deltaPct >= 0 ? '+' : ''}{deltaPct.toFixed(2)}%</div></div>
        </div>
      </div>
    );
  }

  if (mode === 'temp') {
    const temps = convertTemperatures(tempVal, tempUnit);
    const names: Record<keyof typeof temps, string> = {
      C: 'Celsius (°C)', F: 'Fahrenheit (°F)', K: 'Kelvin (K)', R: 'Rankine (°R)',
      De: 'Delisle (°De)', N: 'Newton (°N)', Re: 'Réaumur (°Ré)', Ro: 'Rømer (°Rø)',
    };
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' flex flex-wrap gap-3'}>
          <input type="number" value={tempVal} onChange={(e) => setTempVal(Number(e.target.value) || 0)} className="w-40 min-h-[40px] px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          <select value={tempUnit} onChange={(e) => setTempUnit(e.target.value as typeof tempUnit)} className="min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
            {Object.entries(names).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {(Object.entries(temps) as [keyof typeof temps, number][]).map(([k, v]) => (
            <div key={k} className={CARD_CLS}>
              <div className="text-[11px] text-slate-500">{names[k]}</div>
              <div dir="ltr" className="font-mono text-lg font-bold tabular-nums">{v}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const calcStats = (s: string) => {
    const nums = s.split(/[,\s\n]+/).map(Number).filter((n) => Number.isFinite(n));
    if (!nums.length) return { count: 0, mean: 0, min: 0, max: 0, std: 0 };
    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length;
    return { count: nums.length, mean, min: Math.min(...nums), max: Math.max(...nums), std: Math.sqrt(variance) };
  };
  const stA = calcStats(suiteA);
  const stB = calcStats(suiteB);
  const speedup = stA.mean > 0 && stB.mean > 0 ? stB.mean / stA.mean : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={CARD_CLS + ' space-y-2'}>
          <div className="text-xs font-semibold">{ui.suiteATimings}</div>
          <input type="text" dir="ltr" value={suiteA} onChange={(e) => setSuiteA(e.target.value)} className={INPUT_CLS + ' font-mono'} />
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">n={stA.count} · mean={stA.mean.toFixed(2)}ms · σ={stA.std.toFixed(2)}</div>
        </div>
        <div className={CARD_CLS + ' space-y-2'}>
          <div className="text-xs font-semibold">{ui.suiteBTimings}</div>
          <input type="text" dir="ltr" value={suiteB} onChange={(e) => setSuiteB(e.target.value)} className={INPUT_CLS + ' font-mono'} />
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">n={stB.count} · mean={stB.mean.toFixed(2)}ms · σ={stB.std.toFixed(2)}</div>
        </div>
      </div>
      <div className={CARD_CLS}>
        <div className="text-sm font-semibold font-mono tabular-nums">
          A / B = <span className="text-amber-600 dark:text-amber-400">{speedup.toFixed(2)}x</span>
        </div>
      </div>
    </div>
  );
}

export function ChronometerBench() {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const startRef = useRef(0);
  const accRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    startRef.current = performance.now();
    const id = window.setInterval(() => {
      setElapsedMs(accRef.current + (performance.now() - startRef.current));
    }, 33);
    return () => window.clearInterval(id);
  }, [running]);

  const fmt = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const cs = Math.floor((ms % 1000) / 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-4">
      <div className={CARD_CLS + ' flex flex-col sm:flex-row sm:items-center justify-between gap-4'}>
        <div dir="ltr" className="text-4xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">{fmt(elapsedMs)}</div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (running) {
                accRef.current += performance.now() - startRef.current;
                setRunning(false);
              } else {
                setRunning(true);
              }
            }}
            className={BTN_PRIMARY}
          >
            {running ? <><Square className="w-3.5 h-3.5" /> {ui.pauseBtn}</> : <><Play className="w-3.5 h-3.5" /> {ui.startBtn}</>}
          </button>
          <button type="button" onClick={() => setLaps((l) => [elapsedMs, ...l])} disabled={!running && elapsedMs === 0} className={BTN_GHOST}>
            <Flag className="w-3.5 h-3.5" /> {ui.lapBtn}
          </button>
          <button type="button" onClick={() => { setRunning(false); accRef.current = 0; setElapsedMs(0); setLaps([]); }} className={BTN_GHOST}>
            {ui.resetBtn}
          </button>
        </div>
      </div>
      {laps.length > 0 && (
        <div className={CARD_CLS + ' space-y-1.5'}>
          {laps.map((lap, idx) => (
            <div key={idx} className="flex justify-between font-mono text-xs tabular-nums p-2 rounded bg-slate-50 dark:bg-slate-950">
              <span>#{laps.length - idx}</span>
              <span>{fmt(lap)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// TEXT, DATA & PARSING WORKBENCHES
// ---------------------------------------------------------------------------

export function TextParsingSuiteBench({
  mode,
  wb,
}: {
  mode: 'lorem' | 'stats' | 'emoji' | 'obfuscator' | 'diff' | 'numeronym' | 'ascii' | 'phone' | 'iban';
  wb?: DevWorkbenchProps;
}) {
  const { t } = useI18n();
  const ui = t.developerStudio.ui;
  const [paras, setParas] = useState(3);
  const [asHtml, setAsHtml] = useState(false);
  const [statsInput, setStatsInput] = useSeededInputB('FikraLab Developer Studio runs 100% offline in your browser.\nZero data leaves your device.', wb, true);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [secretStr, setSecretStr] = useSeededInputB('YOUR_SECRET_KEY_HERE', wb, true);
  const [keepStart, setKeepStart] = useState(7);
  const [keepEnd, setKeepEnd] = useState(4);
  const [diffA, setDiffA] = useState('const env = "dev";\nconst port = 3000;\nconst offline = true;');
  const [diffB, setDiffB] = useState('const env = "production";\nconst port = 3000;\nconst cache = true;\nconst offline = true;');
  const [numWord, setNumWord] = useSeededInputB('internationalization', wb, true);
  const [asciiText, setAsciiText] = useSeededInputB('FIKRALAB', wb, true);
  const [asciiStyle, setAsciiStyle] = useState<'block' | 'hash' | 'slant'>('block');
  const [phoneInput, setPhoneInput] = useSeededInputB('+212 612-345678', wb, false);
  const [defaultDial, setDefaultDial] = useState('212');
  const [ibanInput, setIbanInput] = useSeededInputB('MA64011519000001205000534921', wb, false);

  if (mode === 'lorem') {
    const txt = generateLoremIpsumText(paras, 4, 9, asHtml, true);
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' flex flex-wrap items-center gap-4'}>
          <label className="text-xs flex items-center gap-2">{ui.paragraphsLabel}: <input type="number" min={1} max={20} value={paras} onChange={(e) => setParas(Number(e.target.value) || 1)} className="w-16 min-h-[36px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" /></label>
          <label className="text-xs inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={asHtml} onChange={(e) => setAsHtml(e.target.checked)} className="accent-amber-500" /> {ui.wrapPTags}</label>
          <DevCopyButton value={txt} />
        </div>
        <div className={CARD_CLS}><textarea readOnly rows={10} value={txt} className={MONO_AREA} /></div>
      </div>
    );
  }

  if (mode === 'stats') {
    const bytes = new TextEncoder().encode(statsInput).length;
    const words = statsInput.trim() ? statsInput.trim().split(/\s+/).length : 0;
    const lines = statsInput ? statsInput.split(/\r?\n/).length : 0;
    const readSec = Math.ceil((words / 200) * 60);
    return (
      <div className="space-y-4">
        <div className={CARD_CLS}><textarea rows={7} value={statsInput} onChange={(e) => setStatsInput(e.target.value)} className={MONO_AREA} /></div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            [ui.charactersLabel, statsInput.length],
            [ui.noSpacesLabel, statsInput.replace(/\s/g, '').length],
            [ui.wordsLabel, words],
            [ui.linesLabel, lines],
            [ui.utf8BytesLabel, bytes],
            [ui.readTimeLabel, `${readSec}s`],
          ].map(([k, v]) => (
            <div key={String(k)} className={CARD_CLS}><div className="text-xs text-slate-500">{k}</div><div className="font-mono text-xl font-bold tabular-nums">{v}</div></div>
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'emoji') {
    const q = emojiSearch.trim().toLowerCase();
    const list = q ? EMOJI_CATALOG.filter((e) => e.name.toLowerCase().includes(q) || e.keywords.includes(q)) : EMOJI_CATALOG;
    return (
      <div className="space-y-4">
        <div className={CARD_CLS}><input type="text" value={emojiSearch} onChange={(e) => setEmojiSearch(e.target.value)} placeholder={ui.searchEmojiPlaceholder} className={INPUT_CLS} /></div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {list.map((em) => {
            const cp = `U+${(em.emoji.codePointAt(0) ?? 0).toString(16).toUpperCase()}`;
            return (
              <div key={em.name} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
                <div className="min-w-0">
                  <div className="text-2xl">{em.emoji}</div>
                  <div className="text-[11px] font-semibold mt-0.5 truncate">{em.name}</div>
                  <div className="font-mono text-[10px] text-slate-400">{cp}</div>
                </div>
                <DevCopyButton value={em.emoji} label={ui.copy} />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'obfuscator') {
    const len = secretStr.length;
    const masked = len <= keepStart + keepEnd ? '*'.repeat(len) : secretStr.slice(0, keepStart) + '*'.repeat(len - keepStart - keepEnd) + secretStr.slice(len - keepEnd);
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' grid grid-cols-1 sm:grid-cols-3 gap-3'}>
          <input type="text" dir="ltr" value={secretStr} onChange={(e) => setSecretStr(e.target.value)} className={INPUT_CLS + ' sm:col-span-3 font-mono'} />
          <label className="text-xs">{ui.keepStartChars}<input type="number" min={0} max={20} value={keepStart} onChange={(e) => setKeepStart(Number(e.target.value) || 0)} className={INPUT_CLS} /></label>
          <label className="text-xs">{ui.keepEndChars}<input type="number" min={0} max={20} value={keepEnd} onChange={(e) => setKeepEnd(Number(e.target.value) || 0)} className={INPUT_CLS} /></label>
          <div className="flex items-end"><DevCopyButton value={masked} /></div>
        </div>
        <div className={CARD_CLS + ' font-mono text-base break-all'}>{masked}</div>
      </div>
    );
  }

  if (mode === 'diff') {
    const lines = diffTextLines(diffA, diffB);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={CARD_CLS}><textarea rows={6} dir="ltr" value={diffA} onChange={(e) => setDiffA(e.target.value)} className={MONO_AREA} /></div>
          <div className={CARD_CLS}><textarea rows={6} dir="ltr" value={diffB} onChange={(e) => setDiffB(e.target.value)} className={MONO_AREA} /></div>
        </div>
        <div className={CARD_CLS + ' font-mono text-xs space-y-1 overflow-x-auto'}>
          {lines.map((ln, idx) => (
            <div key={idx} dir="ltr" className={`px-2 py-1 rounded break-all ${
              ln.type === 'added' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' :
              ln.type === 'removed' ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' :
              'text-slate-600 dark:text-slate-400'
            }`}>
              <span className="inline-block w-5">{ln.type === 'added' ? '+' : ln.type === 'removed' ? '-' : ' '}</span>
              {ln.text}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'numeronym') {
    const numeronym = numWord.trim().split(/\s+/).map((w) => (w.length <= 3 ? w : `${w[0]}${w.length - 2}${w[w.length - 1]}`)).join(' ');
    return (
      <div className={CARD_CLS + ' space-y-3'}>
        <input type="text" value={numWord} onChange={(e) => setNumWord(e.target.value)} placeholder={ui.numeronymPlaceholder} className={INPUT_CLS} />
        <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-xl font-bold text-amber-600 dark:text-amber-400">
          <span className="truncate">{numeronym}</span>
          <DevCopyButton value={numeronym} />
        </div>
      </div>
    );
  }

  if (mode === 'ascii') {
    const art = renderAsciiArt(asciiText, asciiStyle);
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' flex flex-wrap gap-3'}>
          <input type="text" dir="ltr" maxLength={24} value={asciiText} onChange={(e) => setAsciiText(e.target.value)} className="flex-1 min-w-[180px] min-h-[40px] px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          <select value={asciiStyle} onChange={(e) => setAsciiStyle(e.target.value as 'block' | 'hash' | 'slant')} className="min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
            <option value="block">Solid Block</option>
            <option value="hash">Hash Banner (#)</option>
            <option value="slant">Slant Italic</option>
          </select>
          <DevCopyButton value={art} />
        </div>
        <div className={CARD_CLS + ' overflow-x-auto'}>
          <pre dir="ltr" className="font-mono text-xs leading-tight text-amber-600 dark:text-amber-400">{art}</pre>
        </div>
      </div>
    );
  }

  if (mode === 'phone') {
    const p = parsePhoneNumberOffline(phoneInput, defaultDial);
    return (
      <div className="space-y-4">
        <div className={CARD_CLS + ' flex flex-wrap gap-3'}>
          <input type="text" dir="ltr" value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} className="flex-1 min-w-[200px] min-h-[40px] px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          <input type="text" dir="ltr" value={defaultDial} onChange={(e) => setDefaultDial(e.target.value.replace(/\D/g, ''))} placeholder={ui.defaultDialPlaceholder} className="w-32 min-h-[40px] px-3 py-2 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {[
            ['E.164 Status', p.valid ? ui.validLabel : ui.invalidLabel],
            ['Country', p.country],
            ['E.164', p.e164],
            ['International', p.international],
            ['National', p.national],
            ['tel: URI', p.uri],
          ].map(([k, v]) => (
            <div key={k} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
              <div className="min-w-0"><div className="text-[11px] text-slate-500">{k}</div><div dir="ltr" className="font-mono text-xs font-semibold truncate">{v || '—'}</div></div>
              {v && <DevCopyButton value={v} />}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const iban = validateAndParseIban(ibanInput);
  return (
    <div className="space-y-4">
      <div className={CARD_CLS}>
        <input type="text" dir="ltr" value={ibanInput} onChange={(e) => setIbanInput(e.target.value)} placeholder={ui.ibanPlaceholder} className={INPUT_CLS + ' font-mono text-base'} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {[
          ['ISO 13616', iban.valid ? ui.validLabel : `${ui.invalidLabel}: ${iban.reason}`],
          ['Country', `${iban.countryName} (${iban.countryCode || '—'})`],
          ['Check Digits', iban.checkDigits || '—'],
          ['BBAN', iban.bban || '—'],
          ['IBAN', iban.formatted || '—'],
          ['QR-IBAN', iban.isQrIban ? 'true' : 'false'],
        ].map(([k, v]) => (
          <div key={k} className={CARD_CLS + ' flex items-center justify-between gap-2'}>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">{k}</div>
              <div dir="ltr" className="font-mono text-xs font-semibold truncate">{v}</div>
            </div>
            <DevCopyButton value={v} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function renderWorkbenchPartB(toolId: DevToolId, wb?: DevWorkbenchProps) {
  switch (toolId) {
    case 'qr-code-generator': return <QrCodeBench wifi={false} wb={wb} />;
    case 'wifi-qr-generator': return <QrCodeBench wifi wb={wb} />;
    case 'svg-placeholder': return <SvgPlaceholderBench />;
    case 'camera-recorder': return <CameraRecorderBench />;
    case 'git-cheatsheet': return <GitCheatsheetBench />;
    case 'random-port': return <RandomPortBench />;
    case 'crontab-generator': return <CrontabBench wb={wb} />;
    case 'json-prettify': return <DataFormatterBench mode="json-pretty" wb={wb} />;
    case 'json-minify': return <DataFormatterBench mode="json-minify" wb={wb} />;
    case 'json-to-csv': return <DataFormatterBench mode="json-csv" wb={wb} />;
    case 'sql-prettify': return <DataFormatterBench mode="sql" wb={wb} />;
    case 'chmod-calculator': return <ChmodCalculatorBench />;
    case 'docker-run-compose': return <DataFormatterBench mode="docker" wb={wb} />;
    case 'xml-formatter': return <DataFormatterBench mode="xml" wb={wb} />;
    case 'yaml-formatter': return <DataFormatterBench mode="yaml" wb={wb} />;
    case 'email-normalizer': return <EmailNormalizerBench wb={wb} />;
    case 'regex-tester': return <RegexTesterBench wb={wb} />;
    case 'regex-cheatsheet': return <RegexTesterBench cheatsheet wb={wb} />;
    case 'ipv4-subnet': return <NetworkToolsBench mode="subnet" wb={wb} />;
    case 'ipv4-converter': return <NetworkToolsBench mode="ipv4-conv" wb={wb} />;
    case 'ipv4-range-expander': return <NetworkToolsBench mode="ipv4-range" wb={wb} />;
    case 'mac-lookup': return <NetworkToolsBench mode="mac-lookup" wb={wb} />;
    case 'mac-generator': return <NetworkToolsBench mode="mac-gen" wb={wb} />;
    case 'ipv6-ula-generator': return <NetworkToolsBench mode="ipv6-ula" wb={wb} />;
    case 'math-evaluator': return <MathEtaPercentBench mode="math" />;
    case 'eta-calculator': return <MathEtaPercentBench mode="eta" />;
    case 'percentage-calculator': return <MathEtaPercentBench mode="percent" />;
    case 'chronometer': return <ChronometerBench />;
    case 'temperature-converter': return <MathEtaPercentBench mode="temp" />;
    case 'benchmark-builder': return <MathEtaPercentBench mode="bench" />;
    case 'lorem-ipsum': return <TextParsingSuiteBench mode="lorem" wb={wb} />;
    case 'text-statistics': return <TextParsingSuiteBench mode="stats" wb={wb} />;
    case 'emoji-picker': return <TextParsingSuiteBench mode="emoji" wb={wb} />;
    case 'string-obfuscator': return <TextParsingSuiteBench mode="obfuscator" wb={wb} />;
    case 'text-diff': return <TextParsingSuiteBench mode="diff" wb={wb} />;
    case 'numeronym-generator': return <TextParsingSuiteBench mode="numeronym" wb={wb} />;
    case 'ascii-art': return <TextParsingSuiteBench mode="ascii" wb={wb} />;
    case 'phone-parser': return <TextParsingSuiteBench mode="phone" wb={wb} />;
    case 'iban-validator': return <TextParsingSuiteBench mode="iban" wb={wb} />;
    default: return null;
  }
}
