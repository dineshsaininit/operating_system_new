/**
 * Defaults with no DEMO_MODE and no AI_EXTERNAL_PROVIDERS (BOSS v2: remove demo assumptions before any data source).
 * Runs in its own process, so the config is read without the main suite's DEMO_MODE=true.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { Server } from 'node:http';

const dir = mkdtempSync(path.join(tmpdir(), 'aasiom-nodemo-'));
process.env.DATA_DIR = dir;
// Empty, not deleted: a local backend/.env (npm run setup makes one with DEMO_MODE=true) fills in deleted names.
process.env.DEMO_MODE = '';
process.env.AI_EXTERNAL_PROVIDERS = '';
process.env.COOKIE_SECURE = '';
process.env.DEMO_PASSWORD = 'ignored-outside-demo-mode'; // must have no effect outside demo mode
process.env.GROQ_API_KEY = 'set-but-not-allowed';

const { initStores, db } = await import('../src/store.js');
const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { setPassword } = await import('../src/credentials.js');
const { resetSignInLimits } = await import('../src/auth.js');

let server: Server;
let base = '';
const post = (p: string, body?: unknown) => fetch(`${base}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

before(async () => {
  initStores(dir);
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

describe('demo assumptions are off by default', () => {
  it('no account can sign in before a password is set — not with DEMO_PASSWORD, not with the role', async () => {
    for (const username of ['dmc', 'pa', 'sysadmin', 'private']) {
      const r = await post('/auth/sign-in', { username, password: 'ignored-outside-demo-mode' });
      assert.equal(r.status, 401, username);
    }
    assert.equal((await post('/auth/sign-in', { role: 'ROLE-08' })).status, 422);
    assert.equal(existsSync(path.join(dir, 'demo-password.txt')), false, 'no demo password is generated outside demo mode');
    resetSignInLimits();
  });
  it('after set-password the account signs in, with the role from its record and a Secure cookie', async () => {
    await setPassword('sysadmin', 'a-long-enough-passphrase');
    const r = await post('/auth/sign-in', { username: 'SysAdmin ', password: 'a-long-enough-passphrase', role: 'ROLE-01' });
    assert.equal(r.status, 200);
    const s = await r.json();
    assert.equal(s.user.role, 'ROLE-08');
    assert.match(r.headers.get('set-cookie') ?? '', /;\s*Secure/i, 'cookies are Secure outside demo mode');
    assert.equal(Object.keys(db().sessions).length, 1);
  });
  it('the demo reset route does not exist, even when signed in', async () => {
    assert.equal((await post('/demo/reset')).status, 404);
    const s = await (await post('/auth/sign-in', { username: 'sysadmin', password: 'a-long-enough-passphrase' })).json();
    const r = await fetch(`${base}/demo/reset`, { method: 'POST', headers: { Authorization: `Bearer ${s.token}` } });
    assert.equal(r.status, 404);
  });
  it('health does not list demo accounts', async () => {
    const h = await (await fetch(`${base}/health`)).json();
    assert.equal(h.demoMode, false);
    assert.equal(h.demoAccounts, undefined);
  });
  it('external AI providers are disabled even when a key is present', () => {
    assert.equal(config.ai.externalProviders, false);
    assert.equal(config.demoMode, false);
  });
});
