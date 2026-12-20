/**
 * Officer's screens: Today summary, Cases (return / resubmit / idempotent decisions) and public city notices.
 * Real HTTP against a throwaway data directory.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { Server } from 'node:http';

const dir = mkdtempSync(path.join(tmpdir(), 'aasiom-officer-'));
process.env.DATA_DIR = dir;
process.env.DEMO_MODE = 'true';
process.env.DEMO_PASSWORD = 'suite-demo-password';
process.env.GROQ_API_KEY = ''; process.env.GOOGLE_API_KEY = ''; process.env.MISTRAL_API_KEY = '';

const { initStores, db } = await import('../src/store.js');
const { createApp } = await import('../src/app.js');
const { usernameOf } = await import('../../frontend/src/config/accounts.js');

let server: Server;
let base = '';
const tokens: Record<string, string> = {};

/** Signs in the seeded account that holds `role`. */
async function signIn(role: string): Promise<string> {
  const r = await call('POST', '/auth/sign-in', { username: usernameOf(db().users.find((u) => u.role === role && u.status === 'active')!), password: 'suite-demo-password' });
  assert.equal(r.status, 200, `sign-in ${role}`);
  return r.body.token as string;
}

async function call(method: string, p: string, body?: unknown, token?: string) {
  const r = await fetch(`${base}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : undefined, text };
}
const as = (role: string) => ({
  get: (p: string) => call('GET', p, undefined, tokens[role]),
  post: (p: string, b?: unknown) => call('POST', p, b ?? {}, tokens[role]),
});
const EXEC = 'ROLE-01', PA = 'ROLE-02', ADMIN3 = 'ROLE-03', RECEPTION = 'ROLE-04', WARD = 'ROLE-05', DEPT = 'ROLE-06', AUDITOR = 'ROLE-10';
const rid = (tag: string) => `test-${tag}-${Math.random().toString(36).slice(2, 10)}`;
type Note = { title: string; body?: string };

before(async () => {
  initStores(dir);
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  for (const role of [EXEC, PA, ADMIN3, RECEPTION, WARD, DEPT, AUDITOR]) tokens[role] = await signIn(role);
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

describe('Today summary', () => {
  it('ranks at most three decisions, counts the rest, and shows only one live severe warning', async () => {
    const r = await as(EXEC).get('/exec/today-summary');
    assert.equal(r.status, 200);
    assert.ok(r.body.decisions.top.length <= 3);
    assert.ok(r.body.decisions.total >= r.body.decisions.top.length);
    const u = r.body.decisions.top.map((d: { urgency: number }) => d.urgency);
    assert.deepEqual(u, [...u].sort((a, b) => b - a));
    assert.equal(r.body.severeWarning.id, 'CN-01'); // CN-11 is severe but expired
    assert.ok(r.body.cases.mostUrgent.id);
    assert.equal(r.body.emergency, null);
  });
  it('is refused to roles outside the executive office', async () => {
    assert.equal((await as(RECEPTION).get('/exec/today-summary')).status, 403);
    assert.equal((await as(WARD).get('/exec/today-summary')).status, 403);
  });
});

describe('cases: visibility', () => {
  it('other roles cannot list or open cases', async () => {
    for (const role of [RECEPTION, ADMIN3, AUDITOR]) {
      assert.equal((await as(role).get('/cases')).status, 403, role);
      assert.equal((await as(role).get('/cases/returned')).status, 403, role);
      assert.equal((await as(role).get('/cases/T-102')).status, 403, role);
    }
    assert.equal((await call('GET', '/cases')).status, 401);
  });
  it('officers see only their own ward / department; outside scope is a 404', async () => {
    const w = await as(WARD).get('/cases');
    assert.ok(w.body.length > 0 && w.body.every((c: { ward?: string; responsibleOfficer: string }) => c.ward === 'W3' || c.responsibleOfficer.includes('W3')));
    assert.equal((await as(DEPT).get('/cases/T-101')).status, 404);
  });
  it('case detail shows source, officer, department, ward, due, status and permitted actions only', async () => {
    const r = await as(EXEC).get('/cases/T-102');
    assert.equal(r.status, 200);
    for (const k of ['source', 'responsibleOfficer', 'department', 'ward', 'due', 'status', 'evidence', 'history']) assert.ok(k in r.body, k);
    assert.equal(r.body.status, 'needs-decision');
    assert.deepEqual(r.body.actions, ['approve', 'return']);
    assert.deepEqual((await as(PA).get('/cases/T-102')).body.actions, []); // PA without delegation cannot decide
  });
});

describe('cases: return, notify, resubmit', () => {
  const returnId = rid('return');
  const reason = 'Evidence photos are missing for the second outfall.';

  it('the officer submits T-101 for a decision', async () => {
    assert.equal((await as(WARD).post('/tasks/T-101/transition', { to: 'in-progress' })).status, 200);
    assert.equal((await as(WARD).post('/tasks/T-101/transition', { to: 'submitted' })).status, 200);
  });

  it('only the executive can decide; a return needs a reason', async () => {
    for (const role of [PA, ADMIN3, RECEPTION, WARD, DEPT, AUDITOR]) {
      const r = await as(role).post('/cases/T-101/decision', { action: 'return', reason, requestId: rid('x') });
      assert.ok([403, 404].includes(r.status), `${role} got ${r.status}`);
    }
    assert.equal((await as(EXEC).post('/cases/T-101/decision', { action: 'return', reason: '', requestId: rid('y') })).status, 422);
    assert.equal((await as(EXEC).post('/cases/T-101/decision', { action: 'return', reason })).status, 422); // no requestId
    assert.equal(db().tasks.find((t) => t.id === 'T-101')!.state, 'submitted');
  });

  it('the executive returns the case with a reason', async () => {
    const r = await as(EXEC).post('/cases/T-101/decision', { action: 'return', reason, requestId: returnId, expectedStage: 'submitted' });
    assert.equal(r.status, 200);
    assert.equal(r.body.replayed, false);
    assert.equal(r.body.case.stage, 'reopened');
    assert.equal(r.body.case.status, 'returned');
    assert.equal(r.body.case.lastReturn.reason, reason);
    assert.ok(db().approvals.some((a) => a.refId === 'T-101' && a.decision === 'rejected' && a.reason === reason));
    assert.equal(db().audit[0].action, 'case.return');
  });

  it('the same request sent again is not applied twice', async () => {
    const t = db().tasks.find((x) => x.id === 'T-101')!;
    const hist = t.history.length, approvals = db().approvals.length, notes = db().notifications.length;
    const r = await as(EXEC).post('/cases/T-101/decision', { action: 'return', reason, requestId: returnId, expectedStage: 'submitted' });
    assert.equal(r.status, 200);
    assert.equal(r.body.replayed, true);
    assert.equal(t.history.length, hist);
    assert.equal(db().approvals.length, approvals);
    assert.equal(db().notifications.length, notes);
    // A new request against the old state is refused rather than applied.
    assert.equal((await as(EXEC).post('/cases/T-101/decision', { action: 'approve', requestId: rid('late'), expectedStage: 'submitted' })).status, 409);
    // The same requestId cannot be reused for a different action.
    assert.equal((await as(EXEC).post('/cases/T-101/decision', { action: 'approve', requestId: returnId })).status, 409);
  });

  it('"status unknown" re-check tells whether the server applied a request', async () => {
    const yes = await as(EXEC).get(`/cases/T-101/requests/${returnId}`);
    assert.deepEqual([yes.body.applied, yes.body.action, yes.body.stage], [true, 'return', 'reopened']);
    const no = await as(EXEC).get(`/cases/T-101/requests/${rid('never')}`);
    assert.equal(no.body.applied, false);
  });

  it('the PA sees "Returned by officer" with the reason and time', async () => {
    const r = await as(PA).get('/cases/returned');
    const entry = r.body.find((x: { id: string }) => x.id === 'T-101');
    assert.ok(entry);
    assert.equal(entry.reason, reason);
    assert.ok(!isNaN(+new Date(entry.returnedAt)));
    const notes = (await as(PA).get('/notifications')).body as Note[];
    assert.ok(notes.some((n) => n.title.startsWith('Returned by officer') && n.body === reason));
  });

  it('the responsible officer is notified; officers outside the scope and other roles are not', async () => {
    const mine = (await as(WARD).get('/notifications')).body as Note[];
    assert.ok(mine.some((n) => n.title.includes('Case returned to you') && n.body === reason));
    const other = (await as(DEPT).get('/notifications')).body as Note[];
    assert.ok(!other.some((n) => n.body === reason));
    const reception = (await as(RECEPTION).get('/notifications')).body as Note[];
    assert.ok(!reception.some((n) => n.body === reason));
    assert.ok(!(await as(DEPT).get('/cases/returned')).body.some((x: { id: string }) => x.id === 'T-101'));
  });

  it('only the PA or the responsible officer can resubmit', async () => {
    assert.equal((await as(EXEC).post('/cases/T-101/resubmit', { requestId: rid('e') })).status, 403);
    assert.equal((await as(RECEPTION).post('/cases/T-101/resubmit', { requestId: rid('r') })).status, 403);
    assert.equal((await as(DEPT).post('/cases/T-101/resubmit', { requestId: rid('d') })).status, 404);
  });

  it('after the officer resubmits, the executive sees it again for a decision', async () => {
    const id = rid('resubmit');
    const r = await as(WARD).post('/cases/T-101/resubmit', { requestId: id, note: 'Photos of the second outfall added.', expectedStage: 'reopened' });
    assert.equal(r.status, 200);
    assert.equal(r.body.case.stage, 'submitted');
    assert.equal((await as(WARD).post('/cases/T-101/resubmit', { requestId: id })).body.replayed, true);
    const c = await as(EXEC).get('/cases/T-101');
    assert.equal(c.body.status, 'needs-decision');
    assert.deepEqual(c.body.actions, ['approve', 'return']);
    assert.ok((await as(EXEC).get('/decide')).body.some((d: { refId: string }) => d.refId === 'T-101'));
    assert.ok(!(await as(PA).get('/cases/returned')).body.some((x: { id: string }) => x.id === 'T-101'));
    const today = await as(EXEC).get('/exec/today-summary');
    assert.ok(today.body.decisions.total >= 1);
  });

  it('the PA can resubmit a returned case too, and an approval is final', async () => {
    const r = await as(PA).post('/cases/T-114/resubmit', { requestId: rid('pa'), expectedStage: 'reopened' });
    assert.equal(r.status, 200);
    const ok = await as(EXEC).post('/cases/T-114/decision', { action: 'approve', requestId: rid('ok'), expectedStage: 'submitted' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.case.stage, 'verified');
    assert.equal((await as(EXEC).post('/cases/T-114/decision', { action: 'approve', requestId: rid('again') })).status, 409);
  });
});

describe('public city notices', () => {
  it('can be read without signing in; seeded demo notices use example.invalid', async () => {
    const r = await call('GET', '/public/city-notices');
    assert.equal(r.status, 200);
    assert.equal(r.body.notices.length, 12);
    assert.deepEqual(r.body.wardIds, ['W1', 'W2', 'W3', 'W4']);
    for (const n of r.body.notices) {
      assert.equal(n.demo, true);
      assert.match(new URL(n.sourceUrl).hostname, /\.example\.invalid$/);
      assert.equal(n.enteredBy, 'office');
    }
    assert.ok(r.body.sources.some((s: { available: boolean }) => !s.available));
  });

  it('never contains case or person data', async () => {
    const r = await call('GET', '/public/city-notices');
    const text = r.text;
    const d = db();
    for (const t of d.tasks) { assert.ok(!text.includes(`"${t.id}"`) && !text.includes(t.title), `task ${t.id}`); }
    for (const u of d.users) assert.ok(!text.includes(u.name.replace(' (synthetic)', '')), `user ${u.id}`);
    for (const v of [...d.visitors, ...d.requests.map((x) => ({ name: x.visitorName }))]) assert.ok(!text.includes(v.name), 'visitor');
    for (const c of d.contacts) assert.ok(!text.includes(c.holder) && !text.includes(c.phone), 'contact');
    assert.ok(!/synthetic/i.test(text));
    assert.ok(!/\b(T|AR|DR|MT|V|Q)-\d+\b/.test(text), 'no case, request, draft, meeting, visitor or queue ids');
    const allowed = ['id', 'title', 'summary', 'sourceId', 'sourceName', 'sourceUrl', 'sourceLanguage', 'demo', 'kind', 'severity', 'publishedAt', 'eventStart', 'eventEnd', 'expiresAt', 'area', 'wards', 'status', 'correctionNote', 'history', 'translations', 'enteredBy', 'updatedAt'];
    for (const n of r.body.notices) for (const k of Object.keys(n)) assert.ok(allowed.includes(k), `unexpected field ${k}`);
  });

  it('only the executive office can write; writes are audited and never name a person in the notice', async () => {
    const input = { title: 'Test notice for Ward W2', summary: 'Test summary.', sourceId: 'SRC-3', kind: 'official-notice', severity: 'info', area: 'wards', wards: ['W2'] };
    assert.equal((await call('POST', '/city-notices', input)).status, 401);
    for (const role of [RECEPTION, WARD, DEPT, AUDITOR]) assert.equal((await as(role).post('/city-notices', input)).status, 403, role);
    assert.equal((await as(PA).post('/city-notices', { ...input, wards: ['W9'] })).status, 422);
    const created = await as(PA).post('/city-notices', { ...input, translations: [{ lang: 'mr', title: 'चाचणी सूचना', summary: 'चाचणी.' }] });
    assert.equal(created.status, 201);
    assert.equal(db().audit[0].action, 'notice.create');
    assert.equal(created.body.translations[0].heldForReview, true);
    assert.ok(!JSON.stringify(created.body).includes('Sawant'));

    const fixed = await as(ADMIN3).post(`/city-notices/${created.body.id}/correct`, { ...input, title: 'Test notice for Wards W2 and W3', area: 'wards', wards: ['W2', 'W3'], note: 'Ward W3 added' });
    assert.equal(fixed.status, 200);
    assert.equal(fixed.body.status, 'corrected');
    assert.equal(fixed.body.history.at(-1).previous.title, input.title);
    assert.equal((await as(PA).post(`/city-notices/${created.body.id}/correct`, input)).status, 422); // a correction needs a note

    assert.equal((await as(EXEC).post(`/city-notices/${created.body.id}/withdraw`, {})).status, 422);
    const gone = await as(EXEC).post(`/city-notices/${created.body.id}/withdraw`, { note: 'Entered in error' });
    assert.equal(gone.body.status, 'withdrawn');
    assert.equal(gone.body.correctionNote, 'Entered in error');
    assert.equal((await as(PA).post(`/city-notices/${created.body.id}/correct`, { ...input, note: 'x' })).status, 409);
  });

  it('a source can be marked unavailable by the office only', async () => {
    assert.equal((await as(WARD).post('/city-notices/sources/SRC-1/availability', { available: false })).status, 403);
    const r = await as(PA).post('/city-notices/sources/SRC-1/availability', { available: false });
    assert.equal(r.body.available, false);
    assert.equal(db().audit[0].action, 'notice.source_availability');
  });

  it('an official.json written before notices existed still loads (empty, not demo)', async () => {
    const d = db() as unknown as Record<string, unknown>;
    const saved = { n: d.cityNotices, s: d.noticeSources, c: d.caseActions };
    delete d.cityNotices; delete d.noticeSources; delete d.caseActions;
    const r = await call('GET', '/public/city-notices');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.notices, []);
    assert.equal((await as(EXEC).get('/exec/today-summary')).body.severeWarning, null);
    Object.assign(d, { cityNotices: saved.n, noticeSources: saved.s, caseActions: saved.c });
  });
});
