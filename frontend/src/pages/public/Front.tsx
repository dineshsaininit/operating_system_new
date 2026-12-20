/**
 * Public front page: what this office is for, in one look. The clay city model, three doors (request a meeting,
 * check a request, staff sign-in), today's city notices and the four steps a request goes through.
 */
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronRight, RefreshCw } from 'lucide-react';
import { useApp } from '@/store/AppContext';
import { useApi } from '@/services/useApi';
import { officeApi } from '@/services/officeApi';
import { isLive, localized } from '@/shared/cityNotices';
import type { CityNotice, NoticeSeverity } from '@/shared/officeTypes';
import type { StringKey } from '@/i18n/strings';
import { tFront, type FrontKey } from '@/i18n/frontStrings';
import { tSignIn } from '@/i18n/signInStrings';
import { CityScene, sceneIsDark, sceneSky } from '@/components/CityScene';
import { SkyToggle } from '@/components/Sky';
import { useSky } from '@/services/sky';
import { ClayIcon } from '@/components/ClayIcon';
import { LoadingBlock, fmtWhen } from '@/components/officer';
import { SyntheticStrip } from '@/components/layout/AppShell';
import { PublicFooter, PublicHeader } from '@/components/layout/PublicChrome';
import { cn } from '@/lib/utils';

const SCENE_H = 'clamp(390px, 46vw, 600px)';
const SEVERITY_ORDER: Record<NoticeSeverity, number> = { severe: 0, moderate: 1, info: 2 };
const SEVERITY_DOT: Record<NoticeSeverity, string> = { severe: 'bg-danger', moderate: 'bg-warn', info: 'bg-muted' };
const SEVERITY_TEXT: Record<NoticeSeverity, string> = { severe: 'text-danger', moderate: 'text-warn', info: 'text-muted' };
const useNotices = () => useApi(() => officeApi.notices.list(), []);

export default function Front() {
  const { lang } = useApp();
  const ft = (k: FrontKey) => tFront(k, lang);
  const sky = useSky();
  const { period, rain } = sky;
  const notices = useNotices();
  const dark = sceneIsDark(period);

  return (
    <div className="flex min-h-full flex-col bg-bg">
      <SyntheticStrip />
      <PublicHeader wide />
      <main id="main" className="flex-1">
        <section aria-labelledby="front-title" className="sky-fade relative overflow-hidden" style={{ backgroundColor: sceneSky(period, rain) }}>
          {/* The headline overlaps only the empty sky at the top of the scene. */}
          <div className="relative z-10 mx-auto max-w-6xl px-4 pt-9 sm:px-6 sm:pt-14" style={{ marginBottom: `calc(${SCENE_H} * -0.34)` }}>
            <h1 id="front-title" className={cn('max-w-[22ch] text-balance text-[2.15rem] font-bold leading-[1.06] sm:text-5xl lg:text-[3.5rem]', dark ? 'text-[#FFF8EC]' : 'text-[#14223D]')}>
              {ft('heroTitle')}
            </h1>
            <p className={cn('mt-4 max-w-[36rem] text-lg leading-relaxed', dark ? 'text-[#EAE2D3]' : 'text-[#2A3550]')}>{ft('heroBody')}</p>
          </div>
          <CityScene period={period} rain={rain} className="w-full" style={{ height: SCENE_H }} />
          <div className="absolute inset-x-0 bottom-16 z-10 mx-auto flex max-w-6xl justify-end px-4 sm:bottom-36 sm:px-6">
            <SkyToggle sky={sky} big />
          </div>
        </section>

        <Doors />

        <TodayInMumbai {...notices} />

        <section aria-labelledby="front-steps" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 id="front-steps" className="text-3xl font-bold text-ink">{ft('stepsTitle')}</h2>
            <ol className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
              {(['step1', 'step2', 'step3', 'step4'] as const).map((k, i) => (
                <li key={k} className="relative border-t-2 border-line pt-5">
                  <span className="absolute -top-[1.15rem] left-0 grid h-9 w-9 place-items-center rounded-full border-2 border-line bg-surface font-display text-lg font-bold text-primary" aria-hidden>{i + 1}</span>
                  <h3 className="mt-2 font-display text-xl font-semibold text-ink">{ft(k)}</h3>
                  <p className="mt-1.5 text-base leading-relaxed text-muted">{ft(`${k}Body` as FrontKey)}</p>
                </li>
              ))}
            </ol>
            <p className="mt-10 flex items-center gap-3 text-base font-semibold text-ink"><ClayIcon name="clock" className="h-9 w-9" />{ft('walkIn')}</p>
          </div>
        </section>
      </main>
      <PublicFooter wide />
    </div>
  );
}

function Doors() {
  const { lang, t } = useApp();
  const ft = (k: FrontKey) => tFront(k, lang);
  const nav = useNavigate();
  const [ref, setRef] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const check = (e: FormEvent) => {
    e.preventDefault();
    const r = ref.trim().toUpperCase();
    if (!r) { input.current?.focus(); return; }
    nav(`/public/status?ref=${encodeURIComponent(r)}`);
  };
  const cream = '#FFF8EC';

  return (
    <div className="relative z-10 mx-auto -mt-10 max-w-6xl px-4 sm:-mt-24 sm:px-6">
      <div className="grid items-end gap-4 lg:grid-cols-[1.3fr_1fr_1fr] lg:gap-5">
        {/* 1. The main door: request a meeting */}
        <section aria-labelledby="door-request" className="rounded-[1.75rem] p-6 sm:p-8"
          style={{ color: cream, background: 'linear-gradient(165deg, #3A8463 0%, #26684C 55%, #1F5A41 100%)', boxShadow: 'inset 2px 3px 0 rgb(255 255 255 / .2), inset -2px -5px 10px rgb(0 0 0 / .18), 0 24px 40px -22px rgb(20 50 30 / .8), 0 3px 6px rgb(20 40 20 / .15)' }}>
          <ClayIcon name="letter" className="h-14 w-14" />
          <h2 id="door-request" className="mt-4 text-3xl font-bold sm:text-[2.1rem]">{t('requestMeeting')}</h2>
          <p className="mt-2 max-w-md text-base leading-relaxed opacity-95">{ft('doorRequestBody')}</p>
          <Link to="/public/request" className="clay-btn clay-btn-paper mt-6 w-full sm:w-auto">{ft('doorRequestAction')}<ArrowRight className="h-5 w-5" aria-hidden /></Link>
        </section>

        {/* 2. Check a request: the reference field is right on the card */}
        <section aria-labelledby="door-status" className="clay p-6">
          <ClayIcon name="ticket" className="h-12 w-12" />
          <h2 id="door-status" className="mt-3 text-2xl font-bold">{ft('doorStatusTitle')}</h2>
          <p className="mt-1.5 text-base text-muted">{ft('doorStatusBody')}</p>
          <form onSubmit={check} className="mt-4" noValidate>
            <label htmlFor="front-ref" className="mb-1.5 block text-base font-semibold">{ft('refLabel')}</label>
            <div className="flex gap-2">
              <input id="front-ref" ref={input} value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} maxLength={20}
                autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="AR-1042"
                className="input h-14 min-w-0 flex-1 font-mono text-lg" />
              <button type="submit" className="clay-btn px-5">{ft('doorStatusAction')}</button>
            </div>
          </form>
        </section>

        {/* 3. Officers and staff */}
        <section aria-labelledby="door-staff" className="rounded-[1.5rem] p-6"
          style={{ color: cream, background: 'linear-gradient(165deg, #2B4C82 0%, #1B3A6B 55%, #152F58 100%)', boxShadow: 'inset 2px 3px 0 rgb(255 255 255 / .16), inset -2px -5px 10px rgb(0 0 0 / .2), 0 20px 36px -22px rgb(10 20 50 / .8), 0 3px 6px rgb(10 20 40 / .15)' }}>
          <ClayIcon name="key" className="h-12 w-12" />
          <h2 id="door-staff" className="mt-3 text-2xl font-bold">{ft('doorStaffTitle')}</h2>
          <p className="mt-1.5 text-base leading-relaxed opacity-90">{tSignIn('lead', lang)}</p>
          <Link to="/signin" className="clay-btn clay-btn-paper mt-5 w-full">{tSignIn('title', lang)}<ChevronRight className="h-5 w-5" aria-hidden /></Link>
        </section>
      </div>
    </div>
  );
}

function TodayInMumbai({ data, loading, error, reload }: ReturnType<typeof useNotices>) {
  const { lang, t } = useApp();
  const ft = (k: FrontKey) => tFront(k, lang);
  const top = useMemo(() => {
    const now = new Date();
    return (data?.notices ?? [])
      .filter((n) => isLive(n, now))
      .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, 4);
  }, [data]);

  return (
    <section aria-labelledby="front-mumbai" className="mx-auto w-full max-w-6xl px-4 pb-14 pt-16 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="front-mumbai" className="text-3xl font-bold text-ink">{ft('todayInMumbai')}</h2>
        <Link to="/public/mumbai" className="inline-flex min-h-12 items-center gap-1 text-base font-semibold text-primary underline-offset-4 hover:underline">{t('seeCityNotices')}<ChevronRight className="h-5 w-5" aria-hidden /></Link>
      </div>
      <div className="mt-5">
        {loading && !data ? <LoadingBlock /> : !data ? (
          <div className="flex flex-wrap items-center gap-3 border-y border-line py-5" role="alert">
            <p className="text-base font-semibold text-ink">{error ? ft('noticesFailed') : ft('noLiveNotices')}</p>
            <button type="button" onClick={reload} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-base font-semibold text-ink hover:bg-surface-2"><RefreshCw className="h-4 w-4" aria-hidden />{t('tryAgain')}</button>
          </div>
        ) : top.length === 0 ? <p className="border-y border-line py-5 text-base text-muted">{ft('noLiveNotices')}</p> : (
          <ul className="divide-y divide-line border-y border-line">
            {top.map((n) => <NoticeRow key={n.id} n={n} />)}
          </ul>
        )}
      </div>
    </section>
  );
}

function NoticeRow({ n }: { n: CityNotice }) {
  const { lang, t } = useApp();
  const txt = localized(n, lang);
  return (
    <li className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[11rem_1fr]">
      <p className="flex flex-wrap items-center gap-x-2 text-sm sm:block sm:pt-1">
        <span className={cn('inline-flex items-center gap-2 font-bold', SEVERITY_TEXT[n.severity])}>
          <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', SEVERITY_DOT[n.severity])} aria-hidden />{t(`severity.${n.severity}` as StringKey)}
        </span>
        <span className="text-muted sm:mt-0.5 sm:block sm:pl-[1.125rem]"><span className="sm:hidden">· </span>{t(`kind.${n.kind}` as StringKey)}</span>
      </p>
      <div className="min-w-0">
        <p className="break-words text-lg font-semibold leading-snug text-ink">{txt.title}</p>
        <p className="mt-0.5 break-words text-base text-muted">{txt.summary}</p>
        <p className="mt-1 text-sm text-muted">
          {n.sourceName} · {fmtWhen(n.publishedAt, lang)}{n.demo && <> · <span className="font-semibold text-ink">{t('demo')}</span></>}
        </p>
      </div>
    </li>
  );
}
