import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

for (const envFile of ['.env.local', '.env']) {
  const envPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false, quiet: true });
  }
}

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

const GOOGLE_CLIENT_ID_REGEX = /^\d{6,}-[a-z0-9._-]+\.apps\.googleusercontent\.com$/i;

const tscEntry = path.resolve(process.cwd(), 'node_modules/typescript/bin/tsc');
const compiled = spawnSync(process.execPath, [tscEntry, '-p', 'electron/tsconfig.json'], {
  stdio: 'inherit',
});

if (compiled.error) {
  console.error(compiled.error);
  process.exit(1);
}
if ((compiled.status ?? 1) !== 0) {
  process.exit(compiled.status ?? 1);
}

const pkg = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')
);

const appVersion = (pkg.version || '1.0.0').trim();
const googleDesktopClientId = normalizeClientId(process.env.FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID);

function resolveCommitSha() {
  const envSha = (process.env.GITHUB_SHA || '').trim();
  if (envSha) return envSha.slice(0, 7);
  try {
    const gitRes = spawnSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    if (gitRes.status === 0 && typeof gitRes.stdout === 'string') {
      return gitRes.stdout.trim();
    }
  } catch {
    // ignore when .git directory is absent
  }
  return '';
}

const commitSha = resolveCommitSha();
const runNumber = (process.env.GITHUB_RUN_NUMBER || '').trim();
const builtAtMs = Date.now();
const builtAt = new Date(builtAtMs).toISOString();
const buildSuffix = [runNumber ? `r${runNumber}` : '', commitSha || String(builtAtMs)]
  .filter(Boolean)
  .join('.');
const buildId = `${appVersion}+${buildSuffix}`;

let webOAuthClientId = '';
try {
  const firebaseCfg = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8')
  );
  webOAuthClientId = normalizeClientId(firebaseCfg.oAuthClientId);
} catch {
  // ignore missing firebase config during isolated compile
}

const webOAuthClientIdSha256 = webOAuthClientId ? sha256Hex(webOAuthClientId) : '';

if (googleDesktopClientId && !GOOGLE_CLIENT_ID_REGEX.test(googleDesktopClientId)) {
  console.error(
    '[electron:compile] Error: FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID does not match the expected Google OAuth Client ID format (*.apps.googleusercontent.com).'
  );
  process.exit(1);
}

if (googleDesktopClientId && webOAuthClientId && googleDesktopClientId === webOAuthClientId) {
  console.error(
    '[electron:compile] Error: FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID matches the Firebase Web oAuthClientId. Use the separate Google Cloud "Desktop app" OAuth Client ID.'
  );
  process.exit(1);
}

const outDir = path.resolve(process.cwd(), 'dist-electron');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, 'package.json'),
  `${JSON.stringify({ type: 'commonjs' }, null, 2)}\n`,
  'utf8'
);
fs.writeFileSync(
  path.join(outDir, 'build-env.json'),
  `${JSON.stringify(
    {
      appVersion,
      buildId,
      commitSha,
      runNumber,
      builtAt,
      builtAtMs,
      googleDesktopClientId,
      webOAuthClientIdSha256,
    },
    null,
    2
  )}\n`,
  'utf8'
);

console.log(`[electron:compile] Build ID: ${buildId}`);

if (googleDesktopClientId) {
  const desktopFp = sha256Hex(googleDesktopClientId).slice(0, 8);
  const webFp = webOAuthClientIdSha256 ? webOAuthClientIdSha256.slice(0, 8) : 'none';
  console.log(
    `[electron:compile] Embedded Desktop OAuth Client ID (${maskGoogleClientId(googleDesktopClientId)}, fp:${desktopFp}, distinctFromWeb:${desktopFp !== webFp}) into dist-electron/build-env.json`
  );
} else {
  console.log(
    '[electron:compile] FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID is not set; desktop Google Sign-In will require configuring it before release packaging.'
  );
}
