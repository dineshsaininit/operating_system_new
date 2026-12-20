/**
 * Businesses (master plan page 5): civil projects and billboard firms, one company at a time.
 * Civil: Projects / Work done / Bills. Billboards: Faces and bookings / Invoices / Result.
 */
import { useEffect, useState } from 'react';
import {
  AlertTriangle, BadgeCheck, Ban, Calendar, CheckCircle2, ClipboardCheck, FileText, Hammer, HandCoins, Image, Info, Landmark, LayoutGrid, Package, PenLine, Plus, Receipt, Scale,
  ShieldCheck, Truck, Wallet, XCircle,
} from 'lucide-react';
import { businessApi, type BillboardData, type CivilData } from '@/services/businessApi';
import { useBizData, useBT, useBiz, pct, qty } from '@/components/business/context';
import { ActionButton } from '@/components/business/ActionForm';
import { DataStatus, Empty, Facts, Figure, Figures, Fill, Item, Money, Note, Pill, RespTable, Secret, Section, TabBar } from '@/components/business/frame';
import { mumbaiDay } from '@/shared/business/rules';
import { HistoryList, PageFrame, usePageCompany } from './common';

type CivilTab = 'projects' | 'work' | 'bills';
type BoardTab = 'faces' | 'invoices' | 'result';

export default function Businesses() {
  const { t } = useBT();
  const pc = usePageCompany('business');
  const kind = pc.company?.areas.includes('civil') ? 'civil' : pc.company?.areas.includes('billboard') ? 'billboard' : null;
  return (
    <PageFrame title={t('businesses')} subtitle={t('businessesSub')} companies={pc.companies} entity={pc.entity} onPick={pc.setEntity}>
      {pc.entity && kind === 'civil' && <Civil key={pc.entity} entity={pc.entity} wantTab={pc.wantTab} clear={pc.clearWantTab} />}
      {pc.entity && kind === 'billboard' && <Billboard key={pc.entity} entity={pc.entity} wantTab={pc.wantTab} clear={pc.clearWantTab} />}
    </PageFrame>
  );
}

function useTab<T extends string>(all: T[], first: T, want: string | null, clear: () => void) {
  const [tab, setTab] = useState<T>(want && all.includes(want as T) ? (want as T) : first);
  useEffect(() => { if (want && all.includes(want as T)) { setTab(want as T); clear(); } }, [want]); // eslint-disable-line react-hooks/exhaustive-deps
  return [tab, setTab] as const;
}

// ───────────────────────────── Civil ─────────────────────────────
function Civil({ entity, wantTab, clear }: { entity: string; wantTab: string | null; clear: () => void }) {
  const { t } = useBT();
  const [tab, setTab] = useTab<CivilTab>(['projects', 'work', 'bills'], 'projects', wantTab, clear);
  const d = useBizData(`civil:${entity}`, () => businessApi.civil(entity));
  return (
    <>
      <TabBar value={tab} onChange={setTab} items={[{ value: 'projects', label: t('tab.projects'), icon: LayoutGrid }, { value: 'work', label: t('tab.work'), icon: Hammer }, { value: 'bills', label: t('tab.bills'), icon: Receipt }]} />
      <DataStatus loading={d.loading} error={d.error} loadedAt={d.loadedAt} stale={d.stale} onRetry={d.reload} hasData={!!d.data} />
      {d.data && tab === 'projects' && <Projects d={d.data} entity={entity} />}
      {d.data && tab === 'work' && <WorkDone d={d.data} />}
      {d.data && tab === 'bills' && <Bills d={d.data} entity={entity} />}
      {d.data && <HistoryList items={d.data.history} />}
    </>
  );
}

const codeOpts = (p: CivilData['projects'][number]) => p.packages.map((w) => ({ value: w.code, label: `${w.code} · ${w.name}` }));

function Projects({ d, entity }: { d: CivilData; entity: string }) {
  const { t, lbl, day } = useBT();
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2"><ActionButton name="project.add" base={{ entity }} primary /></div>
      {!d.projects.length && <Empty />}
      {d.projects.map((p) => {
        const f = p.figures;
        return (
          <Section key={p.id} title={p.name} icon={Landmark}
            action={<>
              <ActionButton name="change.add" base={{ project: p.id }} options={{ code: codeOpts(p) }} icon={PenLine} />
              <ActionButton name="work.claim" base={{ project: p.id }} options={{ code: codeOpts(p) }} icon={Hammer} />
              <ActionButton name="package.add" base={{ project: p.id }} />
            </>}>
            <div className="px-4 pt-3 text-sm text-muted sm:px-5">
              {t('client')}: <Secret>{p.client}</Secret> · {t('contract', { no: p.contractNo, r: p.revision })} · {t('fromTo', { from: day(p.start), to: day(p.end) })} · {t('retentionPct', { p: pct(p.retentionBps) })}
            </div>
            <div className="p-4 sm:p-5">
              <Figures>
                <Figure label={t('originalBudget')} value={f.original} />
                <Figure label={t('budgetNow')} value={f.budget} />
                <Figure label={t('forecast')} value={f.forecast} tone={f.over ? 'amber' : undefined} />
                <Figure label={t('overBy')} value={f.over} tone={f.over ? 'red' : 'green'} />
                <Figure label={t('billedVendors')} value={f.billed} />
                <Figure label={t('advanceLeft')} value={f.advanceLeft} />
              </Figures>
              {f.over > 0 && <Note tone="red">{t('overBy')}: <Money value={f.over} /></Note>}
            </div>
            <h3 className="border-t border-line px-4 pt-3 text-base font-semibold sm:px-5">{t('costCodes')}</h3>
            <RespTable caption={t('costCodes')} rows={f.codes} rowKey={(c) => c.code} cols={[
              { h: t('name'), cell: (c) => `${c.code} · ${c.name}` },
              { h: t('originalBudget'), cell: (c) => <Money value={c.original} />, num: true },
              { h: t('budgetNow'), cell: (c) => <Money value={c.budget} />, num: true },
              { h: t('ordered'), cell: (c) => <Money value={c.ordered} />, num: true },
              { h: t('billedVendors'), cell: (c) => <Money value={c.billed} />, num: true },
              { h: t('forecast'), cell: (c) => <Money value={c.forecast} className={c.forecast > c.budget ? 'font-semibold text-danger' : undefined} />, num: true },
            ]} />
            <h3 className="border-t border-line px-4 pt-3 text-base font-semibold sm:px-5">{t('changes')}</h3>
            {!p.changes.length && <Empty />}
            {p.changes.map((c) => (
              <Item key={c.id} title={c.title}
                badges={<Pill tone={c.status === 'signed' ? 'green' : c.status === 'declined' ? 'gray' : 'amber'}>{lbl('change', c.status)}</Pill>}
                meta={<>{c.code} · <Money value={c.amount} />{c.days ? ` · ${t('plusDays', { n: c.days })}` : ''} · {day(c.raisedOn)}</>}
                actions={c.status === 'proposed' && <ActionButton name="change.decide" base={{ project: p.id, change: c.id }} icon={Scale} about={c.title} />}>
                {c.status === 'proposed' && <p className="text-sm text-warn">{t('proposedNote')}</p>}
                {c.signedRef && <p className="text-sm text-muted">{t('signedRef', { ref: c.signedRef })}</p>}
              </Item>
            ))}
          </Section>
        );
      })}
    </>
  );
}

function WorkDone({ d }: { d: CivilData }) {
  const { t, day } = useBT();
  const project = (id: string) => d.projects.find((p) => p.id === id)?.name ?? id;
  return (
    <Section title={t('tab.work')} icon={Hammer}>
      <div className="px-4 pt-3 sm:px-5"><Note icon={Info}>{t('releaseNote')}</Note></div>
      {!d.work.length && <Empty />}
      {d.work.map((m) => {
        const f = m.figures;
        return (
          <Item key={m.id} title={m.item}
            badges={!m.certifiedOn ? <Pill tone="amber">{t('notCertified')}</Pill> : m.invoiceRef ? <Pill tone="blue">{t('invoiceRef', { ref: m.invoiceRef })}</Pill> : <Pill tone="green">{t('certified')}</Pill>}
            meta={<>{project(m.project)} · {m.code} · <Fill text={t('qtyRate')} parts={{ q: qty(m.claimedQty), u: m.unit, r: <Money value={m.rate} /> }} /> · {day(m.claimedOn)}</>}
            actions={<>
              {!m.certifiedOn && <ActionButton name="work.certify" base={{ id: m.id, rev: m.rev }} defaults={{ qty: String(m.claimedQty / 1000) }} icon={BadgeCheck} about={m.item} />}
              {m.certifiedOn && !m.invoiceRef && <ActionButton name="work.invoice" base={{ id: m.id, rev: m.rev }} icon={FileText} about={m.item} />}
              {m.invoiceRef && f.outstanding > 0 && <ActionButton name="work.receive" base={{ id: m.id, rev: m.rev }} icon={HandCoins} about={m.item} />}
              {f.retentionHeld > 0 && <ActionButton name="work.release" base={{ id: m.id, rev: m.rev }} icon={ShieldCheck} about={m.item} note={t('releaseNote')} />}
            </>}>
            {/* Four separate figures, never added into one. */}
            <Facts items={[
              [t('claimed'), <Money key="c" value={m.claimed} />],
              [t('certified'), <Money key="ce" value={m.certified} />],
              [t('invoiced'), <Money key="i" value={f.invoiced} />],
              [t('received'), <Money key="r" value={f.received} />],
            ]} />
            <div className="mt-3"><Facts items={[
              [t('retentionHeld'), <Money key="rh" value={f.retentionHeld} />],
              [t('deductions'), <Money key="d" value={m.deductions} />],
              [t('advanceCut'), <Money key="a" value={m.advanceCut} />],
              [t('collectible'), <Money key="co" value={f.collectible} />],
              [t('outstanding'), <Money key="o" value={f.outstanding} />],
            ]} /></div>
            {m.engineer && <p className="mt-2 text-sm text-muted">{t('certifiedBy', { e: m.engineer, ref: m.certificateRef ?? '' })}</p>}
          </Item>
        );
      })}
    </Section>
  );
}

function Bills({ d, entity }: { d: CivilData; entity: string }) {
  const { t, lbl, day } = useBT();
  const { duty } = useBiz();
  const vendor = (id: string) => d.vendors.find((v) => v.id === id)?.name ?? '';
  const project = (id: string) => d.projects.find((p) => p.id === id)?.name ?? id;
  const projectOpts = d.projects.map((p) => ({ value: p.id, label: p.name }));
  const vendorOpts = d.vendors.map((v) => ({ value: v.id, label: v.name }));
  const codesFor = (v: Record<string, unknown>) => { const p = d.projects.find((x) => x.id === v.project); return p ? codeOpts(p) : []; };
  return (
    <>
      <Section title={t('tab.bills')} icon={Receipt}>
        <div className="px-4 pt-3 sm:px-5">{duty === 'owner' && <Note icon={Info}>{t('sameNote')}</Note>}</div>
        {!d.bills.length && <Empty />}
        {d.bills.map((b) => (
          <Item key={b.id} title={<>{b.invoiceNo} · <Secret>{vendor(b.vendor)}</Secret></>}
            badges={<Pill tone={b.status === 'held' ? 'amber' : b.status === 'rejected' ? 'gray' : b.status === 'paid' ? 'green' : 'blue'}>{lbl('bill', b.status)}</Pill>}
            meta={<>{project(b.project)} · {day(b.date)} · <Money value={b.amount} strong /></>}
            actions={['ready', 'held'].includes(b.status) && <>
              <ActionButton name="bill.approve" base={{ id: b.id, rev: b.rev }} icon={CheckCircle2} about={b.invoiceNo} note={<>{t('sameNote')}{b.holds.length ? <> {t('holds')}: {b.holds.map((h) => lbl('hold', h)).join(', ')}.</> : null}</>} />
              <ActionButton name="bill.reject" base={{ id: b.id, rev: b.rev }} icon={XCircle} about={b.invoiceNo} />
            </>}>
            {b.holds.length > 0 && <div className="flex flex-wrap items-center gap-1.5"><span className="text-sm text-muted">{t('holds')}:</span>{b.holds.map((h) => <Pill key={h} tone="amber" icon={AlertTriangle}>{lbl('hold', h)}</Pill>)}</div>}
            {b.reviewNote && <p className="mt-1 text-sm text-muted">{t('reviewNote', { n: b.reviewNote })}</p>}
          </Item>
        ))}
      </Section>

      <Section title={t('orders')} icon={Package} action={<ActionButton name="order.add" options={{ project: projectOpts, code: codesFor, vendor: vendorOpts }} />}>
        {!d.orders.length && <Empty />}
        {d.orders.map((o) => (
          <Item key={o.id} title={o.title} badges={<Pill>{lbl('orderKind', o.kind)}</Pill>}
            meta={<>{project(o.project)} · {o.code} · <Secret>{vendor(o.vendor)}</Secret></>}
            actions={<>
              <ActionButton name="order.deliver" base={{ id: o.id, rev: o.rev }} icon={Truck} about={o.title} />
              <ActionButton name="bill.add" base={{ order: o.id }} icon={Receipt} about={o.title} />
            </>}>
            <Facts items={[[t('ordered'), <Money key="o" value={o.amount} />], [t('delivered'), <Money key="d" value={o.delivered} />]]} />
          </Item>
        ))}
      </Section>

      <Section title={t('vendors')} icon={Truck} action={<ActionButton name="vendor.add" base={{ entity }} />}>
        <div className="px-4 pt-3 sm:px-5"><Note icon={ShieldCheck}>{t('verifyNote')}</Note></div>
        {!d.vendors.length && <Empty />}
        {d.vendors.map((v) => (
          <Item key={v.id} title={<Secret>{v.name}</Secret>}
            badges={<Pill tone={v.payeeCheck === 'verified' ? 'green' : 'amber'} icon={v.payeeCheck === 'verified' ? ShieldCheck : AlertTriangle}>{lbl('payeeCheck', v.payeeCheck)}</Pill>}
            meta={v.account ? <Secret>{t('accountEnding', { n: v.account })}</Secret> : undefined}
            actions={<>
              <ActionButton name="vendor.payee" base={{ id: v.id, rev: v.rev }} icon={Wallet} about={v.name} />
              {v.payeeCheck !== 'verified' && <ActionButton name="vendor.verify" base={{ id: v.id, rev: v.rev }} icon={ShieldCheck} about={v.name} note={t('verifyNote')} />}
            </>} />
        ))}
      </Section>
    </>
  );
}

// ───────────────────────────── Billboards ─────────────────────────────
function Billboard({ entity, wantTab, clear }: { entity: string; wantTab: string | null; clear: () => void }) {
  const { t } = useBT();
  const [tab, setTab] = useTab<BoardTab>(['faces', 'invoices', 'result'], 'faces', wantTab, clear);
  const d = useBizData(`billboard:${entity}`, () => businessApi.billboard(entity));
  return (
    <>
      <Note tone="amber" icon={Info}>{t('bbAuthority')}</Note>
      <TabBar value={tab} onChange={setTab} items={[{ value: 'faces', label: t('tab.faces'), icon: Image }, { value: 'invoices', label: t('tab.invoices'), icon: FileText }, { value: 'result', label: t('tab.result'), icon: Scale }]} />
      <DataStatus loading={d.loading} error={d.error} loadedAt={d.loadedAt} stale={d.stale} onRetry={d.reload} hasData={!!d.data} />
      {d.data && tab === 'faces' && <Faces d={d.data} entity={entity} />}
      {d.data && tab === 'invoices' && <Invoices d={d.data} entity={entity} />}
      {d.data && tab === 'result' && <Result d={d.data} entity={entity} />}
      {d.data && <HistoryList items={d.data.history} />}
    </>
  );
}

function daysPill(left: number, text: string, t: ReturnType<typeof useBT>['t']) {
  return <Pill tone={left < 0 ? 'red' : left <= 30 ? 'amber' : 'gray'} icon={Calendar}>{text} · {left < 0 ? t('daysPast', { n: -left }) : t('daysLeft', { n: left })}</Pill>;
}

function Faces({ d, entity }: { d: BillboardData; entity: string }) {
  const { t, err, lbl, day } = useBT();
  const face = (id: string) => d.faces.find((f) => f.id === id)?.label ?? id;
  return (
    <>
      <Section title={t('tab.faces')} icon={Image} action={<>
        <ActionButton name="quote.add" base={{ entity }} options={{ face: d.faces.map((f) => ({ value: f.id, label: `${f.label} · ${f.place}` })) }} primary />
        <ActionButton name="face.add" base={{ entity }} />
      </>}>
        <div className="px-4 pt-3 sm:px-5"><Note icon={Info}>{t('busyNote')}</Note></div>
        {!d.faces.length && <Empty />}
        {d.faces.map((f) => (
          <Item key={f.id} title={`${f.label} · ${f.place}`}
            badges={<>{daysPill(f.permitLeft, t('permitTo', { d: day(f.permitTo) }), t)}{daysPill(f.agreementLeft, t('agreementTo', { d: day(f.agreementTo) }), t)}</>}
            meta={<>{f.size}{f.lit ? ` · ${t('lit')}` : ''}</>}
            actions={'landlord' in f && <ActionButton name="face.renew" base={{ id: f.id, rev: f.rev }} icon={Calendar} about={f.label} />}>
            {'landlord' in f && <div className="mb-3"><Facts items={[[t('landlord'), <Secret key="l">{f.landlord}</Secret>], [t('rentMonthly'), <Money key="r" value={f.rentMonthly} />]]} /></div>}
            <p className="text-sm font-semibold text-ink">{t('busyDates')}</p>
            {f.busy.length ? (
              <ul className="mt-1 flex flex-wrap gap-1.5">{f.busy.map((b) => <li key={`${b.from}${b.to}`}><Pill tone="blue">{t('fromTo', { from: day(b.from), to: day(b.to) })}</Pill></li>)}</ul>
            ) : <p className="text-sm text-muted">{t('free')}</p>}
          </Item>
        ))}
      </Section>

      <Section title={t('bookings')} icon={ClipboardCheck}>
        {!d.bookings.length && <Empty />}
        {d.bookings.map((b) => (
          <Item key={b.id} title={<><Secret>{b.customer}</Secret> · {t('faceLabel', { f: face(b.face) })}</>}
            badges={<Pill tone={b.status === 'booked' ? 'green' : b.status === 'cancelled' ? 'gray' : 'amber'}>{lbl('booking', b.status)}</Pill>}
            meta={<>{t('fromTo', { from: day(b.from), to: day(b.to) })} · {t('endsOn', { d: day(b.endsOn) })} · <Money value={b.monthly} /> {t('monthly').toLowerCase()}</>}
            actions={<>
              {b.status === 'quote' && <ActionButton name="quote.approve" base={{ id: b.id, rev: b.rev }} icon={CheckCircle2} about={face(b.face)} />}
              {b.status === 'approved' && <ActionButton name="booking.confirm" base={{ id: b.id, rev: b.rev }} icon={BadgeCheck} about={face(b.face)} primary />}
              {b.status !== 'cancelled' && <ActionButton name="artwork.add" base={{ id: b.id, rev: b.rev }} icon={Image} about={face(b.face)} />}
              {b.status === 'booked' && b.artwork.length > 0 && <ActionButton name="proof.add" base={{ id: b.id, rev: b.rev }} options={{ version: b.artwork.map((a) => ({ value: String(a.version), label: t('artwork', { n: a.version }) })) }} icon={FileText} about={face(b.face)} />}
              {b.status === 'booked' && b.proofCurrent && !b.deliveredOn && <ActionButton name="booking.deliver" base={{ id: b.id, rev: b.rev }} icon={CheckCircle2} about={face(b.face)} />}
              {b.status === 'booked' && <ActionButton name="booking.cancel" base={{ id: b.id, rev: b.rev }} icon={Ban} about={face(b.face)} />}
            </>}>
            {b.problem && <Note tone="amber">{err(b.problem)}</Note>}
            <div className="flex flex-wrap gap-1.5">
              {b.artwork.length ? <Pill>{t('artwork', { n: b.artwork.length })}</Pill> : <Pill tone="amber">{t('noArtwork')}</Pill>}
              {b.proof && (b.proofCurrent ? <Pill tone="green" icon={CheckCircle2}>{t('proofCurrent', { n: b.proof.version })}</Pill> : <Pill tone="red" icon={AlertTriangle}>{t('proofOld')}</Pill>)}
              {b.deliveredOn && <Pill tone="green">{t('deliveredOn', { d: day(b.deliveredOn) })}</Pill>}
            </div>
            {b.cancelledFrom && <p className="mt-2 text-sm text-muted">{t('cancelledFrom', { d: day(b.cancelledFrom), r: b.cancelReason ?? '' })}</p>}
          </Item>
        ))}
      </Section>
    </>
  );
}

function Invoices({ d, entity }: { d: BillboardData; entity: string }) {
  const { t, month, day } = useBT();
  const customer = (booking: string) => d.bookings.find((b) => b.id === booking)?.customer ?? '';
  return (
    <Section title={t('tab.invoices')} icon={FileText} action={<ActionButton name="billing.run" base={{ entity }} defaults={{ period: mumbaiDay().slice(0, 7) }} primary />}>
      {!d.invoices.length && <Empty />}
      {d.invoices.map((i) => {
        const f = i.figures, credits = i.credits.reduce((n, c) => n + c.amount, 0);
        const open = i.withholding.filter((w) => !w.certificateRef);
        return (
          <Item key={i.id} title={<>{i.no} · <Secret>{customer(i.booking)}</Secret></>}
            badges={<Pill tone={f.due > 0 ? 'amber' : 'green'}>{t('due')}: <Money value={f.due} /></Pill>}
            meta={<>{month(i.period)} · {t('daysOf', { d: i.days, n: i.periodDays })} · {day(i.on)}</>}
            actions={<>
              {f.due > 0 && <ActionButton name="invoice.receive" base={{ id: i.id, rev: i.rev }} icon={HandCoins} about={i.no} />}
              {f.due > 0 && <ActionButton name="invoice.withhold" base={{ id: i.id, rev: i.rev }} icon={Receipt} about={i.no} />}
              {open.length > 0 && <ActionButton name="invoice.certificate" base={{ id: i.id, rev: i.rev }} options={{ withholding: open.map((w) => ({ value: w.id, label: `${day(w.on)}` })) }} icon={BadgeCheck} about={i.no} />}
              <ActionButton name="invoice.credit" base={{ id: i.id, rev: i.rev }} icon={Plus} about={i.no} />
            </>}>
            <Facts items={[
              [t('amount'), <Money key="a" value={i.amount} />], [t('credits'), <Money key="c" value={credits} />], [t('paidIn'), <Money key="p" value={f.received} />],
              [t('verifiedWithholding'), <Money key="w" value={f.withheld} />], [t('unprovedWithholding'), <Money key="u" value={f.unproved} />], [t('due'), <Money key="d" value={f.due} strong />],
            ]} />
            <p className="mt-2 break-words text-sm text-muted"><Fill text={t('dueFormula')} parts={{ a: <Money value={i.amount} />, c: <Money value={credits} />, p: <Money value={f.received} />, w: <Money value={f.withheld} /> }} /></p>
            {open.map((w) => <p key={w.id} className="mt-1 text-sm text-warn"><AlertTriangle className="mr-1 inline h-4 w-4" aria-hidden /><Fill text={t('withholdingNo')} parts={{ a: <Money value={w.amount} /> }} /></p>)}
          </Item>
        );
      })}
    </Section>
  );
}

function Result({ d, entity }: { d: BillboardData; entity: string }) {
  const { t, lbl, month, day } = useBT();
  const face = (id?: string) => d.faces.find((f) => f.id === id)?.label ?? '';
  const last = d.months[d.months.length - 1];
  return (
    <>
      <Note icon={Info}>{t('resultNote')}</Note>
      {d.months.slice().reverse().map((m) => (
        <Section key={m.period} title={month(m.period)} icon={Scale}>
          <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-base font-semibold">{t('operatingResult')}</h3>
              <Facts items={[[t('earned'), <Money key="e" value={m.earned} />], [t('landlordRent'), <Money key="l" value={m.rent} />], [t('commission'), <Money key="c" value={m.commission} />], [t('operatingResult'), <Money key="r" value={m.result} strong />]]} />
            </div>
            <div>
              <h3 className="mb-2 text-base font-semibold">{t('cash')}</h3>
              <Facts items={[[t('cashIn'), <Money key="i" value={m.cashIn} />], [t('cashOut'), <Money key="o" value={m.cashOut} />], [t('netCash'), <Money key="n" value={m.cash} strong />]]} />
            </div>
          </div>
        </Section>
      ))}
      {last && (
        <Figures>
          <Figure label={t('depositsHeld')} value={last.depositsHeld} note={t('depositNote')} />
          <Figure label={t('depositsGiven')} value={last.depositsGiven} note={t('depositNote')} />
        </Figures>
      )}
      <Section title={t('entries')} icon={Wallet} action={<ActionButton name="firm.deposit" base={{ entity }} />}>
        {!d.entries.length && <Empty />}
        {d.entries.slice().reverse().map((e) => (
          <Item key={e.id} title={<>{lbl('firmKind', e.kind)}{e.face ? ` · ${face(e.face)}` : ''}</>}
            badges={e.paidOn ? <Pill tone="green">{t('paidOn', { d: day(e.paidOn), r: e.ref ?? '' })}</Pill> : <Pill tone="amber">{t('notPaid')}</Pill>}
            meta={<>{month(e.period)} · <Money value={e.amount} strong /></>}
            actions={!e.paidOn && <ActionButton name="firm.pay" base={{ id: e.id }} icon={HandCoins} about={lbl('firmKind', e.kind)} />} />
        ))}
      </Section>
    </>
  );
}
