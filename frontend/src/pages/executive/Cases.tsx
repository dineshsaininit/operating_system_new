/**
 * Cases: the commitment ledger seen as cases. List (search, filters, ward) and detail (facts, evidence,
 * full history, and only the next actions the server says this role may take).
 *
 * Sending a decision never shows success the server has not confirmed. If the connection breaks mid-send the
 * screen says "Status unknown", asks the server whether that exact request (same request id) was applied, and
 * only offers "Send again" once the server says it was not. The server refuses to apply a request id twice.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, CornerUpLeft, ExternalLink, History, Loader2, Paperclip, RefreshCw, Search } from 'lucide-react';
import { useApi } from '@/services/useApi';
import { officeApi, isNetworkFailure, newRequestId } from '@/services/officeApi';
import { ApiError } from '@/services/http';
import { useApp } from '@/store/AppContext';
import { canAccess } from '@/config/navigation';
import { Modal, Textarea } from '@/components/ui';
import type { StringKey } from '@/i18n/strings';
import type { CaseAction, CaseDetail as CaseDetailT, CaseSummary } from '@/shared/officeTypes';
import type { RoleId } from '@/types';
import { DemoNote, EmptyBlock, ErrorBlock, LastUpdated, LoadingBlock, PageTitle, fmtWhen, tapDanger, tapPrimary, tapSecondary, useT } from '@/components/officer';
import { cn } from '@/lib/utils';
import { tFront } from '@/i18n/frontStrings';

// ───────────────────────────── shared bits ─────────────────────────────
const FILTERS = ['all', 'decision', 'overdue', 'waiting', 'closed'] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, StringKey> = { all: 'filterAll', decision: 'filterDecision', overdue: 'filterOverdue', waiting: 'filterWaiting', closed: 'filterClosed' };
const matchesFilter = (c: CaseSummary, f: Filter) =>
  f === 'all' ? true
    : f === 'decision' ? c.needsDecision
      : f === 'overdue' ? c.overdue
        : f === 'waiting' ? c.status !== 'closed' && !c.needsDecision
          : c.status === 'closed';

const STATUS_TONE: Record<CaseSummary['status'], string> = {
  'needs-decision': 'border-blue-700/40 bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:text-blue-100',
  returned: 'border-amber-600/40 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100',
  overdue: 'border-red-700/40 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100',
  waiting: 'border-line bg-surface-2 text-ink',
  closed: 'border-line bg-surface-2 text-muted',
};

function statusKey(c: Pick<CaseSummary, 'status'>, mine: boolean): StringKey {
  if (c.status === 'needs-decision' && !mine) return 'caseStatus.needs-decision.other';
  return `caseStatus.${c.status}` as StringKey;
}

function StatusWords({ c, mine }: { c: Pick<CaseSummary, 'status'>; mine: boolean }) {
  const { t } = useT();
  return <span className={cn('inline-flex rounded-lg border px-2 py-0.5 text-sm font-semibold', STATUS_TONE[c.status])}>{t(statusKey(c, mine))}</span>;
}

function DueWords({ c }: { c: CaseSummary }) {
  const { t, f, lang } = useT();
  if (!c.due) return <span className="text-muted">{t('noDue')}</span>;
  const days = Math.floor((Date.now() - new Date(c.due).getTime()) / 86_400_000);
  return (
    <span className={cn(c.overdue && 'font-semibold text-danger')}>
      {f('dueOn', { date: fmtWhen(c.due, lang, { date: true, time: false }) })}
      {c.overdue && days >= 1 ? ` · ${days === 1 ? t('dayOverdue') : f('daysOverdue', { n: days })}` : ''}
    </span>
  );
}

/** Where "Open source" goes, if the signed-in role may open it. */
function sourceLink(c: Pick<CaseSummary, 'source' | 'sourceRef'>, role: RoleId): string | null {
  const ref = c.sourceRef ?? '';
  const to =
    c.source === 'Meeting' ? '/exec/meetings'
      : c.source === 'Visit' && /^AR-/.test(ref) ? `/exec/appointment/${encodeURIComponent(ref)}`
        : c.source === 'Document' ? '/exec/documents'
          : c.source === 'Inspection' ? '/gov/inspection'
            : c.source === 'Exception' ? '/gov/ward'
              : null;
  return to && canAccess(role, to) ? to : null;
}

const sourceWords = (t: (k: StringKey) => string, s: string) => (`source.${s}` in SOURCE_KEYS ? t(`source.${s}` as StringKey) : s);
const SOURCE_KEYS: Record<string, true> = { 'source.Meeting': true, 'source.Visit': true, 'source.Voice': true, 'source.Document': true, 'source.Inspection': true, 'source.Manual': true, 'source.Exception': true };

// ───────────────────────────── list ─────────────────────────────
/** With the "All" filter each case sits in exactly one group, in this order. */
const GROUPS = ['decision', 'overdue', 'others', 'closed'] as const;
const groupOf = (c: CaseSummary): (typeof GROUPS)[number] =>
  c.status === 'closed' ? 'closed' : c.needsDecision ? 'decision' : c.overdue ? 'overdue' : 'others';

/** "Assistant Engineer, Ward W3" → "AE", "JE Ward W1" → "JE". Small words and ward numbers are skipped. */
function initials(post: string) {
  const words = post.split(/[\s,()/]+/).filter((w) => /^[A-Za-z]/.test(w) && !/^(Ward|W\d+|of|to|and|the)$/i.test(w));
  if (!words.length) return '—';
  if (/^[A-Z]{2,3}$/.test(words[0])) return words[0].slice(0, 2);
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

function CaseInbox({ cases, mine, className }: { cases: CaseSummary[]; mine: boolean; className?: string }) {
  const { t, f, lang } = useT();
  return (
    <ul className={cn('divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface', className)}>
      {cases.map((c) => {
        const needsMe = mine && c.needsDecision;
        return (
          <li key={c.id}>
            <Link to={`/exec/cases/${encodeURIComponent(c.id)}`} className="flex min-h-14 gap-3 px-3 py-3.5 hover:bg-surface-2 sm:gap-4 sm:px-4">
              <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary" aria-hidden>{initials(c.responsibleOfficer)}</span>
              <span className="min-w-0 flex-1 sm:flex sm:items-start sm:gap-6">
                <span className="block min-w-0 flex-1">
                  <span className={cn('block break-words text-base text-ink', needsMe ? 'font-bold' : 'font-medium')}>
                    {needsMe && <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-primary align-[0.1em]" aria-hidden />}{c.title}
                  </span>
                  {needsMe
                    ? <span className="block text-sm font-semibold text-primary">{tFront('group.decision', lang)}</span>
                    : <span className={cn('block break-words text-sm', c.lastReturn ? 'text-ink' : 'text-muted')}>{c.lastReturn ? <><span className="font-semibold">{t('reasonLabel')}:</span> {c.lastReturn.reason}</> : t(statusKey(c, mine))}</span>}
                  <span className="block break-words text-sm text-muted">{c.responsibleOfficer}{c.ward ? ` · ${f('wardN', { w: c.ward })}` : ''}</span>
                </span>
                <span className="mt-1 block shrink-0 text-sm sm:mt-0.5 sm:max-w-[12rem] sm:text-right"><DueWords c={c} /></span>
              </span>
              <ChevronRight className="mt-2.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function CasesList() {
  const { t, f, lang } = useT();
  const { session } = useApp();
  const mine = session!.user.role === 'ROLE-01';
  const [params, setParams] = useSearchParams();
  const filter: Filter = (FILTERS as readonly string[]).includes(params.get('filter') ?? '') ? (params.get('filter') as Filter) : 'all';
  const ward = params.get('ward') ?? 'all';
  const [q, setQ] = useState('');
  const { data, loading, error, reload, lastUpdated } = useApi(() => officeApi.cases.list(), [], { pollMs: 60_000 });

  const setParam = (k: string, v: string, dflt: string) => {
    const next = new URLSearchParams(params);
    if (v === dflt) next.delete(k); else next.set(k, v);
    setParams(next, { replace: true });
  };
  const wards = useMemo(() => [...new Set((data ?? []).map((c) => c.ward).filter((w): w is string => !!w))].sort(), [data]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter((c) =>
      matchesFilter(c, filter) && (ward === 'all' || c.ward === ward) &&
      (!s || [c.id, c.title, c.responsibleOfficer, c.department, c.sourceRef ?? ''].join(' ').toLowerCase().includes(s)));
  }, [data, filter, ward, q]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((x) => [x, (data ?? []).filter((c) => matchesFilter(c, x)).length])) as Record<Filter, number>, [data]);

  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle title={t('cases')} subtitle={t('casesSubtitle')} right={<LastUpdated at={lastUpdated} error={error} onRetry={reload} />} />
      <DemoNote />

      <div className="mt-4 space-y-3">
        <div role="group" aria-label={t('filterBy')} className="flex flex-wrap gap-2">
          {FILTERS.map((x) => (
            <button key={x} type="button" aria-pressed={filter === x} onClick={() => setParam('filter', x, 'all')}
              className={cn('inline-flex min-h-12 items-center gap-2 rounded-xl border px-4 text-base font-semibold', filter === x ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink hover:bg-surface-2')}>
              {t(FILTER_LABEL[x])}{data && <span className={cn('tabular-nums', filter === x ? 'opacity-85' : 'text-muted')}>{counts[x]}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">{t('searchLabel')}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchCases')} className="input min-h-11 w-full pl-10 text-base" />
          </label>
          <label className="sm:w-56">
            <span className="sr-only">{t('fieldWards')}</span>
            <select value={ward} onChange={(e) => setParam('ward', e.target.value, 'all')} className="input min-h-11 w-full text-base">
              <option value="all">{t('allWards')}</option>
              {wards.map((w) => <option key={w} value={w}>{f('wardN', { w })}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-4">
        {loading && !data ? <LoadingBlock /> : !data ? <ErrorBlock error={error ?? new Error(t('errorTitle'))} onRetry={reload} /> :
          shown.length === 0 ? <EmptyBlock title={t('noCases')} hint={t('noCasesHint')} /> : filter !== 'all' ? (
            <CaseInbox cases={shown} mine={mine} />
          ) : (
            <div className="space-y-8">
              {GROUPS.map((g) => {
                const items = shown.filter((c) => groupOf(c) === g);
                if (!items.length) return null;
                const label = g === 'decision' && !mine ? t('caseStatus.needs-decision.other') : tFront(`group.${g}`, lang);
                return (
                  <section key={g} aria-labelledby={`cases-${g}`}>
                    <h2 id={`cases-${g}`} className="flex items-baseline gap-2 text-xl font-bold text-ink">{label}<span className="font-sans text-base font-medium tabular-nums text-muted">{items.length}</span></h2>
                    <CaseInbox cases={items} mine={mine} className="mt-2" />
                  </section>
                );
              })}
            </div>
          )}
      </div>
    </div>
  );
}

// ───────────────────────────── detail ─────────────────────────────
interface Pending { action: CaseAction; reason?: string; note?: string; requestId: string; expectedStage: CaseDetailT['stage'] }
type Phase =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'unknown'; checking: boolean; checkFailed: boolean }
  | { kind: 'not-received' }
  | { kind: 'done'; message: StringKey }
  | { kind: 'changed' }
  | { kind: 'error'; message: string };

const DONE_MSG: Record<CaseAction, StringKey> = { approve: 'approvedMsg', return: 'returnedMsg', resubmit: 'resubmitted' };

export function CaseDetail() {
  const { id = '' } = useParams();
  const { t, f, lang } = useT();
  const { session, online } = useApp();
  const role = session!.user.role;
  const nav = useNavigate();
  const { data, loading, error, reload, setData, lastUpdated } = useApi(() => officeApi.cases.get(id), [id]);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const pending = useRef<Pending | null>(null);
  const [dialog, setDialog] = useState<null | 'approve' | 'return' | 'resubmit'>(null);
  const [text, setText] = useState('');
  const [touched, setTouched] = useState(false);
  // The buttons sit below the facts. On a phone, bring the outcome into view so it is not missed.
  const noteRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (phase.kind !== 'idle') noteRef.current?.scrollIntoView({ block: 'center' }); }, [phase.kind]);

  const busy = phase.kind === 'sending' || (phase.kind === 'unknown' && phase.checking);
  const blocked = busy || phase.kind === 'unknown' || !online;

  async function send(p: Pending) {
    pending.current = p;
    setPhase({ kind: 'sending' });
    try {
      const body = { requestId: p.requestId, expectedStage: p.expectedStage };
      const res = p.action === 'resubmit'
        ? await officeApi.cases.resubmit(id, { ...body, note: p.note })
        : await officeApi.cases.decide(id, { ...body, action: p.action, reason: p.reason });
      setData(res.case);
      pending.current = null;
      setPhase({ kind: 'done', message: DONE_MSG[p.action] });
    } catch (e) {
      if (isNetworkFailure(e)) { setPhase({ kind: 'unknown', checking: true, checkFailed: false }); void check(); return; }
      const err = e as ApiError;
      pending.current = null;
      if (err.status === 409) { setPhase({ kind: 'changed' }); return; }
      setPhase({ kind: 'error', message: err.message });
    }
  }

  async function check() {
    const p = pending.current;
    if (!p) return;
    setPhase({ kind: 'unknown', checking: true, checkFailed: false });
    try {
      const r = await officeApi.cases.checkRequest(id, p.requestId);
      if (r.applied) {
        pending.current = null;
        setPhase({ kind: 'done', message: 'confirmedByServer' });
        reload();
      } else setPhase({ kind: 'not-received' });
    } catch (e) {
      if (!isNetworkFailure(e)) { pending.current = null; setPhase({ kind: 'error', message: (e as Error).message }); return; }
      setPhase({ kind: 'unknown', checking: false, checkFailed: true });
    }
  }

  function openDialog(d: 'approve' | 'return' | 'resubmit') { setText(''); setTouched(false); setDialog(d); }
  function confirmDialog() {
    if (!data || !dialog) return;
    if (dialog === 'return' && text.trim().length < 3) { setTouched(true); return; }
    const p: Pending = { action: dialog, requestId: newRequestId(), expectedStage: data.stage, ...(dialog === 'return' ? { reason: text.trim() } : dialog === 'resubmit' && text.trim() ? { note: text.trim() } : {}) };
    setDialog(null);
    void send(p);
  }

  if (loading && !data) return <LoadingBlock />;
  if (!data) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-3xl">
        <BackLink />
        {notFound ? <EmptyBlock title={t('caseNotFound')} action={<Link to="/exec/cases" className={tapSecondary}>{t('cases')}</Link>} /> : <ErrorBlock error={error ?? new Error(t('errorTitle'))} onRetry={reload} />}
      </div>
    );
  }

  const c = data;
  const mine = c.actions.includes('approve');
  const src = sourceLink(c, role);
  const reasonError = touched && text.trim().length < 3 ? t('reasonRequired') : undefined;

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink />
      <PageTitle title={c.title} subtitle={<span className="text-sm">{c.id}</span>} right={<LastUpdated at={lastUpdated} error={error} onRetry={reload} />} />
      <DemoNote />

      <div className="mt-4 space-y-4">
        <div><StatusWords c={c} mine={mine} /></div>

        {/* Outcome of the last send */}
        <div ref={noteRef} className={phase.kind === 'idle' ? 'hidden' : 'scroll-mt-24'}>
          <PhaseNote phase={phase} onCheck={() => void check()} onResend={() => pending.current && void send(pending.current)} onReload={() => { setPhase({ kind: 'idle' }); reload(); }} online={online} />
        </div>

        {c.lastReturn && (
          <div className="rounded-2xl border border-amber-600/40 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
            <p className="flex items-center gap-2 text-base font-bold"><CornerUpLeft className="h-5 w-5 shrink-0" aria-hidden />{t('returnedByOfficer')}</p>
            <p className="mt-1 break-words text-base">{c.lastReturn.reason}</p>
            <p className="mt-1 text-sm">{f('returnedAt', { time: fmtWhen(c.lastReturn.at, lang) })} · {f('byWhom', { who: c.lastReturn.by })}</p>
          </div>
        )}

        {/* Facts */}
        <dl className="grid gap-x-6 gap-y-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 sm:p-5">
          <Fact label={t('source')}>
            {sourceWords(t, c.source)}{c.sourceRef ? ` · ${c.sourceRef}` : ''}
            {src && <Link to={src} className="mt-1 flex min-h-11 items-center gap-1 text-sm font-semibold text-primary underline-offset-2 hover:underline"><ExternalLink className="h-4 w-4" aria-hidden />{t('openSource')}</Link>}
          </Fact>
          <Fact label={t('responsibleOfficer')}>{c.responsibleOfficer}</Fact>
          <Fact label={t('department')}>{c.department}</Fact>
          <Fact label={t('fieldWards')}>{c.ward ? f('wardN', { w: c.ward }) : '—'}</Fact>
          <Fact label={t('dueDate')}><DueWords c={c} /></Fact>
          <Fact label={t('stage')}>{t(`stage.${c.stage}` as StringKey)}{c.priority === 'high' ? ` · ${t('priorityHigh')}` : ''}{c.escalated ? ` · ${t('escalated')}` : ''}</Fact>
          <Fact label={t('evidence')}>
            <span className="inline-flex items-center gap-1.5"><Paperclip className="h-4 w-4 shrink-0 text-muted" aria-hidden />{c.evidence > 0 ? f('evidenceCount', { n: c.evidence }) : t('noEvidence')}</span>
          </Fact>
          {c.notes && <Fact label={t('notes')} wide>{c.notes}</Fact>}
        </dl>

        {/* Next actions */}
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5" aria-labelledby="case-actions">
          <h2 id="case-actions" className="mb-3 text-lg font-bold text-ink">{t('nextActions')}</h2>
          {c.actions.length === 0 ? <p className="text-base text-muted">{t('noActions')}</p> : (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {c.actions.includes('approve') && <button type="button" className={tapPrimary} disabled={blocked} onClick={() => openDialog('approve')}><CheckCircle2 className="h-5 w-5" aria-hidden />{t('approveCase')}</button>}
              {c.actions.includes('return') && <button type="button" className={cn(tapDanger, 'text-base')} disabled={blocked} onClick={() => openDialog('return')}><CornerUpLeft className="h-5 w-5" aria-hidden />{t('returnCase')}</button>}
              {c.actions.includes('resubmit') && <button type="button" className={tapPrimary} disabled={blocked} onClick={() => openDialog('resubmit')}><RefreshCw className="h-5 w-5" aria-hidden />{t('resubmit')}</button>}
            </div>
          )}
          {!online && c.actions.length > 0 && <p className="mt-2 text-sm font-semibold text-warn">{t('offlineBody')}</p>}
        </section>

        {/* History */}
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5" aria-labelledby="case-history">
          <h2 id="case-history" className="mb-3 flex items-center gap-2 text-lg font-bold text-ink"><History className="h-5 w-5 text-muted" aria-hidden />{t('history')}</h2>
          <ol className="space-y-3 border-l-2 border-line pl-4">
            {[...c.history].reverse().map((h, i) => (
              <li key={`${h.at}-${i}`}>
                <p className="text-base font-semibold text-ink">{t(`stage.${h.state}` as StringKey)}</p>
                <p className="text-sm text-muted">{fmtWhen(h.at, lang)} · {h.by}</p>
                {h.note && <p className="mt-0.5 break-words text-sm text-ink/85">{h.note}</p>}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <Modal open={dialog !== null} onClose={() => setDialog(null)} size="sm"
        title={dialog === 'approve' ? t('confirmApprove') : dialog === 'return' ? t('returnCase') : t('resubmit')}
        subtitle={c.title}
        footer={<>
          <button type="button" className={tapSecondary} onClick={() => setDialog(null)}>{t('cancel')}</button>
          <button type="button" className={dialog === 'return' ? cn(tapDanger, 'bg-red-700 text-white hover:bg-red-800') : tapPrimary} disabled={!online} onClick={confirmDialog}>
            {dialog === 'approve' ? t('approveCase') : dialog === 'return' ? t('returnCase') : t('resubmit')}
          </button>
        </>}>
        {dialog === 'approve' && <p className="text-base text-ink">{t('confirmApproveBody')}</p>}
        {(dialog === 'return' || dialog === 'resubmit') && (
          <label className="block">
            <span className="mb-1 block text-base font-semibold text-ink">{dialog === 'return' ? t('returnReasonLabel') : t('resubmitNote')}{dialog === 'return' && <span className="text-danger"> *</span>}</span>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} onBlur={() => setTouched(true)} maxLength={500} rows={4} className="text-base"
              aria-invalid={!!reasonError} aria-describedby="case-reason-hint" required={dialog === 'return'} autoFocus />
            <span id="case-reason-hint" className={cn('mt-1 block text-sm', reasonError ? 'font-semibold text-danger' : 'text-muted')}>{reasonError ?? (dialog === 'return' ? t('returnReasonHint') : '')}</span>
          </label>
        )}
        <p className="mt-3 text-xs text-muted">{t('auditedNote')}</p>
      </Modal>
    </div>
  );

  function BackLink() {
    return (
      <button type="button" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/exec/cases'))} className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />{t('back')}
      </button>
    );
  }
}

function Fact({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn('min-w-0', wide && 'sm:col-span-2')}>
      <dt className="text-sm font-semibold text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-base text-ink">{children}</dd>
    </div>
  );
}

function PhaseNote({ phase, onCheck, onResend, onReload, online }: { phase: Phase; onCheck: () => void; onResend: () => void; onReload: () => void; online: boolean }) {
  const { t } = useT();
  if (phase.kind === 'idle') return null;
  if (phase.kind === 'sending') return <p className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 p-3 text-base" role="status" aria-live="polite"><Loader2 className="h-5 w-5 animate-spin" aria-hidden />{t('sending')}</p>;
  if (phase.kind === 'done') return <p className="flex items-center gap-2 rounded-xl border border-green-700/40 bg-green-50 p-3 text-base font-semibold text-green-900 dark:bg-green-950/30 dark:text-green-100" role="status" aria-live="polite"><CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />{t(phase.message)}</p>;
  if (phase.kind === 'error') return <p className="flex items-center gap-2 rounded-xl border border-red-700/40 bg-red-50 p-3 text-base text-red-900 dark:bg-red-950/30 dark:text-red-100" role="alert"><AlertTriangle className="h-5 w-5 shrink-0" aria-hidden /><span><span className="font-semibold">{t('actionFailed')}.</span> {phase.message}</span></p>;
  if (phase.kind === 'changed') return (
    <div className="rounded-xl border border-amber-600/40 bg-amber-50 p-3 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100" role="alert">
      <p className="text-base font-semibold">{t('caseChanged')}</p>
      <button type="button" className={cn(tapSecondary, 'mt-2')} onClick={onReload}><RefreshCw className="h-4 w-4" aria-hidden />{t('reload')}</button>
    </div>
  );
  // unknown / not-received
  return (
    <div className="rounded-xl border-2 border-amber-600 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100" role="alert" aria-live="assertive">
      <p className="flex items-center gap-2 text-lg font-bold"><AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />{t('statusUnknown')}</p>
      {phase.kind === 'unknown' && <p className="mt-1 text-base">{t('statusUnknownBody')}</p>}
      {phase.kind === 'unknown' && phase.checking && <p className="mt-2 flex items-center gap-2 text-base font-semibold" role="status"><Loader2 className="h-5 w-5 animate-spin" aria-hidden />{t('checkingServer')}</p>}
      {phase.kind === 'unknown' && phase.checkFailed && <>
        <p className="mt-2 text-base font-semibold">{t('stillUnknown')}</p>
        <button type="button" className={cn(tapSecondary, 'mt-2')} onClick={onCheck}><RefreshCw className="h-4 w-4" aria-hidden />{t('checkAgain')}</button>
      </>}
      {phase.kind === 'not-received' && <>
        <p className="mt-1 text-base font-semibold">{t('notReceived')}</p>
        <button type="button" className={cn(tapPrimary, 'mt-2')} disabled={!online} onClick={onResend}>{t('sendAgain')}</button>
      </>}
    </div>
  );
}
