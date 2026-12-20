/**
 * Officer's screens API: Today summary, Cases and public city notices.
 * Same pattern as services/api.ts: each method names the REST endpoint and a mock that runs on the synthetic data.
 * When VITE_API_BASE_URL is set only the server path runs; there is no fallback to demo data.
 *
 * The mock mirrors the server's rules by calling the same shared modules (src/shared/*).
 */
import type { RoleId, Task } from '@/types';
import type {
  CaseAction, CaseActionRecord, CaseDecisionResult, CaseDetail, CaseRequestCheck, CaseSummary, CityNotice,
  CityNoticesResponse, NoticeSource, PublicNotice, ReturnedCase, TodaySummary,
} from '@/shared/officeTypes';
import { buildTodaySummary, byUrgency, checkDecision, checkResubmit, toCaseDetail, toCaseSummary, toReturnedCase } from '@/shared/caseRules';
import { cleanTranslations, validateNoticeInput } from '@/shared/cityNotices';
import { db } from '@/data/mockDb';
import { ApiError } from './http';
import { apiInternals } from './api';

const { call, audit, notify, actor } = apiInternals;

/** Random id for idempotent requests. Works on plain-http office LANs too (no secure-context requirement). */
export function newRequestId(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return `req-${Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')}`;
}

/** True when the request never got an HTTP answer (connection lost, server unreachable). */
export const isNetworkFailure = (e: unknown) => !(e instanceof ApiError);

// ───────────── mock helpers (only used while no server is configured) ─────────────
function fail(status: number, message: string, details?: unknown): never { throw new ApiError(status, message, details); }
const role = (): RoleId => actor().role;
function mockCanDecide() { return role() === 'ROLE-01' || (role() === 'ROLE-02' && db.absence.active && !!db.absence.delegationRecord); }
function mockScope(): ((t: Task) => boolean) | null {
  const u = db.users.find((x) => x.role === role() && x.status === 'active');
  if (!u) return null;
  if (u.role === 'ROLE-05') { const w = u.scope.replace(/^Ward\s+/i, '').trim(); return (t) => t.ward === w || t.ownerPost.includes(w); }
  if (u.role === 'ROLE-06') { const d = u.scope.replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase(); return (t) => t.ownerPost.toLowerCase().includes(d); }
  return null;
}
function mustRole(...roles: RoleId[]) { if (!roles.includes(role())) fail(403, 'You are not permitted to do this'); }
const CASE_ROLES: RoleId[] = ['ROLE-01', 'ROLE-02', 'ROLE-05', 'ROLE-06'];
function mockTask(id: string): Task {
  mustRole(...CASE_ROLES);
  const t = db.tasks.find((x) => x.id === id);
  const scope = mockScope();
  if (!t || (scope && !scope(t))) fail(404, 'Case not found');
  return t;
}
const visibleTasks = () => { const s = mockScope(); return s ? db.tasks.filter(s) : db.tasks; };
function mockReplay(t: Task, requestId: string, action: CaseAction): CaseDecisionResult | null {
  const prior = db.caseActions.find((r) => r.requestId === requestId);
  if (!prior) return null;
  if (prior.caseId !== t.id || prior.action !== action) fail(409, 'This request was already used for a different action');
  return { case: toCaseDetail(t, role(), mockCanDecide()), replayed: true };
}
function mockLog(t: Task, requestId: string, action: CaseAction, reason?: string) {
  const rec: CaseActionRecord = { requestId, caseId: t.id, action, at: new Date().toISOString(), by: actor().name, role: role(), reason, resultStage: t.state };
  db.caseActions.unshift(rec);
}
const NOTICE_WRITERS: RoleId[] = ['ROLE-01', 'ROLE-02', 'ROLE-03'];
function mockNoticeInput(b: Record<string, unknown>) {
  const { errors, value } = validateNoticeInput(b, db.noticeSources.map((s) => s.id), db.wards.map((w) => w.id));
  if (Object.keys(errors).length) fail(422, `Check these fields: ${Object.keys(errors).join(', ')}`, errors);
  return value;
}
const nextNoticeId = () => `CN-${String(db.cityNotices.reduce((m, n) => Math.max(m, Number(/^CN-(\d+)$/.exec(n.id)?.[1] ?? 0)), 0) + 1).padStart(2, '0')}`;

export interface DecisionBody { action: 'approve' | 'return'; reason?: string; requestId: string; expectedStage: Task['state'] }
export interface ResubmitBody { note?: string; requestId: string; expectedStage: Task['state'] }
export type NoticeBody = Record<string, unknown> & { note?: string };

export const officeApi = {
  today: () => call<TodaySummary>({ method: 'GET', path: '/exec/today-summary' }, () => {
    mustRole('ROLE-01', 'ROLE-02');
    return buildTodaySummary({ calendar: db.calendar, tasks: db.tasks, decide: db.decide, emergency: db.emergency, notices: db.cityNotices });
  }),

  cases: {
    list: () => call<CaseSummary[]>({ method: 'GET', path: '/cases' }, () => { mustRole(...CASE_ROLES); return visibleTasks().map((t) => toCaseSummary(t)).sort(byUrgency); }),
    get: (id: string) => call<CaseDetail>({ method: 'GET', path: `/cases/${encodeURIComponent(id)}` }, () => toCaseDetail(mockTask(id), role(), mockCanDecide())),
    returned: () => call<ReturnedCase[]>({ method: 'GET', path: '/cases/returned' }, () => {
      mustRole(...CASE_ROLES);
      return visibleTasks().map(toReturnedCase).filter((x): x is ReturnedCase => x !== null).sort((a, b) => b.returnedAt.localeCompare(a.returnedAt));
    }),
    checkRequest: (id: string, requestId: string) => call<CaseRequestCheck>({ method: 'GET', path: `/cases/${encodeURIComponent(id)}/requests/${encodeURIComponent(requestId)}` }, () => {
      const t = mockTask(id);
      const prior = db.caseActions.find((r) => r.requestId === requestId && r.caseId === t.id);
      return prior ? { applied: true, action: prior.action, at: prior.at, stage: t.state } : { applied: false, stage: t.state };
    }),
    decide: (id: string, body: DecisionBody) => call<CaseDecisionResult>({ method: 'POST', path: `/cases/${encodeURIComponent(id)}/decision`, body }, () => {
      mustRole('ROLE-01', 'ROLE-02');
      const t = mockTask(id);
      if (!mockCanDecide()) fail(403, 'Only the executive (or a written delegate) can decide this');
      const prior = mockReplay(t, body.requestId, body.action);
      if (prior) return prior;
      const problem = checkDecision(t, body.action, body.reason, body.expectedStage);
      if (problem) fail(problem.status, problem.message);
      const at = new Date().toISOString();
      const reason = body.action === 'return' ? body.reason!.trim().slice(0, 500) : undefined;
      if (body.action === 'approve') {
        t.state = 'verified';
        t.history.push({ state: 'verified', at, by: actor().name, note: 'Approved' });
        db.decide.filter((d) => d.refId === t.id && d.status === 'pending').forEach((d) => (d.status = 'approved'));
      } else {
        t.state = 'reopened';
        t.history.push({ state: 'reopened', at, by: actor().name, note: reason });
        db.decide.filter((d) => d.refId === t.id && d.status === 'pending').forEach((d) => (d.status = 'rejected'));
        notify({ tier: 'normal', title: `Returned by officer: ${t.title}`, body: reason, category: 'task', link: '/pa' });
      }
      mockLog(t, body.requestId, body.action, reason);
      audit(`case.${body.action}`, `${t.id}${reason ? ` — ${reason}` : ''}`);
      return { case: toCaseDetail(t, role(), mockCanDecide()), replayed: false };
    }),
    resubmit: (id: string, body: ResubmitBody) => call<CaseDecisionResult>({ method: 'POST', path: `/cases/${encodeURIComponent(id)}/resubmit`, body }, () => {
      mustRole('ROLE-02', 'ROLE-05', 'ROLE-06');
      const t = mockTask(id);
      const prior = mockReplay(t, body.requestId, 'resubmit');
      if (prior) return prior;
      const problem = checkResubmit(t, body.expectedStage);
      if (problem) fail(problem.status, problem.message);
      const at = new Date().toISOString();
      const note = body.note?.trim() ? body.note.trim().slice(0, 500) : undefined;
      t.history.push({ state: 'in-progress', at, by: actor().name, note: 'Taken up again after return' });
      t.history.push({ state: 'submitted', at, by: actor().name, ...(note ? { note } : {}) });
      t.state = 'submitted';
      if (!db.decide.some((d) => d.refId === t.id && d.status === 'pending')) {
        db.decide.unshift({ id: `D-${Date.now().toString(36).toUpperCase()}`, type: 'verification', title: 'Task verification', subtitle: `${t.title} — resubmitted after return`, createdAt: at, sources: [t.id], refId: t.id, status: 'pending' });
      }
      notify({ tier: 'normal', title: `Resubmitted for your decision: ${t.title}`, body: note, category: 'decide', link: `/exec/cases/${t.id}` });
      mockLog(t, body.requestId, 'resubmit', note);
      audit('case.resubmit', `${t.id}${note ? ` — ${note}` : ''}`);
      return { case: toCaseDetail(t, role(), mockCanDecide()), replayed: false };
    }),
  },

  notices: {
    /** Public: no sign-in needed. */
    list: () => call<CityNoticesResponse>({ method: 'GET', path: '/public/city-notices' }, () => ({
      generatedAt: new Date().toISOString(),
      notices: [...db.cityNotices].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
      sources: db.noticeSources,
      wardIds: db.wards.map((w) => w.id),
    })),
    create: (b: NoticeBody) => call<PublicNotice>({ method: 'POST', path: '/city-notices', body: b }, () => {
      mustRole(...NOTICE_WRITERS);
      const v = mockNoticeInput(b);
      const s = db.noticeSources.find((x) => x.id === v.sourceId)!;
      const at = new Date().toISOString();
      const n: CityNotice = { id: nextNoticeId(), ...v, sourceName: s.name, sourceUrl: s.url, sourceLanguage: s.language, demo: s.demo, publishedAt: at, status: 'active', history: [{ at, change: 'entered' }], translations: cleanTranslations(b.translations, s.language), enteredBy: 'office', updatedAt: at };
      db.cityNotices.unshift(n);
      s.lastSuccessAt = at; s.available = true;
      audit('notice.create', `${n.id} — ${n.title}`);
      return n;
    }),
    correct: (id: string, b: NoticeBody) => call<PublicNotice>({ method: 'POST', path: `/city-notices/${encodeURIComponent(id)}/correct`, body: b }, () => {
      mustRole(...NOTICE_WRITERS);
      const n = db.cityNotices.find((x) => x.id === id); if (!n) fail(404, 'Notice not found');
      if (n.status === 'withdrawn') fail(409, 'A withdrawn notice cannot be corrected. Enter a new notice instead.');
      if (!String(b.note ?? '').trim()) fail(422, 'Missing required field(s): note', { note: 'Required' });
      const v = mockNoticeInput({ ...b, sourceId: n.sourceId });
      const at = new Date().toISOString();
      const note = String(b.note).trim().slice(0, 500);
      n.history.push({ at, change: 'corrected', note, previous: { title: n.title, summary: n.summary, severity: n.severity, area: n.area, wards: [...n.wards] } });
      Object.assign(n, { title: v.title, summary: v.summary, kind: v.kind, severity: v.severity, area: v.area, wards: v.wards, eventStart: v.eventStart, eventEnd: v.eventEnd, expiresAt: v.expiresAt, status: 'corrected', correctionNote: note, updatedAt: at });
      n.translations = n.translations.map((t) => ({ ...t, heldForReview: true }));
      audit('notice.correct', `${n.id} — ${note}`);
      return n;
    }),
    withdraw: (id: string, note: string) => call<PublicNotice>({ method: 'POST', path: `/city-notices/${encodeURIComponent(id)}/withdraw`, body: { note } }, () => {
      mustRole(...NOTICE_WRITERS);
      const n = db.cityNotices.find((x) => x.id === id); if (!n) fail(404, 'Notice not found');
      if (n.status === 'withdrawn') fail(409, 'This notice is already withdrawn');
      if (!note.trim()) fail(422, 'Missing required field(s): note', { note: 'Required' });
      const at = new Date().toISOString();
      n.history.push({ at, change: 'withdrawn', note: note.trim() });
      Object.assign(n, { status: 'withdrawn', correctionNote: note.trim(), updatedAt: at });
      audit('notice.withdraw', `${n.id} — ${note.trim()}`);
      return n;
    }),
    setSourceAvailable: (id: string, available: boolean) => call<NoticeSource>({ method: 'POST', path: `/city-notices/sources/${encodeURIComponent(id)}/availability`, body: { available } }, () => {
      mustRole(...NOTICE_WRITERS);
      const s = db.noticeSources.find((x) => x.id === id); if (!s) fail(404, 'Source not found');
      s.available = available;
      if (available) s.lastSuccessAt = new Date().toISOString();
      audit('notice.source_availability', `${s.id} → ${available ? 'available' : 'unavailable'}`);
      return s;
    }),
  },
};

export const NOTICE_WRITER_ROLES = NOTICE_WRITERS;
