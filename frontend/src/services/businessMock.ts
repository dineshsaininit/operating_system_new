/**
 * Screen preview with no server: the same shared rules on sample data kept in memory only.
 * Nothing here is written to localStorage or sessionStorage; a reload starts from the sample again.
 * Loaded only while no server is configured.
 */
import type { Business, Person } from '@/shared/business/types';
import { act } from '@/shared/business/actions';
import { RuleError, can, dueLeft, mumbaiDay, refuse } from '@/shared/business/rules';
import { viewAccess, viewBank, viewBillboard, viewCivil, viewMe, viewProperty, viewWaiting } from '@/shared/business/views';
import { createBusinessSeed } from '@/shared/business/seed';
import { buildReport } from '@/shared/business/report';
import { db } from '@/data/mockDb';
import { ApiError } from './http';
import { apiInternals } from './api';

let mockState: Business | null = null;
let seq = 0;
let revealFails: number[] = [];
const state = () => (mockState ??= createBusinessSeed(mumbaiDay()));
const now = () => new Date().toISOString();

function person(): Person {
  const a = apiInternals.actor();
  const user = db.users.find((u) => u.name === a.name && u.role === a.role && u.status === 'active');
  const p = user && state().people.find((x) => x.id === user.id);
  return p ?? refuse(404, 'not_found');
}
/** A rule refusal becomes the same error the server sends: {message, details:{code}}. */
function rules<T>(fn: () => T): T {
  try { return fn(); } catch (e) {
    if (e instanceof RuleError) throw new ApiError(e.status, e.code, { code: e.code });
    throw e;
  }
}
const withAt = <T>(fn: () => T) => rules(() => ({ ...fn(), at: now() }));

export const me = () => withAt(() => viewMe(state(), person()));
export const waiting = () => withAt(() => ({ items: viewWaiting(state(), person(), mumbaiDay()) }));
export const civil = (entity: string) => withAt(() => viewCivil(state(), person(), entity));
export const billboard = (entity: string) => withAt(() => viewBillboard(state(), person(), entity, mumbaiDay()));
export const property = (entities: string[]) => withAt(() => viewProperty(state(), person(), entities, mumbaiDay()));
export const bank = (entity: string) => withAt(() => viewBank(state(), person(), entity, mumbaiDay()));
export const access = () => withAt(() => viewAccess(state(), person()));
export const summary = (entity: string, from: string, to: string) => withAt(() => {
  const s = state();
  if (!can(s, person(), entity, 'books')) refuse(404, 'not_found');
  return buildReport(s, entity, from, to, now());
});
export const obligations = (entity: string) => withAt(() => {
  const s = state();
  if (!can(s, person(), entity, 'books')) refuse(404, 'not_found');
  const projects = new Set(s.projects.filter((x) => x.entity === entity).map((x) => x.id));
  const today = mumbaiDay();
  // Same shape as the server's /entities/:id/obligations.
  return {
    dues: s.dues.filter((d) => d.entity === entity && dueLeft(d) > 0).sort((a, b) => a.dueOn.localeCompare(b.dueOn)).map((d) => ({ id: d.id, asset: d.asset, kind: d.kind, period: d.period, dueOn: d.dueOn, left: dueLeft(d), late: d.dueOn < today })),
    bills: s.bills.filter((b) => projects.has(b.project) && !['paid', 'rejected'].includes(b.status)).sort((a, b) => a.date.localeCompare(b.date)).map((b) => ({ id: b.id, invoiceNo: b.invoiceNo, payee: s.vendors.find((v) => v.id === b.vendor)?.name ?? '', date: b.date, amount: b.amount, status: b.status })),
    entries: s.firmEntries.filter((e) => e.entity === entity && !e.paidOn && (e.kind === 'landlord' || e.kind === 'commission')).map((e) => ({ id: e.id, kind: e.kind, period: e.period, amount: e.amount })),
  };
});
export const action = (name: string, body: Record<string, unknown>) => rules(() => {
  const ctx = { person: person(), today: mumbaiDay(), now: now(), uid: (prefix: string) => `${prefix}-M${String(++seq).padStart(4, '0')}` };
  const r = act(state(), name, body, ctx);
  mockState = r.state;
  return { result: r.result, repeated: r.repeated };
});
/** Accepts any password, like the mock sign-in. Five wrong tries in five minutes wait. */
export function reveal(password: string) {
  const t = Date.now();
  revealFails = revealFails.filter((x) => t - x < 5 * 60_000);
  if (revealFails.length >= 5) throw new ApiError(429, 'too_many_tries', { code: 'too_many_tries' });
  if (!password) { revealFails.push(t); throw new ApiError(401, 'bad_password', { code: 'bad_password' }); }
}
