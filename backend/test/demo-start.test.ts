/**
 * Starts the real server entry point (src/index.ts) in demo mode, the way `npm run demo` does, and checks the
 * start banner (addresses, demo password, usernames) and a sign-in with the printed password. Stops it afterwards.
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(path.join(tmpdir(), 'aasiom-demo-start-'));
let child: ChildProcess | undefined;
after(() => { child?.kill('SIGTERM'); rmSync(dir, { recursive: true, force: true }); });

const freePort = () => new Promise<number>((resolve) => { const s = createServer(); s.listen(0, () => { const p = (s.address() as { port: number }).port; s.close(() => resolve(p)); }); });

describe('demo start', () => {
  it('prints the addresses and the generated demo password once, and that password signs in', async () => {
    const port = await freePort();
    const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), DATA_DIR: dir, DEMO_MODE: 'true', GROQ_API_KEY: '', GOOGLE_API_KEY: '', MISTRAL_API_KEY: '' };
    delete env.DEMO_PASSWORD;
    child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], { cwd: BACKEND, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout!.on('data', (d) => { out += d; });
    child.stderr!.on('data', (d) => { out += d; });
    const deadline = Date.now() + 20_000;
    while (!/Demo password:\s+\S+/.test(out) || !/Usernames:/.test(out)) {
      assert.ok(Date.now() < deadline, `server did not start:\n${out}`);
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.match(out, /DEMO MODE/);
    const password = /Demo password:\s+(\S+)/.exec(out)![1];
    assert.match(password, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    assert.equal(out.split(password).length - 1, 1, 'printed exactly once');
    if (existsSync(path.resolve(BACKEND, '../frontend/dist/index.html'))) {
      assert.match(out, new RegExp(`On this laptop:\\s+http://localhost:${port}`));
      const page = await fetch(`http://127.0.0.1:${port}/`);
      assert.equal(page.status, 200);
      assert.match(await page.text(), /<div id="root">/);
    }
    const r = await fetch(`http://127.0.0.1:${port}/api/auth/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'dmc', password }) });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).user.role, 'ROLE-01');
    assert.doesNotMatch(r.headers.get('set-cookie') ?? '', /;\s*Secure/i, 'plain http in demo mode keeps the cookie usable');
  });
});
