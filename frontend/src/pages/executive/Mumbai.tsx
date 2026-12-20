/**
 * Mumbai city notices: warnings, official notices and news, from the separate public collection.
 * Read by anyone (also at /public/mumbai without sign-in). Entered, corrected and withdrawn by hand by the
 * PA or executive office; nothing is fetched automatically. Every write is audited on the server.
 *
 * Placement rules (shared/cityNotices.ts): a multi-ward notice appears once in "All wards" and in each of its
 * wards; a notice whose location is not yet known appears only in "All wards", under "Location being checked".
 */
import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ExternalLink, Languages, MapPinOff, Megaphone, Plus, Search } from 'lucide-react';
import { useApi } from '@/services/useApi';
import { officeApi, NOTICE_WRITER_ROLES, type NoticeBody } from '@/services/officeApi';
import { ApiError } from '@/services/http';
import { useApp } from '@/store/AppContext';
import { useToast } from '@/store/ToastContext';
import { Modal, Textarea } from '@/components/ui';
import { LANG_LABEL, type StringKey } from '@/i18n/strings';
import { NOTICE_AREAS, NOTICE_KINDS, NOTICE_SEVERITIES, isExpired, localized, matchesSearch, placeNotices } from '@/shared/cityNotices';
import type { CityNotice, NoticeArea, NoticeKind, NoticeSeverity, NoticeSource } from '@/shared/officeTypes';
import type { Lang } from '@/types';
import { DemoNote, EmptyBlock, ErrorBlock, LastUpdated, LoadingBlock, PageTitle, fmtWhen, tapDanger, tapPrimary, tapSecondary, useT } from '@/components/officer';
import { cn } from '@/lib/utils';
import { PublicShell } from '@/components/layout/PublicChrome';

const SEVERITY_TONE: Record<NoticeSeverity, string> = {
  severe: 'border-red-700/50 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100',
  moderate: 'border-amber-600/50 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100',
  info: 'border-line bg-surface-2 text-ink',
};
const chip = 'inline-flex items-center rounded-lg border px-2 py-0.5 text-sm font-semibold';

export default function Mumbai({ publicView = false }: { publicView?: boolean }) {
  const { t, f, lang } = useT();
  const { session } = useApp();
  const canWrite = !publicView && !!session && NOTICE_WRITER_ROLES.includes(session.user.role);
  const { data, loading, error, reload, lastUpdated } = useApi(() => officeApi.notices.list(), [], { pollMs: 120_000 });

  const [kind, setKind] = useState<'all' | NoticeKind>('all');
  const [ward, setWard] = useState('all');
  const [q, setQ] = useState('');
  const [showExpired, setShowExpired] = useState(false);
  const [editing, setEditing] = useState<null | { mode: 'add' } | { mode: 'correct'; notice: CityNotice }>(null);
  const [withdrawing, setWithdrawing] = useState<CityNotice | null>(null);

  const view = useMemo(() => {
    const now = new Date();
    const pool = (data?.notices ?? []).filter((n) => (kind === 'all' || n.kind === kind) && (showExpired || !isExpired(n, now)) && matchesSearch(n, q));
    const { located, checking } = placeNotices(pool, ward);
    const byDay = new Map<string, CityNotice[]>();
    for (const n of located) {
      const day = n.publishedAt.slice(0, 10);
      byDay.set(day, [...(byDay.get(day) ?? []), n]);
    }
    const hiddenExpired = (data?.notices ?? []).filter((n) => isExpired(n, now)).length;
    return { days: [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])), checking, hiddenExpired, total: pool.length };
  }, [data, kind, ward, q, showExpired]);

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle
        title={t('mumbaiTitle')}
        subtitle={t('mumbaiSubtitle')}
        right={<>
          <LastUpdated at={lastUpdated} error={error} onRetry={reload} />
          {canWrite && data && <button type="button" className={tapPrimary} onClick={() => setEditing({ mode: 'add' })}><Plus className="h-4 w-4" aria-hidden />{t('addNotice')}</button>}
        </>}
      />
      <p className="mb-3 rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-ink/85">{t('noAutoFetch')}</p>
      <DemoNote />

      {/* Filters */}
      <div className="mt-4 space-y-3">
        <div role="group" aria-label={t('fieldKind')} className="flex flex-wrap gap-2">
          {(['all', ...NOTICE_KINDS] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
              className={cn('inline-flex min-h-11 items-center rounded-xl border px-3 text-sm font-semibold', kind === k ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink hover:bg-surface-2')}>
              {k === 'all' ? t('kindAll') : t(`kinds.${k}` as StringKey)}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">{t('searchNotices')}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchNotices')} className="input min-h-11 w-full pl-10 text-base" />
          </label>
          <label className="sm:w-56">
            <span className="sr-only">{t('fieldWards')}</span>
            <select value={ward} onChange={(e) => setWard(e.target.value)} className="input min-h-11 w-full text-base">
              <option value="all">{t('allWards')}</option>
              {(data?.wardIds ?? []).map((w) => <option key={w} value={w}>{f('wardN', { w })}</option>)}
            </select>
          </label>
        </div>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-base text-ink">
          <input type="checkbox" checked={showExpired} onChange={(e) => setShowExpired(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--primary))]" />
          {t('showExpired')}{!showExpired && data && view.hiddenExpired > 0 && <span className="text-muted">({view.hiddenExpired})</span>}
        </label>
      </div>

      <div className="mt-4">
        {loading && !data ? <LoadingBlock /> : !data ? <ErrorBlock error={error ?? new Error(t('errorTitle'))} onRetry={reload} /> : (
          <div className="space-y-6">
            {data.notices.length === 0 ? <EmptyBlock icon={Megaphone} title={t('noNoticesYet')} /> :
              view.total === 0 || (view.days.length === 0 && view.checking.length === 0) ? <EmptyBlock icon={Megaphone} title={t('noNotices')} hint={t('noNoticesHint')} /> : null}

            {view.days.map(([day, list]) => (
              <section key={day} aria-label={fmtWhen(`${day}T12:00:00`, lang, { weekday: true, date: true, time: false })}>
                <h2 className="sticky top-0 z-10 -mx-1 mb-2 bg-bg/95 px-1 py-1 text-base font-bold text-ink">{fmtWhen(`${day}T12:00:00`, lang, { weekday: true, date: true, time: false })}</h2>
                <ul className="space-y-3">
                  {list.map((n) => <li key={n.id}><NoticeCard n={n} canWrite={canWrite} onCorrect={() => setEditing({ mode: 'correct', notice: n })} onWithdraw={() => setWithdrawing(n)} /></li>)}
                </ul>
              </section>
            ))}

            {view.checking.length > 0 && (
              <section aria-labelledby="notices-checking" className="rounded-2xl border border-dashed border-line p-3 sm:p-4">
                <h2 id="notices-checking" className="flex items-center gap-2 text-base font-bold text-ink"><MapPinOff className="h-5 w-5 text-muted" aria-hidden />{t('locationChecking')}</h2>
                <p className="mb-3 text-sm text-muted">{t('locationCheckingHint')}</p>
                <ul className="space-y-3">
                  {view.checking.map((n) => <li key={n.id}><NoticeCard n={n} canWrite={canWrite} onCorrect={() => setEditing({ mode: 'correct', notice: n })} onWithdraw={() => setWithdrawing(n)} /></li>)}
                </ul>
              </section>
            )}

            <SourcesPanel sources={data.sources} canWrite={canWrite} onChanged={reload} />
          </div>
        )}
      </div>

      {editing && data && <NoticeForm key={editing.mode === 'add' ? 'add' : editing.notice.id} editing={editing} sources={data.sources} wardIds={data.wardIds} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {withdrawing && <WithdrawDialog notice={withdrawing} onClose={() => setWithdrawing(null)} onDone={() => { setWithdrawing(null); reload(); }} />}
    </div>
  );
}

/** Public board at /public/mumbai: same notices, read-only, no sign-in, no office navigation. */
export function PublicMumbai() {
  const { t } = useT();
  return (
    <PublicShell wide>
      <p className="mx-auto mb-2 max-w-4xl text-sm font-semibold text-muted">{t('publicBoard')}</p>
      <Mumbai publicView />
    </PublicShell>
  );
}

// ───────────────────────────── notice card ─────────────────────────────
function NoticeCard({ n, canWrite, onCorrect, onWithdraw }: { n: CityNotice; canWrite: boolean; onCorrect: () => void; onWithdraw: () => void }) {
  const { t, f, lang } = useT();
  const txt = localized(n, lang);
  const expired = isExpired(n);
  const withdrawn = n.status === 'withdrawn';
  const earlier = n.history.filter((h) => h.previous);
  return (
    <article className={cn('rounded-2xl border bg-surface p-4', withdrawn || expired ? 'border-line opacity-90' : n.severity === 'severe' ? 'border-red-700/50' : 'border-line')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn(chip, SEVERITY_TONE[n.severity])}>
          {n.kind === 'warning' && <AlertTriangle className="mr-1 h-4 w-4" aria-hidden />}
          {t(`kind.${n.kind}` as StringKey)} · {t(`severity.${n.severity}` as StringKey)}
        </span>
        {n.status !== 'active' && <span className={cn(chip, withdrawn ? 'border-red-700/40 text-danger' : 'border-blue-700/40 text-primary')}>{t(`noticeStatus.${n.status}` as StringKey)}</span>}
        {expired && <span className={cn(chip, 'border-line text-muted')}>{t('expired')}</span>}
        {n.demo && <span className={cn(chip, 'border-line text-muted')}>{t('demo')}</span>}
      </div>

      <h3 className={cn('mt-2 break-words text-lg font-bold text-ink', withdrawn && 'line-through decoration-1')}>{txt.title}</h3>
      <p className="mt-1 break-words text-base text-ink/90">{txt.summary}</p>
      {(txt.state === 'held' || txt.state === 'missing') && (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><Languages className="h-4 w-4 shrink-0" aria-hidden />{t(txt.state === 'held' ? 'translationHeld' : 'translationMissing')} {f('originalLanguage', { lang: LANG_LABEL[n.sourceLanguage] })}</p>
      )}

      {n.correctionNote && (
        <p className={cn('mt-2 break-words rounded-xl border p-2.5 text-sm', withdrawn ? 'border-red-700/40 bg-red-50 text-red-900 dark:bg-red-950/30 dark:text-red-100' : 'border-blue-700/30 bg-blue-50 text-blue-900 dark:bg-blue-950/30 dark:text-blue-100')}>
          <span className="font-semibold">{withdrawn ? t('withdrawnNote') : t('correction')}:</span> {n.correctionNote}
        </p>
      )}

      <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm text-muted sm:grid-cols-2">
        <Meta label={t('fieldArea')}>{n.area === 'citywide' ? t('citywide') : n.area === 'unknown' ? t('locationChecking') : n.wards.map((w) => f('wardN', { w })).join(', ')}</Meta>
        <Meta label={t('source')}>
          {n.sourceName}
          {n.sourceUrl && <a href={n.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline sm:min-h-0">
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />{t('open')}{n.demo ? ` (${t('demo')})` : ''}
          </a>}
        </Meta>
        <Meta label={t('language')}>{LANG_LABEL[n.sourceLanguage]}</Meta>
        <Meta label={t('status')}>{f('published', { time: fmtWhen(n.publishedAt, lang) })}</Meta>
        {(n.eventStart || n.eventEnd) && <Meta label={t('fieldEventStart')}>{n.eventStart && n.eventEnd ? f('eventTime', { start: fmtWhen(n.eventStart, lang), end: fmtWhen(n.eventEnd, lang) }) : n.eventStart ? fmtWhen(n.eventStart, lang) : f('endsAt', { time: fmtWhen(n.eventEnd, lang) })}</Meta>}
        {n.expiresAt && <Meta label={t('fieldExpires')}>{fmtWhen(n.expiresAt, lang)}</Meta>}
      </dl>

      {(earlier.length > 0 || n.history.length > 1) && (
        <details className="mt-3 rounded-xl border border-line">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold text-ink">{t('changeHistory')} ({n.history.length})</summary>
          <ol className="space-y-2 border-t border-line p-3 text-sm">
            {[...n.history].reverse().map((h, i) => (
              <li key={`${h.at}-${i}`}>
                <p className="font-semibold text-ink">{t(`change.${h.change}` as StringKey)} · {fmtWhen(h.at, lang)}</p>
                {h.note && <p className="break-words text-ink/85">{h.note}</p>}
                {h.previous && (
                  <div className="mt-1 rounded-lg bg-surface-2 p-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t('earlierVersion')}</p>
                    <p className="break-words font-semibold text-ink">{h.previous.title}</p>
                    <p className="break-words text-ink/85">{h.previous.summary}</p>
                    <p className="text-muted">{t(`severity.${h.previous.severity}` as StringKey)} · {h.previous.area === 'wards' ? h.previous.wards.map((w) => f('wardN', { w })).join(', ') : t(`area.${h.previous.area}` as StringKey)}</p>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}

      {canWrite && !withdrawn && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={tapSecondary} onClick={onCorrect}>{t('correctNotice')}</button>
          <button type="button" className={tapDanger} onClick={onWithdraw}>{t('withdrawNotice')}</button>
        </div>
      )}
    </article>
  );
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="sr-only">{label}</dt><dd className="break-words">{children}</dd></div>;
}

// ───────────────────────────── sources ─────────────────────────────
function SourcesPanel({ sources, canWrite, onChanged }: { sources: NoticeSource[]; canWrite: boolean; onChanged: () => void }) {
  const { t, f, lang } = useT();
  const { toast } = useToast();
  const { online } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  async function toggle(s: NoticeSource) {
    setBusy(s.id);
    try { await officeApi.notices.setSourceAvailable(s.id, !s.available); toast('success', t('saved'), t('auditedNote')); onChanged(); }
    catch (e) { toast('error', t('actionFailed'), (e as Error).message); }
    finally { setBusy(null); }
  }
  return (
    <section aria-labelledby="notice-sources" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 id="notice-sources" className="mb-3 text-lg font-bold text-ink">{t('sources')}</h2>
      <ul className="divide-y divide-line">
        {sources.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
            <div className="min-w-0 flex-1">
              <p className="break-words text-base font-semibold text-ink">{s.name}</p>
              <p className="break-all text-sm text-muted">{s.url}{s.demo ? ` · ${t('demo')}` : ''} · {LANG_LABEL[s.language]}</p>
              <p className="text-sm text-muted">{s.lastSuccessAt ? f('sourceLastUpdate', { time: fmtWhen(s.lastSuccessAt, lang) }) : t('sourceNever')}</p>
            </div>
            <span className={cn(chip, s.available ? 'border-green-700/40 text-green-800 dark:text-green-300' : 'border-red-700/50 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100')}>
              {!s.available && <AlertTriangle className="mr-1 h-4 w-4" aria-hidden />}{s.available ? t('sourceAvailable') : t('sourceUnavailable')}
            </span>
            {canWrite && <button type="button" className={tapSecondary} disabled={busy === s.id || !online} onClick={() => void toggle(s)}>{s.available ? t('markUnavailable') : t('markAvailable')}</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ───────────────────────────── forms ─────────────────────────────
/** ISO → value for <input type="datetime-local"> in the device's time zone. */
const toLocalInput = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(+d)) return '';
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : '');
const LANGS: Lang[] = ['en', 'mr', 'hi'];

function NoticeForm({ editing, sources, wardIds, onClose, onSaved }: {
  editing: { mode: 'add' } | { mode: 'correct'; notice: CityNotice }; sources: NoticeSource[]; wardIds: string[]; onClose: () => void; onSaved: () => void;
}) {
  const { t, f } = useT();
  const { toast } = useToast();
  const { online } = useApp();
  const orig = editing.mode === 'correct' ? editing.notice : null;
  const [v, setV] = useState({
    title: orig?.title ?? '', summary: orig?.summary ?? '', sourceId: orig?.sourceId ?? sources[0]?.id ?? '',
    kind: (orig?.kind ?? 'official-notice') as NoticeKind, severity: (orig?.severity ?? 'info') as NoticeSeverity,
    area: (orig?.area ?? 'wards') as NoticeArea, wards: orig?.wards ?? ([] as string[]),
    eventStart: toLocalInput(orig?.eventStart), eventEnd: toLocalInput(orig?.eventEnd), expiresAt: toLocalInput(orig?.expiresAt), note: '',
  });
  const srcLang = sources.find((s) => s.id === v.sourceId)?.language ?? 'en';
  const [tr, setTr] = useState<Record<Lang, { title: string; summary: string; checked: boolean }>>({ en: { title: '', summary: '', checked: false }, mr: { title: '', summary: '', checked: false }, hi: { title: '', summary: '', checked: false } });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof v>(k: K, x: (typeof v)[K]) => setV((p) => ({ ...p, [k]: x }));

  async function save() {
    const local: Record<string, string> = {};
    if (v.title.trim().length < 3) local.title = t('required');
    if (v.summary.trim().length < 3) local.summary = t('required');
    if (v.area === 'wards' && v.wards.length === 0) local.wards = t('required');
    if (orig && v.note.trim().length < 3) local.note = t('required');
    setErrors(local);
    if (Object.keys(local).length) return;
    const body: NoticeBody = {
      title: v.title, summary: v.summary, sourceId: v.sourceId, kind: v.kind, severity: v.severity, area: v.area, wards: v.area === 'wards' ? v.wards : [],
      eventStart: fromLocalInput(v.eventStart), eventEnd: fromLocalInput(v.eventEnd), expiresAt: fromLocalInput(v.expiresAt),
    };
    if (orig) body.note = v.note;
    else body.translations = LANGS.filter((l) => l !== srcLang && tr[l].title.trim() && tr[l].summary.trim()).map((l) => ({ lang: l, ...tr[l] }));
    setBusy(true);
    try {
      if (orig) await officeApi.notices.correct(orig.id, body); else await officeApi.notices.create(body);
      toast('success', t('saved'), t('auditedNote'));
      onSaved();
    } catch (e) {
      const d = e instanceof ApiError && e.details && typeof e.details === 'object' ? (e.details as Record<string, string>) : null;
      if (d) setErrors(d);
      toast('error', t('actionFailed'), (e as Error).message);
    } finally { setBusy(false); }
  }

  const label = 'mb-1 block text-base font-semibold text-ink';
  const err = (k: string) => errors[k] && <span className="mt-1 block text-sm font-semibold text-danger">{errors[k]}</span>;
  return (
    <Modal open onClose={onClose} size="lg" title={orig ? t('correctNotice') : t('addNotice')} subtitle={t('noAutoFetch')}
      footer={<>
        <button type="button" className={tapSecondary} onClick={onClose}>{t('cancel')}</button>
        <button type="button" className={tapPrimary} disabled={busy || !online} onClick={() => void save()}>{busy ? t('sending') : orig ? t('correctNotice') : t('addNotice')}</button>
      </>}>
      <div className="space-y-4">
        {orig && (
          <label className="block">
            <span className={label}>{t('correctionNoteLabel')}<span className="text-danger"> *</span></span>
            <Textarea value={v.note} onChange={(e) => set('note', e.target.value)} rows={2} maxLength={500} className="text-base" aria-invalid={!!errors.note} />
            {err('note')}
            <span className="mt-1 block text-sm text-muted">{t('correctionHoldsTranslations')}</span>
          </label>
        )}
        <label className="block"><span className={label}>{t('fieldTitle')}<span className="text-danger"> *</span></span>
          <input value={v.title} onChange={(e) => set('title', e.target.value)} maxLength={200} className="input min-h-11 w-full text-base" aria-invalid={!!errors.title} />{err('title')}</label>
        <label className="block"><span className={label}>{t('fieldSummary')}<span className="text-danger"> *</span></span>
          <Textarea value={v.summary} onChange={(e) => set('summary', e.target.value)} rows={3} maxLength={1000} className="text-base" aria-invalid={!!errors.summary} />{err('summary')}</label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block"><span className={label}>{t('source')}</span>
            <select value={v.sourceId} onChange={(e) => set('sourceId', e.target.value)} disabled={!!orig} className="input min-h-11 w-full text-base">
              {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>{err('sourceId')}</label>
          <label className="block"><span className={label}>{t('fieldKind')}</span>
            <select value={v.kind} onChange={(e) => set('kind', e.target.value as NoticeKind)} className="input min-h-11 w-full text-base">
              {NOTICE_KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}` as StringKey)}</option>)}
            </select></label>
          <label className="block"><span className={label}>{t('fieldSeverity')}</span>
            <select value={v.severity} onChange={(e) => set('severity', e.target.value as NoticeSeverity)} className="input min-h-11 w-full text-base">
              {NOTICE_SEVERITIES.map((s) => <option key={s} value={s}>{t(`severity.${s}` as StringKey)}</option>)}
            </select></label>
        </div>
        <fieldset>
          <legend className={label}>{t('fieldArea')}</legend>
          <div className="flex flex-wrap gap-2">
            {NOTICE_AREAS.map((a) => (
              <label key={a} className={cn('inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-base', v.area === a ? 'border-primary bg-primary/10' : 'border-line')}>
                <input type="radio" name="notice-area" checked={v.area === a} onChange={() => set('area', a)} className="h-5 w-5" />{t(`area.${a}` as StringKey)}
              </label>
            ))}
          </div>
          {v.area === 'wards' && (
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('fieldWards')}>
              {wardIds.map((w) => (
                <label key={w} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-base">
                  <input type="checkbox" checked={v.wards.includes(w)} onChange={(e) => set('wards', e.target.checked ? [...v.wards, w] : v.wards.filter((x) => x !== w))} className="h-5 w-5" />{f('wardN', { w })}
                </label>
              ))}
            </div>
          )}
          {err('wards')}{err('area')}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          {(['eventStart', 'eventEnd', 'expiresAt'] as const).map((k) => (
            <label key={k} className="block"><span className={label}>{t(k === 'eventStart' ? 'fieldEventStart' : k === 'eventEnd' ? 'fieldEventEnd' : 'fieldExpires')}</span>
              <input type="datetime-local" value={v[k]} onChange={(e) => set(k, e.target.value)} className="input min-h-11 w-full text-base" />{err(k)}</label>
          ))}
        </div>
        {!orig && (
          <fieldset className="rounded-xl border border-line p-3">
            <legend className="px-1 text-base font-semibold text-ink">{t('translationsOptional')}</legend>
            <p className="mb-2 text-sm text-muted">{t('translationHeldNew')}</p>
            {LANGS.filter((l) => l !== srcLang).map((l) => (
              <div key={l} className="mb-3 space-y-2">
                <p className="text-sm font-semibold text-ink">{LANG_LABEL[l]}</p>
                <input aria-label={`${t('fieldTitle')} (${LANG_LABEL[l]})`} lang={l} value={tr[l].title} onChange={(e) => setTr((p) => ({ ...p, [l]: { ...p[l], title: e.target.value } }))} className="input min-h-11 w-full text-base" />
                <Textarea aria-label={`${t('fieldSummary')} (${LANG_LABEL[l]})`} lang={l} rows={2} value={tr[l].summary} onChange={(e) => setTr((p) => ({ ...p, [l]: { ...p[l], summary: e.target.value } }))} className="text-base" />
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={tr[l].checked} onChange={(e) => setTr((p) => ({ ...p, [l]: { ...p[l], checked: e.target.checked } }))} className="h-5 w-5" />{t('translationChecked')}
                </label>
              </div>
            ))}
          </fieldset>
        )}
        <p className="text-xs text-muted">{t('auditedNote')}</p>
      </div>
    </Modal>
  );
}

function WithdrawDialog({ notice, onClose, onDone }: { notice: CityNotice; onClose: () => void; onDone: () => void }) {
  const { t } = useT();
  const { toast } = useToast();
  const { online } = useApp();
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const bad = note.trim().length < 3;
  async function go() {
    setTouched(true);
    if (bad) return;
    setBusy(true);
    try { await officeApi.notices.withdraw(notice.id, note.trim()); toast('success', t('saved'), t('auditedNote')); onDone(); }
    catch (e) { toast('error', t('actionFailed'), (e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} size="sm" title={t('withdrawNotice')} subtitle={notice.title}
      footer={<>
        <button type="button" className={tapSecondary} onClick={onClose}>{t('cancel')}</button>
        <button type="button" className={cn(tapDanger, 'bg-red-700 text-white hover:bg-red-800')} disabled={busy || !online} onClick={() => void go()}>{t('withdrawNotice')}</button>
      </>}>
      <label className="block">
        <span className="mb-1 block text-base font-semibold text-ink">{t('withdrawReason')}<span className="text-danger"> *</span></span>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => setTouched(true)} rows={3} maxLength={500} className="text-base" aria-invalid={touched && bad} autoFocus />
        {touched && bad && <span className="mt-1 block text-sm font-semibold text-danger">{t('reasonRequired')}</span>}
      </label>
      <p className="mt-3 text-xs text-muted">{t('auditedNote')}</p>
    </Modal>
  );
}
