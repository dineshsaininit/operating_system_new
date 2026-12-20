/**
 * Password sign-in in demo mode with no DEMO_PASSWORD (so one is generated): failures, lockouts, expiry,
 * set-password, demo reset, and a sweep that no response ever carries a password or a hash.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, beforeEach, describe, it } from 'node:test';
import type { Server } from 'node:http';

const dir = mkdtempSync(path.join(tmpdir(), 'aasiom-auth-'));
process.env.DATA_DIR = dir;
process.env.DEMO_MODE = 'true';
delete process.env.DEMO_PASSWORD;
delete process.env.COOKIE_SECURE;
process.env.GROQ_API_KEY = ''; process.env.GOOGLE_API_KEY = ''; process.env.MISTRAL_API_KEY = '';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { initStores, db } = await import('../src/store.js');
const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { demoPassword } = await import('../src/credentials.js');
const { resetSignInLimits } = await import('../src/auth.js');

let server: Server;
let base = '';
let DEMO = '';
const defaults = { ...config.signIn };

async function call(method: string, p: string, body?: unknown, token?: string, headers: Record<string, string> = {}) {
  const t0 = performance.now();
  const r = await fetch(`${base}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  return { status: r.status, text, body: text ? JSON.parse(text) : undefined, headers: r.headers, ms: performance.now() - t0 };
}
const signIn = (username: string, password: string, extra: Record<string, unknown> = {}, token?: string) => call('POST', '/auth/sign-in', { username, password, ...extra }, token);
const withoutRef = (b: Record<string, unknown>) => { const { referenceId: _r, ...rest } = b; return rest; };

/** Run `npm run set-password -- <username>` the way an administrator would, with the password on stdin. */
function setPasswordCli(args: string[], input: string) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'src/set-password.ts', ...args], { cwd: BACKEND, input, env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' });
}

before(async () => {
  initStores(dir);
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  DEMO = demoPassword().password;
});
beforeEach(() => { resetSignInLimits(); Object.assign(config.signIn, defaults); });
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

describe('demo password', () => {
  it('is generated once, readable, and kept in the data dir with mode 0600', () => {
    assert.match(DEMO, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    const file = path.join(dir, 'demo-password.txt');
    assert.equal(readFileSync(file, 'utf8').trim(), DEMO);
    if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
  });
  it('health lists the active demo accounts by job title — username, post and role only', async () => {
    const h = (await call('GET', '/health')).body;
    assert.equal(h.demoMode, true);
    const names = h.demoAccounts.map((a: { username: string }) => a.username);
    assert.ok(names.includes('dmc') && names.includes('pa') && names.includes('private'));
    assert.ok(!names.includes('je-ward1'), 'the deactivated account is not offered');
    for (const a of h.demoAccounts) assert.deepEqual(Object.keys(a).sort(), ['post', 'role', 'username']);
  });
});

describe('sign-in', () => {
  it('the role comes from the account, never from the request', async () => {
    const r = await signIn('PA', DEMO, { role: 'ROLE-08', user: { role: 'ROLE-08' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.user.role, 'ROLE-02');
    assert.equal((await call('GET', '/admin/users', undefined, r.body.token)).status, 403);
  });
  it('issues a new token on every sign-in and retires the token it was given', async () => {
    const a = await signIn('dmc', DEMO);
    const b = await signIn('dmc', DEMO, {}, a.body.token);
    assert.notEqual(a.body.token, b.body.token);
    assert.equal((await call('GET', '/exec/today', undefined, a.body.token)).status, 401);
    assert.equal((await call('GET', '/exec/today', undefined, b.body.token)).status, 200);
  });
  it('wrong password, unknown user and deactivated user get the same answer', async () => {
    const wrong = await signIn('dmc', 'not-the-password');
    const unknown = await signIn('nobody-here', DEMO);
    const deactivated = await signIn('je-ward1', DEMO); // U-12: seeded, demo password, but deactivated
    for (const r of [wrong, unknown, deactivated]) assert.equal(r.status, 401);
    assert.deepEqual(withoutRef(unknown.body), withoutRef(wrong.body));
    assert.deepEqual(withoutRef(deactivated.body), withoutRef(wrong.body));
    assert.equal(wrong.headers.get('set-cookie'), null);
  });
  it('an unknown user costs about as long as a wrong password (no fast path)', async () => {
    const median = async (u: string) => { const t: number[] = []; for (let i = 0; i < 3; i++) t.push((await signIn(u, 'wrong-password-x')).ms); return t.sort((x, y) => x - y)[1]; };
    const known = await median('auditor');
    const unknown = await median('no-such-account');
    assert.ok(unknown > known * 0.4 && unknown < known * 2.5, `known ${known.toFixed(1)} ms, unknown ${unknown.toFixed(1)} ms`);
  });
  it('failures are audited without the password or an unknown typed username', async () => {
    await signIn('typed-by-mistake-xyz', 'secret-attempt-123');
    await signIn('je-ward1', 'secret-attempt-456');
    const ledger = JSON.stringify(db().audit);
    assert.ok(!ledger.includes('typed-by-mistake-xyz'));
    assert.ok(!ledger.includes('secret-attempt'));
    assert.ok(!ledger.includes(DEMO));
    const failed = db().audit.filter((e) => e.action === 'auth.sign_in_failed');
    assert.ok(failed.some((e) => e.object === 'unknown account'));
    assert.ok(failed.some((e) => e.object === 'account je-ward1'));
    assert.ok(db().audit.some((e) => e.action === 'auth.sign_in' && e.result === 'ok'));
  });
  it('the private account (ROLE-11) gets a private session and is not written to the official ledger', async () => {
    const before = db().audit.length;
    const r = await signIn('private', DEMO);
    assert.equal(r.status, 200);
    assert.equal(db().audit.length, before);
    assert.equal((await call('GET', '/private/dashboard', undefined, r.body.token)).status, 200);
    assert.equal((await call('GET', '/tasks', undefined, r.body.token)).status, 401);
  });
});

describe('lockout', () => {
  it('locks a username after repeated failures, says when to retry, and lifts after the lock time', async () => {
    config.signIn.maxFailuresPerUser = 3;
    config.signIn.lockSeconds = 1;
    assert.equal((await signIn('ee-roads', 'bad-1')).status, 401);
    assert.equal((await signIn('ee-roads', 'bad-2')).status, 401);
    const locked = await signIn('ee-roads', 'bad-3');
    assert.equal(locked.status, 429);
    assert.equal(locked.headers.get('retry-after'), '1');
    assert.match(locked.body.message, /Too many failed sign-in attempts\. Try again in 1 minute/);
    const stillLocked = await signIn('ee-roads', DEMO); // even the right password waits
    assert.equal(stillLocked.status, 429);
    assert.ok(db().audit.some((e) => e.action === 'auth.lockout' && e.object === 'account ee-roads'));
    assert.equal((await signIn('pm-coord', DEMO)).status, 200, 'other accounts are not affected');
    await new Promise((r) => setTimeout(r, 1100));
    assert.equal((await signIn('ee-roads', DEMO)).status, 200, 'lock expired');
  });
  it('guesses sent at the same moment cannot slip past the limit, even if one is right', async () => {
    const wrong = Array.from({ length: 30 }, (_, i) => signIn('ee-roads', `wrong-guess-${i}`));
    const results = await Promise.all([...wrong, signIn('ee-roads', DEMO)]);
    assert.ok(results.filter((r) => r.status === 401).length < config.signIn.maxFailuresPerUser, 'only the allowed guesses are answered');
    assert.equal((await signIn('ee-roads', DEMO)).status, 429);
  });
  it('unknown usernames lock the same way, so a lockout does not reveal which accounts exist', async () => {
    config.signIn.maxFailuresPerUser = 2;
    assert.equal((await signIn('ghost-account', 'x')).status, 401);
    assert.equal((await signIn('ghost-account', 'x')).status, 429);
    assert.ok(!JSON.stringify(db().audit).includes('ghost-account'));
  });
  it('locks a client address that tries many usernames', async () => {
    config.signIn.maxFailuresPerClient = 4;
    config.signIn.lockSeconds = 1;
    for (const u of ['a1', 'a2', 'a3']) assert.equal((await signIn(u, 'x')).status, 401);
    assert.equal((await signIn('a4', 'x')).status, 429);
    assert.equal((await signIn('dmc', DEMO)).status, 429, 'the whole client waits');
    assert.ok(db().audit.some((e) => e.action === 'auth.lockout' && e.object === 'client address'));
    await new Promise((r) => setTimeout(r, 1100));
    assert.equal((await signIn('dmc', DEMO)).status, 200);
  });
});

describe('sessions', () => {
  it('an expired session is refused and removed', async () => {
    const s = await signIn('reception', DEMO);
    assert.equal((await call('GET', '/queue/today', undefined, s.body.token)).status, 200);
    db().sessions[s.body.token].expiresAt = new Date(Date.now() - 1000).toISOString();
    assert.equal((await call('GET', '/queue/today', undefined, s.body.token)).status, 401);
    assert.equal(db().sessions[s.body.token], undefined);
  });
  it('cookies are plain over http in demo mode (office Wi-Fi) and Secure over https', async () => {
    const plain = await signIn('pa', DEMO);
    assert.match(plain.headers.get('set-cookie') ?? '', /aasiom_sid=.*HttpOnly/i);
    assert.doesNotMatch(plain.headers.get('set-cookie') ?? '', /;\s*Secure/i);
    const r = await call('POST', '/auth/sign-in', { username: 'pa', password: DEMO }, undefined, { 'X-Forwarded-Proto': 'https' }); // via a trusted local proxy
    assert.match(r.headers.get('set-cookie') ?? '', /;\s*Secure/i);
  });
});

describe('set-password', () => {
  it('refuses a password on the command line and short passwords, and never echoes the password', () => {
    const argv = setPasswordCli(['pm-coord', 'password-in-argv-123'], '');
    assert.equal(argv.status, 2);
    const short = setPasswordCli(['pm-coord'], 'too-short\n');
    assert.equal(short.status, 1);
    assert.match(short.stderr, /at least 12 characters/);
    const unknown = setPasswordCli(['no-such-user'], 'long-enough-password\n');
    assert.equal(unknown.status, 1);
    assert.ok(!existsSync(path.join(dir, 'credentials.json')));
  });
  it('stores an scrypt hash in its own 0600 file and ends that user\'s sessions, official and private', async () => {
    const official = await signIn('pm-coord', DEMO);
    const other = await signIn('dmc', DEMO);
    const priv = await signIn('private', DEMO);
    assert.equal((await call('GET', '/gov/csr', undefined, official.body.token)).status, 200);

    const r1 = setPasswordCli(['pm-coord'], 'pm-coord-new-passphrase\n');
    assert.equal(r1.status, 0, r1.stderr);
    assert.ok(!r1.stdout.includes('pm-coord-new-passphrase'));
    const r2 = setPasswordCli(['private'], 'private-new-passphrase\n');
    assert.equal(r2.status, 0, r2.stderr);

    const file = path.join(dir, 'credentials.json');
    if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
    const stored = JSON.parse(readFileSync(file, 'utf8'));
    assert.match(stored.accounts['pm-coord'].hash, /^[0-9a-f]{128}$/);
    assert.notEqual(stored.accounts['pm-coord'].salt, stored.accounts.private.salt, 'per-user random salt');
    assert.ok(!readFileSync(file, 'utf8').includes('passphrase'));

    assert.equal((await call('GET', '/gov/csr', undefined, official.body.token)).status, 401, 'old session ended');
    assert.equal((await call('GET', '/private/dashboard', undefined, priv.body.token)).status, 401, 'old private session ended');
    assert.equal((await call('GET', '/exec/today', undefined, other.body.token)).status, 200, 'other users keep their sessions');
    assert.equal((await signIn('pm-coord', DEMO)).status, 401, 'an own password replaces the demo password');
    const fresh = await signIn('pm-coord', 'pm-coord-new-passphrase');
    assert.equal(fresh.status, 200);
    assert.equal((await call('GET', '/gov/csr', undefined, fresh.body.token)).status, 200);
  });
  it('odd usernames are just unknown accounts (no prototype lookups, no server error)', async () => {
    for (const u of ['__proto__', 'constructor', 'hasOwnProperty', 'toString', 'x'.repeat(500)]) {
      assert.equal((await signIn(u, 'whatever-password')).status, 401, u);
    }
    assert.equal((await call('POST', '/auth/sign-in', { username: ['dmc'], password: DEMO })).status, 422);
    assert.equal((await call('POST', '/auth/sign-in', { username: 'dmc', password: { $ne: '' } })).status, 422);
  });
  it('a demo reset keeps passwords and the demo password', async () => {
    const s = await signIn('dmc', DEMO);
    assert.equal((await call('POST', '/demo/reset', undefined, s.body.token)).status, 204);
    assert.ok(existsSync(path.join(dir, 'credentials.json')));
    assert.equal((await signIn('pm-coord', 'pm-coord-new-passphrase')).status, 200);
    assert.equal((await signIn('auditor', DEMO)).status, 200);
    assert.equal(readFileSync(path.join(dir, 'demo-password.txt'), 'utf8').trim(), DEMO);
  });
});

describe('credentials never leave the server', () => {
  it('no GET response, for any role, and no data store contains a password, hash or salt', async () => {
    const stored = JSON.parse(readFileSync(path.join(dir, 'credentials.json'), 'utf8')).accounts as Record<string, { hash: string; salt: string }>;
    const secrets = [DEMO, 'pm-coord-new-passphrase', 'private-new-passphrase', ...Object.values(stored).flatMap((c) => [c.hash, c.salt])];
    const check = (where: string, text: string) => { for (const s of secrets) assert.ok(!text.includes(s), `${where} leaks a credential`); };

    // Every literal GET path the routers declare (parameterised ones with a seeded id where easy).
    const routes = readdirSync(path.join(BACKEND, 'src/routes')).flatMap((f) => [...readFileSync(path.join(BACKEND, 'src/routes', f), 'utf8').matchAll(/\.get\(\s*['`]([^'`]+)['`]/g)].map((m) => (f === 'private.ts' ? `/private${m[1]}` : m[1])));
    const paths = [...new Set(routes.map((p) => p.replace(':id', 'U-01').replace(':ref', 'AR-1040')).filter((p) => !p.includes(':')))];
    assert.ok(paths.length > 30, `found ${paths.length} GET routes`);

    const accounts = ['dmc', 'pa', 'office-admin', 'reception', 'ae-ward3', 'ee-roads', 'sysadmin', 'support', 'auditor'];
    const tokens: string[] = [];
    for (const u of accounts) { const r = await signIn(u, DEMO); assert.equal(r.status, 200, u); check(`sign-in ${u}`, r.text); tokens.push(r.body.token); }
    const p = await signIn('private', 'private-new-passphrase');
    check('sign-in private', p.text);
    tokens.push(p.body.token);
    const pm = await signIn('pm-coord', 'pm-coord-new-passphrase');
    tokens.push(pm.body.token);

    check('/health', (await call('GET', '/health')).text);
    for (const t of tokens) for (const route of paths) check(`GET ${route}`, (await call('GET', route, undefined, t)).text);
    for (const f of ['official.json', 'private.json']) check(f, readFileSync(path.join(dir, f), 'utf8'));
  });
});
