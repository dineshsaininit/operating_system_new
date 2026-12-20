/** What the three business pages share: the chosen company, arriving from "Needs you", and the page frame. */
import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { History as HistoryIcon } from 'lucide-react';
import type { HistoryItem } from '@/shared/business/types';
import { ActionScope, ActionsProvider } from '@/components/business/ActionForm';
import { BizTitle, CompanyBar, CompanyPicker, Empty, Item, Secret, Section } from '@/components/business/frame';
import { companiesFor, useBiz, useBT, type Page } from '@/components/business/context';
import { ACTION_TEXT, type ActionName } from '@/i18n/businessStrings';

/** The company being looked at on a page. It lives in memory only and never in the address. */
export function usePageCompany(page: Page) {
  const { me, selected, select } = useBiz();
  const loc = useLocation();
  const nav = useNavigate();
  const companies = companiesFor(me, page);
  const arrived = loc.state as { entity?: string; tab?: string } | null;
  const [wantTab, setWantTab] = useState<string | null>(arrived?.tab ?? null);
  useEffect(() => {
    if (!arrived?.entity) return;
    select(page, arrived.entity);
    if (arrived.tab) setWantTab(arrived.tab);
    nav(loc.pathname, { replace: true, state: null });
  }, [arrived?.entity, arrived?.tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = selected[page];
  const entity = chosen && companies.some((c) => c.id === chosen) ? chosen : companies[0]?.id ?? null;
  const company = companies.find((c) => c.id === entity) ?? null;
  return { companies, entity, company, setEntity: (id: string) => select(page, id), wantTab, clearWantTab: () => setWantTab(null) };
}

export function PageFrame({ title, subtitle, companies, entity, onPick, pickerExtra, barName, children }: {
  title: string; subtitle: string; companies: { id: string; name: string }[]; entity: string | null; onPick: (id: string) => void; pickerExtra?: ReactNode; barName?: string; children: ReactNode;
}) {
  const { t } = useBT();
  const name = barName ?? companies.find((c) => c.id === entity)?.name ?? '';
  return (
    <div>
      <BizTitle title={title} subtitle={subtitle} />
      {!companies.length ? <Empty text={t('noCompanyHere')} /> : (
        <>
          {(companies.length > 1 || pickerExtra) && <CompanyPicker companies={companies} value={barName ? null : entity} onChange={onPick} extra={pickerExtra} />}
          <CompanyBar name={name} />
          {/* Totals of several companies are for reading; a change is always made inside one company. */}
          <ActionScope company={name} entity={barName ? null : entity}>
            <ActionsProvider>{children}</ActionsProvider>
          </ActionScope>
        </>
      )}
    </div>
  );
}

export function HistoryList({ items }: { items: HistoryItem[] }) {
  const { t, lang, stamp } = useBT();
  if (!items.length) return null;
  return (
    <Section title={t('history')} icon={HistoryIcon}>
      {items.slice(0, 10).map((h) => (
        <Item key={h.id} title={(ACTION_TEXT as Record<string, readonly [string, string, string]>)[h.action]?.[{ en: 0, mr: 1, hi: 2 }[lang]] ?? (h.action as ActionName)}
          meta={<>{stamp(h.at)} · <Secret>{h.by}</Secret></>} />
      ))}
    </Section>
  );
}
