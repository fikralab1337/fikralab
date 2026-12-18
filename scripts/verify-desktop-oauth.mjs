import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const GOOGLE_CLIENT_ID_REGEX = /^\d{6,}-[a-z0-9._-]+\.apps\.googleusercontent\.com$/i;

function normalizeClientId(raw) {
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

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function maskGoogleClientId(clientId) {
  const clean = normalizeClientId(clientId);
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

function findAsarArchives(releaseDir) {
  if (!fs.existsSync(releaseDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(releaseDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(releaseDir, entry.name, 'resources', 'app.asar');
    if (fs.existsSync(candidate)) {
      results.push(candidate);
    }
    const macAppCandidate = path.join(
      releaseDir,
      entry.name,
      'FikraLab.app',
      'Contents',
      'Resources',
      'app.asar'
    );
    if (fs.existsSync(macAppCandidate)) {
      results.push(macAppCandidate);
    }
  }
  return results;
}

const args = new Set(process.argv.slice(2));
const requirePackaged = args.has('--require-packaged');
const requireConfigured = args.has('--require-configured');

const buildEnvPath = path.resolve(process.cwd(), 'dist-electron', 'build-env.json');
if (!fs.existsSync(buildEnvPath)) {
  console.error('[verify-desktop-oauth] Error: dist-electron/build-env.json is missing.');
  process.exit(1);
}

const buildEnv = JSON.parse(fs.readFileSync(buildEnvPath, 'utf8'));
const desktopClientId = normalizeClientId(buildEnv.googleDesktopClientId);

let webClientId = '';
try {
  const firebaseCfg = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8')
  );
  webClientId = normalizeClientId(firebaseCfg.oAuthClientId);
} catch {
  // ignore missing firebase config
}

const desktopSha = desktopClientId ? sha256Hex(desktopClientId) : '';
const webSha = webClientId ? sha256Hex(webClientId) : '';

if (requireConfigured && !desktopClientId) {
  console.error('[verify-desktop-oauth] Error: googleDesktopClientId is empty in dist-electron/build-env.json.');
  process.exit(1);
}

if (desktopClientId && !GOOGLE_CLIENT_ID_REGEX.test(desktopClientId)) {
  console.error('[verify-desktop-oauth] Error: Embedded googleDesktopClientId has an invalid Google Client ID format.');
  process.exit(1);
}

if (desktopSha && webSha && desktopSha === webSha) {
  console.error(
    '[verify-desktop-oauth] Error: Embedded googleDesktopClientId matches the Firebase Web oAuthClientId. Use the separate Desktop OAuth Client ID.'
  );
  process.exit(1);
}

console.log(
  `[verify-desktop-oauth] dist-electron/build-env.json -> buildId=${buildEnv.buildId || 'unknown'}, configured=${Boolean(desktopClientId)}, client=${maskGoogleClientId(desktopClientId)}, fp=${desktopSha ? desktopSha.slice(0, 8) : 'none'}, webFp=${webSha ? webSha.slice(0, 8) : 'none'}, distinctFromWeb=${!desktopSha || desktopSha !== webSha}`
);

const asarArchives = findAsarArchives(path.resolve(process.cwd(), 'release'));
if (requirePackaged && asarArchives.length === 0) {
  console.error('[verify-desktop-oauth] Error: No packaged resources/app.asar found under release/.');
  process.exit(1);
}

if (asarArchives.length > 0) {
  const asar = require('@electron/asar');
  for (const archivePath of asarArchives) {
    let packagedRaw;
    try {
      packagedRaw = asar.extractFile(archivePath, 'dist-electron/build-env.json').toString('utf8');
    } catch (err) {
      console.error(
        `[verify-desktop-oauth] Error reading dist-electron/build-env.json inside ${path.relative(process.cwd(), archivePath)}:`,
        err instanceof Error ? err.message : String(err)
      );
      process.exit(1);
    }

    const packagedEnv = JSON.parse(packagedRaw);
    const packagedClientId = normalizeClientId(packagedEnv.googleDesktopClientId);
    const packagedSha = packagedClientId ? sha256Hex(packagedClientId) : '';

    if (packagedEnv.buildId !== buildEnv.buildId || packagedSha !== desktopSha) {
      console.error(
        `[verify-desktop-oauth] Error: Packaged build-env.json inside ${path.relative(process.cwd(), archivePath)} does not match dist-electron/build-env.json!`
      );
      process.exit(1);
    }

    if (packagedSha && webSha && packagedSha === webSha) {
      console.error(
        `[verify-desktop-oauth] Error: Packaged app.asar contains the Firebase Web oAuthClientId instead of the Desktop Client ID.`
      );
      process.exit(1);
    }

    console.log(
      `[verify-desktop-oauth] Verified packaged ${path.relative(process.cwd(), archivePath)} -> buildId=${packagedEnv.buildId}, client=${maskGoogleClientId(packagedClientId)}, fp=${packagedSha ? packagedSha.slice(0, 8) : 'none'}, distinctFromWeb=${!packagedSha || packagedSha !== webSha}`
    );

    const packagedOAuthJs = asar.extractFile(archivePath, 'dist-electron/googleOAuth.js').toString('utf8');
    if (
      /GOCSPX-[A-Za-z0-9_-]{16,}|GOOGLE_DESKTOP_CLIENT_SECRET|oauth2\.googleapis\.com\/token/.test(packagedOAuthJs) ||
      !packagedOAuthJs.includes('https://fikralab.vercel.app/api/oauth/google/desktop-exchange')
    ) {
      console.error(
        `[verify-desktop-oauth] Error: Packaged dist-electron/googleOAuth.js inside ${path.relative(process.cwd(), archivePath)} failed backend OAuth endpoint / secret hygiene checks.`
      );
      process.exit(1);
    }
  }
}

const compiledOAuthPath = path.resolve(process.cwd(), 'dist-electron', 'googleOAuth.js');
if (fs.existsSync(compiledOAuthPath)) {
  const compiledOAuthJs = fs.readFileSync(compiledOAuthPath, 'utf8');
  if (
    /GOCSPX-[A-Za-z0-9_-]{16,}|GOOGLE_DESKTOP_CLIENT_SECRET|oauth2\.googleapis\.com\/token/.test(compiledOAuthJs) ||
    !compiledOAuthJs.includes('https://fikralab.vercel.app/api/oauth/google/desktop-exchange')
  ) {
    console.error(
      '[verify-desktop-oauth] Error: dist-electron/googleOAuth.js failed backend OAuth endpoint / secret hygiene checks.'
    );
    process.exit(1);
  }
  console.log('[verify-desktop-oauth] Verified dist-electron/googleOAuth.js -> uses https://fikralab.vercel.app/api/oauth/google/desktop-exchange with no embedded client_secret.');
}
