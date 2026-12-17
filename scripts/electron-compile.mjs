import { spawnSync } from 'node:child_process';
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

if (googleDesktopClientId && !GOOGLE_CLIENT_ID_REGEX.test(googleDesktopClientId)) {
  console.warn(
    '[electron:compile] Warning: FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID does not match the expected Google OAuth Client ID format (*.apps.googleusercontent.com).'
  );
} else if (googleDesktopClientId) {
  try {
    const firebaseCfg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8')
    );
    if (firebaseCfg.oAuthClientId && firebaseCfg.oAuthClientId === googleDesktopClientId) {
      console.warn(
        '[electron:compile] Warning: FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID matches the Firebase Web oAuthClientId. Make sure to use a Google Cloud "Desktop app" OAuth Client ID for loopback sign-in.'
      );
    }
  } catch {
    // ignore missing firebase config during isolated compile
  }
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
    },
    null,
    2
  )}\n`,
  'utf8'
);

console.log(`[electron:compile] Build ID: ${buildId}`);

if (googleDesktopClientId) {
  const prefix = googleDesktopClientId.split('-')[0] || 'configured';
  console.log(
    `[electron:compile] Embedded FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID (${prefix}-...apps.googleusercontent.com) into dist-electron/build-env.json`
  );
} else {
  console.log(
    '[electron:compile] FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID is not set; desktop Google Sign-In will require configuring it before release packaging.'
  );
}
