/**
 * Case rules shared by the backend and the frontend mock, so both paths rank, label and permit exactly the same way.
 * A "case" is the officer's view of a task in the commitment ledger. Pure functions only: no DOM, no Node, no aliases.
 */
import type { CalendarEvent, DecideItem, Emergency, RoleId, Task, TaskState } from '../types/index.js';
import type { CaseAction, CaseDetail, CaseReturn, CaseSummary, CityNotice, ReturnedCase, TodayDecision, TodaySummary } from './officeTypes.js';
import { pickSevereWarning } from './cityNotices.js';

export const CLOSED_STAGES: TaskState[] = ['verified', 'closed', 'cancelled'];
export const isClosedStage = (s: TaskState) => CLOSED_STAGES.includes(s);

const DAY = 86_400_000;
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

/** Department from the responsible post (tasks carry the post, not a department field). */
export function departmentOf(ownerPost: string): string {
  const p = ownerPost.toLowerCase();
  if (/roads?\b/.test(p)) return 'Roads';
  if (/\bswd\b|storm water/.test(p)) return 'Storm water drains';
  if (/water/.test(p)) return 'Water supply';
  if (/garden|tree/.test(p)) return 'Gardens and trees';
  if (/\bswm\b|solid waste/.test(p)) return 'Solid waste';
  if (/health|\bmoh\b|medical/.test(p)) return 'Health';
  if (/disaster/.test(p)) return 'Disaster management';
  if (/^pa\b|\bpa\b/.test(p)) return 'Office of the DMC';
  if (/ward|\bae\b|\bje\b|nodal/.test(p)) return 'Ward office';
  return 'Other';
}

/** The return reason that is still open (the task is back with its officer and not yet resubmitted). */
export function openReturn(t: Task): CaseReturn | undefined {
  if (t.state !== 'reopened') return undefined;
  for (let i = t.history.length - 1; i >= 0; i--) {
    const h = t.history[i];
    if (h.state === 'reopened') return { reason: h.note ?? '', at: h.at, by: h.by };
  }
  return undefined;
}

export function toCaseSummary(t: Task, now = new Date()): CaseSummary {
  const closed = isClosedStage(t.state);
  const due = t.due ? new Date(t.due) : null;
  const today0 = startOfDay(now);
  const overdue = !closed && !!due && due < today0;
  const dueToday = !closed && !!due && !overdue && due < new Date(today0.getTime() + DAY);
  const needsDecision = t.state === 'submitted';
  const ret = openReturn(t);
  const status = closed ? 'closed' : needsDecision ? 'needs-decision' : ret ? 'returned' : overdue ? 'overdue' : 'waiting';

  let urgency = 0;
  if (!closed) {
    if (needsDecision) urgency += 40;
    if (overdue) urgency += 30 + Math.min(20, Math.floor((today0.getTime() - due!.getTime()) / DAY) * 2);
    else if (dueToday) urgency += 20;
    if (t.priority === 'high') urgency += 15;
    if (t.priority === 'low') urgency -= 5;
    if (t.escalated) urgency += 10;
    if (ret) urgency += 5;
  }

  return {
    id: t.id,
    title: t.title,
    source: t.source,
    sourceRef: t.sourceRef,
    responsibleOfficer: t.ownerPost || '—',
    department: departmentOf(t.ownerPost || ''),
    ward: t.ward,
    due: t.due,
    stage: t.state,
    status,
    needsDecision,
    overdue,
    dueToday,
    priority: t.priority,
    escalated: !!t.escalated,
    evidence: t.evidence,
    urgency,
    lastReturn: ret,
    updatedAt: t.history[t.history.length - 1]?.at ?? t.createdAt,
  };
}

export const byUrgency = (a: CaseSummary, b: CaseSummary) => b.urgency - a.urgency || (a.due || '').localeCompare(b.due || '');

/**
 * Permitted next actions for a role. `canDecide` is true for the executive, or for the PA acting under a written
 * delegation (the server works this out; the UI only shows what it is told).
 */
export function caseActionsFor(role: RoleId, t: Task, canDecide: boolean): CaseAction[] {
  const out: CaseAction[] = [];
  if (canDecide && t.state === 'submitted') out.push('approve', 'return');
  if (t.state === 'reopened' && ['ROLE-02', 'ROLE-05', 'ROLE-06'].includes(role)) out.push('resubmit');
  return out;
}

export function toCaseDetail(t: Task, role: RoleId, canDecide: boolean, now = new Date()): CaseDetail {
  return { ...toCaseSummary(t, now), history: t.history, notes: t.notes, verificationRequired: t.verificationRequired, actions: caseActionsFor(role, t, canDecide) };
}

export function toReturnedCase(t: Task): ReturnedCase | null {
  const r = openReturn(t);
  if (!r) return null;
  return { id: t.id, title: t.title, responsibleOfficer: t.ownerPost, ward: t.ward, reason: r.reason, returnedAt: r.at, returnedBy: r.by, stage: t.state };
}

/** Validation shared by server and mock. Returns an error message or null. */
export function checkDecision(t: Task, action: string, reason: unknown, expectedStage: unknown): { status: number; message: string } | null {
  if (action !== 'approve' && action !== 'return') return { status: 422, message: 'action must be approve or return' };
  if (action === 'return' && (typeof reason !== 'string' || reason.trim().length < 3)) return { status: 422, message: 'A reason is required to return a case' };
  if (expectedStage !== undefined && expectedStage !== t.state) return { status: 409, message: 'This case has changed since you opened it. Reload and check before deciding.' };
  if (t.state !== 'submitted') return { status: 409, message: 'This case is not waiting for a decision' };
  return null;
}

export function checkResubmit(t: Task, expectedStage: unknown): { status: number; message: string } | null {
  if (expectedStage !== undefined && expectedStage !== t.state) return { status: 409, message: 'This case has changed since you opened it. Reload and check.' };
  if (t.state !== 'reopened') return { status: 409, message: 'Only a returned case can be resubmitted' };
  return null;
}

// ───────────────────────────── Today ─────────────────────────────
function decisionOf(d: DecideItem, tasks: Map<string, Task>, now: Date): TodayDecision {
  const ageDays = Math.max(0, Math.floor((now.getTime() - new Date(d.createdAt).getTime()) / DAY));
  const t = tasks.get(d.refId);
  const c = t ? toCaseSummary(t, now) : null;
  let urgency: number;
  switch (d.type) {
    case 'emergency-message': urgency = 100; break;
    case 'verification': urgency = 10 + (c?.urgency ?? 40); break;
    case 'extension': urgency = 30 + (c?.overdue ? 20 : 0); break;
    case 'appointment': urgency = 25 + Math.min(30, ageDays * 3); break;
    case 'minutes': urgency = 20 + Math.min(20, ageDays * 2); break;
    default: urgency = 15 + Math.min(20, ageDays * 2);
  }
  const isCase = d.type === 'verification' && !!t;
  return {
    id: d.id,
    kind: d.type,
    title: isCase ? t!.title : d.subtitle || d.title,
    subtitle: isCase ? t!.ownerPost : d.title,
    urgency,
    link: isCase ? `/exec/cases/${t!.id}` : d.type === 'appointment' ? `/exec/appointment/${d.refId}` : '/exec/decide',
    caseId: isCase ? t!.id : undefined,
    overdue: !!c?.overdue,
  };
}

export function buildTodaySummary(input: {
  calendar: CalendarEvent[]; tasks: Task[]; decide: DecideItem[]; emergency: Emergency; notices: CityNotice[]; now?: Date;
}): TodaySummary {
  const now = input.now ?? new Date();
  const taskMap = new Map(input.tasks.map((t) => [t.id, t]));
  const decisions = input.decide
    .filter((d) => d.status === 'pending')
    .map((d) => decisionOf(d, taskMap, now))
    .sort((a, b) => b.urgency - a.urgency);
  const open = input.tasks.filter((t) => !isClosedStage(t.state)).map((t) => toCaseSummary(t, now)).sort(byUrgency);
  const next = input.calendar
    .filter((e) => e.status !== 'cancelled' && ['meeting', 'appointment', 'site-visit'].includes(e.type) && new Date(e.end) > now)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  const top = open[0];
  const em = input.emergency;
  return {
    generatedAt: now.toISOString(),
    emergency: em.active ? { title: em.title ?? 'Emergency', kind: em.kind, declaredAt: em.declaredAt } : null,
    nextAppointment: next ? { id: next.id, title: next.title, type: next.type, start: next.start, end: next.end, location: next.location, meetingId: next.meetingId, briefReady: next.briefReady } : null,
    decisions: { total: decisions.length, top: decisions.slice(0, 3) },
    cases: {
      open: open.length,
      overdue: open.filter((c) => c.overdue).length,
      dueToday: open.filter((c) => c.dueToday).length,
      mostUrgent: top ? { id: top.id, title: top.title, status: top.status, responsibleOfficer: top.responsibleOfficer, due: top.due } : null,
    },
    severeWarning: pickSevereWarning(input.notices, now),
  };
}
