/**
 * Property (master plan page 6): land, flats, dues and reminders for one owner at a time.
 * Totals across companies appear only after the owner presses "Show all companies together".
 */
import { useEffect, useState } from 'react';
import { AlertTriangle, BadgeCheck, Bell, Building, CalendarClock, CheckCircle2, ClipboardCheck, DoorClosed, FileSignature, HandCoins, Info, KeyRound, Layers, LayoutDashboard, MapPin, Pencil, PieChart, Receipt, ShieldCheck, TrendingUp, Trees } from 'lucide-react';
import { businessApi, type PropertyData } from '@/services/businessApi';
import { useBiz, useBizData, useBT, pct } from '@/components/business/context';
import { ActionButton, type Opt } from '@/components/business/ActionForm';
import { DataStatus, Empty, Facts, Figure, Figures, Fill, Item, Money, Note, Pill, Secret, Section, TabBar } from '@/components/business/frame';
import { tapSecondary } from '@/components/officer';
import type { Share } from '@/shared/business/types';
import { PageFrame, usePageCompany } from './common';

type Tab = 'overview' | 'land' | 'flats' | 'dues' | 'reminders';
const TABS: Tab[] = ['overview', 'land', 'flats', 'dues', 'reminders'];

export default function PropertyPage() {
  const { t } = useBT();
  const { duty } = useBiz();
  const pc = usePageCompany('property');
  const [together, setTogether] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  useEffect(() => { if (pc.wantTab && TABS.includes(pc.wantTab as Tab)) { setTab(pc.wantTab as Tab); setTogether(false); pc.clearWantTab(); } }, [pc.wantTab]); // eslint-disable-line react-hooks/exhaustive-deps
  const entities = together ? pc.companies.map((c) => c.id) : pc.entity ? [pc.entity] : [];
  const d = useBizData(entities.length ? `property:${entities.join(',')}` : null, () => businessApi.property(entities));
  const canCombine = duty === 'owner' && pc.companies.length > 1;
  return (
    <PageFrame title={t('property')} subtitle={t('propertySub')} companies={pc.companies} entity={pc.entity} onPick={(id) => { setTogether(false); pc.setEntity(id); }}
      barName={together ? t('allCompanies') : undefined}
      pickerExtra={canCombine && (together
        ? <button type="button" className={tapSecondary} onClick={() => setTogether(false)}><Layers className="h-4 w-4" aria-hidden />{t('backToOne')}</button>
        : <button type="button" className={tapSecondary} onClick={() => setTogether(true)}><Layers className="h-4 w-4" aria-hidden />{t('combineAll')}</button>)}>
      {together && <Note tone="purple" icon={Layers}>{t('combinedNote', { n: entities.length })}</Note>}
      <TabBar value={tab} onChange={setTab} items={[
        { value: 'overview', label: t('tab.overview'), icon: LayoutDashboard }, { value: 'land', label: t('tab.land'), icon: Trees }, { value: 'flats', label: t('tab.flats'), icon: Building },
        { value: 'dues', label: t('tab.dues'), icon: Receipt }, { value: 'reminders', label: t('tab.reminders'), icon: Bell },
      ]} />
      <DataStatus loading={d.loading} error={d.error} loadedAt={d.loadedAt} stale={d.stale} onRetry={d.reload} hasData={!!d.data} />
      {d.data && tab === 'overview' && <Overview d={d.data} />}
      {d.data && tab === 'land' && <Land d={d.data} />}
      {d.data && tab === 'flats' && <Flats d={d.data} />}
      {d.data && tab === 'dues' && <Dues d={d.data} />}
      {d.data && tab === 'reminders' && <Reminders d={d.data} />}
    </PageFrame>
  );
}

const holderOpts = (d: PropertyData): Opt[] => Object.entries(d.holders).map(([value, label]) => ({ value, label }));
const assetOpts = (d: PropertyData): Opt[] => Object.entries(d.names).map(([value, label]) => ({ value, label }));

function Shares({ shares, total, d }: { shares: Share[]; total: number; d: PropertyData }) {
  const { t } = useBT();
  return (
    <div>
      <p className="text-sm font-semibold text-ink">{t('shares')}</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">{shares.map((s) => <li key={s.holder}><Pill><Secret>{d.holders[s.holder] ?? s.holder}</Secret> · {pct(s.bps)}</Pill></li>)}</ul>
      {total < 10_000 && <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-warn"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />{t('shareIncomplete', { p: pct(total) })}</p>}
      {total > 10_000 && <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-danger"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />{t('shareOver', { p: pct(total) })}</p>}
    </div>
  );
}

function Values({ v }: { v: PropertyData['parcels'][number]['values'] }) {
  const { t, day } = useBT();
  return (
    <div className="mt-3">
      <p className="text-sm font-semibold text-ink">{t('valueHistory')}</p>
      {v.missing && <p className="text-sm font-semibold text-warn">{t('missingValue')}</p>}
      <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
        {v.all.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
            <span className="font-semibold">{x.kind === 'cost' ? t('kindCost') : t('kindValuation')}</span>
            <span>{day(x.on)}</span>
            <Money value={x.amount} currency={x.currency} strong />
            {x.uncertainty > 0 && <span className="text-muted">{t('plusMinus', { p: pct(x.uncertainty) })}</span>}
            <span className="text-muted">{x.source}</span>
            <Pill tone={x.verified ? 'green' : 'amber'}>{x.verified ? t('verified') : t('notVerified')}</Pill>
            {v.latest?.id === x.id && v.stale && <Pill tone="amber" icon={AlertTriangle}>{t('staleFlag')}</Pill>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-sm text-muted">{t('valuationNote')}</p>
    </div>
  );
}

function Overview({ d }: { d: PropertyData }) {
  const { t, lbl, day } = useBT();
  const p = d.portfolio;
  return (
    <>
      <div className="mb-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <div className="card p-4"><p className="text-sm text-muted">{t('assetsCount')}</p><p className="mt-1 text-xl font-bold">{p.assets}</p></div>
        <div className="card p-4"><p className="text-sm text-muted">{t('tab.flats')}</p><p className="mt-1 text-xl font-bold">{t('letOf', { a: p.let, b: p.flats })}</p></div>
      </div>
      <Figures>
        <Figure label={t('valueVerified')} value={p.value} note={t('valuationNote')} />
        <Figure label={t('rentExpected')} value={p.rentExpected} />
        <Figure label={t('rentReceived')} value={p.rentReceived} />
        <Figure label={t('overdueRent')} value={p.overdueRent} tone={p.overdueRent ? 'red' : undefined} />
        <Figure label={t('expenses')} value={p.expenses} />
        <Figure label={t('principalRepaid')} value={p.principal} />
        <Figure label={t('depositsApart')} value={p.deposits} />
        <Figure label={t('internalRent')} value={p.internalRent} />
      </Figures>
      {(p.apart.length > 0 || p.missing.length > 0) && (
        <Section title={t('keptApart')} icon={AlertTriangle}>
          {p.apart.map((a) => <Item key={a.asset} title={<Secret>{d.names[a.asset] ?? a.asset}</Secret>} badges={<Pill tone="amber">{lbl('why', a.why)}</Pill>} meta={<Money value={a.amount} currency={a.currency} />} />)}
          {p.missing.map((a) => <Item key={a} title={<Secret>{d.names[a] ?? a}</Secret>} badges={<Pill tone="amber">{t('missingValue')}</Pill>} />)}
        </Section>
      )}
      <Section title={t('nextDues')} icon={CalendarClock}>
        {!p.next.length && <Empty />}
        {p.next.map((n) => <Item key={n.id} title={<><Secret>{d.names[n.asset] ?? n.asset}</Secret> · {lbl('dueKind', n.kind)}</>} meta={<>{day(n.dueOn)} · <Money value={n.left} strong /></>} />)}
      </Section>
    </>
  );
}

function Land({ d }: { d: PropertyData }) {
  const { t, lbl, day } = useBT();
  const holders = holderOpts(d);
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2"><ActionButton name="parcel.add" options={{ holder: holders }} primary /></div>
      {!d.parcels.length && <Empty />}
      {d.parcels.map((x) => {
        const open = x.deed !== 'confirmed' || x.title !== 'clear';
        return (
          <Section key={x.id} title={t('tab.land')} icon={Trees}
            action={<>
              <ActionButton name="parcel.check" base={{ id: x.id, rev: x.rev }} icon={ClipboardCheck} about={x.name} />
              <ActionButton name="value.add" base={{ asset: x.id }} icon={TrendingUp} about={x.name} />
              <ActionButton name="parcel.cost" base={{ id: x.id, rev: x.rev }} icon={HandCoins} about={x.name} />
              <ActionButton name="asset.shares" base={{ id: x.id, rev: x.rev }} options={{ holder: holders }} defaults={{ shares: x.shares.map((s) => ({ holder: s.holder, percent: String(s.bps / 100) })) }} icon={PieChart} about={x.name} />
              {x.deed !== 'confirmed' && <ActionButton name="parcel.deed" base={{ id: x.id, rev: x.rev }} icon={FileSignature} about={x.name} note={t('deedVault')} />}
              {open && <ActionButton name="parcel.clear" base={{ id: x.id, rev: x.rev }} icon={BadgeCheck} about={x.name} />}
            </>}>
            <Item title={<Secret>{x.name}</Secret>}
              badges={<Pill tone={x.title === 'clear' ? 'green' : x.title === 'disputed' ? 'red' : 'amber'} icon={x.title === 'disputed' ? AlertTriangle : ShieldCheck}>{t('titleLabel')}: {lbl('title', x.title)}</Pill>}
              meta={<>{x.locality} · {t('survey', { s: x.surveyNo })} · {x.area} {x.unit} · <Fill text={t('boughtFrom')} parts={{ d: day(x.boughtOn), s: <Secret>{x.seller}</Secret> }} /></>}>
              {x.title === 'disputed' && <Note tone="red">{t('disputedWarn')}</Note>}
              {x.deed !== 'confirmed' ? <Note tone="amber" icon={FileSignature}>{t('deedMissing')}</Note> : <p className="mb-2 text-sm text-ok"><CheckCircle2 className="mr-1 inline h-4 w-4" aria-hidden />{t('deedConfirmed', { d: day(x.deedConfirmedOn) })}</p>}
              <p className="mb-3 text-sm text-muted"><KeyRound className="mr-1 inline h-4 w-4" aria-hidden />{t('deedVault')}</p>
              {x.pin && <Note icon={MapPin}>{t('pinNote')}</Note>}
              <Shares shares={x.shares} total={x.shareTotal} d={d} />
              <div className="mt-3">
                <p className="text-sm font-semibold text-ink">{t('costs')}</p>
                <ul className="mt-1 text-sm">{x.costs.map((c, i) => <li key={i} className="flex flex-wrap gap-2"><span>{c.label}</span><Money value={c.amount} /></li>)}</ul>
                <p className="mt-1 text-sm font-semibold">{t('total')}: <Money value={x.costs.reduce((n, c) => n + c.amount, 0)} /></p>
              </div>
              <div className="mt-3">
                <p className="text-sm font-semibold text-ink">{t('checks')}</p>
                <ul className="mt-1 grid gap-2 min-[420px]:grid-cols-2 lg:grid-cols-3">
                  {(Object.entries(x.checks) as [keyof typeof x.checks, (typeof x.checks)[keyof typeof x.checks]][]).map(([k, c]) => (
                    <li key={k} className="rounded-xl border border-line px-3 py-2 text-sm">
                      <span className="flex flex-wrap items-center gap-2 font-semibold">{lbl('check', k)} <Pill tone={c.state === 'verified' ? 'green' : c.state === 'problem' ? 'red' : 'amber'}>{lbl('checkState', c.state)}</Pill></span>
                      {c.sourceOn && <span className="block text-muted">{day(c.sourceOn)}</span>}
                      {c.note && <span className="block break-words text-muted">{c.note}</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-muted">{x.adviser && <>{t('adviser', { a: '' })}<Secret>{x.adviser}</Secret> · </>}{t('nextCheck', { d: day(x.nextCheck) })} · {x.checkLeft < 0 ? t('daysPast', { n: -x.checkLeft }) : t('daysLeft', { n: x.checkLeft })}</p>
              </div>
              <Values v={x.values} />
            </Item>
          </Section>
        );
      })}
    </>
  );
}

function Flats({ d }: { d: PropertyData }) {
  const { t, lbl, day } = useBT();
  const holders = holderOpts(d);
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2"><ActionButton name="flat.add" options={{ holder: holders }} primary /></div>
      {!d.flats.length && <Empty />}
      {d.flats.map((f) => {
        const leases = d.leases.filter((l) => l.flat === f.id);
        const name = `${f.building}, ${f.unit}`;
        return (
          <Section key={f.id} title={t('tab.flats')} icon={Building}
            action={<>
              <ActionButton name="lease.add" base={{ flat: f.id }} icon={KeyRound} about={name} />
              <ActionButton name="value.add" base={{ asset: f.id }} icon={TrendingUp} about={name} />
              <ActionButton name="asset.shares" base={{ id: f.id, rev: f.rev }} options={{ holder: holders }} defaults={{ shares: f.shares.map((s) => ({ holder: s.holder, percent: String(s.bps / 100) })) }} icon={PieChart} about={name} />
            </>}>
            <Item title={<Secret>{name}</Secret>} badges={<Pill tone={f.let ? 'green' : 'gray'}>{f.let ? t('letNow') : t('vacant')}</Pill>}
              meta={f.loanRef ? <Secret>{t('loanRef', { r: f.loanRef })}</Secret> : undefined}>
              <Shares shares={f.shares} total={f.shareTotal} d={d} />
              <Values v={f.values} />
            </Item>
            <h3 className="border-t border-line px-4 pt-3 text-base font-semibold sm:px-5">{t('leases')}</h3>
            {!leases.length && <Empty />}
            {leases.map((l) => {
              const live = l.status === 'active' || l.status === 'needs_review', closing = l.status === 'closing';
              return (
                <Item key={l.id} title={<Fill text={t('tenant')} parts={{ t: <Secret>{l.tenantRef}</Secret> }} />}
                  badges={<Pill tone={l.status === 'needs_review' ? 'red' : l.status === 'active' ? 'green' : 'amber'}>{lbl('lease', l.status)}</Pill>}
                  meta={<>{t('fromTo', { from: day(l.from), to: day(l.to) })} · {l.daysLeft < 0 ? t('daysPast', { n: -l.daysLeft }) : t('daysLeft', { n: l.daysLeft })} · {t('notice', { n: l.noticeDays })}{l.escalationBps ? ` · ${t('escalation', { p: pct(l.escalationBps) })}` : ''}</>}
                  actions={<>
                    {live && <ActionButton name="lease.revise" base={{ id: l.id, rev: l.rev }} icon={Pencil} about={name} />}
                    {live && <ActionButton name="lease.end" base={{ id: l.id, rev: l.rev }} icon={DoorClosed} about={name} />}
                    {closing && !l.closeout?.inspectedOn && <ActionButton name="lease.inspect" base={{ id: l.id, rev: l.rev }} icon={ClipboardCheck} about={name} />}
                    {closing && l.closeout?.inspectedOn && <ActionButton name="lease.deposit" base={{ id: l.id, rev: l.rev }} icon={HandCoins} about={name} note={t('noAutoDeduct')} />}
                    {closing && l.closeout?.inspectedOn && l.closeout.depositReview && <ActionButton name="lease.close" base={{ id: l.id, rev: l.rev }} icon={CheckCircle2} about={name} />}
                  </>}>
                  {l.status === 'needs_review' && <Note tone="red">{t('overlapNote')}</Note>}
                  {/* Deposit is shown apart from rent: it is held, not earned. */}
                  <Facts items={[[t('rent'), <Money key="r" value={l.rent} />], [t('depositHeld'), <Money key="d" value={l.deposit} />]]} />
                  {(closing || l.closeout) && <p className="mt-2 text-sm text-muted">{t('closeoutSteps', { i: l.closeout?.inspectedOn ? day(l.closeout.inspectedOn) : t('notYet'), d: l.closeout?.depositReview ? t('done') : t('notYet') })} · {t('noAutoDeduct')}</p>}
                </Item>
              );
            })}
          </Section>
        );
      })}
    </>
  );
}

function Dues({ d }: { d: PropertyData }) {
  const { t, lbl, day, month } = useBT();
  return (
    <Section title={t('tab.dues')} icon={Receipt} action={<ActionButton name="due.add" options={{ asset: assetOpts(d) }} primary />}>
      {!d.dues.length && <Empty />}
      {d.dues.map((x) => {
        const cleared = x.cleared.reduce((n, r) => n + r.amount, 0);
        return (
          <Item key={x.id} title={<><Secret>{d.names[x.asset] ?? x.asset}</Secret> · {lbl('dueKind', x.kind)}</>}
            badges={x.late ? <Pill tone="red" icon={AlertTriangle}>{t('late')}</Pill> : x.left === 0 ? <Pill tone="green">{t('done')}</Pill> : undefined}
            meta={<>{month(x.period)} · {day(x.dueOn)}</>}
            actions={x.left > 0 && <ActionButton name="due.clear" base={{ id: x.id, rev: x.rev }} icon={HandCoins} about={lbl('dueKind', x.kind)} />}>
            <Facts items={[[t('expected'), <Money key="e" value={x.expected} />], [t('cleared'), <Money key="c" value={cleared} />], [t('left'), <Money key="l" value={x.left} strong />]]} />
            {x.kind === 'loan' && <p className="mt-2 text-sm text-muted"><Fill text={t('loanSplit')} parts={{ p: <Money value={x.principal ?? 0} />, i: <Money value={x.interest ?? 0} /> }} /> · {t('principalRepaid')}</p>}
            {cleared > 0 && x.left > 0 && <p className="mt-1 text-sm text-warn">{t('partialNote')}</p>}
          </Item>
        );
      })}
    </Section>
  );
}

function Reminders({ d }: { d: PropertyData }) {
  const { t, lbl, day } = useBT();
  return (
    <Section title={t('tab.reminders')} icon={Bell} action={<ActionButton name="reminder.add" options={{ asset: assetOpts(d) }} primary />}>
      <div className="px-4 pt-3 sm:px-5"><Note icon={Info}>{t('lockText', { text: t('lockNeutral') })}</Note></div>
      {!d.reminders.length && <Empty />}
      {d.reminders.map((r) => (
        <Item key={r.id} title={<>{day(r.on)} · {lbl('reminderKind', r.kind)}</>}
          badges={<>{r.status === 'active' && <Pill tone={r.step === 'past' || r.step === '7' ? 'red' : r.step === '30' ? 'amber' : 'gray'}>{lbl('step', r.step)}</Pill>}<Pill tone={r.status === 'active' ? 'blue' : 'gray'}>{lbl('reminderStatus', r.status)}</Pill></>}
          meta={<><Secret>{d.names[r.asset] ?? r.asset}</Secret>{r.note ? <> · <Secret>{r.note}</Secret></> : null}</>}
          actions={r.status === 'active' && <ActionButton name="reminder.done" base={{ id: r.id, rev: r.rev }} icon={CheckCircle2} />} />
      ))}
    </Section>
  );
}
