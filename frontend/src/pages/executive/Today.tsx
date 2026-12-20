/**
 * Today (SCR-02): what needs the officer now, in a fixed order.
 *   1. Emergency, if one is declared (icon + words, visible link to emergency mode).
 *   2. Next appointment.
 *   3. Up to three decisions ranked by urgency, then "N more decisions".
 *   4. A short, honest count of overdue and due-today cases, with the most urgent one a tap away.
 *   5. At most one active severe city warning.
 * The most urgent case opens in two taps from any screen: Today tab, then the case.
 */
import { Link } from 'react-router-dom';
import { BookOpenCheck, ChevronRight, Clock, CloudRain, MapPin, Phone, Siren } from 'lucide-react';
import { useApi } from '@/services/useApi';
import { api } from '@/services/api';
import { officeApi } from '@/services/officeApi';
import { useApp } from '@/store/AppContext';
import { useToast } from '@/store/ToastContext';
import { canAccess } from '@/config/navigation';
import { localized } from '@/shared/cityNotices';
import type { StringKey } from '@/i18n/strings';
import type { TodayDecision, TodaySummary } from '@/shared/officeTypes';
import { DemoNote, ErrorBlock, LastUpdated, LoadingBlock, PageTitle, fmtClock, fmtWhen, tapPrimary, tapSecondary, useT } from '@/components/officer';
import { cn } from '@/lib/utils';

const section = 'rounded-2xl border border-line bg-surface p-4 sm:p-5';
const sectionTitle = 'mb-3 text-lg font-bold text-ink';

export default function Today() {
  const { t, lang } = useT();
  const { data, loading, error, reload, lastUpdated } = useApi(() => officeApi.today(), [], { pollMs: 60_000 });

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle
        title={t('today')}
        subtitle={fmtWhen(new Date().toISOString(), lang, { weekday: true, date: true, time: false })}
        right={<LastUpdated at={lastUpdated} error={error} onRetry={reload} />}
      />
      <DemoNote />
      {loading && !data ? <LoadingBlock /> : !data ? <ErrorBlock error={error ?? new Error(t('errorTitle'))} onRetry={reload} /> : <TodayBody data={data} />}
    </div>
  );
}

function TodayBody({ data }: { data: TodaySummary }) {
  const { t, f, lang } = useT();
  const { session } = useApp();
  const { toast } = useToast();
  const role = session!.user.role;
  const { emergency, nextAppointment: next, decisions, cases, severeWarning } = data;
  const more = decisions.total - decisions.top.length;
  // The next appointment can be on a later day: say which, so its time is not read as today's.
  const daysAhead = next ? Math.round((new Date(next.start).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5) : 0;
  const nextDate = next ? fmtWhen(next.start, lang, { weekday: true, date: true, time: false }) : '';
  const nextDay = daysAhead <= 0 ? '' : daysAhead === 1 ? `${t('tomorrow')} · ${nextDate}` : nextDate;

  return (
    <div className="mt-4 space-y-4 break-words">
      {/* 1. Emergency */}
      {emergency && (
        <section className="rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-red-900 dark:bg-red-950/40 dark:text-red-100" role="alert" aria-labelledby="today-emergency">
          <h2 id="today-emergency" className="flex items-center gap-2 text-lg font-bold"><Siren className="h-6 w-6 shrink-0" aria-hidden />{t('emergencyActive')}</h2>
          <p className="mt-1 break-words text-base">{f('emergencyBannerBody', { title: emergency.title, time: emergency.declaredAt ? fmtClock(emergency.declaredAt, lang) : '—' })}</p>
          {canAccess(role, '/gov/emergency') && <Link to="/gov/emergency" className={cn(tapPrimary, 'mt-3 bg-red-700')}>{t('openEmergency')}<ChevronRight className="h-4 w-4" aria-hidden /></Link>}
        </section>
      )}

      {/* 2. Next appointment */}
      <section className={section} aria-labelledby="today-next">
        <h2 id="today-next" className={sectionTitle}>{t('nextAppointment')}</h2>
        {!next ? <p className="text-base text-muted">{t('noAppointment')}</p> : (
          <div className="flex flex-wrap items-start gap-3">
            <Clock className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              {nextDay && <p className="text-sm font-semibold text-primary">{nextDay}</p>}
              <p className="text-base font-semibold tabular-nums text-ink">{fmtClock(next.start, lang)}–{fmtClock(next.end, lang)}</p>
              <p className="break-words text-base text-ink">{next.title}</p>
              {next.location && <p className="mt-0.5 flex items-center gap-1 text-sm text-muted"><MapPin className="h-4 w-4 shrink-0" aria-hidden />{next.location}</p>}
            </div>
            {next.briefReady && next.meetingId && <Link to={`/exec/brief/${next.meetingId}`} className={tapSecondary}>{t('openBrief')}</Link>}
          </div>
        )}
      </section>

      {/* 3. Decisions */}
      <section className={section} aria-labelledby="today-decisions">
        <h2 id="today-decisions" className={sectionTitle}>{t('decisionsWaiting')} <span className="tabular-nums text-muted">({decisions.total})</span></h2>
        {decisions.top.length === 0 ? <p className="text-base text-muted">{t('noDecisions')}</p> : (
          <ol className="space-y-2">
            {decisions.top.map((d, i) => <DecisionRow key={d.id} d={d} rank={i + 1} />)}
          </ol>
        )}
        {more > 0 && <Link to="/exec/decide" className={cn(tapSecondary, 'mt-3 w-full sm:w-auto')}>{f('nMoreDecisions', { n: more })}<ChevronRight className="h-4 w-4" aria-hidden /></Link>}
        {more <= 0 && decisions.total > 0 && <Link to="/exec/decide" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-2 hover:underline">{t('allDecisions')}</Link>}
      </section>

      {/* 4. Cases at a glance */}
      <section className={section} aria-labelledby="today-cases">
        <h2 id="today-cases" className={sectionTitle}>{t('caseSummary')}</h2>
        <p className="text-base text-ink">
          <span className={cn('font-semibold', cases.overdue > 0 && 'text-danger')}>{f('overdueCount', { n: cases.overdue })}</span>
          {' · '}<span className="font-semibold">{f('dueTodayCount', { n: cases.dueToday })}</span>
          {' · '}<span className="text-muted">{f('openCasesCount', { n: cases.open })}</span>
        </p>
        {cases.mostUrgent && (
          <Link to={`/exec/cases/${cases.mostUrgent.id}`} className="mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-line bg-surface-2 p-3 hover:border-primary/50">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">{t('mostUrgent')}</p>
              <p className="break-words text-base font-semibold text-ink">{cases.mostUrgent.title}</p>
              <p className="text-sm text-muted">{t(`caseStatus.${cases.mostUrgent.status}` as StringKey)} · {cases.mostUrgent.responsibleOfficer}</p>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
          </Link>
        )}
        {cases.overdue > 0 && <Link to="/exec/cases?filter=overdue" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-2 hover:underline">{t('seeOverdue')}</Link>}
      </section>

      {/* 5. One severe city warning */}
      {severeWarning && (() => {
        const txt = localized(severeWarning, lang);
        return (
          <section className="rounded-2xl border border-amber-600/50 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100" aria-labelledby="today-warning">
            <h2 id="today-warning" className="flex items-center gap-2 text-base font-bold"><CloudRain className="h-5 w-5 shrink-0" aria-hidden />{t('cityWarning')} · {t('severity.severe')}</h2>
            <p className="mt-1 break-words text-base font-semibold">{txt.title}</p>
            <p className="mt-0.5 break-words text-sm">{txt.summary}</p>
            <p className="mt-1 text-xs">{severeWarning.sourceName}{severeWarning.demo ? ` · ${t('demo')}` : ''} · {f('published', { time: fmtWhen(severeWarning.publishedAt, lang) })}</p>
            <Link to="/exec/mumbai" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-2">{t('seeCityNotices')}</Link>
          </section>
        );
      })()}

      <div className="flex flex-wrap gap-2 pt-1">
        <Link to="/exec/briefing" className={tapSecondary}><BookOpenCheck className="h-4 w-4" aria-hidden />{t('openBriefing')}</Link>
        <button type="button" className={tapSecondary} onClick={() => api.dashboard.replyWhisper('Please call me').then(() => toast('success', t('callPA')), (e: Error) => toast('error', t('actionFailed'), e.message))}>
          <Phone className="h-4 w-4" aria-hidden />{t('callPA')}
        </button>
      </div>
    </div>
  );
}

function DecisionRow({ d, rank }: { d: TodayDecision; rank: number }) {
  const { t } = useT();
  return (
    <li>
      <Link to={d.link} className="flex min-h-11 items-center gap-3 rounded-xl border border-line p-3 hover:border-primary/50 hover:bg-surface-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-bold tabular-nums text-ink" aria-hidden>{rank}</span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t(`decisionKind.${d.kind}` as StringKey)}{d.overdue ? ` · ${t('filterOverdue')}` : ''}</p>
          <p className="break-words text-base font-semibold text-ink">{d.title}</p>
          {d.subtitle && <p className="break-words text-sm text-muted">{d.subtitle}</p>}
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );
}
