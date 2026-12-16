import dns from 'node:dns/promises';
import net from 'node:net';

export interface PublicHtmlFetchResult {
  ok: boolean;
  title?: string;
  html?: string;
  css?: string;
  url?: string;
  error?: string;
}

const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 8500;
const MAX_STYLESHEETS = 6;
const MAX_TOTAL_CSS_BYTES = 512 * 1024;

const BROWSER_FETCH_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split('%')[0];
  const ver = net.isIP(ip);
  if (ver === 4) return isPrivateOrReservedIpv4(ip);
  if (ver === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateOrReservedIpv4(mapped);
    }
    if (/^fe[89ab][0-9a-f]:/i.test(ip) || ip.startsWith('fe80:')) return true;
    if (/^f[cd][0-9a-f]{2}:/i.test(ip)) return true;
    if (ip.startsWith('ff')) return true;
    return false;
  }
  return true;
}

async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || rawUrl.length > 2048) {
    throw new Error('URL is empty or exceeds maximum length');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported');
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error('URLs with embedded credentials are not allowed');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Private or local network hosts are blocked');
  }

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or reserved IP addresses are blocked');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('Unable to resolve hostname');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Resolved IP address belongs to a private or reserved network');
    }
  }
  return parsed;
}

function decodeNumericHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);?/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;/gi, ':');
}

function isDangerousUri(rawValue: string): boolean {
  const decoded = decodeNumericHtmlEntities(rawValue)
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/[\u0000-\u0020]+/g, '')
    .toLowerCase();

  return (
    decoded.startsWith('javascript:') ||
    decoded.startsWith('vbscript:') ||
    decoded.startsWith('data:text/html') ||
    decoded.startsWith('data:application/xhtml') ||
    decoded.startsWith('data:image/svg+xml')
  );
}

function sanitizeSafeAttributeUrl(rawValue: string, baseUrl: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';
  if (isDangerousUri(trimmed)) return '#blocked';
  if (trimmed.startsWith('#')) return trimmed;
  if (/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('data:')) {
    return '#blocked';
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString();
    }
    return '#blocked';
  } catch {
    return '#blocked';
  }
}

function sanitizeCssText(rawCss: string, cssBaseUrl: string): string {
  const withoutDangerousDirectives = rawCss
    .replace(/<\s*\/\s*style/gi, '')
    .replace(/@import\b[^;\n]*(?:;|$)/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, 'none')
    .replace(/-moz-binding\s*:[^;]*(?:;|$)/gi, '')
    .replace(/behavior\s*:[^;]*(?:;|$)/gi, '')
    .replace(/(javascript|vbscript)\s*:/gi, 'blocked:');

  return withoutDangerousDirectives.replace(
    /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi,
    (_full, quote: string, rawRef: string) => {
      const trimmed = rawRef.trim();
      if (!trimmed || isDangerousUri(trimmed)) {
        return `url(${quote}#blocked${quote})`;
      }
      if (trimmed.startsWith('#') || /^https?:\/\//i.test(trimmed)) {
        return `url(${quote}${trimmed}${quote})`;
      }
      if (/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
        return `url(${quote}${trimmed}${quote})`;
      }
      if (trimmed.startsWith('data:')) {
        return `url(${quote}#blocked${quote})`;
      }
      try {
        const abs = new URL(trimmed, cssBaseUrl);
        if (abs.protocol === 'http:' || abs.protocol === 'https:') {
          return `url(${quote}${abs.toString()}${quote})`;
        }
        return `url(${quote}#blocked${quote})`;
      } catch {
        return `url(${quote}#blocked${quote})`;
      }
    }
  );
}

function extractStylesheetUrls(rawMarkup: string, baseUrl: string): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const linkRegex = /<link\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(rawMarkup)) !== null) {
    const tag = match[0];
    const relMatch = tag.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const relVal = (relMatch?.[1] || relMatch?.[2] || relMatch?.[3] || '').toLowerCase();
    if (!relVal.split(/\s+/).includes('stylesheet')) continue;
    const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const rawHref = (hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || '').trim();
    if (!rawHref || isDangerousUri(rawHref) || rawHref.startsWith('data:')) continue;
    try {
      const abs = new URL(rawHref, baseUrl);
      if ((abs.protocol === 'http:' || abs.protocol === 'https:') && !seen.has(abs.toString())) {
        seen.add(abs.toString());
        urls.push(abs.toString());
      }
    } catch {
      // ignore invalid stylesheet URLs
    }
    if (urls.length >= MAX_STYLESHEETS) break;
  }
  return urls;
}

async function readResponseTextCapped(response: Response, maxBytes: number): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

async function fetchExternalStylesheets(urls: string[]): Promise<string[]> {
  if (urls.length === 0) return [];
  let remainingBytes = MAX_TOTAL_CSS_BYTES;
  const results: string[] = [];

  for (const rawCssUrl of urls) {
    if (remainingBytes <= 0) break;
    try {
      let currentUrl = await validatePublicHttpUrl(rawCssUrl);
      let res: Response | null = null;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        res = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(4500),
          headers: {
            ...BROWSER_FETCH_HEADERS,
            Accept: 'text/css,*/*;q=0.1',
          },
        });
        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get('location');
          try {
            await res.body?.cancel();
          } catch {
            // ignore
          }
          if (!loc || hop === MAX_REDIRECTS) {
            res = null;
            break;
          }
          currentUrl = await validatePublicHttpUrl(new URL(loc, currentUrl).toString());
          continue;
        }
        break;
      }
      if (!res || !res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct && !ct.includes('text/css') && !ct.includes('text/plain')) {
        await res.body?.cancel().catch(() => undefined);
        continue;
      }
      const text = await readResponseTextCapped(res, remainingBytes);
      if (!text) continue;
      remainingBytes -= Buffer.byteLength(text, 'utf8');
      const cleaned = sanitizeCssText(text, currentUrl.toString());
      if (cleaned.trim()) results.push(cleaned);
    } catch {
      // skip failing stylesheet
    }
  }

  return results;
}

function stripDangerousTagsIteratively(markup: string): string {
  const pairedTags =
    /<(script|noscript|iframe|frame|frameset|object|embed|applet|style|form|foreignObject|template)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi;
  const selfClosingOrUnclosed =
    /<\/?\s*(script|noscript|iframe|frame|frameset|object|embed|applet|link|meta|base|style|form|foreignObject|template)\b[^>]*\/?>/gi;

  let prev = '';
  let next = markup;
  let guard = 0;
  while (next !== prev && guard < 8) {
    prev = next;
    next = next
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(pairedTags, '')
      .replace(selfClosingOrUnclosed, '')
      .replace(/([\s/])on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1')
      .replace(/([\s/])(?:srcdoc|formaction|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1');
    guard++;
  }
  return next;
}

function sanitizeFetchedHtml(
  rawMarkup: string,
  baseUrl: string,
  externalCssChunks: string[] = []
): {
  title: string;
  html: string;
  css: string;
} {
  const titleMatch = rawMarkup.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() : '';

  const cssChunks: string[] = [...externalCssChunks];
  const styleRegex = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m: RegExpExecArray | null;
  while ((m = styleRegex.exec(rawMarkup)) !== null) {
    const cssBlock = m[1].trim();
    if (cssBlock) cssChunks.push(sanitizeCssText(cssBlock, baseUrl));
  }

  const bodyTagMatch = rawMarkup.match(/<body([^>]*)>([\s\S]*?)<\/body>/i);
  const bodyAttrsRaw = bodyTagMatch ? bodyTagMatch[1] : '';
  let html = bodyTagMatch ? bodyTagMatch[2] : rawMarkup;

  const bodyClassMatch = bodyAttrsRaw.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const bodyStyleMatch = bodyAttrsRaw.match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const bodyClass = (bodyClassMatch?.[1] || bodyClassMatch?.[2] || '').replace(/[<>"'&]/g, '').trim();
  const bodyStyleRaw = (bodyStyleMatch?.[1] || bodyStyleMatch?.[2] || '').replace(/[<>"']/g, '').trim();
  const bodyStyle = bodyStyleRaw ? sanitizeCssText(bodyStyleRaw, baseUrl) : '';

  html = stripDangerousTagsIteratively(html)
    .replace(/\bsrcset\s*=\s*(["'])([^"']+)\1/gi, (_full, quote: string, val: string) => {
      const rewritten = val
        .split(',')
        .map((part) => {
          const [candidateUrl, ...descriptor] = part.trim().split(/\s+/);
          if (!candidateUrl) return '';
          const safeUrl = sanitizeSafeAttributeUrl(candidateUrl, baseUrl);
          return safeUrl === '#blocked' ? '' : [safeUrl, ...descriptor].join(' ');
        })
        .filter(Boolean)
        .join(', ');
      return `srcset=${quote}${rewritten}${quote}`;
    })
    .replace(/\b(src|href|action|poster|data)\s*=\s*(["'])([^"']*)\2/gi, (_full, attr: string, quote: string, val: string) => {
      const safe = sanitizeSafeAttributeUrl(val, baseUrl);
      return `${attr}=${quote}${safe}${quote}`;
    })
    .trim();

  if (bodyClass || bodyStyle) {
    const classAttr = bodyClass ? ` class="${bodyClass}"` : '';
    const styleAttr = bodyStyle ? ` style="${bodyStyle}"` : '';
    html = `<div${classAttr}${styleAttr}>${html}</div>`;
  }

  return {
    title,
    html,
    css: cssChunks.join('\n\n'),
  };
}

export async function fetchSafePublicHtml(rawUrl: string): Promise<PublicHtmlFetchResult> {
  const input = rawUrl.trim();
  if (!input || input.length > 2048) {
    return { ok: false, error: 'Please enter a valid URL' };
  }
  const normalized = /^https?:\/\//i.test(input) ? input : `https://${input}`;

  try {
    let currentUrl = await validatePublicHttpUrl(normalized);
    let response: Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: BROWSER_FETCH_HEADERS,
      });

      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get('location');
        try {
          await response.body?.cancel();
        } catch {
          // ignore
        }
        if (!loc) {
          throw new Error('Redirect response missing Location header');
        }
        if (hop === MAX_REDIRECTS) {
          throw new Error('Too many redirects');
        }
        const nextResolved = new URL(loc, currentUrl).toString();
        currentUrl = await validatePublicHttpUrl(nextResolved);
        continue;
      }
      break;
    }

    if (!response) {
      throw new Error('No HTTP response received');
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText || ''}`.trim());
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml') &&
      !contentType.includes('text/plain')
    ) {
      throw new Error(`Unsupported content type: ${contentType.split(';')[0]}`);
    }

    const rawText = await readResponseTextCapped(response, MAX_HTML_BYTES);
    if (rawText === null) {
      throw new Error('Page exceeds 2 MB safety limit');
    }
    const stylesheetUrls = extractStylesheetUrls(rawText, currentUrl.toString());
    const externalCssChunks = await fetchExternalStylesheets(stylesheetUrls);
    const extracted = sanitizeFetchedHtml(rawText, currentUrl.toString(), externalCssChunks);

    return {
      ok: true,
      url: currentUrl.toString(),
      title: extracted.title,
      html: extracted.html,
      css: extracted.css,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to load public page URL',
    };
  }
}
