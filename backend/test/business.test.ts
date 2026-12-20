/**
 * Private businesses, property and books (master plan v2 pages 5 to 7) over real HTTP, against a throwaway data
 * directory in demo mode. Each acceptance example from Acceptance.md rows C01 to P06 has a test named after its id.
 * The tests run in order and share one store, so later tests see what earlier ones changed.
 */
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const dir = mkdtempSync(path.join(tmpdir(), 'aasiom-business-'));
process.env.DATA_DIR = dir;
process.env.DEMO_MODE = 'true';
process.env.DEMO_PASSWORD = 'business-demo-password';
process.env.GROQ_API_KEY = ''; process.env.GOOGLE_API_KEY = ''; process.env.MISTRAL_API_KEY = '';

const { initStores, db, pdb } = await import('../src/store.js');
const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { resetSignInLimits } = await import('../src/auth.js');
const { readBooks, setBooksTransport } = await import('../src/routes/business.js');
const { addDays, addMonths, balanced, closeLines, daysTo, holdsFace, monthCharge, monthEnd, mumbaiDay, share, CLOSE_KINDS } = await import('../../frontend/src/shared/business/rules.js');
const { buildReport, ledgerCheckpoint } = await import('../../frontend/src/shared/business/report.js');
const { ACTIONS } = await import('../../frontend/src/shared/business/actions.js');
const { emptyBusiness } = await import('../../frontend/src/shared/business/seed.js');

let server: Server;
let base = '';
const tokens: Record<string, string> = {};
const USERNAME: Record<string, string> = { owner: 'private', mgr: 'civil-manager', firm: 'billboard-firm', acc: 'accountant', ca: 'ca', dmc: 'dmc', sys: 'sysadmin' };
const PASSWORD = 'business-demo-password';
const B = '/private/business';
const R = (rupees: number) => Math.round(rupees * 100);
const today = mumbaiDay();
const d = (n: number) => addDays(today, n);
const P = (n: number) => addMonths(today.slice(0, 7), n);
const on = (n: number, day: number) => `${P(n)}-${String(day).padStart(2, '0')}`;
const biz = () => pdb().business;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = { status: number; body: any; text: string; headers: Headers };
async function call(method: string, p: string, body?: unknown, token?: string): Promise<Res> {
  const r = await fetch(`${base}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : undefined, text, headers: r.headers };
}
const get = (who: string, p: string) => call('GET', p, undefined, tokens[who]);
let seq = 0;
const act = (who: string, name: string, body: Record<string, unknown>, requestId = `t-${process.pid}-${++seq}`) => call('POST', `${B}/actions/${name}`, { requestId, ...body }, tokens[who]);
const code = (r: Res) => r.body?.details?.code;
const signIn = (username: string, password = PASSWORD) => call('POST', '/auth/sign-in', { username, password });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const find = (xs: any[], f: (x: any) => boolean) => { const x = xs.find(f); assert.ok(x, 'expected to find an item'); return x; };

before(async () => {
  initStores(dir);
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  for (const [who, username] of Object.entries(USERNAME)) {
    const r = await signIn(username);
    assert.equal(r.status, 200, `sign-in ${username}`);
    tokens[who] = r.body.token;
  }
});
after(() => { setBooksTransport(); server.close(); rmSync(dir, { recursive: true, force: true }); });

describe('sample data', () => {
  it('every company has balanced books, nothing booked for today or later, and one released and one open close', () => {
    const s = biz();
    assert.deepEqual(s.entities.map((e) => e.id), ['E-CIV', 'E-BB1', 'E-BB2', 'E-EST', 'E-SELF']);
    assert.ok(s.journals.every((j) => balanced(j.lines)), 'all journals balance');
    assert.ok(s.journals.every((j) => j.on < today));
    const civMonths = new Set(s.journals.filter((j) => j.entity === 'E-CIV').map((j) => j.on.slice(0, 7)));
    assert.ok(civMonths.size >= 6, 'six months or more of civil books');
    for (const e of ['E-BB1', 'E-BB2', 'E-EST']) assert.ok(s.journals.some((j) => j.entity === e), `${e} has books`);
    assert.deepEqual(s.closes.map((c) => [c.period, c.state]), [[P(-2), 'released'], [P(-1), 'prepared']]);
    assert.equal(s.locks['E-CIV'], monthEnd(P(-2)));
    assert.deepEqual(s.people.map((p) => [p.id, p.duty]), [['U-11', 'owner'], ['U-13', 'manager'], ['U-14', 'firm'], ['U-15', 'preparer'], ['U-16', 'reviewer']]);
    assert.ok(s.faces.length >= 6 && s.faces.some((f) => f.firms.length === 2));
    assert.deepEqual(new Set(s.bookings.map((b) => b.status)), new Set(['quote', 'approved', 'booked', 'cancelled']));
    assert.deepEqual(new Set(s.payments.map((p) => p.state)), new Set(['prepared', 'reviewed', 'unknown', 'paid']));
    assert.deepEqual(new Set(s.statements.map((x) => x.status)), new Set(['accepted', 'quarantined']));
    assert.equal(s.parcels.length, 3); assert.equal(s.flats.length, 4);
  });
  it('the empty business has the chart of accounts and the owner only', () => {
    const e = emptyBusiness();
    assert.equal(e.accounts.length, 17);
    assert.deepEqual(e.people.map((p) => p.id), ['U-11']);
    assert.equal(e.entities.length + e.journals.length + e.projects.length + e.grants.length, 0);
  });
});

describe('C01 civil contract', () => {
  it('C01 a signed change moves the budget and keeps the original visible; a change not yet signed moves the forecast only', async () => {
    const all = (await get('owner', `${B}/civil/E-CIV`)).body;
    const pr3 = find(all.projects, (p) => p.id === 'PR-3').figures;
    assert.deepEqual([pr3.original, pr3.signed, pr3.budget, pr3.proposed, pr3.forecast], [R(1500000), R(120000), R(1620000), R(80000), R(1700000)]);
    const mine = (await get('mgr', `${B}/civil/E-CIV`)).body;
    assert.deepEqual(mine.projects.map((p: { id: string }) => p.id), ['PR-1'], 'the manager sees the one project granted');
    const f0 = mine.projects[0].figures;
    assert.deepEqual([f0.original, f0.budget, f0.forecast], [R(2400000), R(2450000), R(2450000)]);

    assert.equal((await act('mgr', 'change.add', { project: 'PR-1', code: 'SH-WP', title: 'Lift room waterproofing', amount: '40000', days: 5 })).status, 200);
    let pr1 = (await get('mgr', `${B}/civil/E-CIV`)).body.projects[0];
    assert.deepEqual([pr1.figures.original, pr1.figures.budget, pr1.figures.proposed, pr1.figures.forecast], [R(2400000), R(2450000), R(40000), R(2490000)]);
    const ch = find(pr1.changes, (c) => c.title === 'Lift room waterproofing');
    const end = pr1.end;
    const refused = await act('mgr', 'change.decide', { project: 'PR-1', change: ch.id, decision: 'signed', ref: 'Client letter' });
    assert.equal(refused.status, 403); assert.equal(code(refused), 'not_yours');
    assert.equal((await act('owner', 'change.decide', { project: 'PR-1', change: ch.id, decision: 'signed', ref: 'Client letter SH/CL/14' })).status, 200);
    pr1 = (await get('mgr', `${B}/civil/E-CIV`)).body.projects[0];
    assert.deepEqual([pr1.figures.original, pr1.figures.signed, pr1.figures.budget, pr1.figures.proposed, pr1.figures.forecast], [R(2400000), R(90000), R(2490000), 0, R(2490000)]);
    assert.equal(pr1.revision, 3);
    assert.equal(pr1.end, addDays(end, 5));
  });
});

describe('C02 work measurement', () => {
  it('C02 ₹1,00,000 certified less ₹5,000 retained leaves ₹95,000 to collect, and retention is released only on evidence', async () => {
    const seeded = find((await get('owner', `${B}/civil/E-CIV`)).body.work, (w) => w.id === 'MB-1');
    assert.deepEqual([seeded.claimed, seeded.certified, seeded.retained, seeded.figures.collectible, seeded.figures.received], [R(105000), R(100000), R(5000), R(95000), R(60000)]);

    assert.equal((await act('mgr', 'work.claim', { project: 'PR-1', code: 'SH-STR', item: 'Beam jacketing', unit: 'cu m', qty: '105.5', rate: '1000' })).status, 200);
    const mine = () => get('mgr', `${B}/civil/E-CIV`).then((r) => find(r.body.work, (w) => w.item === 'Beam jacketing'));
    let w = await mine();
    assert.deepEqual([w.claimed, w.certified, w.figures.invoiced], [R(105500), 0, 0]);
    assert.equal((await act('mgr', 'work.certify', { id: w.id, qty: '100', deductions: '0', advanceCut: '0', engineer: 'Er. V. Kamat (sample)', ref: 'EC-SH-020' })).status, 200);
    w = await mine();
    assert.deepEqual([w.claimed, w.certified, w.retained, w.figures.collectible, w.figures.invoiced, w.figures.received], [R(105500), R(100000), R(5000), R(95000), 0, 0], 'claimed, certified, invoiced and received stay apart');
    assert.equal((await act('mgr', 'work.invoice', { id: w.id, ref: 'SCW-RB-090' })).status, 200);
    assert.equal((await act('owner', 'work.receive', { id: w.id, on: today, amount: '40000', ref: 'NEFT SH-9001' })).status, 200);
    w = await mine();
    assert.deepEqual([w.figures.invoiced, w.figures.received, w.figures.outstanding, w.figures.retentionHeld], [R(95000), R(40000), R(55000), R(5000)]);

    assert.equal((await act('mgr', 'work.release', { id: w.id, amount: '5000', ref: 'Defect check' })).status, 403);
    const noEvidence = await act('owner', 'work.release', { id: w.id, amount: '5000' });
    assert.equal(noEvidence.status, 422); assert.equal(code(noEvidence), 'need_fields');
    assert.equal((await act('owner', 'work.release', { id: w.id, amount: '5000', ref: 'Defect check DC-11, signed by the client' })).status, 200);
    w = await mine();
    assert.deepEqual([w.figures.retentionHeld, w.figures.collectible, w.figures.outstanding], [0, R(100000), R(60000)]);
  });
});

describe('C03 expense control', () => {
  it('C03 a repeated vendor invoice is held and can never be approved', async () => {
    const r = await act('mgr', 'bill.add', { order: 'WO-1', invoiceNo: 'sm 1042', date: today, amount: '1000' });
    assert.equal(r.status, 200);
    assert.equal(r.body.result.status, 'held');
    assert.ok(r.body.result.holds.includes('duplicate'));
    const refused = await act('owner', 'bill.approve', { id: r.body.result.id, note: 'Looks fine' });
    assert.equal(refused.status, 422); assert.equal(code(refused), 'hold_duplicate');
  });
  it('C03 a changed payee cancels the approval of the bill and of its payment', async () => {
    assert.equal(find((await get('owner', `${B}/civil/E-CIV`)).body.bills, (b) => b.id === 'VB-3').status, 'approved');
    assert.equal(find((await get('owner', `${B}/entities/E-CIV/bank`)).body.payments, (p) => p.id === 'PY-2').state, 'reviewed');
    assert.equal((await act('owner', 'vendor.payee', { id: 'VN-2', ending: '9900' })).status, 200);
    const bill = find((await get('owner', `${B}/civil/E-CIV`)).body.bills, (b) => b.id === 'VB-3');
    assert.deepEqual([bill.status, bill.holds], ['held', ['payee_changed']]);
    const pay = find((await get('owner', `${B}/entities/E-CIV/bank`)).body.payments, (p) => p.id === 'PY-2');
    assert.deepEqual([pay.state, pay.voidReason, pay.reviewedBy], ['prepared', 'payee_changed', undefined]);
    assert.equal(code(await act('owner', 'payment.sign', { id: 'PY-2' })), 'not_reviewed');
  });
  it('C03 forecast overruns appear on the owner dashboard, and only the granted project shows to its manager', async () => {
    const items = (await get('owner', `${B}/waiting`)).body.items;
    assert.deepEqual(find(items, (w) => w.code === 'forecast_over' && w.name === 'Nirmal warehouse access road').amount, R(150000));
    const mgr = (await get('mgr', `${B}/waiting`)).body;
    assert.ok(mgr.at);
    assert.ok(!/Nirmal|Mangrove/.test(JSON.stringify(mgr)), 'no names from projects the manager was not given');
    assert.ok(mgr.items.every((w: { project?: string }) => w.project === 'PR-1'));
  });
});

describe('B01 face inventory', () => {
  it('B01 two firms ask for one face at the same time: one wins, and the losing firm sees busy dates only', async () => {
    const [a, b] = await Promise.all([act('firm', 'booking.confirm', { id: 'BK-3' }), act('owner', 'booking.confirm', { id: 'BK-7' })]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
    assert.equal(code(a.status === 409 ? a : b), 'face_taken');
    const won = a.status === 200 ? { id: 'BK-3', customer: 'Metro Sweets', loser: 'E-BB2', who: 'owner' } : { id: 'BK-7', customer: 'Blue Ocean Insurance', loser: 'E-BB1', who: 'firm' };
    const view = await get(won.who, `${B}/billboard/${won.loser}`);
    assert.equal(view.status, 200);
    assert.ok(!view.text.includes(won.customer), 'the losing firm never sees the other customer');
    const booking = biz().bookings.find((x) => x.id === won.id)!;
    assert.ok(find(view.body.faces, (f) => f.id === 'FC-2').busy.some((x: { from: string; to: string }) => x.from === booking.from && x.to === booking.to));
    assert.deepEqual(Object.keys(find(view.body.faces, (f) => f.id === 'FC-2').busy[0]).sort(), ['from', 'to']);
    assert.equal(biz().bookings.filter((x) => x.face === 'FC-2' && ['BK-3', 'BK-7'].includes(x.id) && x.status === 'booked').length, 1);
    assert.equal((await get('firm', `${B}/billboard/E-BB2`)).status, 404, 'a firm cannot open the other firm');
  });
  it('B01 an expired permit prevents confirmation until it is renewed', async () => {
    const r = await act('owner', 'booking.confirm', { id: 'BK-8' });
    assert.equal(r.status, 422); assert.equal(code(r), 'permit_expired');
    assert.equal((await act('owner', 'face.renew', { id: 'FC-6', paper: 'permit', to: d(400), ref: 'AP-PL-01-27' })).status, 200);
    assert.equal((await act('owner', 'booking.confirm', { id: 'BK-8' })).status, 200);
  });
});

describe('B02 campaign billing', () => {
  it('B02 an outdated mounting proof cannot complete delivery', async () => {
    const r = await act('firm', 'booking.deliver', { id: 'BK-2' });
    assert.equal(r.status, 422); assert.equal(code(r), 'old_proof');
    assert.equal((await act('firm', 'proof.add', { id: 'BK-2', version: 2, ref: 'Mounting photo MP-HB04-0009' })).status, 200);
    assert.equal((await act('firm', 'booking.deliver', { id: 'BK-2' })).status, 200);
    const bk = find((await get('firm', `${B}/billboard/E-BB1`)).body.bookings, (x) => x.id === 'BK-2');
    assert.deepEqual([bk.deliveredOn, bk.proofCurrent], [today, true]);
  });
  it('B02 running the month twice gives one invoice per booking, period and firm; part months and cancellations are charged by day', async () => {
    const expected = biz().bookings.filter((b) => b.entity === 'E-BB1' && holdsFace(b) && monthCharge(b, P(0))?.amount).length;
    assert.ok(expected >= 2);
    const first = await act('firm', 'billing.run', { entity: 'E-BB1', period: P(0) });
    assert.equal(first.body.result.made, expected);
    const second = await act('firm', 'billing.run', { entity: 'E-BB1', period: P(0) });
    assert.deepEqual([second.status, second.body.result.made, second.body.repeated], [200, 0, false]);
    const mine = biz().invoices.filter((i) => i.entity === 'E-BB1' && i.period === P(0));
    assert.equal(mine.length, expected);
    assert.equal(new Set(mine.map((i) => i.booking)).size, mine.length);
    assert.equal(new Set(biz().invoices.map((i) => i.no)).size, biz().invoices.length, 'invoice numbers never repeat');
    assert.equal(biz().invoices.filter((i) => i.entity === 'E-BB2' && i.period === P(0)).length, 0, 'the other firm is billed by its own run');
    assert.equal(biz().firmEntries.filter((e) => e.entity === 'E-BB1' && e.kind === 'landlord' && e.period === P(0)).length, biz().faces.filter((f) => f.payingFirm === 'E-BB1').length);

    const part = find(biz().invoices, (i) => i.booking === 'BK-2' && i.period === P(-1));
    const days = daysTo(on(-1, 10), monthEnd(P(-1))) + 1, periodDays = Number(monthEnd(P(-1)).slice(8));
    assert.deepEqual([part.days, part.periodDays, part.amount], [days, periodDays, share(R(90000), days, periodDays)]);
    const cancelled = find(biz().invoices, (i) => i.booking === 'BK-5' && i.period === P(-2));
    assert.equal(cancelled.credits[0].amount, R(40000) - share(R(40000), 15, Number(monthEnd(P(-2)).slice(8))));
  });
});

describe('B03 reconciliation', () => {
  it('B03 ₹80,000 invoiced less ₹30,000 paid and ₹2,000 verified withholding leaves ₹48,000; without the certificate it stays ₹50,000', async () => {
    const inv = () => get('firm', `${B}/billboard/E-BB1`).then((r) => find(r.body.invoices, (i) => i.booking === 'BK-6'));
    let i = await inv();
    assert.deepEqual([i.amount, i.figures.received, i.figures.due], [R(80000), R(30000), R(50000)]);
    assert.equal((await act('firm', 'invoice.withhold', { id: i.id, amount: '2000' })).status, 200);
    i = await inv();
    assert.deepEqual([i.figures.due, i.figures.unproved, i.figures.withheld], [R(50000), R(2000), 0]);
    assert.equal((await act('firm', 'invoice.certificate', { id: i.id, withholding: i.withholding[0].id, ref: 'TDS certificate Q-0420' })).status, 200);
    i = await inv();
    assert.deepEqual([i.figures.due, i.figures.unproved, i.figures.withheld], [R(48000), 0, R(2000)]);
  });
  it('B03 the operating result stays apart from cash, and refundable deposits are in neither', async () => {
    const v = (await get('firm', `${B}/billboard/E-BB1`)).body;
    const last = find(v.months, (m) => m.period === P(-1));
    assert.deepEqual([last.rent, last.commission], [R(137000), R(12000)]);
    assert.equal(last.result, last.earned - last.rent - last.commission);
    const out = biz().firmEntries.filter((e) => e.entity === 'E-BB1' && e.kind !== 'deposit_in' && e.paidOn?.startsWith(P(-1))).reduce((n, e) => n + e.amount, 0);
    assert.equal(last.cashOut, out);
    assert.ok(out >= R(25000), 'the returned deposit is cash out');
    assert.deepEqual([last.depositsHeld, last.depositsGiven], [R(75000), R(150000)]);
  });
});

describe('L01 parcel register', () => {
  it('L01 a share total over 100% is refused, and a short ownership schedule is flagged', async () => {
    const parcel = { name: 'Paddy field', locality: 'Kunbiwadi (sample)', surveyNo: 'Survey 77/3', area: '0.80', unit: 'hectare', boughtOn: d(-30), cost: '900000', seller: 'Seller ref S-301' };
    const over = await act('owner', 'parcel.add', { ...parcel, shares: [{ holder: 'E-SELF', percent: '60' }, { holder: 'E-EST', percent: '50' }] });
    assert.equal(over.status, 422); assert.equal(code(over), 'share_over');
    assert.equal((await act('owner', 'parcel.add', { ...parcel, shares: [{ holder: 'E-SELF', percent: '60' }] })).status, 200);
    const mine = find((await get('owner', `${B}/property?entities=E-SELF`)).body.parcels, (x) => x.surveyNo === 'Survey 77/3');
    assert.deepEqual([mine.shareTotal, mine.title, mine.deed], [6000, 'review', 'missing']);
    assert.equal(code(await act('owner', 'parcel.add', { ...parcel, shares: [{ holder: 'E-SELF', percent: '100' }] })), 'parcel_exists');
    const pinned = find((await get('owner', `${B}/property?entities=E-EST`)).body.parcels, (x) => x.id === 'LD-3');
    assert.deepEqual([pinned.shareTotal, typeof pinned.pin, pinned.title], [7500, 'string', 'review'], 'a map pin says nothing about title');
  });
});

describe('L02 land review', () => {
  it('L02 a disputed parcel shows a warning, and a missing deed stays open until the owner confirms it', async () => {
    const w = find((await get('owner', `${B}/waiting`)).body.items, (x) => x.code === 'disputed');
    assert.deepEqual([w.name, w.level], ['Roadside plot', 'red']);
    assert.equal(code(await act('owner', 'parcel.clear', { id: 'LD-3' })), 'title_open');
    assert.equal(code(await act('owner', 'parcel.deed', { id: 'LD-3' })), 'deed_confirm');
    assert.equal((await act('acc', 'parcel.deed', { id: 'LD-3', seen: true })).status, 404, 'staff without property access learn nothing');
    assert.equal((await act('owner', 'parcel.deed', { id: 'LD-3', seen: true })).status, 200);
    const p = find((await get('owner', `${B}/property?entities=E-EST`)).body.parcels, (x) => x.id === 'LD-3');
    assert.deepEqual([p.deed, p.deedConfirmedOn, p.deedRef, p.title], ['confirmed', today, undefined, 'review'], 'no vault reference unless the owner asks, and the title is not cleared by itself');
    assert.equal((await act('owner', 'parcel.check', { id: 'LD-1', check: 'litigation', state: 'problem', note: 'Notice received from a claimant' })).status, 200);
    assert.equal(find((await get('owner', `${B}/property?entities=E-SELF`)).body.parcels, (x) => x.id === 'LD-1').title, 'disputed');
  });
});

describe('L03 value history', () => {
  it('L03 an old valuation stays in history, and no estimate ever shows as bank cash', async () => {
    const bankBefore = (await get('owner', `${B}/entities/E-EST/bank`)).body.accounts[0];
    assert.equal((await act('owner', 'value.add', { asset: 'LD-1', on: today, amount: '3600000', currency: 'INR', source: 'Valuer report V-27-01 (sample)', verified: true })).status, 200);
    const ld1 = find((await get('owner', `${B}/property?entities=E-SELF`)).body.parcels, (x) => x.id === 'LD-1');
    assert.equal(ld1.values.all.length, 4);
    assert.ok(ld1.values.all.some((v: { id: string; amount: number }) => v.id === 'VL-2' && v.amount === R(2800000)), 'the old valuation is still there');
    assert.equal(ld1.values.latest.amount, R(3600000));
    const bankAfter = (await get('owner', `${B}/entities/E-EST/bank`)).body.accounts[0];
    assert.deepEqual([bankAfter.balance, bankAfter.upTo], [bankBefore.balance, null]);
    const est = (await get('owner', `${B}/property?entities=E-EST`)).body.portfolio;
    assert.ok(est.apart.some((x: { asset: string; why: string }) => x.asset === 'LD-3' && x.why === 'stale'));
  });
});

describe('F01 unit and lease', () => {
  it('F01 overlapping leases need review; ending a lease starts inspection, deposit review and close-out with no automatic deduction', async () => {
    const est = (await get('owner', `${B}/property?entities=E-EST`)).body;
    assert.deepEqual(est.leases.filter((l: { flat: string }) => l.flat === 'FL-3').map((l: { status: string }) => l.status), ['needs_review', 'needs_review']);
    const add = await act('owner', 'lease.add', { flat: 'FL-2', tenantRef: 'Tenant T-230', from: d(10), to: d(375), rent: '50000', deposit: '200000' });
    assert.equal(add.body.result.status, 'needs_review');
    const leases = () => get('owner', `${B}/property?entities=E-SELF`).then((r) => r.body.leases);
    assert.equal(find(await leases(), (l) => l.id === 'LS-2').status, 'needs_review');

    assert.equal((await act('owner', 'lease.end', { id: 'LS-2', on: today })).status, 200);
    let ls = await leases();
    const ending = find(ls, (l) => l.id === 'LS-2');
    assert.deepEqual([ending.status, ending.closeout, ending.deposit], ['closing', {}, R(200000)]);
    assert.equal(find(ls, (l) => l.id === add.body.result.id).status, 'active', 'the overlap is gone');
    assert.equal(code(await act('owner', 'lease.deposit', { id: 'LS-2', deduction: '0', note: 'x' })), 'inspect_first');
    assert.equal((await act('owner', 'lease.inspect', { id: 'LS-2', on: today })).status, 200);
    assert.equal(code(await act('owner', 'lease.close', { id: 'LS-2' })), 'closeout_open');
    assert.equal(code(await act('owner', 'lease.deposit', { id: 'LS-2', deduction: '5000', note: 'Wall paint' })), 'need_agreement');
    assert.equal((await act('owner', 'lease.deposit', { id: 'LS-2', deduction: '0', note: 'Full deposit to be returned' })).status, 200);
    assert.equal((await act('owner', 'lease.close', { id: 'LS-2' })).status, 200);
    ls = await leases();
    const closed = find(ls, (l) => l.id === 'LS-2');
    assert.deepEqual([closed.status, closed.closeout.deduction, closed.deposit], ['closed', 0, R(200000)]);
  });
});

describe('F02 monthly dues', () => {
  it('F02 part-paid rent stays outstanding, deposits are held apart, and loan principal is never an expense', async () => {
    const est = (await get('owner', `${B}/property?entities=E-EST`)).body;
    const rent = find(est.dues, (x) => x.asset === 'FL-1' && x.kind === 'rent' && x.period === P(-1));
    assert.deepEqual([rent.expected, rent.left, rent.late], [R(65000), R(10000), true]);
    const loan = est.dues.filter((x: { kind: string }) => x.kind === 'loan');
    assert.equal(est.portfolio.principal, loan.reduce((n: number, x: { principal: number }) => n + x.principal, 0));
    assert.deepEqual([est.portfolio.principal, est.portfolio.expenses, est.portfolio.deposits], [R(126900), R(216600), R(610000)]);
    const costs = est.dues.filter((x: { kind: string }) => x.kind !== 'rent').reduce((n: number, x: { kind: string; interest: number; expected: number }) => n + (x.kind === 'loan' ? x.interest : x.expected), 0);
    assert.equal(est.portfolio.expenses, costs);
    assert.equal(code(await act('owner', 'due.clear', { id: rent.id, on: today, amount: '12000', ref: 'Rent balance' })), 'over_due');
    assert.equal((await act('owner', 'due.clear', { id: rent.id, on: today, amount: '4000', ref: 'Rent part 2' })).status, 200);
    assert.equal(find((await get('owner', `${B}/property?entities=E-EST`)).body.dues, (x) => x.id === rent.id).left, R(6000));
  });
});

describe('F03 reminders', () => {
  it('F03 a revised lease cancels its old reminders, and a reminder needs no document', async () => {
    const reminders = () => get('owner', `${B}/property?entities=E-SELF`).then((r) => r.body.reminders);
    const old = find(await reminders(), (x) => x.lease === 'LS-5' && x.status === 'active');
    assert.equal((await act('owner', 'lease.revise', { id: 'LS-5', to: d(700), rent: '57000' })).status, 200);
    const now = await reminders();
    assert.equal(find(now, (x) => x.id === old.id).status, 'cancelled');
    const fresh = find(now, (x) => x.lease === 'LS-5' && x.status === 'active');
    assert.deepEqual([fresh.on, fresh.leaseRev], [d(700), 2]);

    assert.equal((await act('owner', 'reminder.add', { asset: 'FL-2', kind: 'other', on: d(30), note: 'Call the society office' })).status, 200);
    const mine = find(await reminders(), (x) => x.note === 'Call the society office');
    assert.deepEqual([mine.status, mine.step], ['active', '30']);
    assert.deepEqual(Object.keys(mine).sort(), ['asset', 'id', 'kind', 'note', 'on', 'rev', 'status', 'step'], 'no document, file or vault link');
    const steps = new Set((await get('owner', `${B}/property?entities=E-EST`)).body.reminders.map((x: { step: string }) => x.step));
    for (const s of ['90', '30', '7']) assert.ok(steps.has(s), `a reminder at the ${s}-day mark`);
  });
});

describe('F04 portfolio', () => {
  it('F04 a flat with a loan and a lease counts once; unverified and other-currency values stay apart; totals across companies need the owner', async () => {
    const est = (await get('owner', `${B}/property?entities=E-EST`)).body;
    assert.deepEqual([est.portfolio.assets, est.portfolio.flats, est.portfolio.value], [4, 2, R(16500000)]);
    assert.equal(est.flats.filter((f: { id: string }) => f.id === 'FL-1').length, 1);
    assert.ok(est.flats.find((f: { id: string }) => f.id === 'FL-1').loanRef && est.leases.some((l: { flat: string }) => l.flat === 'FL-1'));
    const apart = Object.fromEntries(est.portfolio.apart.map((x: { asset: string; why: string }) => [x.asset, x.why]));
    assert.deepEqual([apart['LD-2'], apart['FL-3']], ['unverified', 'currency']);

    const both = (await get('owner', `${B}/property?entities=E-EST,E-SELF`)).body.portfolio;
    assert.equal(both.assets, biz().parcels.length + biz().flats.length, 'shared assets count once');
    assert.equal(both.internalRent, R(55000) * 3, 'rent the owner pays to the owner is left out');
    assert.equal(both.apart.filter((x: { asset: string }) => x.asset === 'FL-3').length, 1);

    assert.equal((await get('acc', `${B}/property?entities=E-EST`)).status, 404);
    assert.equal((await act('owner', 'access.grant', { entity: 'E-EST', person: 'U-15', area: 'property' })).status, 200);
    assert.equal((await act('owner', 'access.grant', { entity: 'E-SELF', person: 'U-15', area: 'property' })).status, 200);
    assert.equal((await get('acc', `${B}/property?entities=E-EST`)).status, 200);
    assert.equal((await get('acc', `${B}/property?entities=E-EST,E-SELF`)).status, 404, 'only the owner may add companies together');
    for (const g of biz().grants.filter((x) => x.person === 'U-15' && x.area === 'property' && !x.endedAt)) assert.equal((await act('owner', 'access.end', { id: g.id })).status, 200);
    assert.equal((await get('acc', `${B}/property?entities=E-EST`)).status, 404);
  });
});

const civilRange = { from: on(-6, 1), to: today };
const summaryPath = `${B}/entities/E-CIV/summary?from=${civilRange.from}&to=${civilRange.to}`;

describe('P01 books access', () => {
  it('P01 access taken back while the report loads: nothing is sent, and no upstream token reaches the browser', async () => {
    let calls = 0, release!: () => void, headers: Readonly<Record<string, string>> = {};
    setBooksTransport(async (_path, h) => { calls += 1; headers = h; await new Promise<void>((r) => { release = r; }); return buildReport(biz(), 'E-CIV', civilRange.from, civilRange.to, new Date().toISOString()); });
    try {
      const pending = get('acc', summaryPath);
      while (!calls) await sleep(5);
      const grant = biz().grants.find((g) => g.person === 'U-15' && g.entity === 'E-CIV' && g.area === 'books' && !g.endedAt)!;
      assert.equal((await act('owner', 'access.end', { id: grant.id })).status, 200);
      release();
      const r = await pending;
      assert.equal(r.status, 404);
      assert.ok(!/income|assets|net|lines/.test(r.text), 'no figures at all');
      assert.match(headers.authorization, /^Bearer \S+/);
      assert.ok(!r.text.includes(headers.authorization.slice(7)) && !/bearer/i.test(r.text));
      assert.equal((await get('acc', summaryPath)).status, 404);
    } finally { setBooksTransport(); }
    assert.equal((await act('owner', 'access.grant', { entity: 'E-CIV', person: 'U-15', area: 'books' })).status, 200);
    const ok = await get('acc', summaryPath);
    assert.equal(ok.status, 200);
    assert.ok(!/bearer/i.test(ok.text) && !ok.text.includes('local-books'));
  });
  it('P01 a session that ends while the report loads gets nothing', async () => {
    const s = await signIn('accountant');
    let calls = 0, release!: () => void;
    setBooksTransport(async () => { calls += 1; await new Promise<void>((r) => { release = r; }); return buildReport(biz(), 'E-CIV', civilRange.from, civilRange.to, new Date().toISOString()); });
    try {
      const pending = call('GET', summaryPath, undefined, s.body.token);
      while (!calls) await sleep(5);
      assert.equal((await call('POST', '/auth/sign-out', undefined, s.body.token)).status, 204);
      release();
      const r = await pending;
      assert.equal(r.status, 401);
      assert.ok(!/income|assets/.test(r.text));
    } finally { setBooksTransport(); }
  });
  it('P01 only the exact Books paths can be asked for, and only people with a books grant get a report', async () => {
    let calls = 0;
    setBooksTransport(async () => { calls += 1; return {}; });
    try {
      for (const p of ['/entities/E-CIV/journals', `/entities/E-CIV/summary?from=${today}&to=${today}&x=1`, `/entities/../summary?from=${today}&to=${today}`, `/admin/users`]) {
        await assert.rejects(readBooks(p), (e: { code?: string }) => e.code === 'path_not_allowed', p);
      }
      assert.equal(calls, 0, 'the transport was never called');
    } finally { setBooksTransport(); }
    assert.equal((await get('mgr', summaryPath)).status, 404);
    assert.equal((await get('firm', summaryPath)).status, 404);
    assert.equal((await get('dmc', summaryPath)).status, 401, 'an official token opens nothing here');
    assert.equal((await get('ca', summaryPath)).status, 200);
  });
});

describe('P02 summary', () => {
  it('P02 profit and loss for the range and the balance sheet at its end come from one checkpoint and add up', async () => {
    const r = await get('acc', summaryPath);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const x = r.body;
    assert.deepEqual([x.entity, x.currency, x.unit, x.from, x.to], ['E-CIV', 'INR', 'minor', civilRange.from, civilRange.to]);
    assert.equal(x.income - x.cost - x.expense, x.net);
    assert.equal(x.assets, x.liabilities + x.equity);
    assert.ok([x.income, x.cost, x.expense, x.net, x.assets, x.liabilities, x.equity].every(Number.isSafeInteger));
    assert.equal(x.checkpoint, ledgerCheckpoint(biz(), 'E-CIV', new Date().toISOString()));
    // Worked out again here, straight from the journals.
    const js = biz().journals.filter((j) => j.entity === 'E-CIV');
    const credit = (code: string, upto: boolean) => js.filter((j) => (upto || j.on >= civilRange.from) && j.on <= civilRange.to).flatMap((j) => j.lines).filter((l) => l.code === code).reduce((n, l) => n + (l.side === 'C' ? l.amount : -l.amount), 0);
    const billed = 4190000 + (on(0, 5) < today ? 420000 : 0);
    assert.equal(x.income, R(billed));
    assert.equal(x.income, credit('4000', false));
    assert.equal(x.cost, -credit('5000', false));
    assert.equal(x.expense, -['6000', '6100', '6200', '6300'].reduce((n, c) => n + credit(c, false), 0));
    assert.equal(x.assets, -['1000', '1050', '1100', '1200', '1300', '1400', '1500'].reduce((n, c) => n + credit(c, true), 0));
    assert.equal(x.liabilities, ['2000', '2100', '2200'].reduce((n, c) => n + credit(c, true), 0));
    assert.equal(find(x.lines, (l) => l.code === '2200').amount, R(1500000));
  });
  it('P02 a stale, unbalanced, wrong or late report is refused with its reason and no figures', async () => {
    const old = (await get('acc', summaryPath)).body;
    delete old.at;
    assert.equal((await act('acc', 'journal.post', { entity: 'E-CIV', on: today, memo: 'Petty cash top-up', evidence: 'Voucher PC-1', lines: [{ code: '6000', side: 'D', amount: '500' }, { code: '1000', side: 'C', amount: '500' }] })).status, 200);
    const fresh = (await get('acc', summaryPath)).body;
    delete fresh.at;
    assert.notEqual(fresh.checkpoint, old.checkpoint);
    const cases: [unknown, string][] = [
      [old, 'report_moved'],
      [{ ...fresh, assets: fresh.assets + 1 }, 'report_not_balanced'],
      [{ ...fresh, net: fresh.net - 100 }, 'report_not_balanced'],
      [{ ...fresh, entity: 'E-BB1' }, 'report_wrong_company'],
      [{ ...fresh, currency: 'USD' }, 'report_wrong_currency'],
      [{ ...fresh, to: d(-1) }, 'report_wrong_dates'],
      [{ ...fresh, income: fresh.income + 0.5, net: fresh.net + 0.5 }, 'report_not_whole'],
      [{ ...fresh, checkpoint: '' }, 'report_moved'],
      ['not a report', 'report_unreadable'],
    ];
    try {
      for (const [report, why] of cases) {
        setBooksTransport(async () => report);
        const r = await get('acc', summaryPath);
        assert.deepEqual([r.status, code(r)], [503, why], why);
        assert.ok(!/"(income|net|assets|lines)"/.test(r.text), `${why}: no figures`);
      }
      setBooksTransport(async () => { throw new Error('connection refused'); });
      assert.equal(code(await get('acc', summaryPath)), 'books_unavailable');
      process.env.BOOKS_TIMEOUT_MS = '150';
      setBooksTransport(() => new Promise(() => {}));
      const late = await get('acc', summaryPath);
      assert.deepEqual([late.status, code(late)], [503, 'books_timeout']);
      delete process.env.BOOKS_TIMEOUT_MS;
      setBooksTransport(async () => ({ ...fresh, upstreamToken: 'upstream-secret-77', note: 'internal' }));
      const extra = await get('acc', summaryPath);
      assert.equal(extra.status, 200);
      assert.ok(!extra.text.includes('upstream-secret-77') && !extra.text.includes('internal'), 'only the figures are passed on');
    } finally { setBooksTransport(); delete process.env.BOOKS_TIMEOUT_MS; }
  });
});

const money = (minor: number) => (minor / 100).toFixed(2);
function statement(ending: string, from: string, to: string, opening: number, rows: [string, string, string, number][], closing?: number) {
  const end = closing ?? opening + rows.reduce((n, r) => n + r[3], 0);
  return [`Account,${ending}`, 'Currency,INR', `From,${from}`, `To,${to}`, `Opening,${money(opening)}`, `Closing,${money(end)}`, `Produced,${to}T17:00:00.000Z`, 'Date,Reference,Details,Amount', ...rows.map((r) => `${r[0]},${r[1]},${r[2]},${money(r[3])}`)].join('\n');
}

describe('P03 bank feed', () => {
  it('P03 the same statement twice and an overlapping one: only new checked rows become candidates', async () => {
    const bank = () => get('acc', `${B}/entities/E-CIV/bank`).then((r) => r.body);
    const start = await bank();
    const ba = find(start.accounts, (a) => a.id === 'BA-1');
    assert.equal(ba.upTo, monthEnd(P(-1)));
    const rowsBefore = start.rows.length;
    const d1 = on(0, 1), d2 = on(0, 2), d3 = on(0, 3);
    const rows: [string, string, string, number][] = [[d1, 'T-0001', 'NEFT FROM SAGAR HEIGHTS', R(5000)], [d2, 'T-0002', 'CHEQUE 004411', -R(1234.56)]];
    const first = statement('4417', d1, d2, ba.balance, rows);
    const a = await act('acc', 'statement.import', { account: 'BA-1', file: 'sahyadri-a.csv', text: first });
    assert.deepEqual([a.body.result.status, a.body.result.added, a.body.result.skipped], ['accepted', 2, 0]);
    const again = await act('acc', 'statement.import', { account: 'BA-1', file: 'sahyadri-a-copy.csv', text: first });
    assert.deepEqual([again.status, code(again)], [409, 'st_again']);
    const overlap = statement('4417', d1, d3, ba.balance, [...rows, [d3, 'T-0003', 'NEFT FROM NIRMAL', R(700)]]);
    const b = await act('acc', 'statement.import', { account: 'BA-1', file: 'sahyadri-b.csv', text: overlap });
    assert.deepEqual([b.body.result.status, b.body.result.added, b.body.result.skipped], ['accepted', 1, 2]);
    const after = await bank();
    assert.equal(after.rows.length, rowsBefore + 3);
    assert.ok(after.rows.filter((r: { ref: string }) => r.ref.startsWith('T-000')).every((r: { state: string }) => r.state === 'candidate'));
    assert.equal(find(after.accounts, (x) => x.id === 'BA-1').balance, ba.balance + R(5000) - R(1234.56) + R(700));
    assert.equal(find(after.statements, (x) => x.file === 'sahyadri-b.csv').sourceAt, `${d3}T17:00:00.000Z`, 'the source time is shown');

    const wrongSum = await act('acc', 'statement.import', { account: 'BA-1', file: 'sahyadri-c.csv', text: statement('4417', on(0, 4), on(0, 4), ba.balance + R(4465.44), [[on(0, 4), 'T-0004', 'NEFT', R(100)]], ba.balance) });
    assert.deepEqual([wrongSum.body.result.status, wrongSum.body.result.added, wrongSum.body.result.reasons], ['quarantined', 0, ['st_sum']]);
    const wrongAccount = await act('acc', 'statement.import', { account: 'BA-1', file: 'other.csv', text: statement('9999', on(0, 4), on(0, 4), ba.balance + R(4465.44), [[on(0, 4), 'T-0005', 'NEFT', R(100)]]) });
    assert.ok(wrongAccount.body.result.reasons.includes('st_account'));
    assert.equal((await bank()).rows.length, rowsBefore + 3, 'a held file adds nothing');
    assert.equal((await act('mgr', 'statement.import', { account: 'BA-1', file: 'x.csv', text: first })).status, 404);
  });
});

describe('P04 match', () => {
  it('P04 ₹1,000 less a ₹20 fee matches ₹980 only with evidence; one paisa off or an unknown status goes to review, and nothing is posted', async () => {
    const row = find((await get('acc', `${B}/entities/E-CIV/bank`)).body.rows, (r) => r.amount === R(980) && r.state === 'candidate');
    const journals = biz().journals.length;
    const base = { entity: 'E-CIV', account: 'BA-1', on: on(-1, 18), gross: '1000', fee: '20', provider: 'settled', evidence: 'Provider payout report' };
    const tryMatch = async (ref: string, extra: Record<string, unknown>) => {
      assert.equal((await act('acc', 'settlement.add', { ...base, providerRef: ref, ...extra })).status, 200);
      const id = biz().settlements.find((x) => x.providerRef === ref)!.id;
      return (await act('acc', 'settlement.match', { id, rows: [row.id] })).body.result;
    };
    assert.deepEqual(await tryMatch('PGS-T1', { evidence: undefined }), { state: 'review', reason: 'mt_no_evidence' });
    assert.deepEqual(await tryMatch('PGS-T2', { gross: '1000.01' }), { state: 'review', reason: 'mt_amount' });
    assert.deepEqual(await tryMatch('PGS-T3', { provider: 'unknown' }), { state: 'review', reason: 'mt_unknown' });
    assert.deepEqual(await tryMatch('PGS-T4', {}), { state: 'matched' });
    const v = (await get('acc', `${B}/entities/E-CIV/bank`)).body;
    const matched = find(v.rows, (r) => r.id === row.id);
    assert.deepEqual([matched.state, matched.settlement], ['matched', find(v.settlements, (x) => x.providerRef === 'PGS-T4').id]);
    assert.equal(biz().journals.length, journals, 'a match never posts an entry');
    const review = (await get('owner', `${B}/waiting`)).body.items.filter((w: { code: string }) => w.code === 'match_review').map((w: { name: string }) => w.name);
    for (const ref of ['PGS-T1', 'PGS-T2', 'PGS-T3']) assert.ok(review.includes(ref));
  });
});

describe('P05 approval', () => {
  it('P05 preparer, reviewer and signer are three people, and a changed amount voids the approval', async () => {
    assert.equal(code(await act('acc', 'payment.review', { id: 'PY-4' })), 'not_yours');
    assert.equal((await act('ca', 'payment.review', { id: 'PY-4' })).status, 200);
    assert.equal((await act('acc', 'payment.change', { id: 'PY-4', amount: '215000', validTo: d(30) })).status, 200);
    let p = find((await get('ca', `${B}/entities/E-CIV/bank`)).body.payments, (x) => x.id === 'PY-4');
    assert.deepEqual([p.state, p.voidReason, p.amount, p.reviewedBy], ['prepared', 'amount_changed', R(215000), undefined]);
    assert.equal(code(await act('owner', 'payment.sign', { id: 'PY-4' })), 'not_reviewed');
    assert.equal((await act('ca', 'payment.review', { id: 'PY-4' })).status, 200);
    assert.equal((await act('owner', 'payment.sign', { id: 'PY-4' })).status, 200);
    assert.equal((await act('owner', 'vendor.payee', { id: 'VN-5', ending: '3131' })).status, 200);
    p = find((await get('ca', `${B}/entities/E-CIV/bank`)).body.payments, (x) => x.id === 'PY-4');
    assert.deepEqual([p.state, p.voidReason], ['prepared', 'payee_changed'], 'a new payee voids the signed approval');
    assert.equal(code(await act('ca', 'payment.review', { id: 'PY-4' })), 'payee_changed', 'not again until the new payee is checked');
  });
  it('P05 an expired mandate cannot be signed', async () => {
    const r = await act('owner', 'payment.sign', { id: 'PY-5' });
    assert.deepEqual([r.status, code(r)], [422, 'mandate_over']);
  });
  it('P05 after a timeout the bank is checked before any retry', async () => {
    assert.equal(code(await act('owner', 'payment.bank', { id: 'PY-3', said: 'unknown' })), 'check_bank_first');
    assert.equal(code(await act('acc', 'payment.void', { id: 'PY-3', note: 'Try again' })), 'check_bank_first');
    assert.equal(code(await act('acc', 'payment.change', { id: 'PY-3', amount: '320000', validTo: d(10) })), 'check_bank_first');
    assert.equal((await act('owner', 'payment.bank', { id: 'PY-3', said: 'paid', ref: 'UTR-SCW-0099' })).status, 200);
    const v = (await get('owner', `${B}/entities/E-CIV/bank`)).body;
    assert.deepEqual([find(v.payments, (x) => x.id === 'PY-3').state, biz().bills.find((b) => b.id === 'VB-5')!.status], ['paid', 'paid']);
  });
  it('P05 there is no assistant duty: only people can approve, and an official or assistant session acts on nothing', async () => {
    const duties = new Set(Object.values(ACTIONS).flatMap((a) => a.who));
    assert.deepEqual([...duties].sort(), ['firm', 'manager', 'owner', 'preparer', 'reviewer']);
    assert.equal((await call('POST', `${B}/actions/payment.sign`, { requestId: 'assistant-try-1', id: 'PY-2' }, tokens.dmc)).status, 401);
    assert.equal((await call('POST', `${B}/actions/payment.sign`, { requestId: 'assistant-try-2', id: 'PY-2' })).status, 401);
  });
});

describe('P06 close', () => {
  it('P06 an unexplained variance blocks release; once explained and accepted the close releases, locks the month and rechecks the same after a restart', async () => {
    const closes = () => get('ca', `${B}/entities/E-CIV/bank`).then((r) => r.body.closes);
    const open = find(await closes(), (c) => c.id === 'CL-2');
    assert.deepEqual(open.blockers, ['cl_variance']);
    assert.equal(find(open.lines, (l) => l.kind === 'bank').variance, R(590));
    assert.equal(code(await act('ca', 'close.release', { id: 'CL-2' })), 'cl_variance');
    assert.equal(code(await act('acc', 'close.release', { id: 'CL-2' })), 'not_yours');
    assert.equal((await act('acc', 'close.explain', { id: 'CL-2', kind: 'bank', note: 'Cash handling charge on the 28th, booked next month' })).status, 200);
    assert.equal(code(await act('ca', 'close.release', { id: 'CL-2' })), 'cl_variance', 'explained is not yet accepted');
    assert.equal(code(await act('acc', 'close.accept', { id: 'CL-2', kind: 'bank' })), 'not_yours');
    assert.equal((await act('ca', 'close.accept', { id: 'CL-2', kind: 'bank' })).status, 200);
    assert.equal((await act('ca', 'close.release', { id: 'CL-2' })).status, 200);
    assert.equal((await get('ca', `${B}/entities/E-CIV/bank`)).body.lockedTo, monthEnd(P(-1)));
    const locked = await act('acc', 'journal.post', { entity: 'E-CIV', on: on(-1, 28), memo: 'Cash handling charge', evidence: 'Bank statement', lines: [{ code: '6200', side: 'D', amount: '590' }, { code: '1000', side: 'C', amount: '590' }] });
    assert.equal(code(locked), 'period_locked');
    for (const id of ['CL-1', 'CL-2']) assert.deepEqual((await act('ca', 'close.recheck', { id })).body.result, { same: true }, id);

    initStores(dir);
    for (const id of ['CL-1', 'CL-2']) assert.deepEqual((await act('ca', 'close.recheck', { id })).body.result, { same: true }, `${id} after restart`);
    assert.equal(find(await closes(), (c) => c.id === 'CL-2').state, 'released');
    assert.equal(biz().locks['E-CIV'], monthEnd(P(-1)));
  });
  it('P06 missing evidence, a double collection or a moved ledger blocks release', async () => {
    assert.equal((await act('owner', 'access.grant', { entity: 'E-BB1', person: 'U-15', area: 'books' })).status, 200);
    const books = closeLines(biz(), 'E-BB1', P(-1), {});
    const sources = Object.fromEntries(CLOSE_KINDS.filter((k) => k !== 'bank').map((k) => [k, { amount: money(books.find((l) => l.kind === k)!.books), ref: `Source report ${k}` }]));
    let r = await act('acc', 'close.prepare', { entity: 'E-BB1', period: P(-1), sources });
    assert.deepEqual(r.body.result.blockers, ['cl_missing'], 'no accepted bank statement covers the month end');
    for (const n of [1, 2]) assert.equal((await act('acc', 'settlement.add', { entity: 'E-BB1', account: 'BA-2', providerRef: 'PGS-B1', on: on(-1, 10), gross: '5000', fee: '100', provider: 'settled', evidence: `Provider report ${n}` })).status, 200);
    r = await act('acc', 'close.prepare', { entity: 'E-BB1', period: P(-1), sources });
    assert.deepEqual(r.body.result.blockers, ['cl_missing', 'cl_double']);
    const id = biz().closes.find((c) => c.entity === 'E-BB1')!.id;
    assert.deepEqual((await act('owner', 'close.recheck', { id })).body.result, { same: true });
    assert.equal((await act('acc', 'journal.post', { entity: 'E-BB1', on: on(-1, 27), memo: 'Late landlord bill', evidence: 'Bill LL-9', lines: [{ code: '5000', side: 'D', amount: '1000' }, { code: '2000', side: 'C', amount: '1000' }] })).status, 200);
    assert.deepEqual((await act('owner', 'close.recheck', { id })).body.result, { same: false });
    assert.ok(find((await get('owner', `${B}/entities/E-BB1/bank`)).body.closes, (c) => c.id === id).blockers.includes('cl_moved'));
  });
});

describe('role separation', () => {
  it('each staff member sees only the company and area granted, and no bank account details', async () => {
    const me = (await get('mgr', `${B}/me`)).body;
    assert.deepEqual(me.companies.map((c: { id: string; areas: string[] }) => [c.id, c.areas]), [['E-CIV', ['civil']]]);
    assert.ok(me.at);
    const civil = (await get('mgr', `${B}/civil/E-CIV`)).body;
    assert.ok(civil.vendors.length && civil.vendors.every((v: { account: string }) => v.account === ''), 'a manager never sees a bank account');
    for (const p of [`${B}/billboard/E-BB1`, `${B}/entities/E-CIV/bank`, `${B}/entities/E-CIV/obligations`, `${B}/access`, `${B}/property?entities=E-EST`]) assert.equal((await get('mgr', p)).status, 404, p);
    assert.equal((await get('firm', `${B}/civil/E-CIV`)).status, 404);
    assert.equal((await act('firm', 'quote.add', { entity: 'E-BB2', face: 'FC-2', customer: 'X', from: d(200), to: d(230), monthly: '1000' })).status, 404);
    assert.equal((await act('acc', 'bill.approve', { id: 'VB-4', note: 'x' })).status, 404);
    assert.equal(code(await act('ca', 'payment.prepare', { entity: 'E-CIV', vendor: 'VN-1', amount: '100', purpose: 'x', evidence: 'x', validTo: d(5) })), 'not_yours');
    const ob = (await get('acc', `${B}/entities/E-CIV/obligations`)).body;
    assert.ok(ob.bills.some((b: { id: string; date: string }) => b.id === 'VB-4' && b.date) && ob.at);
    assert.deepEqual((await get('owner', `${B}/access`)).body.people.map((p: { id: string }) => p.id), ['U-13', 'U-14', 'U-15', 'U-16']);
  });
  it('a private account with no place in the businesses sees nothing there', async () => {
    const s = biz(), owner = s.people.find((p) => p.id === 'U-11')!;
    s.people = s.people.filter((p) => p.id !== 'U-11');
    try { assert.equal((await get('owner', `${B}/me`)).status, 404); } finally { s.people.unshift(owner); }
  });
});

describe('staff and the owner\'s personal routes', () => {
  it('business staff get 403 on holdings, loans, vault, family, expenses and the rest; the owner still gets in; nothing reaches the official ledger', async () => {
    const auditBefore = db().audit.length, holdings = pdb().holdings.length;
    for (const p of ['/private/dashboard', '/private/holdings', '/private/liabilities', '/private/vault', '/private/family-events', '/private/expenses', '/private/compliance']) {
      for (const who of ['mgr', 'firm', 'acc', 'ca']) assert.equal((await get(who, p)).status, 403, `${who} ${p}`);
      assert.equal((await get('owner', p)).status, 200, `owner ${p}`);
    }
    assert.equal((await call('POST', '/private/holdings', { name: 'x', kind: 'Bank', owner: 'x', value: 1 }, tokens.acc)).status, 403);
    assert.equal(pdb().holdings.length, holdings);
    assert.equal(db().audit.length, auditBefore, 'private refusals stay out of the official audit');
  });
});

describe('official and private stay apart', () => {
  it('private accounts are not in the official user list, and their sign-ins and refusals are not in the official audit', async () => {
    const users = (await get('sys', '/admin/users')).body as { id: string; role: string; name: string }[];
    assert.ok(users.length > 5);
    assert.ok(users.every((u) => !['ROLE-11', 'ROLE-14'].includes(u.role)));
    assert.ok(!/Gokhale|Naik|Joshi|Bhatt|private/i.test(JSON.stringify(users)));
    assert.equal((await call('PATCH', '/admin/users/U-13', { status: 'deactivated' }, tokens.sys)).status, 404);
    const before = db().audit.length;
    const s = await signIn('civil-manager');
    assert.equal(s.body.user.role, 'ROLE-14');
    await call('POST', '/auth/sign-out', undefined, s.body.token);
    await get('mgr', `${B}/billboard/E-BB1`);
    assert.equal(db().audit.length, before);
  });
  it('an official token opens nothing private, a private token opens nothing official, and the business lives in the private store only', async () => {
    for (const who of ['dmc', 'sys']) assert.equal((await get(who, `${B}/me`)).status, 401);
    for (const who of ['owner', 'mgr', 'acc']) assert.equal((await get(who, '/tasks')).status, 401);
    const official = readFileSync(path.join(dir, 'official.json'), 'utf8'), priv = readFileSync(path.join(dir, 'private.json'), 'utf8');
    assert.ok(!official.includes('Sahyadri') && !official.includes('"business"'));
    assert.ok(priv.includes('Sahyadri Civil Works'));
  });
  it('new official accounts start at U-17, after the private staff ids', async () => {
    const id = db().accessRequests.find((r) => r.status === 'pending')!.id;
    assert.equal((await call('POST', `/admin/access-requests/${id}/approve`, {}, tokens.sys)).status, 204);
    const added = db().users[db().users.length - 1];
    assert.equal(added.id, 'U-17');
    assert.deepEqual(db().users.filter((u) => ['U-13', 'U-14', 'U-15', 'U-16'].includes(u.id)).map((u) => u.role), ['ROLE-14', 'ROLE-14', 'ROLE-14', 'ROLE-14']);
  });
});

describe('requests', () => {
  it('a repeated requestId gives one effect and the same answer; reusing it for something else is refused', async () => {
    const body = { project: 'PR-1', code: 'SH-STR', title: 'Repeat check', amount: '1000' };
    const a = await act('mgr', 'change.add', body, 'repeat-check-0001');
    const b = await act('mgr', 'change.add', body, 'repeat-check-0001');
    assert.deepEqual([a.status, a.body.repeated, b.status, b.body.repeated], [200, false, 200, true]);
    assert.deepEqual(b.body.result, a.body.result);
    assert.equal(biz().projects.find((p) => p.id === 'PR-1')!.changes.filter((c) => c.title === 'Repeat check').length, 1);
    const c = await act('mgr', 'change.add', { ...body, amount: '2000' }, 'repeat-check-0001');
    assert.deepEqual([c.status, code(c)], [409, 'request_reused']);
    assert.equal(code(await call('POST', `${B}/actions/change.add`, body, tokens.mgr)), 'need_request_id');
  });
  it('a changed rev gives 409, and the right rev goes through and survives a restart', async () => {
    const stale = await act('owner', 'quote.approve', { id: 'BK-4', rev: 99 });
    assert.deepEqual([stale.status, code(stale)], [409, 'changed_meanwhile']);
    assert.equal((await act('owner', 'quote.approve', { id: 'BK-4', rev: biz().bookings.find((b) => b.id === 'BK-4')!.rev })).status, 200);
    initStores(dir);
    assert.equal(find((await get('firm', `${B}/billboard/E-BB1`)).body.bookings, (b) => b.id === 'BK-4').status, 'approved');
  });
  it('a save that fails leaves nothing half done', { skip: process.getuid?.() === 0 ? 'running as root: file permissions do not stop writes' : false }, async () => {
    const before = JSON.stringify(biz());
    chmodSync(dir, 0o500);
    try {
      const r = await act('firm', 'quote.add', { entity: 'E-BB1', face: 'FC-5', customer: 'Save Test Traders', from: d(200), to: d(230), monthly: '10000' });
      assert.deepEqual([r.status, code(r)], [500, 'save_failed']);
    } finally { chmodSync(dir, 0o700); }
    assert.equal(JSON.stringify(biz()), before);
    assert.ok(!(await get('firm', `${B}/billboard/E-BB1`)).text.includes('Save Test Traders'));
  });
  it('every answer says when it was made and is never cached', async () => {
    for (const p of ['/me', '/waiting', '/civil/E-CIV', '/billboard/E-BB1', '/property?entities=E-EST', '/entities/E-CIV/bank', '/entities/E-CIV/obligations', '/access', `/entities/E-CIV/summary?from=${today}&to=${today}`]) {
      const r = await get('owner', `${B}${p}`);
      assert.equal(r.status, 200, p);
      assert.equal(r.headers.get('cache-control'), 'no-store', p);
      assert.ok(!isNaN(Date.parse(r.body.at)), p);
    }
    assert.equal((await get('owner', `${B}/nothing-here`)).status, 404);
  });
});

describe('reveal', () => {
  it('shows hidden amounts only after the right password, with the same lockout as sign-in', async () => {
    resetSignInLimits();
    const wrong = await call('POST', `${B}/reveal`, { password: 'not-it' }, tokens.owner);
    assert.deepEqual([wrong.status, code(wrong)], [401, 'bad_password']);
    assert.equal((await call('POST', `${B}/reveal`, { password: PASSWORD }, tokens.owner)).status, 204);
    let last: Res | undefined;
    for (let i = 0; i < config.signIn.maxFailuresPerUser; i++) last = await call('POST', `${B}/reveal`, { password: `wrong-${i}` }, tokens.ca);
    assert.equal(last!.status, 429);
    assert.equal(code(last!), 'too_many_tries');
    assert.equal((await call('POST', `${B}/reveal`, { password: PASSWORD }, tokens.ca)).status, 429, 'locked even with the right password');
    assert.equal((await call('POST', `${B}/reveal`, { password: PASSWORD }, tokens.dmc)).status, 401);
    resetSignInLimits();
  });
});

describe('older store files', () => {
  it('a private store without the businesses gets an empty one in normal mode and the sample in demo mode; missing staff accounts are added', () => {
    const old = mkdtempSync(path.join(tmpdir(), 'aasiom-business-old-'));
    const write = () => {
      const { business: _b, ...rest } = pdb();
      writeFileSync(path.join(old, 'private.json'), JSON.stringify(rest));
      const off = db();
      writeFileSync(path.join(old, 'official.json'), JSON.stringify({ ...off, users: off.users.filter((u) => u.role !== 'ROLE-14') }));
    };
    try {
      write();
      config.demoMode = false;
      initStores(old);
      assert.deepEqual([biz().entities.length, biz().people.map((p) => p.id), biz().accounts.length], [0, ['U-11'], 17]);
      assert.deepEqual(db().users.filter((u) => u.role === 'ROLE-14').map((u) => u.id), ['U-13', 'U-14', 'U-15', 'U-16']);
      initStores(dir); write();
      config.demoMode = true;
      initStores(old);
      assert.equal(biz().entities.length, 5);
    } finally {
      config.demoMode = true;
      initStores(dir);
      rmSync(old, { recursive: true, force: true });
    }
  });
});
