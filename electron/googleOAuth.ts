import { app, BrowserWindow, shell } from 'electron';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';

export interface DesktopGoogleOAuthResult {
  ok: boolean;
  idToken?: string;
  accessToken?: string;
  code?: string;
  error?: string;
}

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const DEFAULT_DESKTOP_OAUTH_EXCHANGE_URL =
  'https://fikralab.vercel.app/api/oauth/google/desktop-exchange';
const OAUTH_TIMEOUT_MS = 3 * 60 * 1000;
const TOKEN_REQUEST_TIMEOUT_MS = 15 * 1000;
const GOOGLE_CLIENT_ID_REGEX = /^\d{6,}-[a-z0-9._-]+\.apps\.googleusercontent\.com$/i;

let activeOAuthCancel: ((reason?: { code: string; error: string }) => void) | null = null;

export function normalizeGoogleDesktopClientId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

export function isValidGoogleDesktopClientId(clientId: string): boolean {
  return GOOGLE_CLIENT_ID_REGEX.test(clientId);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function maskGoogleClientId(clientId: string): string {
  const clean = normalizeGoogleDesktopClientId(clientId);
  if (!clean) return '(not-set)';
  const dashIdx = clean.indexOf('-');
  const suffix = '.apps.googleusercontent.com';
  if (dashIdx > 0 && clean.toLowerCase().endsWith(suffix)) {
    const projectPrefix = clean.slice(0, dashIdx);
    const body = clean.slice(dashIdx + 1, clean.length - suffix.length);
    const tail = body.length > 4 ? body.slice(-4) : body;
    return `${projectPrefix}-***${tail}${suffix}`;
  }
  return clean.length > 8 ? `***${clean.slice(-6)}` : '***';
}

export function sanitizeOAuthText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let text = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return '';

  text = text.replace(
    /\b(code|code_verifier|access_token|id_token|refresh_token|client_secret)\s*[:=]\s*([^\s&"']+)/gi,
    '$1=[REDACTED]'
  );
  text = text.replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?\b/g, '[REDACTED_JWT]');
  text = text.replace(/\b(?:ya29\.[A-Za-z0-9_-]{12,}|1\/\/[A-Za-z0-9_-]{12,}|GOCSPX-[A-Za-z0-9_-]{8,})\b/g, '[REDACTED_TOKEN]');

  if (text.length > 260) {
    text = `${text.slice(0, 257)}...`;
  }
  return text;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveDesktopGoogleClientId(
  bakedClientId: string,
  webOAuthClientIdSha256 = ''
):
  | { ok: true; clientId: string; source: 'env' | 'baked'; maskedClientId: string; fingerprint: string }
  | { ok: false; code: 'desktop-oauth-unconfigured' | 'desktop-oauth-invalid-config'; error: string } {
  const envClientId = normalizeGoogleDesktopClientId(process.env.FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID);
  const cleanBaked = normalizeGoogleDesktopClientId(bakedClientId);
  const resolved = envClientId || cleanBaked;
  const source: 'env' | 'baked' = envClientId ? 'env' : 'baked';

  if (!resolved) {
    return {
      ok: false,
      code: 'desktop-oauth-unconfigured',
      error:
        'Desktop Google Sign-In opens your system browser via a Google Cloud Desktop OAuth Client ID (FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID), which is not configured in this build yet.',
    };
  }

  if (!isValidGoogleDesktopClientId(resolved)) {
    return {
      ok: false,
      code: 'desktop-oauth-invalid-config',
      error:
        'FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID is invalid. Expected a Google Cloud Desktop OAuth Client ID ending with ".apps.googleusercontent.com".',
    };
  }

  const digest = sha256Hex(resolved);
  if (webOAuthClientIdSha256 && digest === webOAuthClientIdSha256) {
    return {
      ok: false,
      code: 'desktop-oauth-invalid-config',
      error:
        'FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID matches the Firebase Web OAuth Client ID instead of the separate Google Cloud Desktop OAuth Client ID.',
    };
  }

  return {
    ok: true,
    clientId: resolved,
    source,
    maskedClientId: maskGoogleClientId(resolved),
    fingerprint: digest.slice(0, 8),
  };
}

function decodeJwtPayload(idToken: string): Record<string, unknown> | null {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const parsed = JSON.parse(payloadJson);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function timingSafeEqualUtf8(expected: string, actual: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}

interface DesktopExchangeApiResponse {
  ok?: boolean;
  idToken?: string;
  accessToken?: string;
  code?: string;
  error?: string;
}

function resolveDesktopOAuthExchangeUrl(): URL {
  const fallback = new URL(DEFAULT_DESKTOP_OAUTH_EXCHANGE_URL);
  const rawOverride = normalizeGoogleDesktopClientId(process.env.FIKRALAB_DESKTOP_OAUTH_EXCHANGE_URL);
  if (!rawOverride) {
    return fallback;
  }
  try {
    const parsed = new URL(rawOverride);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol === 'https:' &&
      host === 'fikralab.vercel.app' &&
      parsed.pathname === '/api/oauth/google/desktop-exchange'
    ) {
      return parsed;
    }
    if (
      !app.isPackaged &&
      parsed.protocol === 'http:' &&
      (host === '127.0.0.1' || host === 'localhost') &&
      parsed.pathname === '/api/oauth/google/desktop-exchange'
    ) {
      return parsed;
    }
  } catch {
    // ignore malformed override and fall back to production URL
  }
  return fallback;
}

function exchangeGoogleOAuthCodeViaBackend(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
}): Promise<{ statusCode: number; body: DesktopExchangeApiResponse }> {
  return new Promise((resolve, reject) => {
    const targetUrl = resolveDesktopOAuthExchangeUrl();
    const transport = targetUrl.protocol === 'http:' ? http : https;
    const body = JSON.stringify({
      code: params.code,
      codeVerifier: params.codeVerifier,
      redirectUri: params.redirectUri,
      clientId: params.clientId,
    });

    const req = transport.request(
      targetUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          Accept: 'application/json',
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.byteLength;
          if (totalBytes <= 256 * 1024) {
            chunks.push(chunk);
          }
        });
        res.on('end', () => {
          const statusCode = res.statusCode ?? 0;
          const rawText = Buffer.concat(chunks).toString('utf8');
          try {
            const parsed = JSON.parse(rawText) as DesktopExchangeApiResponse;
            if (!parsed || typeof parsed !== 'object') {
              reject(
                new Error(
                  `Desktop OAuth exchange API returned unexpected JSON payload (HTTP ${statusCode}).`
                )
              );
              return;
            }
            resolve({ statusCode, body: parsed });
          } catch {
            const titleMatch = rawText.match(/<title[^>]*>([^<]+)<\/title>/i);
            const safeSnippet = sanitizeOAuthText(titleMatch ? titleMatch[1] : rawText.slice(0, 140));
            const suffix = safeSnippet ? `: ${safeSnippet}` : '';
            reject(
              new Error(
                `Desktop OAuth exchange API returned non-JSON response (HTTP ${statusCode}${suffix}).`
              )
            );
          }
        });
      }
    );

    req.setTimeout(TOKEN_REQUEST_TIMEOUT_MS, () => {
      req.destroy(new Error('ETIMEDOUT: Desktop OAuth exchange request timed out.'));
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function isNetworkFailure(err: unknown): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code).toUpperCase()
      : '';
  if (
    code === 'ENOTFOUND' ||
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'EAI_AGAIN' ||
    code === 'ENETUNREACH'
  ) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /ETIMEDOUT|ENOTFOUND|ECONNREFUSED|ECONNRESET|socket hang up|network/i.test(msg);
}

function classifyBackendExchangeError(
  responseBody: DesktopExchangeApiResponse,
  statusCode: number
): { code: string; error: string } {
  const rawCode = typeof responseBody.code === 'string' ? responseBody.code.trim() : '';
  const safeError = sanitizeOAuthText(responseBody.error || '');
  const summary =
    safeError ||
    `[HTTP ${statusCode > 0 ? statusCode : 'error'}] Desktop OAuth token exchange did not succeed.`;

  if (
    rawCode === 'desktop-oauth-invalid-config' ||
    rawCode === 'desktop-oauth-server-unconfigured'
  ) {
    return {
      code: 'desktop-oauth-invalid-config',
      error: summary,
    };
  }

  if (rawCode === 'oauth-email-unverified') {
    return {
      code: 'oauth-email-unverified',
      error: summary,
    };
  }

  if (rawCode === 'oauth-network-error') {
    return {
      code: 'oauth-network-error',
      error: summary,
    };
  }

  return {
    code: 'oauth-token-failed',
    error: summary,
  };
}

function renderCallbackPage(title: string, subtitle: string, ok: boolean): string {
  const accent = ok ? '#10b981' : '#f59e0b';
  const badge = ok ? 'Success' : 'Action Required';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FikraLab — Google Sign-In</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0b0f17; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 440px; width: 100%; background: #111827; border: 1px solid #1f2937; border-radius: 16px; padding: 28px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
    .badge { display: inline-block; font-size: 12px; font-weight: 600; color: ${accent}; border: 1px solid ${accent}44; background: ${accent}15; border-radius: 8px; padding: 4px 10px; margin-bottom: 14px; }
    h1 { font-size: 20px; margin: 0 0 10px; font-weight: 700; }
    p { font-size: 14px; line-height: 1.55; color: #94a3b8; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${escapeHtml(badge)}</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(subtitle)}</p>
  </div>
</body>
</html>`;
}

function sendCallbackHtml(
  res: http.ServerResponse,
  statusCode: number,
  title: string,
  subtitle: string,
  ok: boolean
): void {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'close',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(renderCallbackPage(title, subtitle, ok));
}

export function cancelNativeGoogleOAuthFlow(): boolean {
  if (!activeOAuthCancel) return false;
  activeOAuthCancel({
    code: 'oauth-canceled',
    error: 'Google sign-in was canceled.',
  });
  return true;
}

export function runNativeGoogleOAuthFlow(params: {
  clientId: string;
  getMainWindow: () => BrowserWindow | null;
  parseTrustedExternalUrl: (rawUrl: string) => URL | null;
}): Promise<DesktopGoogleOAuthResult> {
  if (activeOAuthCancel) {
    return Promise.resolve({
      ok: false,
      code: 'oauth-in-progress',
      error: 'A Google sign-in session is already open in your browser.',
    });
  }

  return new Promise((resolve) => {
    const state = crypto.randomBytes(32).toString('base64url');
    const nonce = crypto.randomBytes(32).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

    let settled = false;
    let boundRedirectUri = '';
    let timeoutHandle: NodeJS.Timeout | null = null;
    let server: http.Server | null = null;

    const cleanup = () => {
      activeOAuthCancel = null;
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }
      if (server) {
        const srv = server;
        server = null;
        try {
          srv.close();
          srv.closeAllConnections?.();
        } catch {
          // ignore server close errors
        }
      }
    };

    const finish = (result: DesktopGoogleOAuthResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      const win = params.getMainWindow();
      if (win && !win.isDestroyed()) {
        if (win.isMinimized()) win.restore();
        win.focus();
      }
      resolve(result);
    };

    activeOAuthCancel = (reason) => {
      finish({
        ok: false,
        code: reason?.code || 'oauth-canceled',
        error: reason?.error || 'Google sign-in was canceled.',
      });
    };

    server = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

      if (reqUrl.pathname === '/favicon.ico') {
        res.writeHead(204, { Connection: 'close' });
        res.end();
        return;
      }

      if (reqUrl.pathname !== '/oauth2/callback') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
        res.end('Not Found');
        return;
      }

      if (req.method !== 'GET') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
        res.end('Method Not Allowed');
        return;
      }

      const returnedState = reqUrl.searchParams.get('state') || '';
      const stateValid = Boolean(returnedState) && timingSafeEqualUtf8(state, returnedState);

      if (!stateValid) {
        sendCallbackHtml(
          res,
          400,
          'Sign-in session invalid',
          'The OAuth state check did not match this FikraLab session. Please close this tab and try signing in again.',
          false
        );
        finish({
          ok: false,
          code: 'oauth-state-mismatch',
          error: 'OAuth state validation failed.',
        });
        return;
      }

      const oauthError = reqUrl.searchParams.get('error');
      const oauthErrorDescription = reqUrl.searchParams.get('error_description');
      const code = reqUrl.searchParams.get('code');

      if (oauthError) {
        const safeErr = sanitizeOAuthText(oauthError);
        const safeDesc = sanitizeOAuthText(oauthErrorDescription || '');
        const lowerErr = oauthError.toLowerCase();
        const mappedCode =
          lowerErr === 'access_denied'
            ? 'oauth-canceled'
            : lowerErr === 'invalid_client' ||
                lowerErr === 'unauthorized_client' ||
                lowerErr === 'redirect_uri_mismatch' ||
                lowerErr === 'invalid_request'
              ? 'desktop-oauth-invalid-config'
              : lowerErr === 'admin_policy_enforced' ||
                  lowerErr === 'org_internal' ||
                  lowerErr === 'disallowed_useragent'
                ? 'oauth-access-blocked'
                : 'oauth-failed';

        const detailMessage =
          safeErr && safeDesc ? `${safeErr}: ${safeDesc}` : safeDesc || safeErr || 'OAuth authorization failed.';

        sendCallbackHtml(
          res,
          400,
          lowerErr === 'access_denied' ? 'Sign-in canceled' : 'Sign-in did not complete',
          'You may close this browser tab and return to the FikraLab desktop app.',
          false
        );
        finish({
          ok: false,
          code: mappedCode,
          error: detailMessage,
        });
        return;
      }

      if (!code) {
        sendCallbackHtml(
          res,
          400,
          'Missing authorization code',
          'Google did not return an authorization code. Please close this tab and try again in FikraLab.',
          false
        );
        finish({
          ok: false,
          code: 'oauth-failed',
          error: 'Authorization code missing from callback.',
        });
        return;
      }

      if (!boundRedirectUri) {
        sendCallbackHtml(
          res,
          500,
          'Sign-in session error',
          'The local loopback redirect URI was unavailable. Please close this tab and try signing in again.',
          false
        );
        finish({
          ok: false,
          code: 'oauth-server-error',
          error: 'Loopback redirect URI was not initialized before token exchange.',
        });
        return;
      }

      try {
        const { statusCode, body: tokens } = await exchangeGoogleOAuthCodeViaBackend({
          code,
          codeVerifier,
          redirectUri: boundRedirectUri,
          clientId: params.clientId,
        });

        if (statusCode >= 400 || !tokens.ok || !tokens.idToken) {
          const classified = classifyBackendExchangeError(tokens, statusCode);
          sendCallbackHtml(
            res,
            400,
            'Sign-in could not be completed',
            'Please close this browser tab and check the error message in FikraLab.',
            false
          );
          finish({
            ok: false,
            code: classified.code,
            error: classified.error,
          });
          return;
        }

        const payload = decodeJwtPayload(tokens.idToken);
        const tokenNonce = typeof payload?.nonce === 'string' ? payload.nonce : '';
        if (!tokenNonce || !timingSafeEqualUtf8(nonce, tokenNonce)) {
          sendCallbackHtml(
            res,
            400,
            'Sign-in verification failed',
            'The ID token nonce could not be verified. Close this tab and try signing in again.',
            false
          );
          finish({
            ok: false,
            code: 'oauth-nonce-mismatch',
            error: 'Google ID token nonce validation failed.',
          });
          return;
        }

        const audMatches = payload?.aud === params.clientId || payload?.azp === params.clientId;
        if (!audMatches || typeof payload?.sub !== 'string' || !payload.sub) {
          sendCallbackHtml(
            res,
            400,
            'Sign-in verification failed',
            'The Google ID token audience did not match this desktop application.',
            false
          );
          finish({
            ok: false,
            code: 'oauth-token-failed',
            error: 'Google ID token audience validation failed.',
          });
          return;
        }

        const verifiedEmail =
          typeof payload?.email === 'string' &&
          payload.email.trim().length > 0 &&
          payload?.email_verified === true;
        if (!verifiedEmail) {
          sendCallbackHtml(
            res,
            400,
            'Verified Google email required',
            'Your Google account must have a verified email address to access FikraLab.',
            false
          );
          finish({
            ok: false,
            code: 'oauth-email-unverified',
            error: 'Google account email address is not verified.',
          });
          return;
        }

        sendCallbackHtml(
          res,
          200,
          'Signed in to FikraLab',
          'Authentication succeeded. You may close this browser tab and return to FikraLab.',
          true
        );
        finish({
          ok: true,
          idToken: tokens.idToken,
          accessToken: tokens.accessToken,
        });
      } catch (err) {
        const networkErr = isNetworkFailure(err);
        const safeErrMessage = sanitizeOAuthText(err instanceof Error ? err.message : String(err));
        sendCallbackHtml(
          res,
          502,
          'Sign-in could not be completed',
          'Please close this browser tab and return to FikraLab.',
          false
        );
        finish({
          ok: false,
          code: networkErr ? 'oauth-network-error' : 'oauth-token-failed',
          error: safeErrMessage || 'Token exchange failed.',
        });
      }
    });

    server.on('error', (err) => {
      finish({
        ok: false,
        code: 'oauth-server-error',
        error: sanitizeOAuthText(err.message) || 'Loopback callback server error.',
      });
    });

    server.listen(0, '127.0.0.1', async () => {
      const addr = server?.address();
      if (!addr || typeof addr === 'string' || addr.port <= 0) {
        finish({ ok: false, code: 'oauth-server-error', error: 'Failed to bind loopback callback port.' });
        return;
      }

      boundRedirectUri = `http://127.0.0.1:${addr.port}/oauth2/callback`;
      const authUrl = new URL(GOOGLE_AUTH_ENDPOINT);
      authUrl.searchParams.set('client_id', params.clientId);
      authUrl.searchParams.set('redirect_uri', boundRedirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('nonce', nonce);
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      authUrl.searchParams.set('prompt', 'select_account');

      const trusted = params.parseTrustedExternalUrl(authUrl.toString());
      if (!trusted) {
        finish({ ok: false, code: 'oauth-invalid-url', error: 'Invalid OAuth URL.' });
        return;
      }

      timeoutHandle = setTimeout(() => {
        finish({ ok: false, code: 'oauth-timeout', error: 'Google sign-in timed out.' });
      }, OAUTH_TIMEOUT_MS);

      try {
        await shell.openExternal(trusted.toString());
      } catch (err) {
        finish({
          ok: false,
          code: 'oauth-browser-error',
          error: sanitizeOAuthText(err instanceof Error ? err.message : '') || 'Unable to open system browser.',
        });
      }
    });
  });
}
