/**
 * Defaults with no DEMO_MODE and no AI_EXTERNAL_PROVIDERS (BOSS v2: remove demo assumptions before any data source).
 * Runs in its own process, so the config is read without the main suite's DEMO_MODE=true.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { Server } from 'node:http';

const dir = mkdtempSync(path.join(tmpdir(), 'aasiom-nodemo-'));
process.env.DATA_DIR = dir;
delete process.env.DEMO_MODE;
delete process.env.AI_EXTERNAL_PROVIDERS;
process.env.GROQ_API_KEY = 'set-but-not-allowed';

const { initStores } = await import('../src/store.js');
const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');

let server: Server;
let base = '';
before(async () => {
  initStores(dir);
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

describe('demo assumptions are off by default', () => {
  it('role-only sign-in is refused', async () => {
    const r = await fetch(`${base}/auth/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'ROLE-08' }) });
    assert.equal(r.status, 501);
  });
  it('the demo reset route does not exist', async () => {
    const r = await fetch(`${base}/demo/reset`, { method: 'POST' });
    assert.equal(r.status, 404);
  });
  it('external AI providers are disabled even when a key is present', () => {
    assert.equal(config.ai.externalProviders, false);
    assert.equal(config.demoMode, false);
  });
});
