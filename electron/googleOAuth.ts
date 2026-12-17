import { BrowserWindow, shell } from 'electron';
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
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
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

export function resolveDesktopGoogleClientId(bakedClientId: string):
  | { ok: true; clientId: string }
  | { ok: false; code: 'desktop-oauth-unconfigured' | 'desktop-oauth-invalid-config'; error: string } {
  const envClientId = normalizeGoogleDesktopClientId(process.env.FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID);
  const resolved = envClientId || normalizeGoogleDesktopClientId(bakedClientId);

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

  return { ok: true, clientId: resolved };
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

interface GoogleTokenResponse {
  id_token?: string;
  access_token?: string;
  error?: string;
  error_description?: string;
}

function exchangeGoogleOAuthCode(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
}): Promise<{ statusCode: number; body: GoogleTokenResponse }> {
  return new Promise((resolve, reject) => {
    const form = new URLSearchParams({
      code: params.code,
      client_id: params.clientId,
      redirect_uri: params.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: params.codeVerifier,
    });

    const body = form.toString();
    const req = https.request(
      GOOGLE_TOKEN_ENDPOINT,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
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
            const parsed = JSON.parse(rawText) as GoogleTokenResponse;
            resolve({ statusCode, body: parsed });
          } catch {
            reject(new Error(`Google token endpoint returned non-JSON response (HTTP ${statusCode}).`));
          }
        });
      }
    );

    req.setTimeout(TOKEN_REQUEST_TIMEOUT_MS, () => {
      req.destroy(new Error('ETIMEDOUT: Google token exchange timed out.'));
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

function classifyTokenEndpointError(
  tokens: GoogleTokenResponse,
  statusCode: number
): { code: string; error: string } {
  const errCode = (tokens.error || '').toLowerCase();
  const desc = (tokens.error_description || '').trim();

  if (
    errCode === 'invalid_client' ||
    errCode === 'unauthorized_client' ||
    errCode === 'redirect_uri_mismatch' ||
    /client_secret is missing/i.test(desc)
  ) {
    const detail = /client_secret is missing/i.test(desc)
      ? 'Google rejected the token exchange because this OAuth Client ID requires a client_secret. Ensure FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID is a secretless Google Cloud "Desktop app" / PKCE public OAuth Client ID (not a Web application client).'
      : desc || `Invalid OAuth client configuration (${errCode || `HTTP ${statusCode}`}).`;
    return {
      code: 'desktop-oauth-invalid-config',
      error: detail,
    };
  }

  return {
    code: 'oauth-token-failed',
    error: desc || tokens.error || `Google token exchange failed (HTTP ${statusCode}).`,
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
    <div class="badge">${badge}</div>
    <h1>${title}</h1>
    <p>${subtitle}</p>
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
          error: oauthErrorDescription || oauthError,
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

      try {
        const addr = server?.address();
        const port = addr && typeof addr !== 'string' ? addr.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/oauth2/callback`;
        const { statusCode, body: tokens } = await exchangeGoogleOAuthCode({
          code,
          codeVerifier,
          redirectUri,
          clientId: params.clientId,
        });

        if (!tokens.id_token) {
          const classified = classifyTokenEndpointError(tokens, statusCode);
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

        const payload = decodeJwtPayload(tokens.id_token);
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
          idToken: tokens.id_token,
          accessToken: tokens.access_token,
        });
      } catch (err) {
        const networkErr = isNetworkFailure(err);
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
          error: err instanceof Error ? err.message : 'Token exchange failed.',
        });
      }
    });

    server.on('error', (err) => {
      finish({
        ok: false,
        code: 'oauth-server-error',
        error: err.message,
      });
    });

    server.listen(0, '127.0.0.1', async () => {
      const addr = server?.address();
      if (!addr || typeof addr === 'string') {
        finish({ ok: false, code: 'oauth-server-error', error: 'Failed to bind loopback callback port.' });
        return;
      }

      const redirectUri = `http://127.0.0.1:${addr.port}/oauth2/callback`;
      const authUrl = new URL(GOOGLE_AUTH_ENDPOINT);
      authUrl.searchParams.set('client_id', params.clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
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
          error: err instanceof Error ? err.message : 'Unable to open system browser.',
        });
      }
    });
  });
}
