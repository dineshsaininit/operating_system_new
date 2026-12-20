/** "Needs you" on the private home page: things waiting in the businesses, worst first. Each row opens the right company and tab. */
import { useNavigate } from 'react-router-dom';
import { AlertOctagon, ArrowRight, Clock, ListTodo } from 'lucide-react';
import { businessApi } from '@/services/businessApi';
import type { Waiting } from '@/shared/business/views';
import { useBiz, useBizData, useBT } from '@/components/business/context';
import { ConcealButton, DataStatus, Empty, Money, Pill, Secret, Section } from '@/components/business/frame';
import type { Page } from '@/components/business/context';

/** Which page and tab each waiting item belongs to. */
export const WAITING_GOES: Record<Waiting['code'], { page: Page; tab: string }> = {
  forecast_over: { page: 'business', tab: 'projects' }, change_open: { page: 'business', tab: 'projects' }, bill_held: { page: 'business', tab: 'bills' },
  permit_soon: { page: 'business', tab: 'faces' },
  statement_held: { page: 'books', tab: 'bank' }, match_review: { page: 'books', tab: 'matching' }, sign_payment: { page: 'books', tab: 'payments' }, check_bank: { page: 'books', tab: 'payments' },
  disputed: { page: 'property', tab: 'land' }, rent_late: { page: 'property', tab: 'dues' }, lease_review: { page: 'property', tab: 'flats' },
};
const PATH: Record<Page, string> = { business: '/private/business', property: '/private/property', books: '/private/books' };

export default function NeedsYou() {
  const { t, lbl, day } = useBT();
  const { me, select } = useBiz();
  const nav = useNavigate();
  const d = useBizData('waiting', () => businessApi.waiting());
  const name = (id: string) => me?.companies.find((c) => c.id === id)?.name ?? id;
  const items = d.data?.items ?? [];
  const go = (w: Waiting) => {
    const to = WAITING_GOES[w.code];
    select(to.page, w.entity);
    // The company and tab travel in router state, never in the address.
    nav(PATH[to.page], { state: { entity: w.entity, tab: to.tab } });
  };
  return (
    <div className="mb-6">
      <div className="mb-3 flex justify-end"><ConcealButton /></div>
      <Section title={t('needsYou')} icon={ListTodo}>
        <div className="px-4 pt-3 sm:px-5"><DataStatus loading={d.loading} error={d.error} loadedAt={d.loadedAt} stale={d.stale} onRetry={d.reload} hasData={!!d.data} /></div>
        {d.data && !items.length && <Empty text={t('needsYouEmpty')} />}
        <ul className="divide-y divide-line">
          {items.map((w, i) => (
            <li key={`${w.code}-${w.entity}-${w.name}-${i}`}>
              <button type="button" onClick={() => go(w)} className="flex min-h-14 w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/70 sm:px-5">
                <Pill tone={w.level === 'red' ? 'red' : 'amber'} icon={w.level === 'red' ? AlertOctagon : Clock}>{w.level === 'red' ? t('urgent') : t('soon')}</Pill>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-semibold text-ink">{lbl('waiting', w.code)}</span>
                  <span className="block break-words text-sm text-muted">
                    {name(w.entity)} · {lbl('area', w.area)} · <Secret>{w.name}</Secret>
                    {w.amount !== undefined && <> · <Money value={w.amount} /></>}
                    {w.on && <> · {t('onDate', { d: day(w.on) })}</>}
                  </span>
                </span>
                <span className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary">{t('open')}<ArrowRight className="h-4 w-4" aria-hidden /></span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
