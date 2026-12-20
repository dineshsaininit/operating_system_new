import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { demoAccountList } from './auth.js';
import { config } from './config.js';
import { demoPassword } from './credentials.js';
import { initStores } from './store.js';

initStores();
const app = createApp();
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist/index.html');

/** IPv4 addresses other devices on the same network can use. */
function lanAddresses(): string[] {
  return Object.values(networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a!.address);
}

const server = app.listen(config.port, () => {
  console.log(`AASIOM backend listening on http://localhost:${config.port}/api  (data: ${config.dataDir}, demo mode: ${config.demoMode})`);
  if (!config.ai.groqKey && !config.ai.geminiKey && !config.ai.mistralKey) console.log('AI gateway: no provider keys set — /ai/chat will return 503 (UI falls back to deterministic text).');
  if (!config.demoMode) {
    console.log('Sign-in: accounts need a password first — npm run set-password -- <username>');
    return;
  }
  const { password, source } = demoPassword();
  const built = existsSync(DIST);
  const lines = [
    '',
    '  AASIOM Command OS — DEMO MODE (synthetic data only)',
    '  ───────────────────────────────────────────────────',
    built ? `  On this laptop:        http://localhost:${config.port}` : '  The frontend is not built: run "npm run demo" (or "npm run build") to serve the app here.',
    ...(built ? lanAddresses().map((a, i) => `  ${i ? '                       ' : 'Phones on this Wi-Fi:  '}http://${a}:${config.port}`) : []),
    `  Demo password:         ${source === 'env' ? 'the one set in DEMO_PASSWORD' : `${password}   (kept in ${path.join(config.dataDir, 'demo-password.txt')})`}`,
    `  Usernames:             ${demoAccountList().map((a) => a.username).join(', ')}`,
    '  Ctrl+C stops the server.',
    '',
  ];
  console.log(lines.join('\n'));
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
