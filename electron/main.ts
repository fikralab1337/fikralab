import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fetchSafePublicHtml } from './publicHtmlFetcher';
import {
  formatDesktopContentDispositionAttachment,
  getSuggestedMediaFilename,
  inspectDesktopMediaLink,
  inspectLocalDesktopMediaFile,
  isValidDesktopMediaFormat,
  saveDesktopMediaToFile,
} from './mediaDownloader';
import {
  checkForUpdates,
  disposeDesktopUpdater,
  downloadAvailableUpdate,
  getUpdaterState,
  initDesktopUpdater,
  installUpdateAndRestart,
  setUpdaterAutoDownload,
} from './updater';

let mainWindow: BrowserWindow | null = null;
let staticServer: http.Server | null = null;
let activeOAuthServer: http.Server | null = null;
let expectedAppOrigin: string | null = null;

const TRUSTED_EXTERNAL_HOSTS = new Set<string>([
  'accounts.google.com',
  'console.firebase.google.com',
  'support.google.com',
  'fikralab-1337-cross-platform.firebaseapp.com',
  'github.com',
  'objects.githubusercontent.com',
]);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

function parseTrustedExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username !== '' || parsed.password !== '') return null;
    const normalizedHost = parsed.hostname.toLowerCase().replace(/\.$/, '');
    if (!TRUSTED_EXTERNAL_HOSTS.has(normalizedHost)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function assertTrustedIpcSender(event: IpcMainInvokeEvent): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    throw new Error('Window unavailable');
  }
  if (event.sender !== mainWindow.webContents) {
    throw new Error('Unauthorized IPC sender');
  }
  if (!event.senderFrame || event.senderFrame !== mainWindow.webContents.mainFrame) {
    throw new Error('Unauthorized IPC frame');
  }
  if (!expectedAppOrigin) {
    throw new Error('App origin not initialized');
  }
  let frameOrigin: string;
  try {
    frameOrigin = new URL(event.senderFrame.url).origin;
  } catch {
    throw new Error('Invalid IPC sender origin');
  }
  if (frameOrigin !== expectedAppOrigin) {
    throw new Error('IPC sender origin mismatch');
  }
}

const PREFERRED_LOCAL_PORTS = [47832, 47833, 47834, 47835, 0] as const;
const SAFE_UID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const MAX_VAULT_BYTES = 25 * 1024 * 1024;
const MAX_SESSION_BYTES = 64 * 1024;

function getOfflineVaultDir(): string {
  return path.resolve(app.getPath('userData'), 'offline-vault');
}

function resolveVaultFilePath(fileName: string): string {
  const vaultDir = getOfflineVaultDir();
  const candidate = path.resolve(vaultDir, fileName);
  if (!candidate.startsWith(vaultDir + path.sep)) {
    throw new Error('Invalid offline vault path');
  }
  return candidate;
}

async function writeFileAtomic(targetPath: string, content: string): Promise<void> {
  await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.promises.writeFile(tmpPath, content, 'utf8');
  await fs.promises.rename(tmpPath, targetPath);
}

function listenDistServerOnPort(resolvedDist: string, port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

      if (reqUrl.pathname.startsWith('/api/media/')) {
        const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
        const isAllowedOrigin =
          /^(?:chrome-extension|moz-extension|safari-web-extension|extension):\/\/[a-z0-9._-]+$/i.test(origin) ||
          (expectedAppOrigin !== null && origin === expectedAppOrigin);

        const corsHeaders: Record<string, string> = isAllowedOrigin
          ? {
              'Access-Control-Allow-Origin': origin,
              Vary: 'Origin',
              'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
              'Access-Control-Allow-Headers': 'Content-Type',
              'Access-Control-Expose-Headers': 'Content-Disposition, Content-Length',
            }
          : {};

        if (req.method === 'OPTIONS') {
          res.writeHead(204, corsHeaders);
          res.end();
          return;
        }

        if (reqUrl.pathname === '/api/media/inspect' && req.method === 'POST') {
          try {
            const chunks: Buffer[] = [];
            let bytes = 0;
            for await (const chunk of req) {
              const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
              bytes += buf.byteLength;
              if (bytes > 16 * 1024) {
                res.writeHead(413, { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({ ok: false, error: 'Request too large' }));
                return;
              }
              chunks.push(buf);
            }
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as { input?: unknown };
            const rawInput = typeof parsed.input === 'string' ? parsed.input : '';
            const inspected = await inspectDesktopMediaLink(rawInput);
            res.writeHead(inspected.ok ? 200 : 400, {
              ...corsHeaders,
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
            });
            res.end(JSON.stringify(inspected));
          } catch (err) {
            res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Inspect failed' }));
          }
          return;
        }

        if (reqUrl.pathname === '/api/media/download' && req.method === 'GET') {
          const inspectId = reqUrl.searchParams.get('inspectId') || '';
          const optionId = reqUrl.searchParams.get('optionId') || '';
          const format = (reqUrl.searchParams.get('format') || 'mp4').toLowerCase().trim();
          if (!/^[a-f0-9-]{36}$/i.test(inspectId) || !optionId || !/^[a-z0-9]{2,6}$/.test(format)) {
            res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: 'Missing required download parameters.' }));
            return;
          }

          const tmpFile = path.join(os.tmpdir(), `fikralab-ext-${crypto.randomUUID()}.${format}`);
          const cleanupTmp = () => {
            void fs.promises.unlink(tmpFile).catch(() => undefined);
          };

          try {
            const saved = await saveDesktopMediaToFile({
              inspectId,
              optionId,
              targetFormat: format,
              targetFilePath: tmpFile,
            });
            if (!saved.ok) {
              cleanupTmp();
              res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: saved.error || 'Download failed.' }));
              return;
            }
            const stat = await fs.promises.stat(tmpFile);
            const filename = getSuggestedMediaFilename(inspectId, format);
            res.writeHead(200, {
              ...corsHeaders,
              'Content-Type': 'application/octet-stream',
              'Content-Length': String(stat.size),
              'Content-Disposition': formatDesktopContentDispositionAttachment(filename),
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
            });
            const stream = fs.createReadStream(tmpFile);
            res.once('close', cleanupTmp);
            stream.once('end', cleanupTmp);
            stream.once('error', () => {
              cleanupTmp();
              res.end();
            });
            stream.pipe(res);
          } catch (err) {
            cleanupTmp();
            res.writeHead(500, { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Download error' }));
          }
          return;
        }

        res.writeHead(404, { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Not found' }));
        return;
      }

      const relative = reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname.replace(/^\/+/, '');
      let candidate = path.resolve(resolvedDist, relative);

      if (!candidate.startsWith(resolvedDist + path.sep) && candidate !== resolvedDist) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
        candidate = path.join(resolvedDist, 'index.html');
      }

      const ext = path.extname(candidate).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(candidate).pipe(res);
    });

    server.once('error', (err) => {
      server.close();
      reject(err);
    });

    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close();
        reject(new Error('Failed to bind local static server'));
        return;
      }
      staticServer = server;
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });
}

async function startLocalDistServer(distDir: string): Promise<string> {
  const resolvedDist = path.resolve(distDir);
  let lastError: unknown = null;
  for (const port of PREFERRED_LOCAL_PORTS) {
    try {
      return await listenDistServerOnPort(resolvedDist, port);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Unable to start local static server');
}

function extractJwtNonce(idToken: string): string | null {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as { nonce?: unknown };
    return typeof payload.nonce === 'string' ? payload.nonce : null;
  } catch {
    return null;
  }
}

function exchangeGoogleOAuthCode(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
}): Promise<{ id_token?: string; access_token?: string; error?: string; error_description?: string }> {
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
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            resolve(parsed);
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function runNativeGoogleOAuthFlow(params: {
  clientId: string;
}): Promise<{ ok: boolean; idToken?: string; accessToken?: string; code?: string; error?: string }> {
  if (activeOAuthServer) {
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

    const cleanup = () => {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }
      if (activeOAuthServer) {
        activeOAuthServer.close();
        activeOAuthServer = null;
      }
    };

    const finish = (result: {
      ok: boolean;
      idToken?: string;
      accessToken?: string;
      code?: string;
      error?: string;
    }) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
      resolve(result);
    };

    const server = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      if (reqUrl.pathname !== '/oauth2/callback') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const returnedState = reqUrl.searchParams.get('state') || '';
      const expectedBuf = Buffer.from(state, 'utf8');
      const actualBuf = Buffer.from(returnedState, 'utf8');
      const stateValid =
        expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

      const oauthError = reqUrl.searchParams.get('error');
      const code = reqUrl.searchParams.get('code');

      if (!stateValid || oauthError || !code) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<!doctype html><html><body style="font-family:system-ui;padding:32px;text-align:center;"><h2>Sign-in did not complete</h2><p>You may close this browser tab and return to FikraLab.</p></body></html>'
        );
        finish({
          ok: false,
          code: oauthError === 'access_denied' ? 'oauth-canceled' : 'oauth-failed',
          error: oauthError || 'OAuth state validation failed.',
        });
        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<!doctype html><html><body style="font-family:system-ui;padding:32px;text-align:center;"><h2>Signed in to FikraLab</h2><p>You may close this browser tab and return to the FikraLab desktop app.</p></body></html>'
      );

      try {
        const addr = server.address();
        const port = addr && typeof addr !== 'string' ? addr.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/oauth2/callback`;
        const tokens = await exchangeGoogleOAuthCode({
          code,
          codeVerifier,
          redirectUri,
          clientId: params.clientId,
        });
        if (!tokens.id_token) {
          finish({
            ok: false,
            code: 'oauth-token-failed',
            error: tokens.error_description || tokens.error || 'Missing ID token from Google.',
          });
          return;
        }
        const tokenNonce = extractJwtNonce(tokens.id_token);
        const expectedNonceBuf = Buffer.from(nonce, 'utf8');
        const actualNonceBuf = Buffer.from(tokenNonce || '', 'utf8');
        const nonceValid =
          Boolean(tokenNonce) &&
          expectedNonceBuf.length === actualNonceBuf.length &&
          crypto.timingSafeEqual(expectedNonceBuf, actualNonceBuf);
        if (!nonceValid) {
          finish({
            ok: false,
            code: 'oauth-nonce-mismatch',
            error: 'Google ID token nonce validation failed.',
          });
          return;
        }
        finish({
          ok: true,
          idToken: tokens.id_token,
          accessToken: tokens.access_token,
        });
      } catch (err) {
        finish({
          ok: false,
          code: 'oauth-token-failed',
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
      activeOAuthServer = server;
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        finish({ ok: false, code: 'oauth-server-error', error: 'Failed to bind loopback callback port.' });
        return;
      }

      const redirectUri = `http://127.0.0.1:${addr.port}/oauth2/callback`;
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', params.clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('nonce', nonce);
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      authUrl.searchParams.set('prompt', 'select_account');

      const trusted = parseTrustedExternalUrl(authUrl.toString());
      if (!trusted) {
        finish({ ok: false, code: 'oauth-invalid-url', error: 'Invalid OAuth URL.' });
        return;
      }

      timeoutHandle = setTimeout(() => {
        finish({ ok: false, code: 'oauth-timeout', error: 'Google sign-in timed out.' });
      }, 3 * 60 * 1000);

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

async function createMainWindow() {
  const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
  const iconPath = path.resolve(__dirname, '../public/images/appicon.png');

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 960,
    minHeight: 680,
    title: 'FikraLab',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    frame: process.platform === 'darwin',
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset' as const } : {}),
    autoHideMenuBar: true,
    backgroundColor: '#090C12',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  if (process.platform !== 'darwin') {
    mainWindow.setMenuBarVisibility(false);
  }

  const broadcastMaximizeState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send(
      'fikralab:window-maximized-changed',
      mainWindow.isMaximized() || mainWindow.isFullScreen()
    );
  };
  mainWindow.on('maximize', broadcastMaximizeState);
  mainWindow.on('unmaximize', broadcastMaximizeState);
  mainWindow.on('enter-full-screen', broadcastMaximizeState);
  mainWindow.on('leave-full-screen', broadcastMaximizeState);

  // Never open embedded popup windows; forward only strictly allowlisted HTTPS hosts to OS browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const trusted = parseTrustedExternalUrl(url);
    if (trusted) {
      void shell.openExternal(trusted.toString());
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      const parsed = new URL(url);
      if (expectedAppOrigin && parsed.origin === expectedAppOrigin) {
        return;
      }
    } catch {
      // fall through and prevent navigation
    }
    event.preventDefault();
    const trusted = parseTrustedExternalUrl(url);
    if (trusted) {
      void shell.openExternal(trusted.toString());
    }
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    expectedAppOrigin = new URL(devUrl).origin;
    await mainWindow.loadURL(devUrl);
  } else {
    const distDir = path.resolve(__dirname, '../dist');
    const url = await startLocalDistServer(distDir);
    expectedAppOrigin = new URL(url).origin;
    await mainWindow.loadURL(url);
  }
}

ipcMain.handle('fikralab:print-to-pdf', async (event, suggestedFilename: string) => {
  assertTrustedIpcSender(event);
  if (!mainWindow) {
    return { ok: false, error: 'Window unavailable' };
  }

  const safeName =
    typeof suggestedFilename === 'string' && suggestedFilename.trim()
      ? path.basename(suggestedFilename).replace(/[^a-zA-Z0-9._-]/g, '_')
      : 'quote.pdf';

  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Quote as PDF',
    defaultPath: safeName,
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
  });

  if (result.canceled || !result.filePath) {
    return { ok: false, canceled: true };
  }

  const pdfBuffer = await mainWindow.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
  });
  await fs.promises.writeFile(result.filePath, pdfBuffer);
  return { ok: true, filePath: result.filePath };
});

ipcMain.handle('fikralab:print-page', async (event) => {
  assertTrustedIpcSender(event);
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { ok: false, error: 'Window unavailable' };
  }
  return await new Promise<{ ok: boolean; error?: string }>((resolve) => {
    mainWindow!.webContents.print({ printBackground: true }, (success, failureReason) => {
      resolve(success ? { ok: true } : { ok: false, error: failureReason || 'Print canceled' });
    });
  });
});

ipcMain.handle('fikralab:open-external', async (event, url: string) => {
  assertTrustedIpcSender(event);
  const trusted = parseTrustedExternalUrl(String(url));
  if (!trusted) {
    throw new Error('External URL is not in the trusted allowlist');
  }
  await shell.openExternal(trusted.toString());
});

function getBakedDesktopGoogleClientId(): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'build-env.json'), 'utf8');
    const parsed = JSON.parse(raw) as { googleDesktopClientId?: unknown };
    return typeof parsed.googleDesktopClientId === 'string'
      ? parsed.googleDesktopClientId.trim()
      : '';
  } catch {
    return '';
  }
}

ipcMain.handle('fikralab:google-sign-in', async (event) => {
  assertTrustedIpcSender(event);
  const clientId =
    process.env.FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID?.trim() || getBakedDesktopGoogleClientId();

  if (!clientId) {
    return {
      ok: false,
      code: 'desktop-oauth-unconfigured',
      error:
        'Desktop Google Sign-In requires a Google Cloud "Desktop app" OAuth 2.0 Client ID configured via FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID for native browser PKCE loopback sign-in.',
    };
  }

  return runNativeGoogleOAuthFlow({
    clientId,
  });
});

ipcMain.handle('fikralab:offline-get-session', async (event) => {
  assertTrustedIpcSender(event);
  try {
    const sessionPath = resolveVaultFilePath('last-session.json');
    const raw = await fs.promises.readFile(sessionPath, 'utf8');
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
});

ipcMain.handle('fikralab:offline-set-session', async (event, session: unknown | null) => {
  assertTrustedIpcSender(event);
  const sessionPath = resolveVaultFilePath('last-session.json');
  if (session == null) {
    try {
      await fs.promises.unlink(sessionPath);
    } catch {
      // ignore if file does not exist
    }
    return;
  }
  const serialized = JSON.stringify(session);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_SESSION_BYTES) {
    throw new Error('Offline session payload exceeds maximum size');
  }
  await writeFileAtomic(sessionPath, serialized);
});

ipcMain.handle('fikralab:offline-read-vault', async (event, uid: string) => {
  assertTrustedIpcSender(event);
  if (typeof uid !== 'string' || !SAFE_UID_REGEX.test(uid)) {
    throw new Error('Invalid user ID');
  }
  try {
    const vaultPath = resolveVaultFilePath(`${uid}.json`);
    return await fs.promises.readFile(vaultPath, 'utf8');
  } catch {
    return null;
  }
});

ipcMain.handle('fikralab:offline-write-vault', async (event, uid: string, jsonPayload: string) => {
  assertTrustedIpcSender(event);
  if (typeof uid !== 'string' || !SAFE_UID_REGEX.test(uid)) {
    throw new Error('Invalid user ID');
  }
  if (typeof jsonPayload !== 'string') {
    throw new Error('Invalid offline vault payload');
  }
  if (Buffer.byteLength(jsonPayload, 'utf8') > MAX_VAULT_BYTES) {
    throw new Error('Offline vault payload exceeds maximum size');
  }
  const vaultPath = resolveVaultFilePath(`${uid}.json`);
  await writeFileAtomic(vaultPath, jsonPayload);
  return { ok: true };
});

ipcMain.handle('fikralab:offline-delete-vault', async (event, uid: string) => {
  assertTrustedIpcSender(event);
  if (typeof uid !== 'string' || !SAFE_UID_REGEX.test(uid)) {
    throw new Error('Invalid user ID');
  }
  const vaultPath = resolveVaultFilePath(`${uid}.json`);
  try {
    await fs.promises.unlink(vaultPath);
  } catch {
    // ignore if file does not exist
  }
  const sessionPath = resolveVaultFilePath('last-session.json');
  try {
    await fs.promises.unlink(sessionPath);
  } catch {
    // ignore if file does not exist
  }
  return { ok: true };
});

ipcMain.handle('fikralab:window-minimize', (event) => {
  assertTrustedIpcSender(event);
  mainWindow?.minimize();
});

ipcMain.handle('fikralab:window-toggle-maximize', (event) => {
  assertTrustedIpcSender(event);
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (mainWindow.isFullScreen()) {
    mainWindow.setFullScreen(false);
  } else if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
  return mainWindow.isMaximized() || mainWindow.isFullScreen();
});

ipcMain.handle('fikralab:window-close', (event) => {
  assertTrustedIpcSender(event);
  mainWindow?.close();
});

ipcMain.handle('fikralab:window-is-maximized', (event) => {
  assertTrustedIpcSender(event);
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  return mainWindow.isMaximized() || mainWindow.isFullScreen();
});

ipcMain.handle('fikralab:fetch-public-html', async (event, rawUrl: string) => {
  assertTrustedIpcSender(event);
  return fetchSafePublicHtml(typeof rawUrl === 'string' ? rawUrl : '');
});

ipcMain.handle('fikralab:media-inspect', async (event, rawInput: string) => {
  assertTrustedIpcSender(event);
  return inspectDesktopMediaLink(typeof rawInput === 'string' ? rawInput : '');
});

ipcMain.handle('fikralab:media-pick-local', async (event) => {
  assertTrustedIpcSender(event);
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { ok: false, error: 'Window unavailable' };
  }
  const picked = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Local Video or Audio File',
    properties: ['openFile'],
    filters: [
      {
        name: 'Media Files',
        extensions: ['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v', 'mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac'],
      },
    ],
  });
  if (picked.canceled || !picked.filePaths[0]) {
    return { ok: false, canceled: true };
  }
  return inspectLocalDesktopMediaFile(picked.filePaths[0]);
});

ipcMain.handle(
  'fikralab:media-save',
  async (event, inspectId: string, optionId: string, targetFormat: string) => {
    assertTrustedIpcSender(event);
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { ok: false, error: 'Window unavailable' };
    }
    const cleanInspectId = typeof inspectId === 'string' ? inspectId : '';
    const cleanOptionId = typeof optionId === 'string' ? optionId : '';
    const rawFormat = typeof targetFormat === 'string' ? targetFormat.toLowerCase().trim() : 'mp4';
    if (!isValidDesktopMediaFormat(rawFormat)) {
      return { ok: false, error: 'Unsupported media format requested.' };
    }
    const cleanFormat = rawFormat;

    const suggestedName = getSuggestedMediaFilename(cleanInspectId, cleanFormat);
    const saveResult = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Media File',
      defaultPath: suggestedName,
      filters: [{ name: cleanFormat.toUpperCase(), extensions: [cleanFormat] }],
    });

    if (saveResult.canceled || !saveResult.filePath) {
      return { ok: false, canceled: true };
    }

    return saveDesktopMediaToFile({
      inspectId: cleanInspectId,
      optionId: cleanOptionId,
      targetFormat: cleanFormat,
      targetFilePath: saveResult.filePath,
    });
  }
);

const SAFE_EXTENSION_FILES = new Set([
  'manifest.json',
  'popup.html',
  'popup.css',
  'popup.js',
  'background.js',
  'README.txt',
  'icons/icon16.png',
  'icons/icon48.png',
  'icons/icon128.png',
]);

ipcMain.handle(
  'fikralab:media-save-extension-folder',
  async (event, rawFiles: Array<{ name: string; base64: string }>) => {
    assertTrustedIpcSender(event);
    if (!Array.isArray(rawFiles) || rawFiles.length === 0 || rawFiles.length > 20) {
      return { ok: false, error: 'Invalid extension file bundle.' };
    }
    const targetDir = path.resolve(app.getPath('documents'), 'FikraLab-Browser-Extension');
    await fs.promises.mkdir(targetDir, { recursive: true });

    let totalBytes = 0;
    for (const entry of rawFiles) {
      if (!entry || typeof entry.name !== 'string' || typeof entry.base64 !== 'string') {
        return { ok: false, error: 'Malformed extension file entry.' };
      }
      if (!SAFE_EXTENSION_FILES.has(entry.name)) {
        return { ok: false, error: `Disallowed extension file: ${entry.name}` };
      }
      const buf = Buffer.from(entry.base64, 'base64');
      totalBytes += buf.byteLength;
      if (totalBytes > 2 * 1024 * 1024) {
        return { ok: false, error: 'Extension bundle exceeds safety size limit.' };
      }
      const outPath = path.resolve(targetDir, entry.name);
      if (!outPath.startsWith(targetDir + path.sep)) {
        return { ok: false, error: 'Invalid output path.' };
      }
      await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
      await fs.promises.writeFile(outPath, buf);
    }

    await shell.openPath(targetDir);
    return { ok: true, folderPath: targetDir };
  }
);

ipcMain.handle('fikralab:updater-get-state', (event) => {
  assertTrustedIpcSender(event);
  return getUpdaterState();
});

ipcMain.handle('fikralab:updater-check-now', async (event) => {
  assertTrustedIpcSender(event);
  return checkForUpdates(false);
});

ipcMain.handle('fikralab:updater-download-now', async (event) => {
  assertTrustedIpcSender(event);
  return downloadAvailableUpdate();
});

ipcMain.handle('fikralab:updater-install-restart', (event) => {
  assertTrustedIpcSender(event);
  return installUpdateAndRestart();
});

ipcMain.handle('fikralab:updater-set-auto-download', (event, enabled: boolean) => {
  assertTrustedIpcSender(event);
  return setUpdaterAutoDownload(Boolean(enabled));
});

app.whenReady().then(async () => {
  await createMainWindow();
  initDesktopUpdater(() => mainWindow);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  disposeDesktopUpdater();
  if (activeOAuthServer) {
    activeOAuthServer.close();
    activeOAuthServer = null;
  }
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createMainWindow();
  }
});
