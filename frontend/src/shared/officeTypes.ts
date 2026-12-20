/**
 * Types for the officer's screens: Cases (a view over tasks), the Today summary and public city notices.
 * Shared by the frontend (mock + server paths) and the backend. Keep this file free of runtime imports.
 */
import type { CalendarEvent, Lang, RoleId, TaskHistory, TaskState } from '../types/index.js';

// ───────────────────────────── Cases ─────────────────────────────
/** Status in words. Precedence: needs-decision > returned > overdue > waiting; closed is terminal. */
export type CaseStatus = 'needs-decision' | 'returned' | 'overdue' | 'waiting' | 'closed';
export type CaseAction = 'approve' | 'return' | 'resubmit';

export interface CaseReturn { reason: string; at: string; by: string }

export interface CaseSummary {
  id: string;
  title: string;
  source: string;
  sourceRef?: string;
  responsibleOfficer: string;
  department: string;
  ward?: string;
  due: string;
  stage: TaskState;
  status: CaseStatus;
  needsDecision: boolean;
  overdue: boolean;
  dueToday: boolean;
  priority: 'high' | 'normal' | 'low';
  escalated: boolean;
  evidence: number;
  urgency: number;
  /** Set while a case is with the responsible officer after the executive returned it. */
  lastReturn?: CaseReturn;
  updatedAt: string;
}

export interface CaseDetail extends CaseSummary {
  history: TaskHistory[];
  notes?: string;
  verificationRequired: boolean;
  /** Next actions the signed-in role may take now. Computed on the server. */
  actions: CaseAction[];
}

/** Idempotency log: one row per decision request the server applied. */
export interface CaseActionRecord {
  requestId: string;
  caseId: string;
  action: CaseAction;
  at: string;
  by: string;
  role: RoleId;
  reason?: string;
  resultStage: TaskState;
}

export interface CaseDecisionResult { case: CaseDetail; replayed: boolean }
export interface CaseRequestCheck { applied: boolean; action?: CaseAction; at?: string; stage: TaskState }

export interface ReturnedCase {
  id: string;
  title: string;
  responsibleOfficer: string;
  ward?: string;
  reason: string;
  returnedAt: string;
  returnedBy: string;
  stage: TaskState;
}

// ───────────────────────────── Today ─────────────────────────────
export interface TodayDecision {
  id: string;
  kind: 'verification' | 'appointment' | 'draft' | 'minutes' | 'extension' | 'emergency-message';
  title: string;
  subtitle: string;
  urgency: number;
  /** Where one tap takes the officer. */
  link: string;
  caseId?: string;
  overdue: boolean;
}

export interface TodaySummary {
  generatedAt: string;
  emergency: { title: string; kind?: string; declaredAt?: string } | null;
  nextAppointment: Pick<CalendarEvent, 'id' | 'title' | 'type' | 'start' | 'end' | 'location' | 'meetingId' | 'briefReady'> | null;
  decisions: { total: number; top: TodayDecision[] };
  cases: { open: number; overdue: number; dueToday: number; mostUrgent: Pick<CaseSummary, 'id' | 'title' | 'status' | 'responsibleOfficer' | 'due'> | null };
  severeWarning: PublicNotice | null;
}

// ───────────────────────────── City notices (public collection) ─────────────────────────────
export type NoticeKind = 'warning' | 'official-notice' | 'news';
export type NoticeSeverity = 'severe' | 'moderate' | 'info';
export type NoticeStatus = 'active' | 'corrected' | 'withdrawn';
export type NoticeArea = 'wards' | 'citywide' | 'unknown';

export interface NoticeTranslation { lang: Lang; title: string; summary: string; heldForReview: boolean }

/** Earlier wording kept when a notice is corrected or withdrawn. Never names a person. */
export interface NoticeRevision {
  at: string;
  change: 'entered' | 'corrected' | 'withdrawn';
  note?: string;
  previous?: { title: string; summary: string; severity: NoticeSeverity; area: NoticeArea; wards: string[] };
}

export interface CityNotice {
  id: string;
  title: string;
  summary: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  sourceLanguage: Lang;
  demo: boolean;
  kind: NoticeKind;
  severity: NoticeSeverity;
  publishedAt: string;
  eventStart?: string;
  eventEnd?: string;
  expiresAt?: string;
  area: NoticeArea;
  wards: string[];
  status: NoticeStatus;
  correctionNote?: string;
  history: NoticeRevision[];
  translations: NoticeTranslation[];
  /** No automatic fetching exists: every notice is entered by the office. */
  enteredBy: 'office';
  updatedAt: string;
}

/** The public shape is exactly the stored shape: the collection never holds case or person data. */
export type PublicNotice = CityNotice;

export interface NoticeSource {
  id: string;
  name: string;
  url: string;
  language: Lang;
  demo: boolean;
  /** Last time the office successfully checked and entered from this source. */
  lastSuccessAt?: string;
  available: boolean;
}

export interface CityNoticesResponse {
  generatedAt: string;
  notices: PublicNotice[];
  sources: NoticeSource[];
  wardIds: string[];
}

export interface NoticeInput {
  title: string;
  summary: string;
  sourceId: string;
  kind: NoticeKind;
  severity: NoticeSeverity;
  area: NoticeArea;
  wards: string[];
  eventStart?: string;
  eventEnd?: string;
  expiresAt?: string;
}
