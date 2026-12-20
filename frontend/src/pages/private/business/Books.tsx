/**
 * Books (master plan page 7): summary, bank, matching, payments, month close and, for the owner, who can see what.
 * This app never moves money: a payment here is an approval trail, and the bank's answer is recorded by hand.
 */
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BadgeCheck, Ban, CalendarCheck, CheckCircle2, ClipboardCheck, FileText, Landmark, Link2, Lock, MessageSquare, PenLine, Pencil, RefreshCw, Scale, ScrollText, ShieldCheck, Undo2, Upload, UserMinus, UserPlus, Users, Wallet } from 'lucide-react';
import { businessApi, type BankData } from '@/services/businessApi';
import { mumbaiDay, reportProblem } from '@/shared/business/rules';
import { useBiz, useBizData, useBT } from '@/components/business/context';
import { ActionButton, type Opt } from '@/components/business/ActionForm';
import { DataStatus, Empty, Facts, Figure, Figures, Fill, Item, Money, Note, Pill, RespTable, Secret, Section, TabBar } from '@/components/business/frame';
import { HistoryList, PageFrame, usePageCompany } from './common';

type Tab = 'summary' | 'bank' | 'matching' | 'payments' | 'close' | 'access';
const TABS: Tab[] = ['summary', 'bank', 'matching', 'payments', 'close', 'access'];

export default function BooksPage() {
  const { t } = useBT();
  const { duty, me } = useBiz();
  const pc = usePageCompany('books');
  const owner = duty === 'owner';
  const [tab, setTab] = useState<Tab>('summary');
  useEffect(() => { if (pc.wantTab && TABS.includes(pc.wantTab as Tab)) { setTab(pc.wantTab as Tab); pc.clearWantTab(); } }, [pc.wantTab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tab === 'access' && !owner) setTab('summary'); }, [tab, owner]);
  const entity = pc.entity;
  const currency = me?.companies.find((c) => c.id === entity)?.currency ?? 'INR';
  const bank = useBizData(entity && tab !== 'access' ? `bank:${entity}` : null, () => businessApi.bank(entity!));
  const items = [
    { value: 'summary' as const, label: t('tab.summary'), icon: Scale }, { value: 'bank' as const, label: t('tab.bank'), icon: Landmark },
    { value: 'matching' as const, label: t('tab.matching'), icon: Link2 }, { value: 'payments' as const, label: t('tab.payments'), icon: Wallet },
    { value: 'close' as const, label: t('tab.close'), icon: CalendarCheck },
    ...(owner ? [{ value: 'access' as const, label: t('tab.access'), icon: Users }] : []),
  ];
  return (
    <PageFrame title={t('books')} subtitle={t('booksSub')} companies={pc.companies} entity={entity} onPick={pc.setEntity}>
      <TabBar value={tab} onChange={setTab} items={items} />
      {tab === 'summary' && entity && <Summary entity={entity} currency={currency} bank={bank.data} />}
      {tab !== 'summary' && tab !== 'access' && <DataStatus loading={bank.loading} error={bank.error} loadedAt={bank.loadedAt} stale={bank.stale} onRetry={bank.reload} hasData={!!bank.data} />}
      {bank.data && tab === 'bank' && <Bank d={bank.data} />}
      {bank.data && tab === 'matching' && <Matching d={bank.data} />}
      {bank.data && tab === 'payments' && <Payments d={bank.data} />}
      {bank.data && tab === 'close' && <MonthClose d={bank.data} />}
      {bank.data && tab !== 'access' && tab !== 'summary' && <HistoryList items={bank.data.history} />}
      {tab === 'access' && owner && <Access />}
    </PageFrame>
  );
}

// ───────────── Summary ─────────────
const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const yearStart = (d: string) => { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return `${m >= 4 ? y : y - 1}-04-01`; };
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

function Summary({ entity, currency, bank }: { entity: string; currency: string; bank: BankData | null }) {
  const { t, lbl, day, month } = useBT();
  const today = mumbaiDay();
  const [from, setFrom] = useState(() => monthStart(today));
  const [to, setTo] = useState(today);
  const ok = isDay(from) && isDay(to) && from <= to;
  const r = useBizData(ok ? `summary:${entity}:${from}:${to}` : null, () => businessApi.summary(entity, from, to), (x) => reportProblem(x, { entity, currency, from, to }));
  const o = useBizData(`obligations:${entity}`, () => businessApi.obligations(entity));
  const preset = (f: string) => { setFrom(f); setTo(today); };
  const chart = useMemo<Opt[]>(() => (bank?.chart ?? []).map((a) => ({ value: a.code, label: `${a.code} · ${a.name}` })), [bank]);
  const groups = ['income', 'cost', 'expense', 'asset', 'liability', 'equity'] as const;
  return (
    <>
      <div className="card mb-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div><label htmlFor="bk-from" className="mb-1 block text-sm font-semibold">{t('from')}</label><input id="bk-from" type="date" className="input h-12 text-base" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><label htmlFor="bk-to" className="mb-1 block text-sm font-semibold">{t('to')}</label><input id="bk-to" type="date" className="input h-12 text-base" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></div>
          <button type="button" className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm font-semibold hover:bg-surface-2" aria-pressed={from === monthStart(today) && to === today} onClick={() => preset(monthStart(today))}>{t('thisMonth')}</button>
          <button type="button" className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm font-semibold hover:bg-surface-2" aria-pressed={from === yearStart(today) && to === today} onClick={() => preset(yearStart(today))}>{t('thisYear')}</button>
        </div>
        {!ok && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{t('fromTo', { from: day(from), to: day(to) })} · {lbl('checkState', 'problem')}</p>}
      </div>
      <DataStatus loading={r.loading} error={r.error} loadedAt={r.loadedAt} stale={r.stale} onRetry={r.reload} hasData={!!r.data} />
      {r.data && (
        <>
          <Note tone="amber" icon={Wallet}>{t('profitNotCash')}</Note>
          <h2 className="mb-2 text-base font-semibold">{t('pAndL')}: {t('fromTo', { from: day(r.data.from), to: day(r.data.to) })}</h2>
          <Figures>
            <Figure label={t('income')} value={r.data.income} currency={r.data.currency} />
            <Figure label={t('directCost')} value={r.data.cost} currency={r.data.currency} />
            <Figure label={t('expense')} value={r.data.expense} currency={r.data.currency} />
            <Figure label={t('net')} value={r.data.net} currency={r.data.currency} tone={r.data.net < 0 ? 'red' : 'green'} note={<><CheckCircle2 className="mr-1 inline h-4 w-4 text-ok" aria-hidden />{t('checkNet')}: {t('checksOut')}</>} />
          </Figures>
          <h2 className="mb-2 text-base font-semibold">{t('balanceSheet', { d: day(r.data.to) })}</h2>
          <Figures>
            <Figure label={t('assets')} value={r.data.assets} currency={r.data.currency} />
            <Figure label={t('liabilities')} value={r.data.liabilities} currency={r.data.currency} />
            <Figure label={t('equity')} value={r.data.equity} currency={r.data.currency} note={<><CheckCircle2 className="mr-1 inline h-4 w-4 text-ok" aria-hidden />{t('checkBalance')}: {t('checksOut')}</>} />
          </Figures>
          <p className="mb-4 break-all text-sm text-muted"><ShieldCheck className="mr-1 inline h-4 w-4" aria-hidden />{t('checkpoint', { c: r.data.checkpoint.slice(0, 16) })}</p>
          <Section title={t('lines')} icon={ScrollText}>
            {groups.map((g) => {
              const rows = r.data!.lines.filter((l) => l.type === g && l.amount !== 0);
              if (!rows.length) return null;
              return (
                <div key={g} className="border-b border-line last:border-b-0">
                  <h3 className="px-4 pt-3 text-sm font-semibold text-muted sm:px-5">{lbl('accountType', g)}</h3>
                  <RespTable rows={rows} rowKey={(l) => l.code} caption={lbl('accountType', g)} cols={[
                    { h: t('name'), cell: (l) => `${l.code} · ${l.name}` },
                    { h: t('amount'), cell: (l) => <Money value={l.amount} currency={r.data!.currency} />, num: true },
                  ]} />
                </div>
              );
            })}
          </Section>
        </>
      )}
      <Section title={t('obligations')} icon={Scale}>
        <div className="px-4 pt-3 sm:px-5"><DataStatus loading={o.loading} error={o.error} loadedAt={o.loadedAt} stale={o.stale} onRetry={o.reload} hasData={!!o.data} /></div>
        {o.data && !(o.data.dues ?? []).length && !(o.data.bills ?? []).length && !(o.data.entries ?? []).length && <Empty />}
        {(o.data?.dues ?? []).map((x) => <Item key={x.id} title={<>{t('duesUnpaid')} · {lbl('dueKind', x.kind)}</>} meta={<>{month(x.period)} · {day(x.dueOn)}</>} badges={x.late ? <Pill tone="red">{t('late')}</Pill> : undefined} actions={<Money value={x.left} strong />} />)}
        {(o.data?.bills ?? []).map((x) => <Item key={x.id} title={<><Secret>{x.payee}</Secret> · {t('billsUnpaid')}</>} meta={<>{x.invoiceNo} · {day(x.date)}</>} actions={<Money value={x.amount} strong />} />)}
        {(o.data?.entries ?? []).map((x) => <Item key={x.id} title={<>{lbl('firmKind', x.kind)} · {t('notPaid')}</>} meta={month(x.period)} actions={<Money value={x.amount} strong />} />)}
      </Section>
      {bank && <Journals d={bank} chart={chart} />}
    </>
  );
}

function Journals({ d, chart }: { d: BankData; chart: Opt[] }) {
  const { t, lbl, day } = useBT();
  const name = (code: string) => d.chart.find((a) => a.code === code)?.name ?? code;
  return (
    <Section title={t('journals')} icon={ScrollText} action={<ActionButton name="journal.post" options={{ code: chart }} primary />}>
      {d.lockedTo && <div className="px-4 pt-3 sm:px-5"><Note icon={Lock}>{t('lockedTo', { d: day(d.lockedTo) })}</Note></div>}
      {!d.journals.length && <Empty />}
      {d.journals.map((j) => (
        <Item key={j.id} title={<>{day(j.on)} · <Secret>{j.memo}</Secret></>}
          badges={j.reversalOf ? <Pill tone="amber" icon={Undo2}>{t('reversalOf', { id: j.reversalOf })}</Pill> : undefined}
          meta={<>{j.id} · {t('evidenceRef', { e: j.evidence })}</>}
          actions={!j.reversalOf && !d.journals.some((x) => x.reversalOf === j.id) && <ActionButton name="journal.reverse" base={{ id: j.id }} icon={Undo2} about={j.id} />}>
          <ul className="grid gap-1 text-sm">
            {j.lines.map((l, i) => <li key={i} className="flex flex-wrap justify-between gap-2"><span className="break-words">{l.code} · {name(l.code)} · {lbl('side', l.side)}</span><Money value={l.amount} /></li>)}
          </ul>
        </Item>
      ))}
    </Section>
  );
}

// ───────────── Bank ─────────────
function Bank({ d }: { d: BankData }) {
  const { t, lbl, err, day, stamp } = useBT();
  const accounts: Opt[] = d.accounts.map((a) => ({ value: a.id, label: `${a.name} ··${a.ending}` }));
  return (
    <>
      <Section title={t('tab.bank')} icon={Landmark} action={<ActionButton name="statement.import" options={{ account: accounts }} icon={Upload} label={t('importTitle')} primary />}>
        {!d.accounts.length && <Empty />}
        {d.accounts.map((a) => {
          const last = d.statements.find((s) => s.account === a.id && s.status === 'accepted');
          return (
            <Item key={a.id} title={<><Secret>{a.name}</Secret> ··{a.ending}</>} meta={a.upTo ? t('upTo', { d: day(a.upTo) }) : t('noStatement')}>
              <Facts items={[[t('bankBalance'), <Money key="b" value={a.balance} currency={a.currency} />], [t('opening'), <Money key="o" value={a.opening} currency={a.currency} />]]} />
              {last && <p className="mt-2 text-sm text-muted">{t('madeAt', { d: stamp(last.sourceAt) })}</p>}
            </Item>
          );
        })}
      </Section>
      <Section title={t('statements')} icon={FileText}>
        {!d.statements.length && <Empty />}
        {d.statements.map((s) => (
          <Item key={s.id} title={<span className="break-all">{s.file}</span>}
            badges={<Pill tone={s.status === 'accepted' ? 'green' : 'red'} icon={s.status === 'accepted' ? CheckCircle2 : AlertTriangle}>{lbl('statement', s.status)}</Pill>}
            meta={<>{s.from && s.to ? `${t('fromTo', { from: day(s.from), to: day(s.to) })} · ` : ''}{t('rowsInfo', { r: s.rows, a: s.added })} · <Fill text={t('importedBy')} parts={{ d: stamp(s.importedAt), n: <Secret>{s.importedBy}</Secret> }} /></>}>
            {s.status === 'quarantined' && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/[0.06] p-3">
                <p className="text-sm font-semibold text-danger">{t('heldBecause')}</p>
                <ul className="mt-1 list-disc pl-5 text-sm">{s.reasons.map((code) => <li key={code}>{err(code)}</li>)}</ul>
              </div>
            )}
            {s.status === 'accepted' && <Facts items={[[t('opening'), <Money key="o" value={s.opening} currency={s.currency} />], [t('bankBalance'), <Money key="c" value={s.closing} currency={s.currency} />]]} />}
          </Item>
        ))}
      </Section>
      <Section title={t('bankRows')} icon={ScrollText}>
        {!d.rows.length ? <Empty /> : (
          <RespTable rows={d.rows.slice(0, 100)} rowKey={(r) => r.id} caption={t('bankRows')} cols={[
            { h: t('date'), cell: (r) => day(r.on) },
            { h: t('ref'), cell: (r) => <span className="break-all">{r.ref}</span> },
            { h: t('name'), cell: (r) => <Secret>{r.text}</Secret> },
            { h: t('status'), cell: (r) => <Pill tone={r.state === 'matched' ? 'green' : r.state === 'review' ? 'amber' : 'gray'}>{lbl('row', r.state)}</Pill> },
            { h: t('amount'), cell: (r) => <Money value={r.amount} />, num: true },
          ]} />
        )}
      </Section>
    </>
  );
}

// ───────────── Matching ─────────────
function Matching({ d }: { d: BankData }) {
  const { t, lbl, err, day } = useBT();
  const accounts: Opt[] = d.accounts.map((a) => ({ value: a.id, label: `${a.name} ··${a.ending}` }));
  return (
    <Section title={t('settlements')} icon={Link2} action={<ActionButton name="settlement.add" options={{ account: accounts }} primary />}>
      <div className="px-4 pt-3 sm:px-5"><Note icon={Link2}>{t('matchAdvice')}</Note></div>
      {!d.settlements.length && <Empty />}
      {d.settlements.map((x) => {
        const net = x.gross - x.fee;
        const free = d.rows.filter((r) => r.account === x.account && (r.state === 'candidate' || (r.state === 'review' && r.settlement === x.id)));
        const rowOpts: Opt[] = free.map((r) => ({ value: r.id, label: `${day(r.on)} · ${r.ref} · ${(r.amount / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` }));
        return (
          <Item key={x.id} title={<span className="break-all">{x.providerRef}</span>}
            badges={<><Pill tone={x.state === 'matched' ? 'green' : x.state === 'review' ? 'amber' : 'gray'}>{lbl('settlement', x.state)}</Pill><Pill tone={x.provider === 'settled' ? 'green' : x.provider === 'unknown' ? 'gray' : 'red'}>{lbl('provider', x.provider)}</Pill></>}
            meta={<>{day(x.on)}{x.evidence ? <> · {t('evidenceRef', { e: x.evidence })}</> : null}</>}
            actions={x.state !== 'matched' && <>
              <ActionButton name="settlement.match" base={{ id: x.id, rev: x.rev }} options={{ rows: rowOpts }} defaults={{ net, rowAmounts: Object.fromEntries(free.map((r) => [r.id, r.amount])), rows: x.rows }} icon={Link2} about={x.providerRef} />
              <ActionButton name="settlement.update" base={{ id: x.id, rev: x.rev }} defaults={{ provider: x.provider, evidence: x.evidence ?? '' }} icon={Pencil} about={x.providerRef} />
            </>}>
            <p className="text-base"><Fill text={t('grossFee')} parts={{ g: <Money value={x.gross} currency={x.currency} />, f: <Money value={x.fee} currency={x.currency} />, n: <Money value={net} currency={x.currency} strong /> }} /></p>
            {x.rows.length > 0 && <p className="mt-1 text-sm text-muted">{t('matchedRows', { n: x.rows.length })}</p>}
            {x.reason && <p className="mt-1 text-sm font-semibold text-warn"><AlertTriangle className="mr-1 inline h-4 w-4" aria-hidden />{err(x.reason)}</p>}
          </Item>
        );
      })}
    </Section>
  );
}

// ───────────── Payments ─────────────
const STEPS = ['stepPrepared', 'stepReviewed', 'stepSigned', 'stepBank'] as const;
const reached = (state: string) => ({ prepared: 1, reviewed: 2, signed: 3, unknown: 3, paid: 4, void: 0 } as Record<string, number>)[state] ?? 0;
const rupees = (minor: number) => (minor / 100).toFixed(2);

function Payments({ d }: { d: BankData }) {
  const { t, lbl, err, day } = useBT();
  const bills: Opt[] = d.payableBills.map((b) => ({ value: b.id, label: `${b.invoiceNo} · ${b.payee} · ${(b.amount / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` }));
  const vendors: Opt[] = d.payees.map((v) => ({ value: v.id, label: `${v.name} · ${lbl('payeeCheck', v.payeeCheck)}` }));
  const reason = (r?: string) => (r && /^[a-z_]+$/.test(r) ? err(r) : r ?? '');
  return (
    <>
      <Note tone="blue" icon={Ban}>{t('neverMoves')}</Note>
      {d.payableBills.length > 0 && (
        <Section title={t('payableBills')} icon={FileText}>
          {d.payableBills.map((b) => <Item key={b.id} title={<><Secret>{b.payee}</Secret> · {b.invoiceNo}</>} actions={<><Money value={b.amount} strong /><ActionButton name="payment.prepare" options={{ bill: bills, vendor: vendors }} defaults={{ bill: b.id }} icon={PenLine} about={b.invoiceNo} /></>} />)}
        </Section>
      )}
      <Section title={t('tab.payments')} icon={Wallet} action={<ActionButton name="payment.prepare" options={{ bill: bills, vendor: vendors }} primary />}>
        {!d.payments.length && <Empty />}
        {d.payments.map((p) => {
          const n = reached(p.state), live = ['prepared', 'reviewed', 'signed'].includes(p.state);
          const said: Opt[] = (p.state === 'unknown' ? ['paid', 'not_paid'] : ['paid', 'unknown']).map((v) => ({ value: v, label: lbl('said', v) }));
          return (
            <Item key={p.id} title={<><Secret>{p.payee}</Secret> ··{p.ending}</>}
              badges={<>
                <Pill tone={p.state === 'paid' ? 'green' : p.state === 'unknown' ? 'red' : p.state === 'void' ? 'gray' : 'blue'}>{lbl('payment', p.state)}</Pill>
                <Pill tone={p.payeeCheck === 'verified' ? 'green' : 'amber'}>{lbl('payeeCheck', p.payeeCheck)}</Pill>
                {p.expired && <Pill tone="red">{t('mandateOver')}</Pill>}
              </>}
              meta={<><Secret>{p.purpose}</Secret> · {t('evidenceRef', { e: p.evidence })} · {t('validTo', { d: day(p.validTo) })}</>}
              actions={<>
                {live && <ActionButton name="payment.change" base={{ id: p.id, rev: p.rev }} defaults={{ amount: rupees(p.amount), validTo: p.validTo }} icon={Pencil} />}
                {p.state === 'prepared' && <ActionButton name="payment.review" base={{ id: p.id, rev: p.rev }} icon={ClipboardCheck} />}
                {p.state === 'reviewed' && <ActionButton name="payment.sign" base={{ id: p.id, rev: p.rev }} icon={PenLine} primary />}
                {(p.state === 'signed' || p.state === 'unknown') && <ActionButton name="payment.bank" base={{ id: p.id, rev: p.rev }} options={{ said }} icon={Landmark} primary={p.state === 'unknown'} />}
                {live && <ActionButton name="payment.void" base={{ id: p.id, rev: p.rev }} icon={Ban} />}
              </>}>
              <p className="mb-3 text-xl font-bold"><Money value={p.amount} /></p>
              {p.state === 'unknown' && <Note tone="red">{t('checkBankFirst')}</Note>}
              {p.state === 'void' && p.voidReason && <p className="mb-2 text-sm text-warn">{t('approvalEnded', { r: reason(p.voidReason) })}</p>}
              <ol className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-4" aria-label={t('status')}>
                {STEPS.map((k, i) => {
                  const done = p.state !== 'void' && n > i, who = [p.prepared, p.reviewed, p.signed, p.bankRef ? t('bankRef', { r: p.bankRef }) : ''][i];
                  return (
                    <li key={k} className={`rounded-xl border px-3 py-2 text-sm ${done ? 'border-green-500/40 bg-green-500/[0.06]' : 'border-line'}`}>
                      <span className="flex items-center gap-1 font-semibold">{done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-hidden /> : <span className="inline-block h-4 w-4 shrink-0 rounded-full border border-line" aria-hidden />}{i + 1}. {t(k)}</span>
                      <span className="block break-words text-muted">{done ? (i < 3 ? <Secret>{who}</Secret> : who) : t('notYet')}</span>
                    </li>
                  );
                })}
              </ol>
            </Item>
          );
        })}
      </Section>
    </>
  );
}

// ───────────── Month close ─────────────
const lastMonth = () => { const d = mumbaiDay(), y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };

function MonthClose({ d }: { d: BankData }) {
  const { t, lbl, err, month, stamp } = useBT();
  return (
    <Section title={t('tab.close')} icon={CalendarCheck} action={<ActionButton name="close.prepare" defaults={{ period: lastMonth() }} primary />}>
      {!d.closes.length && <Empty />}
      {d.closes.map((c) => {
        const open = c.state !== 'released';
        return (
          <Item key={c.id} title={month(c.period)}
            badges={<Pill tone={open ? 'amber' : 'green'} icon={open ? undefined : Lock}>{lbl('closeState', c.state)}</Pill>}
            meta={<><Fill text={t('preparedBy')} parts={{ n: <Secret>{c.prepared}</Secret> }} /> · {stamp(c.preparedAt)}{c.releasedAt ? <> · <Fill text={t('releasedBy')} parts={{ n: <Secret>{c.releasedBy}</Secret>, d: stamp(c.releasedAt) }} /></> : null}</>}
            actions={<>
              {open && <ActionButton name="close.release" base={{ id: c.id, rev: c.rev }} icon={BadgeCheck} primary={!c.blockers.length} about={month(c.period)} />}
              <ActionButton name="close.recheck" base={{ id: c.id, rev: c.rev }} icon={RefreshCw} about={month(c.period)} />
            </>}>
            {open && (
              <div className={`mb-3 rounded-xl border p-3 ${c.blockers.length ? 'border-red-500/30 bg-red-500/[0.06]' : 'border-green-500/30 bg-green-500/[0.06]'}`}>
                <p className="text-sm font-semibold">{c.blockers.length ? t('blocks') : t('noBlocks')}</p>
                {c.blockers.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm">{c.blockers.map((b) => <li key={b}>{err(b)}</li>)}</ul>}
              </div>
            )}
            <RespTable rows={c.lines} rowKey={(l) => l.kind} caption={month(c.period)} cols={[
              { h: t('name'), cell: (l) => <strong>{lbl('closeKind', l.kind)}</strong> },
              { h: t('opening'), cell: (l) => <Money value={l.opening} />, num: true },
              { h: t('booksFig'), cell: (l) => <Money value={l.books} />, num: true },
              { h: t('sourceFig'), cell: (l) => (l.source === null ? <span className="text-warn">{t('noSource')}</span> : <><Money value={l.source} /><span className="block text-sm text-muted break-all">{l.sourceRef}</span></>), num: true },
              { h: t('variance'), cell: (l) => (l.variance === null ? '—' : l.variance === 0 ? <span className="text-ok">0</span> : <span className="font-semibold text-danger"><Money value={l.variance} /></span>), num: true },
              { h: t('status'), cell: (l) => !l.variance ? null : (
                <div className="flex flex-col items-start gap-1 text-left">
                  {l.explanation ? <span className="break-words text-sm">{t('explained', { r: l.explanation })}</span> : null}
                  <Pill tone={l.accepted ? 'green' : 'amber'}>{l.accepted ? t('accepted') : t('notAccepted')}</Pill>
                  {open && <ActionButton name="close.explain" base={{ id: c.id, rev: c.rev, kind: l.kind }} defaults={{ note: l.explanation ?? '' }} icon={MessageSquare} about={lbl('closeKind', l.kind)} />}
                  {open && l.explanation && !l.accepted && <ActionButton name="close.accept" base={{ id: c.id, rev: c.rev, kind: l.kind }} icon={CheckCircle2} about={lbl('closeKind', l.kind)} />}
                </div>
              ) },
            ]} />
            {c.rechecks.length > 0 && (
              <ul className="mt-3 grid gap-1 text-sm">
                {c.rechecks.slice().reverse().map((r) => <li key={r.at} className={r.same ? 'text-muted' : 'font-semibold text-danger'}>{r.same ? t('recheckSame', { d: stamp(r.at) }) : t('recheckMoved', { d: stamp(r.at) })}</li>)}
              </ul>
            )}
          </Item>
        );
      })}
    </Section>
  );
}

// ───────────── Access (owner only) ─────────────
function Access() {
  const { t, lbl, day } = useBT();
  const a = useBizData('access', () => businessApi.access());
  const d = a.data;
  const entities: Opt[] = (d?.entities ?? []).map((e) => ({ value: e.id, label: e.name }));
  const people: Opt[] = (d?.people ?? []).map((p) => ({ value: p.id, label: `${p.name} · ${lbl('duty', p.duty)}` }));
  const projects = (v: Record<string, unknown>): Opt[] => (d?.projects ?? []).filter((p) => p.entity === v.entity).map((p) => ({ value: p.id, label: p.name }));
  const ent = (id: string) => d?.entities.find((e) => e.id === id)?.name ?? id;
  const proj = (id: string) => d?.projects.find((p) => p.id === id)?.name ?? id;
  return (
    <>
      <DataStatus loading={a.loading} error={a.error} loadedAt={a.loadedAt} stale={a.stale} onRetry={a.reload} hasData={!!d} />
      {d && (
        <Section title={t('people')} icon={Users} action={<ActionButton name="access.grant" options={{ entity: entities, person: people, projects }} icon={UserPlus} primary />}>
          {!d.people.length && <Empty />}
          {d.people.map((p) => (
            <Item key={p.id} title={<Secret>{p.name}</Secret>} badges={<Pill tone="blue">{lbl('duty', p.duty)}</Pill>}>
              {!p.grants.length && <p className="text-sm text-muted">{t('noGrants')}</p>}
              <ul className="grid gap-2">
                {p.grants.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
                    <span className="min-w-0 break-words text-sm"><strong>{ent(g.entity)}</strong> · {lbl('area', g.area)} · {t('since', { d: day(g.since) })}{g.projects?.length ? <> · {t('onlyProjects', { p: g.projects.map(proj).join(', ') })}</> : null}</span>
                    <ActionButton name="access.end" base={{ id: g.id, rev: g.rev }} icon={UserMinus} about={ent(g.entity)} />
                  </li>
                ))}
              </ul>
            </Item>
          ))}
        </Section>
      )}
      {d && <HistoryList items={d.history} />}
    </>
  );
}
