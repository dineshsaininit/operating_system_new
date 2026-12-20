#!/usr/bin/env node
/**
 * `npm run build` — builds the frontend for the backend on the same origin (VITE_API_BASE_URL=/api unless set).
 * The in-browser mock build stays opt-in: VITE_ALLOW_MOCK_BUILD=true VITE_API_BASE_URL= npm --prefix frontend run build
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';

export function buildFrontend(env = process.env) {
  const r = spawnSync(isWin ? 'npm.cmd' : 'npm', ['--prefix', 'frontend', 'run', 'build'], {
    cwd: root, stdio: 'inherit', shell: isWin, env: { ...env, VITE_API_BASE_URL: env.VITE_API_BASE_URL || '/api' },
  });
  return r.status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(buildFrontend());
