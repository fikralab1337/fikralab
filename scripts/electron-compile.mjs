import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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
      appVersion: (pkg.version || '1.0.0').trim(),
      googleDesktopClientId: (process.env.FIKRALAB_GOOGLE_DESKTOP_CLIENT_ID || '').trim(),
    },
    null,
    2
  )}\n`,
  'utf8'
);
