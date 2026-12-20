/**
 * One form for every action in shared/business/actions.ts. Each action lists its fields here; the page only
 * says which record it is about and offers choices. Buttons a person's duty cannot use are never shown.
 * Each attempt keeps one request id until there is a definite answer, so "Check again" after a lost
 * connection can never do the same thing twice.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, Loader2, Plus, RefreshCw, Save, Trash2, Upload, WifiOff, X, type LucideIcon } from 'lucide-react';
import { ACTIONS } from '@/shared/business/actions';
import { CLOSE_KINDS, money, mumbaiDay, toMinor } from '@/shared/business/rules';
import { businessApi, errorCode } from '@/services/businessApi';
import { newRequestId, isNetworkFailure } from '@/services/officeApi';
import { bus } from '@/services/bus';
import { useToast } from '@/store/ToastContext';
import { tapPrimary, tapSecondary } from '@/components/officer';
import { cn } from '@/lib/utils';
import { ACTION_TEXT, type ActionName, type FieldKey, type LabelGroup } from '@/i18n/businessStrings';
import { useBiz, useBT } from './context';
import { Sheet } from './frame';

type FT = 'text' | 'long' | 'money' | 'money0' | 'signed' | 'date' | 'month' | 'qty' | 'pct' | 'int' | 'select' | 'multi' | 'check' | 'shares' | 'lines' | 'sources' | 'file';
type Vals = Record<string, unknown>;
export interface Opt { value: string; label: string }
interface FieldSpec { k: string; t: FT; f?: FieldKey; opt?: boolean; max?: number; when?: (v: Vals) => boolean; group?: LabelGroup; values?: readonly string[] }

const F = (k: string, t: FT, more: Omit<FieldSpec, 'k' | 't'> = {}): FieldSpec => ({ k, t, ...more });
const isLoan = (v: Vals) => v.kind === 'loan';

/** Field names and kinds follow actions.ts exactly. Amounts are typed in rupees and sent as text, as the rules read them. */
export const ACTION_FIELDS: Record<ActionName, FieldSpec[]> = {
  'project.add': [F('name', 'text'), F('client', 'text'), F('contractNo', 'text'), F('start', 'date'), F('end', 'date'), F('retention', 'pct'), F('advance', 'money0'), F('code', 'text', { max: 20 }), F('package', 'text'), F('budget', 'money')],
  'package.add': [F('code', 'text', { max: 20 }), F('name', 'text'), F('budget', 'money')],
  'change.add': [F('title', 'text'), F('code', 'select'), F('amount', 'signed', { f: 'signedAmount' }), F('days', 'int', { opt: true })],
  'change.decide': [F('decision', 'select', { group: 'decision', values: ['signed', 'declined'] }), F('ref', 'text', { when: (v) => v.decision === 'signed' })],
  'work.claim': [F('code', 'select'), F('item', 'text'), F('unit', 'text', { max: 20 }), F('qty', 'qty'), F('rate', 'money')],
  'work.certify': [F('qty', 'qty'), F('deductions', 'money0'), F('advanceCut', 'money0'), F('engineer', 'text'), F('ref', 'text', { f: 'certificate' })],
  'work.invoice': [F('ref', 'text')],
  'work.receive': [F('on', 'date'), F('amount', 'money'), F('ref', 'text')],
  'work.release': [F('amount', 'money'), F('ref', 'text', { f: 'evidence' })],
  'vendor.add': [F('name', 'text'), F('ending', 'text', { max: 4 })],
  'vendor.payee': [F('ending', 'text', { max: 4 })],
  'vendor.verify': [F('note', 'long')],
  'order.add': [F('project', 'select'), F('code', 'select'), F('vendor', 'select'), F('kind', 'select', { group: 'orderKind', values: ['material', 'labour', 'subcontract'] }), F('title', 'text'), F('amount', 'money')],
  'order.deliver': [F('on', 'date'), F('amount', 'money'), F('ref', 'text')],
  'bill.add': [F('invoiceNo', 'text', { max: 60 }), F('date', 'date', { f: 'on' }), F('amount', 'money')],
  'bill.approve': [F('note', 'long', { opt: true })],
  'bill.reject': [F('note', 'long')],
  'face.add': [F('label', 'text', { max: 40 }), F('place', 'text'), F('size', 'text', { max: 40 }), F('lit', 'check', { opt: true }), F('landlord', 'text'), F('agreementRef', 'text'), F('agreementFrom', 'date'), F('agreementTo', 'date'), F('rent', 'money'), F('permitRef', 'text'), F('permitFrom', 'date'), F('permitTo', 'date')],
  'face.renew': [F('paper', 'select', { group: 'paper', values: ['permit', 'agreement'] }), F('to', 'date'), F('ref', 'text')],
  'quote.add': [F('face', 'select'), F('customer', 'text'), F('from', 'date'), F('to', 'date', { f: 'toDate' }), F('monthly', 'money'), F('commissionTo', 'text', { opt: true }), F('commission', 'pct', { opt: true })],
  'quote.approve': [],
  'booking.confirm': [],
  'artwork.add': [F('name', 'text')],
  'proof.add': [F('version', 'select'), F('ref', 'text')],
  'booking.deliver': [],
  'booking.cancel': [F('from', 'date'), F('reason', 'long')],
  'billing.run': [F('period', 'month')],
  'invoice.credit': [F('amount', 'money'), F('reason', 'long')],
  'invoice.receive': [F('on', 'date'), F('amount', 'money'), F('ref', 'text')],
  'invoice.withhold': [F('amount', 'money'), F('ref', 'text', { f: 'certificate', opt: true })],
  'invoice.certificate': [F('withholding', 'select'), F('ref', 'text', { f: 'certificate' })],
  'firm.pay': [F('on', 'date'), F('ref', 'text')],
  'firm.deposit': [F('kind', 'select', { f: 'depositKind', group: 'firmKind', values: ['deposit_in', 'deposit_out', 'deposit_back'] }), F('on', 'date'), F('amount', 'money'), F('ref', 'text')],
  'parcel.add': [F('name', 'text'), F('locality', 'text'), F('surveyNo', 'text'), F('area', 'text', { max: 20 }), F('unit', 'text', { max: 20 }), F('boughtOn', 'date'), F('seller', 'text'), F('cost', 'money'), F('adviser', 'text', { opt: true }), F('shares', 'shares')],
  'asset.shares': [F('shares', 'shares')],
  'parcel.cost': [F('label', 'text', { f: 'costLabel' }), F('amount', 'money')],
  'parcel.check': [F('check', 'select', { group: 'check', values: ['mutation', 'tax', 'encumbrance', 'boundary', 'litigation'] }), F('state', 'select', { group: 'checkState', values: ['verified', 'pending', 'problem'] }), F('sourceOn', 'date', { opt: true }), F('note', 'long', { opt: true }), F('nextCheck', 'date', { opt: true })],
  'parcel.clear': [],
  'parcel.deed': [F('seen', 'check'), F('keepRef', 'check', { opt: true })],
  'value.add': [F('on', 'date'), F('amount', 'money'), F('currency', 'text', { max: 3 }), F('source', 'text'), F('uncertainty', 'pct', { opt: true }), F('verified', 'check', { opt: true })],
  'flat.add': [F('building', 'text'), F('unit', 'text', { f: 'flatUnit', max: 40 }), F('loanRef', 'text', { opt: true }), F('shares', 'shares')],
  'lease.add': [F('tenantRef', 'text', { max: 60 }), F('from', 'date'), F('to', 'date', { f: 'toDate' }), F('rent', 'money'), F('deposit', 'money0'), F('escalation', 'pct', { opt: true }), F('noticeDays', 'int', { opt: true })],
  'lease.revise': [F('to', 'date'), F('rent', 'money')],
  'lease.end': [F('on', 'date')],
  'lease.inspect': [F('on', 'date')],
  'lease.deposit': [F('deduction', 'money0'), F('note', 'long'), F('agreedRef', 'text', { opt: true })],
  'lease.close': [],
  'due.add': [F('kind', 'select', { f: 'dueKind', group: 'dueKind', values: ['rent', 'society', 'tax', 'maintenance', 'loan'] }), F('dueOn', 'date'), F('amount', 'money', { when: (v) => !isLoan(v) }), F('principal', 'money0', { when: isLoan }), F('interest', 'money0', { when: isLoan })],
  'due.clear': [F('on', 'date'), F('amount', 'money'), F('ref', 'text')],
  'reminder.add': [F('kind', 'select', { f: 'reminderKind', group: 'reminderKind', values: ['tax', 'society', 'loan', 'land_check', 'other'] }), F('on', 'date'), F('note', 'long', { opt: true })],
  'reminder.done': [],
  'statement.import': [F('account', 'select'), F('file', 'file')],
  'settlement.add': [F('account', 'select'), F('providerRef', 'text', { max: 60 }), F('on', 'date'), F('gross', 'money'), F('fee', 'money0'), F('provider', 'select', { group: 'provider', values: ['settled', 'missing', 'reversed', 'disputed', 'unknown'] }), F('evidence', 'text', { opt: true })],
  'settlement.update': [F('provider', 'select', { group: 'provider', values: ['settled', 'missing', 'reversed', 'disputed', 'unknown'] }), F('evidence', 'text', { opt: true })],
  'settlement.match': [F('rows', 'multi')],
  'payment.prepare': [F('bill', 'select', { opt: true }), F('vendor', 'select', { when: (v) => !v.bill }), F('amount', 'money', { when: (v) => !v.bill }), F('purpose', 'text'), F('evidence', 'text'), F('validTo', 'date')],
  'payment.change': [F('amount', 'money'), F('validTo', 'date')],
  'payment.review': [],
  'payment.sign': [],
  'payment.bank': [F('said', 'select', { group: 'said', values: ['paid', 'unknown', 'not_paid'] }), F('ref', 'text', { f: 'bankRefField', when: (v) => v.said === 'paid' })],
  'payment.void': [F('note', 'long')],
  'journal.post': [F('on', 'date'), F('memo', 'text'), F('evidence', 'text'), F('lines', 'lines')],
  'journal.reverse': [F('on', 'date'), F('reason', 'long')],
  'close.prepare': [F('period', 'month'), F('sources', 'sources')],
  'close.explain': [F('note', 'long', { max: 500 })],
  'close.accept': [],
  'close.release': [],
  'close.recheck': [],
  'access.grant': [F('entity', 'select'), F('person', 'select'), F('area', 'select', { f: 'accessArea', group: 'area', values: ['civil', 'billboard', 'property', 'books'] }), F('projects', 'multi', { when: (v) => v.area === 'civil' })],
  'access.end': [],
};

// Every action in the shared rules must have a form here. A missing one shows in the browser console while building screens.
if (import.meta.env.DEV) for (const n of Object.keys(ACTIONS)) if (!(n in ACTION_FIELDS)) console.warn(`Business action without a form: ${n}`);

type OptSource = Opt[] | ((v: Vals) => Opt[]);
export interface OpenArgs {
  name: ActionName;
  /** Which record: entity, id with rev, project and the like. Sent as they are. */
  base?: Record<string, unknown>;
  options?: Record<string, OptSource>;
  defaults?: Vals;
  /** Something the person should read before saving. */
  note?: ReactNode;
  /** What the action is about, shown under the title. */
  about?: ReactNode;
}

const Scope = createContext<{ company: string; entity: string | null }>({ company: '', entity: null });
export function ActionScope({ company, entity, children }: { company: string; entity: string | null; children: ReactNode }) {
  return <Scope.Provider value={{ company, entity }}>{children}</Scope.Provider>;
}

const Opener = createContext<((a: OpenArgs) => void) | null>(null);
export function ActionsProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<(OpenArgs & { company: string; entity: string | null; n: number }) | null>(null);
  const scope = useContext(Scope);
  const open = useMemo(() => (a: OpenArgs) => setCurrent({ ...a, company: scope.company, entity: scope.entity, n: Date.now() }), [scope.company, scope.entity]);
  return (
    <Opener.Provider value={open}>
      {children}
      {current && <ActionForm key={current.n} args={current} company={current.company} entity={current.entity} onClose={() => setCurrent(null)} />}
    </Opener.Provider>
  );
}

/** True when the signed-in person's duty may use this action. */
export function useCanAct() {
  const { duty } = useBiz();
  return (name: ActionName) => !!duty && !!ACTIONS[name]?.who.includes(duty);
}

/** A button for one action. Not shown at all when the person's duty cannot use it. */
export function ActionButton({ icon: Icon = Plus, primary, label, ...args }: OpenArgs & { icon?: LucideIcon; primary?: boolean; label?: string }) {
  const open = useContext(Opener);
  const canAct = useCanAct();
  const { act } = useBT();
  const { entity } = useContext(Scope);
  if (!open || !entity || !canAct(args.name)) return null;
  return <button type="button" className={cn(primary ? tapPrimary : tapSecondary, 'max-w-full whitespace-normal text-left')} onClick={() => open(args)}><Icon className="h-4 w-4 shrink-0" aria-hidden />{label ?? act(args.name)}</button>;
}

// ───────────── The form ─────────────
type Phase = 'edit' | 'sending' | 'unknown' | 'done';
const isEmpty = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
const s = (v: unknown) => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v));

function ActionForm({ args, company, entity, onClose }: { args: OpenArgs; company: string; entity: string | null; onClose: () => void }) {
  const { t, err, act, field, lbl } = useBT();
  const { hidden } = useBiz();
  const { toast } = useToast();
  const specs = ACTION_FIELDS[args.name];
  const [vals, setVals] = useState<Vals>(() => {
    const v: Vals = {};
    for (const f of specs) {
      if (f.t === 'date' && f.k === 'on') v[f.k] = mumbaiDay();
      if (f.t === 'shares') v[f.k] = [{ holder: entity ?? '', percent: '100' }];
      if (f.t === 'lines') v[f.k] = [{ code: '', side: 'D', amount: '' }, { code: '', side: 'C', amount: '' }];
      if (f.t === 'multi') v[f.k] = [];
      if (f.t === 'sources') v[f.k] = {};
      if (f.k === 'currency') v[f.k] = 'INR';
    }
    return { ...v, ...args.defaults };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [phase, setPhase] = useState<Phase>('edit');
  const [failure, setFailure] = useState('');
  const [doneText, setDoneText] = useState('');
  const [requestId, setRequestId] = useState(newRequestId);
  const [sent, setSent] = useState<Record<string, unknown> | null>(null);
  const visible = specs.filter((f) => !f.when || f.when(vals));
  const set = (k: string, v: unknown) => { setVals((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };
  const options = (f: FieldSpec): Opt[] => {
    const src = args.options?.[f.k];
    if (src) return typeof src === 'function' ? src(vals) : src;
    return (f.values ?? []).map((value) => ({ value, label: f.group ? lbl(f.group, value) : value }));
  };

  function build(): Record<string, unknown> | null {
    const body: Record<string, unknown> = {}, bad: Record<string, string> = {};
    for (const f of visible) {
      const v = vals[f.k];
      if (f.t === 'check') { if (!f.opt && v !== true) bad[f.k] = t('required'); body[f.k] = v === true; continue; }
      if (f.t === 'sources') {
        const out: Record<string, { amount: string; ref: string }> = {};
        for (const [kind, x] of Object.entries((v ?? {}) as Record<string, { amount?: string; ref?: string }>)) {
          if (!s(x.amount).trim()) continue;
          if (toMinor(s(x.amount)) === null) bad[`${f.k}.${kind}`] = t('badMoney');
          if (!s(x.ref).trim()) bad[`${f.k}.${kind}.ref`] = t('required');
          out[kind] = { amount: s(x.amount).trim(), ref: s(x.ref).trim() };
        }
        body[f.k] = out; continue;
      }
      if (f.t === 'shares') {
        const rows = ((v ?? []) as { holder: string; percent: string }[]).filter((r) => r.holder || s(r.percent).trim());
        rows.forEach((r, i) => { const p = toMinor(s(r.percent)); if (!r.holder) bad[`${f.k}.${i}`] = t('required'); else if (p === null || p < 0 || p > 10_000) bad[`${f.k}.${i}`] = err('bad_percent'); });
        if (!rows.length) bad[f.k] = t('required');
        body[f.k] = rows.map((r) => ({ holder: r.holder, percent: s(r.percent).trim() })); continue;
      }
      if (f.t === 'lines') {
        const rows = ((v ?? []) as { code: string; side: string; amount: string }[]).filter((r) => r.code || s(r.amount).trim());
        rows.forEach((r, i) => { const a = toMinor(s(r.amount)); if (!r.code) bad[`${f.k}.${i}`] = t('required'); else if (a === null || a <= 0) bad[`${f.k}.${i}`] = t('badMoney'); });
        if (rows.length < 2) bad[f.k] = err('not_balanced');
        body[f.k] = rows.map((r) => ({ code: r.code, side: r.side, amount: s(r.amount).trim() })); continue;
      }
      if (f.t === 'file') {
        const file = v as { name: string; text: string } | undefined;
        if (!file) { bad[f.k] = t('required'); continue; }
        body.file = file.name; body.text = file.text; continue;
      }
      if (isEmpty(v)) { if (!f.opt) bad[f.k] = t('required'); continue; }
      const text = s(v).trim();
      if (f.t === 'multi') { body[f.k] = v; continue; }
      if (f.t === 'money' || f.t === 'money0' || f.t === 'signed') {
        const m = toMinor(text);
        if (m === null || (f.t !== 'signed' && m < 0) || (m === 0 && f.t !== 'money0')) { bad[f.k] = t('badMoney'); continue; }
        body[f.k] = text; continue;
      }
      if (f.t === 'pct') { const p = toMinor(text); if (p === null || p < 0 || p > 10_000) { bad[f.k] = err('bad_percent'); continue; } body[f.k] = text; continue; }
      if (f.t === 'qty') { if (!/^\d{1,9}(\.\d{1,3})?$/.test(text.replace(/,/g, '')) || !Number(text.replace(/,/g, ''))) { bad[f.k] = err('bad_quantity'); continue; } body[f.k] = text; continue; }
      if (f.t === 'int') { const n = Number(text); if (!Number.isInteger(n) || n < 0) { bad[f.k] = t('badNumber'); continue; } body[f.k] = n; continue; }
      if (f.t === 'month' && !/^\d{4}-\d{2}$/.test(text)) { bad[f.k] = err('bad_date'); continue; }
      if (f.t === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(text)) { bad[f.k] = err('bad_date'); continue; }
      body[f.k] = text;
    }
    setErrors(bad);
    // The selected company goes with every action; a form field or the record's own base wins over it.
    return Object.values(bad).some(Boolean) ? null : { ...(entity ? { entity } : {}), ...body, ...args.base };
  }

  async function send(body: Record<string, unknown>, id: string) {
    setPhase('sending'); setFailure('');
    try {
      const r = await businessApi.act(args.name, { ...body, requestId: id });
      const said = describe(args.name, r.result);
      const msg = [r.repeated ? t('alreadySaved') : '', said?.text ?? ''].filter(Boolean).join(' ');
      if (said?.warn || r.repeated) { setDoneText(msg || t('saved')); setPhase('done'); } else { toast('success', `${act(args.name)}: ${t('saved')}`, msg || undefined); onClose(); }
    } catch (e) {
      if (isNetworkFailure(e)) { setPhase('unknown'); return; }
      const code = errorCode(e);
      if (code === 'changed_meanwhile') { toast('warning', t('changedMeanwhile')); bus.emit(); onClose(); return; }
      // A definite refusal: the next attempt is a new request.
      setRequestId(newRequestId()); setSent(null);
      setFailure(err(code)); setPhase('edit');
    }
  }
  function describe(name: ActionName, result: unknown): { text: string; warn?: boolean } | null {
    const r = (result ?? {}) as Record<string, unknown>;
    const list = (xs: unknown) => (Array.isArray(xs) ? xs.map((x) => err(String(x))).join(' ') : '');
    if (name === 'billing.run') return { text: t('resultMade', { n: Number(r.made ?? 0) }) };
    if (name === 'booking.cancel' && Array.isArray(r.credits) && r.credits.length) return { text: t('resultCredits', { list: hidden ? '••••' : (r.credits as number[]).map((x) => money(x)).join(', ') }), warn: true };
    if (name === 'bill.add' && r.status === 'held') return { text: t('resultHeld', { list: (r.holds as string[]).map((h) => lbl('hold', h)).join(', ') }), warn: true };
    if (name === 'lease.add' && r.status === 'needs_review') return { text: t('resultLeaseReview'), warn: true };
    if (name === 'statement.import') return r.status === 'quarantined' ? { text: t('resultQuarantine', { list: list(r.reasons) }), warn: true } : { text: t('resultStatement', { a: Number(r.added ?? 0), s: Number(r.skipped ?? 0) }), warn: true };
    if (name === 'settlement.match') return r.state === 'matched' ? { text: t('resultMatched') } : { text: t('resultReview', { list: err(String(r.reason ?? '')) }), warn: true };
    if (name === 'close.prepare') return Array.isArray(r.blockers) && r.blockers.length ? { text: t('resultBlockers', { list: list(r.blockers) }), warn: true } : { text: t('resultNoBlockers') };
    if (name === 'close.recheck') return r.same ? { text: t('resultSame') } : { text: t('resultMoved'), warn: true };
    return null;
  }

  const submit = () => {
    if (phase !== 'edit') return;
    const body = build();
    if (!body) return;
    setSent(body);
    void send(body, requestId);
  };
  const locked = phase !== 'edit';

  return (
    <Sheet open onClose={onClose} wide={visible.some((f) => ['shares', 'lines', 'sources', 'multi'].includes(f.t))}
      title={act(args.name)} subtitle={<>{company}{args.about ? <> · {args.about}</> : null}</>}
      footer={phase === 'done' ? <button type="button" className={tapPrimary} onClick={onClose}><CheckCircle2 className="h-5 w-5" aria-hidden />{t('close')}</button>
        : phase === 'unknown' ? <>
          <button type="button" className={tapSecondary} onClick={onClose}><X className="h-4 w-4" aria-hidden />{t('close')}</button>
          <button type="button" className={tapPrimary} onClick={() => sent && void send(sent, requestId)}><RefreshCw className="h-5 w-5" aria-hidden />{t('checkAgain')}</button>
        </> : <>
          <button type="button" className={tapSecondary} onClick={onClose}><X className="h-4 w-4" aria-hidden />{t('cancel')}</button>
          <button type="button" className={tapPrimary} disabled={locked} onClick={submit}>{phase === 'sending' ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Save className="h-5 w-5" aria-hidden />}{phase === 'sending' ? t('saving') : act(args.name)}</button>
        </>}>
      {phase === 'done' ? <p className="flex gap-2 text-base text-ink" role="status"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ok" aria-hidden />{doneText}</p> : (
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
          {args.note && <div className="mb-4 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink/90">{args.note}</div>}
          {phase === 'unknown' && (
            <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/[0.08] p-3" role="alert">
              <p className="flex items-center gap-2 text-base font-semibold text-ink"><WifiOff className="h-5 w-5 shrink-0 text-warn" aria-hidden />{t('unknownTitle')}</p>
              <p className="mt-1 text-sm text-ink/85">{t('unknownBody')}</p>
            </div>
          )}
          {failure && <p role="alert" className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-base font-medium text-danger">{failure}</p>}
          {!visible.length && <p className="text-base text-ink/90">{act(args.name)}?</p>}
          <fieldset disabled={locked} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {visible.map((f) => (
              <FieldInput key={f.k} spec={f} label={field(f.f ?? (f.k as FieldKey))} value={vals[f.k]} onChange={(v) => set(f.k, v)} options={options(f)} errors={errors} args={args} />
            ))}
          </fieldset>
          <button type="submit" className="sr-only" tabIndex={-1}>{t('save')}</button>
        </form>
      )}
    </Sheet>
  );
}

function FieldInput({ spec: f, label, value, onChange, options, errors, args }: { spec: FieldSpec; label: string; value: unknown; onChange: (v: unknown) => void; options: Opt[]; errors: Record<string, string>; args: OpenArgs }) {
  const { t, field, lbl } = useBT();
  const { hidden } = useBiz();
  const [fileErr, setFileErr] = useState('');
  const id = `af-${f.k}`;
  const error = errors[f.k] || fileErr;
  const wide = ['long', 'shares', 'lines', 'sources', 'multi', 'file'].includes(f.t) ? 'sm:col-span-2' : '';
  const head = (
    <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
      {label}{f.opt && <span className="font-normal text-muted"> ({t('optional')})</span>}
    </label>
  );
  const errLine = error ? <p id={`${id}-err`} className="mt-1 text-sm font-medium text-danger">{error}</p> : null;
  const aria = { 'aria-invalid': !!error || undefined, 'aria-describedby': error ? `${id}-err` : undefined };
  const v = s(value);

  if (f.t === 'check') return (
    <div className={wide}>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 text-base">
        <input id={id} type="checkbox" className="h-5 w-5 accent-[rgb(var(--primary))]" checked={value === true} onChange={(e) => onChange(e.target.checked)} {...aria} />
        {label}
      </label>{errLine}
    </div>
  );
  if (f.t === 'select') return (
    <div className={wide}>{head}
      <select id={id} className="input h-12 text-base" value={v} onChange={(e) => onChange(e.target.value)} {...aria}>
        <option value="">{t('choose')}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>{errLine}
    </div>
  );
  if (f.t === 'multi') {
    const picked = (value as string[] | undefined) ?? [];
    return (
      <fieldset className={wide}>
        <legend className="mb-1.5 text-sm font-semibold text-ink">{label}</legend>
        {!options.length && <p className="text-sm text-muted">{t('empty')}</p>}
        <div className="grid gap-2">
          {options.map((o) => (
            <label key={o.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2 text-base">
              <input type="checkbox" className="h-5 w-5 shrink-0" checked={picked.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...picked, o.value] : picked.filter((x) => x !== o.value))} />
              <span className="break-words">{o.label}</span>
            </label>
          ))}
        </div>
        {args.name === 'settlement.match' && args.defaults?.net !== undefined && <MatchSum picked={picked} args={args} />}
        {errLine}
      </fieldset>
    );
  }
  if (f.t === 'long') return <div className={wide}>{head}<textarea id={id} className="input min-h-[96px] text-base" maxLength={f.max ?? 200} value={v} onChange={(e) => onChange(e.target.value)} {...aria} />{errLine}</div>;
  if (f.t === 'file') return (
    <div className={wide}>{head}
      <input id={id} type="file" accept=".csv,.txt,text/csv,text/plain" className="block min-h-11 w-full text-base file:mr-3 file:min-h-11 file:rounded-xl file:border file:border-line file:bg-surface-2 file:px-4 file:font-semibold file:text-ink"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          setFileErr('');
          if (!file) { onChange(undefined); return; }
          if (file.size > 400_000) { onChange(undefined); e.target.value = ''; setFileErr(t('fileTooBig')); return; }
          onChange({ name: file.name.slice(0, 200), text: await file.text() });
        }} {...aria} />
      <p className="mt-1 flex items-center gap-1 text-sm text-muted"><Upload className="h-4 w-4" aria-hidden />{t('importNote')}</p>{errLine}
    </div>
  );
  if (f.t === 'shares') {
    const rows = (value as { holder: string; percent: string }[]) ?? [];
    const total = rows.reduce((n, r) => n + (toMinor(s(r.percent)) ?? 0), 0);
    const holders = args.options?.holder as Opt[] | undefined ?? [];
    return (
      <fieldset className={wide}>
        <legend className="mb-1.5 text-sm font-semibold text-ink">{label}</legend>
        {rows.map((r, i) => (
          <div key={i} className="mb-2 grid grid-cols-1 gap-2 rounded-xl border border-line p-2 min-[420px]:grid-cols-[1fr_8rem_auto]">
            <select aria-label={field('holder')} className="input h-12 text-base" value={r.holder} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, holder: e.target.value } : x)))}>
              <option value="">{t('choose')}</option>{holders.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <input aria-label={field('percent')} inputMode="decimal" className="input h-12 text-base" value={r.percent} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))} />
            <button type="button" className={tapSecondary} onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden />{t('removeRow')}</button>
            {errors[`${f.k}.${i}`] && <p className="text-sm font-medium text-danger min-[420px]:col-span-3">{errors[`${f.k}.${i}`]}</p>}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={tapSecondary} onClick={() => onChange([...rows, { holder: '', percent: '' }])}><Plus className="h-4 w-4" aria-hidden />{t('addRow')}</button>
          <span className={cn('text-base font-semibold', total > 10_000 ? 'text-danger' : total < 10_000 ? 'text-warn' : 'text-ok')}>{t('total')}: {(total / 100).toLocaleString('en-IN')}%</span>
        </div>
        {total < 10_000 && <p className="mt-1 text-sm text-warn">{t('shareIncomplete', { p: `${(total / 100).toLocaleString('en-IN')}%` })}</p>}
        {errLine}
      </fieldset>
    );
  }
  if (f.t === 'lines') {
    const rows = (value as { code: string; side: 'D' | 'C'; amount: string }[]) ?? [];
    const sum = (side: string) => rows.filter((r) => r.side === side).reduce((n, r) => n + (toMinor(s(r.amount)) ?? 0), 0);
    const accounts = (args.options?.code as Opt[] | undefined) ?? [];
    return (
      <fieldset className={wide}>
        <legend className="mb-1.5 text-sm font-semibold text-ink">{label}</legend>
        {rows.map((r, i) => (
          <div key={i} className="mb-2 grid grid-cols-1 gap-2 rounded-xl border border-line p-2 sm:grid-cols-[1fr_8rem_9rem_auto]">
            <select aria-label={field('accountCode')} className="input h-12 text-base" value={r.code} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))}>
              <option value="">{t('choose')}</option>{accounts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select aria-label={field('side')} className="input h-12 text-base" value={r.side} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, side: e.target.value as 'D' | 'C' } : x)))}>
              <option value="D">{lbl('side', 'D')}</option><option value="C">{lbl('side', 'C')}</option>
            </select>
            <input aria-label={`${field('amount')} (${t('inRupees')})`} inputMode="decimal" className="input h-12 text-base" value={r.amount} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
            <button type="button" className={tapSecondary} onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden />{t('removeRow')}</button>
            {errors[`${f.k}.${i}`] && <p className="text-sm font-medium text-danger sm:col-span-4">{errors[`${f.k}.${i}`]}</p>}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={tapSecondary} onClick={() => onChange([...rows, { code: '', side: 'D', amount: '' }])}><Plus className="h-4 w-4" aria-hidden />{t('addRow')}</button>
          {!hidden && <span className={cn('text-base font-semibold', sum('D') === sum('C') ? 'text-ok' : 'text-warn')}>{lbl('side', 'D')} {money(sum('D'))} · {lbl('side', 'C')} {money(sum('C'))}</span>}
        </div>
        {errLine}
      </fieldset>
    );
  }
  if (f.t === 'sources') {
    const src = (value as Record<string, { amount?: string; ref?: string }>) ?? {};
    const put = (kind: string, k: 'amount' | 'ref', x: string) => onChange({ ...src, [kind]: { ...src[kind], [k]: x } });
    return (
      <fieldset className={wide}>
        <legend className="mb-1.5 text-sm font-semibold text-ink">{label}</legend>
        <p className="mb-2 text-sm text-muted">{t('bankFromStatements')}</p>
        {CLOSE_KINDS.filter((k) => k !== 'bank').map((kind) => (
          <div key={kind} className="mb-2 grid grid-cols-1 gap-2 rounded-xl border border-line p-2 sm:grid-cols-[10rem_1fr_1fr]">
            <span className="flex items-center text-base font-semibold">{lbl('closeKind', kind)}</span>
            <input aria-label={`${lbl('closeKind', kind)}: ${field('amount')} (${t('inRupees')})`} placeholder={field('amount')} inputMode="decimal" className="input h-12 text-base" value={s(src[kind]?.amount)} onChange={(e) => put(kind, 'amount', e.target.value)} />
            <input aria-label={`${lbl('closeKind', kind)}: ${field('ref')}`} placeholder={field('ref')} className="input h-12 text-base" value={s(src[kind]?.ref)} onChange={(e) => put(kind, 'ref', e.target.value)} />
            {(errors[`${f.k}.${kind}`] || errors[`${f.k}.${kind}.ref`]) && <p className="text-sm font-medium text-danger sm:col-span-3">{errors[`${f.k}.${kind}`] || errors[`${f.k}.${kind}.ref`]}</p>}
          </div>
        ))}
      </fieldset>
    );
  }
  const isMoney = f.t === 'money' || f.t === 'money0' || f.t === 'signed';
  const preview = isMoney && v.trim() && !hidden ? toMinor(v) : null;
  const type = f.t === 'date' ? 'date' : f.t === 'month' ? 'month' : 'text';
  const inputMode = isMoney || f.t === 'qty' || f.t === 'pct' ? 'decimal' as const : f.t === 'int' ? 'numeric' as const : undefined;
  return (
    <div className={wide}>{head}
      <input id={id} type={type} inputMode={inputMode} placeholder={f.t === 'month' ? 'YYYY-MM' : undefined} maxLength={f.max ?? 200} className="input h-12 text-base" value={v} onChange={(e) => onChange(e.target.value)} {...aria} />
      {isMoney && <p className="mt-1 text-sm text-muted">{t('inRupees')}{preview !== null ? ` = ${money(preview)}` : ''}</p>}
      {f.t === 'pct' && <p className="mt-1 text-sm text-muted">{t('percentHint')}</p>}
      {errLine}
    </div>
  );
}

function MatchSum({ picked, args }: { picked: string[]; args: OpenArgs }) {
  const { t } = useBT();
  const { hidden } = useBiz();
  const amounts = (args.defaults?.rowAmounts ?? {}) as Record<string, number>;
  const total = picked.reduce((n, id) => n + (amounts[id] ?? 0), 0), net = Number(args.defaults?.net ?? 0);
  if (hidden) return null;
  return <p className={cn('mt-2 text-base font-semibold', total === net ? 'text-ok' : 'text-warn')}>{t('rowsSum', { a: money(total), b: money(net) })}</p>;
}

export { ACTION_TEXT };
