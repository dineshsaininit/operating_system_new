#!/usr/bin/env node
/**
 * `npm run demo` — demo day in one command, no internet needed once `npm run setup` has been done.
 *   1. builds the frontend against the same-origin API (VITE_API_BASE_URL=/api)
 *   2. loads fresh sample data into backend/data/demo, because its dates are relative to now
 *      (`npm run demo -- --keep` keeps the changes made last time; the demo password is kept either way)
 *   3. starts the backend in demo mode, serving the app and the API on one port (PORT, default 8000)
 * The server then prints the laptop address, the addresses phones on the same Wi-Fi can use, and the demo password.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildFrontend } from './build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';

for (const dir of ['frontend', 'backend']) {
  if (!existsSync(path.join(root, dir, 'node_modules'))) {
    console.error(`${dir}/node_modules is missing. Run "npm run setup" once (needs internet), then "npm run demo" works offline.`);
    process.exit(1);
  }
}

console.log('Building the app (synthetic data, served by the local server)…');
if (buildFrontend({ ...process.env, VITE_API_BASE_URL: '/api' }) !== 0) {
  console.error('The frontend build failed; the demo server was not started.');
  process.exit(1);
}

// Plain http on the office network: COOKIE_SECURE stays "auto" unless the caller set it, so cookies follow the request.
const env = { ...process.env, DEMO_MODE: 'true', DATA_DIR: path.join(root, 'backend', 'data', 'demo') };
const npm = isWin ? 'npm.cmd' : 'npm';
if (!process.argv.includes('--keep')) {
  const seeded = spawnSync(npm, ['--prefix', 'backend', 'run', 'seed'], { cwd: root, stdio: 'inherit', shell: isWin, env });
  if (seeded.status !== 0) { console.error('The sample data could not be loaded; the demo server was not started.'); process.exit(1); }
}
const child = spawn(npm, ['--prefix', 'backend', 'start'], { cwd: root, stdio: 'inherit', shell: isWin, env });
const stop = () => { if (child.exitCode === null) child.kill('SIGTERM'); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('exit', (code) => process.exit(code ?? 0));
