import { spawnSync } from 'node:child_process';
import path from 'node:path';

const extraArgs = process.argv.slice(2).filter((arg) => arg !== '--pack');
const isDirOnly = extraArgs.includes('--dir');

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
