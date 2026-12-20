/**
 * Today (SCR-02): what needs the officer now, in a fixed order.
 *   1. Emergency, if one is declared (icon + words, visible link to emergency mode).
 *   2. The one decision that needs the officer most, shown as an office file on a short pile.
 *   3. "After that": the other top decisions, then "N more decisions".
 *   4. The day at a glance: next appointment, case counts, the most urgent case.
 *   5. At most one active severe city warning.
 * The most urgent case opens in two taps from any screen: Today tab, then the case.
 */
import { Link } from 'react-router-dom';
import { BookOpenCheck, ChevronRight, CloudRain, MapPin, Phone, Siren } from 'lucide-react';
import { useApi } from '@/services/useApi';
import { api } from '@/services/api';
import { officeApi } from '@/services/officeApi';
import { useApp } from '@/store/AppContext';
import { useToast } from '@/store/ToastContext';
import { canAccess } from '@/config/navigation';
import { localized } from '@/shared/cityNotices';
import type { StringKey } from '@/i18n/strings';
import { tFront, type FrontKey } from '@/i18n/frontStrings';
import type { TodayDecision, TodaySummary } from '@/shared/officeTypes';
import { DemoNote, ErrorBlock, LastUpdated, LoadingBlock, PageTitle, fmtClock, fmtWhen, tapSecondary, useT } from '@/components/officer';
import { OfficeFile } from '@/components/OfficeFile';
import { ClayIcon, type ClayIconName } from '@/components/ClayIcon';
import { kolkataHour } from '@/components/CityScene';
import { cn } from '@/lib/utils';

const h2 = 'text-2xl font-bold text-ink';

function greeting(): FrontKey {
  const h = kolkataHour();
  return h >= 5 && h < 12 ? 'greet.morning' : h >= 12 && h < 17 ? 'greet.afternoon' : 'greet.evening';
}

export default function Today() {
  const { t, lang } = useT();
  const { session } = useApp();
  const { data, loading, error, reload, lastUpdated } = useApi(() => officeApi.today(), [], { pollMs: 60_000 });

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle
        title={tFront(greeting(), lang)}
        subtitle={<><span className="font-semibold text-ink">{session!.user.post}</span> · {fmtWhen(new Date().toISOString(), lang, { weekday: true, date: true, time: false })}</>}
        right={<LastUpdated at={lastUpdated} error={error} onRetry={reload} />}
      />
      <DemoNote />
      {loading && !data ? <LoadingBlock /> : !data ? <ErrorBlock error={error ?? new Error(t('errorTitle'))} onRetry={reload} /> : <TodayBody data={data} />}
    </div>
  );
}

function TodayBody({ data }: { data: TodaySummary }) {
  const { t, f, lang } = useT();
  const ft = (k: FrontKey, v?: Record<string, string | number>) => tFront(k, lang, v);
  const { session } = useApp();
  const { toast } = useToast();
  const role = session!.user.role;
  const { emergency, nextAppointment: next, decisions, cases, severeWarning } = data;
  const [first, ...rest] = decisions.top;
  const more = decisions.total - decisions.top.length;
  // The next appointment can be on a later day: say which, so its time is not read as today's.
  const daysAhead = next ? Math.round((new Date(next.start).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5) : 0;
  const nextDate = next ? fmtWhen(next.start, lang, { weekday: true, date: true, time: false }) : '';
  const nextDay = daysAhead <= 0 ? '' : daysAhead === 1 ? `${t('tomorrow')} · ${nextDate}` : nextDate;

  return (
    <div className="mt-5 space-y-9 break-words">
      {/* 1. Emergency */}
      {emergency && (
        <section className="rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-red-900 dark:bg-red-950/40 dark:text-red-100" role="alert" aria-labelledby="today-emergency">
          <h2 id="today-emergency" className="flex items-center gap-2 text-xl font-bold"><Siren className="h-6 w-6 shrink-0" aria-hidden />{t('emergencyActive')}</h2>
          <p className="mt-1 break-words text-base">{f('emergencyBannerBody', { title: emergency.title, time: emergency.declaredAt ? fmtClock(emergency.declaredAt, lang) : '—' })}</p>
          {canAccess(role, '/gov/emergency') && (
            <Link to="/gov/emergency" className="clay-btn mt-3" style={{ ['--clay-face' as string]: '185 28 28', color: '#FFFFFF' }}>{t('openEmergency')}<ChevronRight className="h-5 w-5" aria-hidden /></Link>
          )}
        </section>
      )}

      {/* 2. The file on top */}
      <section aria-labelledby="today-file">
        <h2 id="today-file" className={h2}>{ft('needsYouToday')}</h2>
        {first ? (
          <div className="max-w-3xl">
            <OfficeFile to={first.link} kind={t(`decisionKind.${first.kind}` as StringKey)} title={first.title} subtitle={first.subtitle}
              overdueLabel={first.overdue ? t('filterOverdue') : undefined} action={ft('openAndDecide')}
              more={decisions.total - 1} moreLabel={decisions.total > 1 ? ft('moreWaiting', { n: decisions.total - 1 }) : undefined} />
          </div>
        ) : (
          <div className="clay mt-4 flex items-center gap-4 p-6">
            <ClayIcon name="tray" className="h-14 w-14" />
            <div>
              <p className="font-display text-2xl font-semibold text-ink">{t('nothingNeedsYou')}</p>
              <p className="mt-1 text-base text-muted">{ft('nothingBody')}</p>
            </div>
          </div>
        )}
      </section>

      {/* 3. After that */}
      {(rest.length > 0 || decisions.total > 1) && (
        <section aria-labelledby="today-after">
          <h2 id="today-after" className={h2}>{ft('afterThat')}</h2>
          {rest.length > 0 && <ol className="mt-3 divide-y divide-line border-y border-line">{rest.map((d) => <DecisionRow key={d.id} d={d} />)}</ol>}
          {more > 0 && <Link to="/exec/decide" className={cn(tapSecondary, 'mt-4 w-full sm:w-auto')}>{f('nMoreDecisions', { n: more })}<ChevronRight className="h-4 w-4" aria-hidden /></Link>}
          {more <= 0 && <Link to="/exec/decide" className="mt-3 inline-flex min-h-12 items-center text-base font-semibold text-primary underline-offset-4 hover:underline">{t('allDecisions')}</Link>}
        </section>
      )}

      {/* 4. The day at a glance */}
      <section aria-labelledby="today-glance">
        <h2 id="today-glance" className={h2}>{ft('dayAtGlance')}</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <GlanceCard icon="clock" title={t('nextAppointment')}>
            {!next ? <p className="text-base text-muted">{t('noAppointment')}</p> : <>
              {nextDay && <p className="text-sm font-semibold text-primary">{nextDay}</p>}
              <p className="text-lg font-semibold tabular-nums text-ink">{fmtClock(next.start, lang)}–{fmtClock(next.end, lang)}</p>
              <p className="break-words text-base text-ink">{next.title}</p>
              {next.location && <p className="mt-0.5 flex items-center gap-1 text-sm text-muted"><MapPin className="h-4 w-4 shrink-0" aria-hidden />{next.location}</p>}
              {next.briefReady && next.meetingId && <Link to={`/exec/brief/${next.meetingId}`} className={cn(tapSecondary, 'mt-3 w-full')}>{t('openBrief')}</Link>}
            </>}
          </GlanceCard>

          <GlanceCard icon="tray" title={t('caseSummary')}>
            <ul className="space-y-0.5 text-base">
              <li className={cn('font-semibold', cases.overdue > 0 ? 'text-danger' : 'text-ink')}>{f('overdueCount', { n: cases.overdue })}</li>
              <li className="font-semibold text-ink">{f('dueTodayCount', { n: cases.dueToday })}</li>
              <li className="text-muted">{f('openCasesCount', { n: cases.open })}</li>
            </ul>
            {cases.overdue > 0 && <Link to="/exec/cases?filter=overdue" className="mt-2 inline-flex min-h-12 items-center text-base font-semibold text-primary underline-offset-4 hover:underline">{t('seeOverdue')}</Link>}
          </GlanceCard>

          <GlanceCard icon="file" title={t('mostUrgent')}>
            {cases.mostUrgent ? (
              <Link to={`/exec/cases/${cases.mostUrgent.id}`} className="-m-2 flex min-h-12 items-start gap-2 rounded-xl p-2 hover:bg-surface-2">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-semibold text-ink">{cases.mostUrgent.title}</span>
                  <span className="mt-0.5 block text-sm text-muted">{t(`caseStatus.${cases.mostUrgent.status}` as StringKey)} · {cases.mostUrgent.responsibleOfficer}</span>
                </span>
                <ChevronRight className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
              </Link>
            ) : <p className="text-base text-muted">{t('nothingNeedsYou')}</p>}
          </GlanceCard>
        </div>
      </section>

      {/* 5. One severe city warning */}
      {severeWarning && (() => {
        const txt = localized(severeWarning, lang);
        return (
          <section className="rounded-2xl border border-amber-700/50 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100" aria-labelledby="today-warning">
            <h2 id="today-warning" className="flex items-center gap-2 text-lg font-bold"><CloudRain className="h-5 w-5 shrink-0" aria-hidden /><span>{t('cityWarning')}: {t('severity.severe')}</span></h2>
            <p className="mt-1 break-words text-base font-semibold">{txt.title}</p>
            <p className="mt-0.5 break-words text-base">{txt.summary}</p>
            <p className="mt-1 text-sm">{severeWarning.sourceName}{severeWarning.demo ? ` · ${t('demo')}` : ''} · {f('published', { time: fmtWhen(severeWarning.publishedAt, lang) })}</p>
            <Link to="/exec/mumbai" className="mt-2 inline-flex min-h-12 items-center text-base font-semibold underline underline-offset-4">{t('seeCityNotices')}</Link>
          </section>
        );
      })()}

      <div className="flex flex-wrap gap-3">
        <Link to="/exec/briefing" className={tapSecondary}><BookOpenCheck className="h-5 w-5" aria-hidden />{t('openBriefing')}</Link>
        <button type="button" className={tapSecondary} onClick={() => api.dashboard.replyWhisper('Please call me').then(() => toast('success', t('callPA')), (e: Error) => toast('error', t('actionFailed'), e.message))}>
          <Phone className="h-5 w-5" aria-hidden />{t('callPA')}
        </button>
      </div>
    </div>
  );
}

function GlanceCard({ icon, title, children }: { icon: ClayIconName; title: string; children: React.ReactNode }) {
  return (
    <div className="clay flex flex-col p-5">
      <h3 className="mb-3 flex items-center gap-3 font-display text-lg font-semibold text-ink"><ClayIcon name={icon} className="h-10 w-10" /><span className="min-w-0 break-words">{title}</span></h3>
      {children}
    </div>
  );
}

function DecisionRow({ d }: { d: TodayDecision }) {
  const { t } = useT();
  const kind = t(`decisionKind.${d.kind}` as StringKey);
  // Some subtitles only repeat the kind; skip those.
  const sub = d.subtitle && d.subtitle.toLowerCase() !== kind.toLowerCase() && d.subtitle.toLowerCase() !== t('decisionKind.appointment').toLowerCase() ? d.subtitle : '';
  return (
    <li>
      <Link to={d.link} className="flex min-h-14 items-center gap-3 px-1 py-3 hover:bg-surface-2/70">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-muted">{kind}{d.overdue && <span className="font-semibold text-danger"> · {t('filterOverdue')}</span>}</p>
          <p className="break-words text-base font-semibold text-ink">{d.title}</p>
          {sub && <p className="break-words text-sm text-muted">{sub}</p>}
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );
}
