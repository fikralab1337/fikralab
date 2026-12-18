import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { OAuth2Client } from 'google-auth-library';

const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_TOKEN_TIMEOUT_MS = 15_000;
const MAX_REQUEST_BODY_BYTES = 16 * 1024;

const GOOGLE_CLIENT_ID_REGEX = /^\d{6,}-[a-z0-9._-]+\.apps\.googleusercontent\.com$/i;
const PKCE_VERIFIER_REGEX = /^[A-Za-z0-9\-._~]{43,128}$/;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

type NodeRequest = IncomingMessage & { body?: unknown };

interface DesktopExchangeRequestBody {
  code?: unknown;
  codeVerifier?: unknown;
  redirectUri?: unknown;
  clientId?: unknown;
}

interface GoogleTokenEndpointResponse {
  id_token?: unknown;
  access_token?: unknown;
  error?: unknown;
  error_description?: unknown;
}

function normalizeEnvValue(raw: unknown): string {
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

function sanitizeOAuthText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let text = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return '';

  text = text.replace(
    /\b(code|code_verifier|access_token|id_token|refresh_token|client_secret)\s*[:=]\s*([^\s&"']+)/gi,
    '$1=[REDACTED]'
  );
  text = text.replace(
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?\b/g,
    '[REDACTED_JWT]'
  );
  text = text.replace(
    /\b(?:ya29\.[A-Za-z0-9_-]{12,}|1\/\/[A-Za-z0-9_-]{12,}|GOCSPX-[A-Za-z0-9_-]{8,})\b/g,
    '[REDACTED_TOKEN]'
  );

  if (text.length > 260) {
    text = `${text.slice(0, 257)}...`;
  }
  return text;
}

function timingSafeEqualUtf8(expected: string, actual: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function isValidLoopbackRedirectUri(rawUri: string): boolean {
  if (!rawUri || rawUri.length > 256) return false;
  try {
    const parsed = new URL(rawUri);
    if (parsed.protocol !== 'http:') return false;
    if (parsed.username !== '' || parsed.password !== '') return false;
    if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) return false;
    if (parsed.pathname !== '/oauth2/callback') return false;
    if (parsed.search !== '' || parsed.hash !== '') return false;
    const port = Number(parsed.port);
    return Number.isInteger(port) && port >= 1 && port <= 65535;
  } catch {
    return false;
  }
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      res.setHeader(key, value);
    }
  }
  res.end(JSON.stringify(payload));
}

async function parseJsonBody(
  req: NodeRequest
): Promise<{ ok: true; value: DesktopExchangeRequestBody } | { ok: false; status: number; error: string }> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body) && !Array.isArray(req.body)) {
      return { ok: true, value: req.body as DesktopExchangeRequestBody };
    }
    const rawFromBody = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : '';
    if (!rawFromBody) {
      return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
    }
    if (Buffer.byteLength(rawFromBody, 'utf8') > MAX_REQUEST_BODY_BYTES) {
      return { ok: false, status: 413, error: 'Request payload too large.' };
    }
    try {
      const parsed = JSON.parse(rawFromBody) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
      }
      return { ok: true, value: parsed as DesktopExchangeRequestBody };
    } catch {
      return { ok: false, status: 400, error: 'Malformed JSON request body.' };
    }
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.byteLength;
    if (totalBytes > MAX_REQUEST_BODY_BYTES) {
      return { ok: false, status: 413, error: 'Request payload too large.' };
    }
    chunks.push(buf);
  }

  const rawText = Buffer.concat(chunks).toString('utf8').trim();
  if (!rawText) {
    return { ok: false, status: 400, error: 'Missing JSON request body.' };
  }

  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
    }
    return { ok: true, value: parsed as DesktopExchangeRequestBody };
  } catch {
    return { ok: false, status: 400, error: 'Malformed JSON request body.' };
  }
}

function formatGoogleTokenError(status: number, errCode: string, errDesc: string): string {
  const statusPrefix = status > 0 ? `HTTP ${status}` : 'HTTP error';
  const cleanCode = sanitizeOAuthText(errCode);
  const cleanDesc = sanitizeOAuthText(errDesc);

  if (cleanCode && cleanDesc) {
    return `[${statusPrefix}] ${cleanCode}: ${cleanDesc}`;
  }
  if (cleanCode) {
    return `[${statusPrefix}] ${cleanCode}`;
  }
  if (cleanDesc) {
    return `[${statusPrefix}] ${cleanDesc}`;
  }
  return `[${statusPrefix}] Google token exchange did not return a valid ID token.`;
}

function classifyGoogleErrorCode(rawError: string): string {
  const lower = rawError.trim().toLowerCase();
  if (
    lower === 'invalid_client' ||
    lower === 'unauthorized_client' ||
    lower === 'redirect_uri_mismatch'
  ) {
    return 'desktop-oauth-invalid-config';
  }
  return 'oauth-token-failed';
}

export default async function handler(req: NodeRequest, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(
      res,
      405,
      {
        ok: false,
        code: 'method-not-allowed',
        error: 'Method not allowed. Use POST.',
      },
      { Allow: 'POST' }
    );
    return;
  }

  const serverClientId = normalizeEnvValue(process.env.GOOGLE_DESKTOP_CLIENT_ID);
  const serverClientSecret = normalizeEnvValue(process.env.GOOGLE_DESKTOP_CLIENT_SECRET);

  if (!GOOGLE_CLIENT_ID_REGEX.test(serverClientId) || serverClientSecret.length < 8) {
    sendJson(res, 500, {
      ok: false,
      code: 'desktop-oauth-server-unconfigured',
      error: 'Server Desktop OAuth credentials are not configured.',
    });
    return;
  }

  const contentType = typeof req.headers['content-type'] === 'string'
    ? req.headers['content-type'].toLowerCase()
    : '';
  if (contentType && !contentType.includes('application/json')) {
    sendJson(res, 415, {
      ok: false,
      code: 'unsupported-media-type',
      error: 'Content-Type must be application/json.',
    });
    return;
  }

  const bodyResult = await parseJsonBody(req);
  if (!bodyResult.ok) {
    sendJson(res, bodyResult.status, {
      ok: false,
      code: 'invalid-request',
      error: bodyResult.error,
    });
    return;
  }

  const rawBody = bodyResult.value;
  const code = typeof rawBody.code === 'string' ? rawBody.code.trim() : '';
  const codeVerifier = typeof rawBody.codeVerifier === 'string' ? rawBody.codeVerifier.trim() : '';
  const redirectUri = typeof rawBody.redirectUri === 'string' ? rawBody.redirectUri.trim() : '';
  const clientId = normalizeEnvValue(rawBody.clientId);

  if (!code || code.length > 2048 || /\s/.test(code)) {
    sendJson(res, 400, {
      ok: false,
      code: 'invalid-request',
      error: 'Invalid or missing OAuth authorization code.',
    });
    return;
  }

  if (!PKCE_VERIFIER_REGEX.test(codeVerifier)) {
    sendJson(res, 400, {
      ok: false,
      code: 'invalid-request',
      error: 'Invalid or missing PKCE code verifier.',
    });
    return;
  }

  if (!isValidLoopbackRedirectUri(redirectUri)) {
    sendJson(res, 400, {
      ok: false,
      code: 'desktop-oauth-invalid-config',
      error: 'Invalid loopback redirect URI.',
    });
    return;
  }

  if (!GOOGLE_CLIENT_ID_REGEX.test(clientId)) {
    sendJson(res, 400, {
      ok: false,
      code: 'desktop-oauth-invalid-config',
      error: 'Invalid Desktop OAuth client ID.',
    });
    return;
  }

  if (!timingSafeEqualUtf8(serverClientId, clientId)) {
    sendJson(res, 400, {
      ok: false,
      code: 'desktop-oauth-invalid-config',
      error: 'Desktop OAuth client ID does not match server configuration.',
    });
    return;
  }

  let googleResponse: globalThis.Response;
  try {
    const form = new URLSearchParams({
      code,
      client_id: serverClientId,
      client_secret: serverClientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: codeVerifier,
    });

    googleResponse = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(GOOGLE_TOKEN_TIMEOUT_MS),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || /timeout|aborted/i.test(err.message));
    sendJson(res, 502, {
      ok: false,
      code: 'oauth-network-error',
      error: isTimeout
        ? 'Timed out while contacting Google token endpoint.'
        : 'Unable to reach Google token endpoint.',
    });
    return;
  }

  let rawResponseText = '';
  try {
    rawResponseText = await googleResponse.text();
  } catch {
    sendJson(res, 502, {
      ok: false,
      code: 'oauth-token-failed',
      error: 'Failed to read response from Google token endpoint.',
    });
    return;
  }

  let tokenPayload: GoogleTokenEndpointResponse;
  try {
    const parsed = JSON.parse(rawResponseText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Unexpected non-object token response');
    }
    tokenPayload = parsed as GoogleTokenEndpointResponse;
  } catch {
    sendJson(res, 502, {
      ok: false,
      code: 'oauth-token-failed',
      error: `Google token endpoint returned a non-JSON response (HTTP ${googleResponse.status}).`,
    });
    return;
  }

  const rawGoogleError = typeof tokenPayload.error === 'string' ? tokenPayload.error : '';
  const rawGoogleErrorDesc =
    typeof tokenPayload.error_description === 'string' ? tokenPayload.error_description : '';
  const idToken = typeof tokenPayload.id_token === 'string' ? tokenPayload.id_token.trim() : '';
  const accessToken =
    typeof tokenPayload.access_token === 'string' ? tokenPayload.access_token.trim() : '';

  if (!googleResponse.ok || rawGoogleError || !idToken) {
    const mappedCode = classifyGoogleErrorCode(rawGoogleError);
    const outStatus = googleResponse.status >= 400 && googleResponse.status < 500 ? 400 : 502;
    sendJson(res, outStatus, {
      ok: false,
      code: mappedCode,
      error: formatGoogleTokenError(googleResponse.status, rawGoogleError, rawGoogleErrorDesc),
    });
    return;
  }

  try {
    const oauthClient = new OAuth2Client(serverClientId);
    const ticket = await oauthClient.verifyIdToken({
      idToken,
      audience: serverClientId,
    });
    const verifiedPayload = ticket.getPayload();

    if (!verifiedPayload) {
      sendJson(res, 401, {
        ok: false,
        code: 'oauth-token-failed',
        error: 'Verified Google ID token payload was empty.',
      });
      return;
    }

    const validIssuer =
      verifiedPayload.iss === 'https://accounts.google.com' ||
      verifiedPayload.iss === 'accounts.google.com';
    const validAudience = verifiedPayload.aud === serverClientId;
    const validExp =
      typeof verifiedPayload.exp === 'number' && verifiedPayload.exp * 1000 > Date.now();
    const validSub = typeof verifiedPayload.sub === 'string' && verifiedPayload.sub.trim().length > 0;

    if (!validIssuer || !validAudience || !validExp || !validSub) {
      sendJson(res, 401, {
        ok: false,
        code: 'oauth-token-failed',
        error: 'Google ID token claims failed server verification.',
      });
      return;
    }

    const hasVerifiedEmail =
      typeof verifiedPayload.email === 'string' &&
      verifiedPayload.email.trim().length > 0 &&
      verifiedPayload.email_verified === true;

    if (!hasVerifiedEmail) {
      sendJson(res, 403, {
        ok: false,
        code: 'oauth-email-unverified',
        error: 'Google account email address is not verified.',
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      idToken,
      ...(accessToken ? { accessToken } : {}),
    });
  } catch (err) {
    const safeMsg = sanitizeOAuthText(err instanceof Error ? err.message : '');
    sendJson(res, 401, {
      ok: false,
      code: 'oauth-token-failed',
      error: safeMsg
        ? `Google ID token verification failed: ${safeMsg}`
        : 'Google ID token verification failed.',
    });
  }
}
