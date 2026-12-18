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

const extraArgs = process.argv.slice(2).filter((arg) => arg !== '--pack');
const isDirOnly = extraArgs.includes('--dir');

const hasDesktopClientId = Boolean(
  (process.env.FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID || '').trim()
);
if (!hasDesktopClientId) {
  console.warn(
    '\n[desktop:build] Warning: FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID is not set in the environment or .env/.env.local.\n' +
      '[desktop:build] The packaged desktop build will show a configuration notice on Google Sign-In until rebuilt with FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID.\n'
  );
}

const steps = [
  {
    label: 'Vite web build',
    args: [path.resolve(process.cwd(), 'node_modules/vite/bin/vite.js'), 'build'],
  },
  {
    label: 'Electron TypeScript compile',
    args: [path.resolve(process.cwd(), 'scripts/electron-compile.mjs')],
  },
  {
    label: isDirOnly ? 'Electron Builder (unpacked directory)' : 'Electron Builder (release package)',
    args: [
      path.resolve(process.cwd(), 'node_modules/electron-builder/cli.js'),
      '--config',
      'electron-builder.yml',
      '--publish',
      'never',
      ...extraArgs,
    ],
  },
  {
    label: 'Verify packaged Desktop OAuth config',
    args: [path.resolve(process.cwd(), 'scripts/verify-desktop-oauth.mjs'), '--require-packaged'],
  },
];

for (const step of steps) {
  console.log(`\n==> ${step.label}`);
  const result = spawnSync(process.execPath, step.args, {
    stdio: 'inherit',
  });
  if (result.error) {
    console.error(`[${step.label}] failed:`, result.error);
    process.exit(1);
  }
  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1);
  }
}
