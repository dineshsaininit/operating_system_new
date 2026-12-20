/**
 * Cases: the officer's view of the commitment ledger, plus the Today summary.
 *
 * Decisions are idempotent. Every decision or resubmission carries a client-generated requestId:
 *  - a repeat of the same requestId returns the stored outcome and changes nothing (replayed: true);
 *  - a different request against a case that already moved is refused with 409 (expectedStage check).
 * So a decision whose response was lost on the network can be re-checked and safely resent.
 */
import { Router, type Request } from 'express';
import type { Task } from '../../../frontend/src/types/index.js';
import type { CaseAction, CaseActionRecord } from '../../../frontend/src/shared/officeTypes.js';
import { buildTodaySummary, byUrgency, checkDecision, checkResubmit, toCaseDetail, toCaseSummary, toReturnedCase } from '../../../frontend/src/shared/caseRules.js';
import { audit } from '../audit.js';
import { R, actorOf, allow, deny, roleOf } from '../auth.js';
import { addDecide, find, notify, officerScope, recordApproval, resolveDecide } from '../domain.js';
import { fail } from '../errors.js';
import { db } from '../store.js';
import { now } from '../util.js';
import { officeData, scopedNotification } from '../officeData.js';

export const cases = Router();
const CASE_ROLES = [...R.EXEC_PA, ...R.OFFICERS];
const RESUBMIT_ROLES = ['ROLE-02', ...R.OFFICERS] as const;
const REQUEST_ID = /^[A-Za-z0-9_-]{8,80}$/;

/** The executive decides; the PA only under a written delegation while absence mode is on (BR-049). */
function canDecide(req: Request): boolean {
  const role = roleOf(req);
  const a = db().absence;
  return role === 'ROLE-01' || (role === 'ROLE-02' && a.active && !!a.delegationRecord);
}

/** Officers only see their own ward / department; anything else is a 404 so nothing leaks. */
function scopedTask(req: Request, id: string | string[]): Task {
  const t = find(db().tasks, id, 'Case');
  const scope = officerScope(req);
  if (scope && !scope(t)) { audit(actorOf(req), 'read.denied', `case ${String(id)}`, 'denied'); fail(404, 'Case not found'); }
  return t;
}

function requestIdOf(body: Record<string, unknown> | undefined): string {
  const id = body?.requestId;
  if (typeof id !== 'string' || !REQUEST_ID.test(id)) fail(422, 'requestId is required (8–80 letters, digits, - or _)', { requestId: 'Required' });
  return id;
}

/** Returns the earlier outcome for a repeated requestId, or null when the request is new. */
function replay(req: Request, t: Task, requestId: string, action: CaseAction) {
  const prior = officeData().caseActions.find((r) => r.requestId === requestId);
  if (!prior) return null;
  if (prior.caseId !== t.id || prior.action !== action) fail(409, 'This request was already used for a different action');
  audit(actorOf(req), 'case.request_replayed', `${t.id} ${action} (${requestId})`);
  return { case: toCaseDetail(t, roleOf(req), canDecide(req)), replayed: true };
}

function logAction(req: Request, t: Task, requestId: string, action: CaseAction, reason?: string) {
  const rec: CaseActionRecord = { requestId, caseId: t.id, action, at: now(), by: actorOf(req).name, role: roleOf(req), reason, resultStage: t.state };
  const log = officeData().caseActions;
  log.unshift(rec);
  if (log.length > 2000) log.length = 2000;
}

// ───────────── Today ─────────────
cases.get('/exec/today-summary', allow(...R.EXEC_PA), (_req, res) => {
  const d = officeData();
  res.json(buildTodaySummary({ calendar: d.calendar, tasks: d.tasks, decide: d.decide, emergency: d.emergency, notices: d.cityNotices }));
});

// ───────────── Cases ─────────────
cases.get('/cases', allow(...CASE_ROLES), (req, res) => {
  const scope = officerScope(req);
  const list = (scope ? db().tasks.filter(scope) : db().tasks).map((t) => toCaseSummary(t)).sort(byUrgency);
  res.json(list);
});

/** PA console: cases the executive returned that are still waiting to be resubmitted. */
cases.get('/cases/returned', allow(...CASE_ROLES), (req, res) => {
  const scope = officerScope(req);
  const list = (scope ? db().tasks.filter(scope) : db().tasks).map(toReturnedCase).filter((x) => x !== null)
    .sort((a, b) => b.returnedAt.localeCompare(a.returnedAt));
  res.json(list);
});

cases.get('/cases/:id', allow(...CASE_ROLES), (req, res) => {
  res.json(toCaseDetail(scopedTask(req, req.params.id), roleOf(req), canDecide(req)));
});

/** "Status unknown" re-check: did the server apply this request? */
cases.get('/cases/:id/requests/:requestId', allow(...CASE_ROLES), (req, res) => {
  const t = scopedTask(req, req.params.id);
  const prior = officeData().caseActions.find((r) => r.requestId === String(req.params.requestId) && r.caseId === t.id);
  res.json(prior ? { applied: true, action: prior.action, at: prior.at, stage: t.state } : { applied: false, stage: t.state });
});

cases.post('/cases/:id/decision', allow(...R.EXEC_PA), (req, res) => {
  const t = scopedTask(req, req.params.id);
  const b = req.body ?? {};
  if (!canDecide(req)) deny(req, `case ${t.id} decision`, 'Only the executive (or a written delegate) can decide this');
  const requestId = requestIdOf(b);
  const action = b.action as CaseAction;
  const prior = replay(req, t, requestId, action);
  if (prior) { res.json(prior); return; }

  const problem = checkDecision(t, action, b.reason, b.expectedStage);
  if (problem) {
    if (problem.status === 409) audit(actorOf(req), 'case.decision_rejected', `${t.id} ${action} — ${problem.message}`, 'error');
    fail(problem.status, problem.message);
  }
  const reason = action === 'return' ? String(b.reason).trim().slice(0, 500) : undefined;
  recordApproval(req, 'case', t.id, action === 'approve' ? 'approved' : 'rejected', { reason });

  const actor = actorOf(req);
  if (action === 'approve') {
    t.state = 'verified';
    t.history.push({ state: 'verified', at: now(), by: actor.name, note: 'Approved' });
    resolveDecide(t.id, 'approved');
  } else {
    t.state = 'reopened';
    t.history.push({ state: 'reopened', at: now(), by: actor.name, note: reason });
    resolveDecide(t.id, 'rejected');
    notify({ tier: 'normal', title: `Returned by officer: ${t.title}`, body: reason, category: 'task', link: '/pa', audience: ['ROLE-02'] });
    notify(scopedNotification({ tier: 'normal', title: `Case returned to you: ${t.title}`, body: reason, category: 'task', link: '/gov/my-tasks', audience: [...R.OFFICERS] }, t.id));
  }
  logAction(req, t, requestId, action, reason);
  audit(actor, `case.${action}`, `${t.id}${reason ? ` — ${reason}` : ''}`);
  res.json({ case: toCaseDetail(t, roleOf(req), canDecide(req)), replayed: false });
});

cases.post('/cases/:id/resubmit', allow(...RESUBMIT_ROLES), (req, res) => {
  const t = scopedTask(req, req.params.id);
  const b = req.body ?? {};
  const requestId = requestIdOf(b);
  const prior = replay(req, t, requestId, 'resubmit');
  if (prior) { res.json(prior); return; }
  const problem = checkResubmit(t, b.expectedStage);
  if (problem) fail(problem.status, problem.message);

  const note = typeof b.note === 'string' && b.note.trim() ? b.note.trim().slice(0, 500) : undefined;
  const actor = actorOf(req);
  const at = now();
  t.history.push({ state: 'in-progress', at, by: actor.name, note: 'Taken up again after return' });
  t.history.push({ state: 'submitted', at, by: actor.name, ...(note ? { note } : {}) });
  t.state = 'submitted';
  if (!db().decide.some((d) => d.refId === t.id && d.status === 'pending')) {
    addDecide({ type: 'verification', title: 'Task verification', subtitle: `${t.title} — resubmitted after return`, sources: [t.id], refId: t.id });
  }
  notify({ tier: 'normal', title: `Resubmitted for your decision: ${t.title}`, body: note, category: 'decide', link: `/exec/cases/${t.id}`, audience: ['ROLE-01', 'ROLE-02'] });
  logAction(req, t, requestId, 'resubmit', note);
  audit(actor, 'case.resubmit', `${t.id}${note ? ` — ${note}` : ''}`);
  res.json({ case: toCaseDetail(t, roleOf(req), canDecide(req)), replayed: false });
});
