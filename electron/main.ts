import { app, BrowserWindow, dialog, ipcMain, nativeImage, shell, type IpcMainInvokeEvent, type NativeImage } from 'electron';
import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  cancelNativeGoogleOAuthFlow,
  resolveDesktopGoogleClientId,
  runNativeGoogleOAuthFlow,
} from './googleOAuth';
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
let expectedAppOrigin: string | null = null;

function loadDevEnvFiles(): void {
  if (app.isPackaged) return;
  const projectRoot = path.resolve(__dirname, '..');
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.join(projectRoot, filename);
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false, quiet: true });
    }
  }
}

loadDevEnvFiles();

if (process.platform === 'win32') {
  app.setAppUserModelId('com.fikralab.desktop');
}

function resolveDesktopWindowIcon(): NativeImage | undefined {
  const candidates = [
    path.resolve(__dirname, '../desktop-assets/icons/256x256.png'),
    path.resolve(__dirname, '../desktop-assets/icon.png'),
    path.resolve(__dirname, '../public/images/appicon.png'),
  ];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const loaded = nativeImage.createFromPath(candidate);
    if (!loaded.isEmpty()) {
      return loaded;
    }
  }
  return undefined;
}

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
const OFFICIAL_GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9.+_-]{0,62}[a-z0-9])?@gmail\.com$/i;
const MAX_VAULT_BYTES = 25 * 1024 * 1024;
const MAX_SESSION_BYTES = 64 * 1024;

function isOfficialGmailEmail(rawEmail: string): boolean {
  const clean = rawEmail.trim();
  if (!clean || clean.length > 254) return false;
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return false;
  const localPart = clean.slice(0, atIndex);
  if (localPart.includes('..')) return false;
  return OFFICIAL_GMAIL_REGEX.test(clean);
}

function isEligibleDesktopOfflineSession(session: unknown): session is Record<string, unknown> {
  if (!session || typeof session !== 'object' || Array.isArray(session)) return false;
  const record = session as Record<string, unknown>;
  if (typeof record.uid !== 'string' || !SAFE_UID_REGEX.test(record.uid)) return false;
  if (typeof record.email !== 'string' || !record.email.trim()) return false;
  if (record.disabled === true) return false;
  if (record.emailVerified === false) return false;
  if (record.authProvider === 'password' && !isOfficialGmailEmail(record.email)) return false;
  if (
    record.authProvider !== undefined &&
    record.authProvider !== 'google' &&
    record.authProvider !== 'password'
  ) {
    return false;
  }
  return true;
}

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

async function createMainWindow() {
  const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
  const windowIcon = resolveDesktopWindowIcon();

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 960,
    minHeight: 680,
    title: 'FikraLab',
    icon: windowIcon,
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

  if (windowIcon && process.platform !== 'darwin') {
    mainWindow.setIcon(windowIcon);
  }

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
  const broadcastFullscreenState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send('fikralab:window-fullscreen-changed', mainWindow.isFullScreen());
  };
  mainWindow.on('maximize', broadcastMaximizeState);
  mainWindow.on('unmaximize', broadcastMaximizeState);
  mainWindow.on('enter-full-screen', () => {
    broadcastMaximizeState();
    broadcastFullscreenState();
  });
  mainWindow.on('leave-full-screen', () => {
    broadcastMaximizeState();
    broadcastFullscreenState();
  });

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

  mainWindow.on('closed', () => {
    cancelNativeGoogleOAuthFlow();
    mainWindow = null;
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

interface BakedBuildEnv {
  googleDesktopClientId: string;
  webOAuthClientIdSha256: string;
}

function getBakedDesktopBuildEnv(): BakedBuildEnv {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'build-env.json'), 'utf8');
    const parsed = JSON.parse(raw) as {
      googleDesktopClientId?: unknown;
      webOAuthClientIdSha256?: unknown;
    };
    return {
      googleDesktopClientId:
        typeof parsed.googleDesktopClientId === 'string'
          ? parsed.googleDesktopClientId.trim()
          : '',
      webOAuthClientIdSha256:
        typeof parsed.webOAuthClientIdSha256 === 'string'
          ? parsed.webOAuthClientIdSha256.trim()
          : '',
    };
  } catch {
    return { googleDesktopClientId: '', webOAuthClientIdSha256: '' };
  }
}

ipcMain.handle('fikralab:google-sign-in', async (event) => {
  assertTrustedIpcSender(event);
  const buildEnv = getBakedDesktopBuildEnv();
  const resolved = resolveDesktopGoogleClientId(
    buildEnv.googleDesktopClientId,
    buildEnv.webOAuthClientIdSha256
  );
  if (!resolved.ok) {
    console.warn(`[FikraLab OAuth] Desktop Google Sign-In unavailable (${resolved.code}).`);
    return {
      ok: false,
      code: resolved.code,
      error: resolved.error,
    };
  }

  console.info(
    `[FikraLab OAuth] Starting loopback PKCE flow (client=${resolved.maskedClientId}, fp=${resolved.fingerprint}, source=${resolved.source}).`
  );

  return runNativeGoogleOAuthFlow({
    clientId: resolved.clientId,
    getMainWindow: () => mainWindow,
    parseTrustedExternalUrl,
  });
});

ipcMain.handle('fikralab:google-sign-in-cancel', (event) => {
  assertTrustedIpcSender(event);
  return { ok: cancelNativeGoogleOAuthFlow() };
});

ipcMain.handle('fikralab:offline-get-session', async (event) => {
  assertTrustedIpcSender(event);
  const sessionPath = resolveVaultFilePath('last-session.json');
  try {
    const raw = await fs.promises.readFile(sessionPath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!isEligibleDesktopOfflineSession(parsed)) {
      await fs.promises.unlink(sessionPath).catch(() => undefined);
      return null;
    }
    return parsed;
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
  if (!isEligibleDesktopOfflineSession(session)) {
    await fs.promises.unlink(sessionPath).catch(() => undefined);
    throw new Error('Ineligible or unverified session cannot be cached');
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
    return mainWindow.isMaximized();
  }
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
  return mainWindow.isMaximized();
});

ipcMain.handle('fikralab:window-toggle-fullscreen', (event) => {
  assertTrustedIpcSender(event);
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('fikralab:window-is-fullscreen', (event) => {
  assertTrustedIpcSender(event);
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  return mainWindow.isFullScreen();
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

ipcMain.handle('fikralab:updater-check-now', async (event, silent?: boolean) => {
  assertTrustedIpcSender(event);
  return checkForUpdates(Boolean(silent));
});

ipcMain.handle('fikralab:updater-download-now', async (event) => {
  assertTrustedIpcSender(event);
  return downloadAvailableUpdate();
});

ipcMain.handle('fikralab:updater-install-restart', async (event) => {
  assertTrustedIpcSender(event);
  return await installUpdateAndRestart();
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
  cancelNativeGoogleOAuthFlow();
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
