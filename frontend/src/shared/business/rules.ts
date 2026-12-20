/** Money, dates, access and every calculated figure for the private businesses. No storage, no screens. */
import type {
  Account, Area, Booking, BooksReport, Business, ClientInvoice, Close, CloseKind, CloseLine, Due, Face, Journal, JournalLine, Lease, Measurement,
  Payment, Person, Project, Share, Statement, Valuation, BankAccount, BankRow,
} from './types.js';

/** A refusal with a code. The screen turns the code into English, Marathi or Hindi. */
export class RuleError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
export const refuse = (status: number, code: string): never => { throw new RuleError(status, code); };

// ── Money: whole paise only, never a floating-point rupee ──
/** "1,00,000.50" → 10000050. More than two decimals, or anything that is not a number, is refused. */
export function toMinor(text: string | number): number | null {
  const s = String(text).replace(/[,\s₹]/g, '');
  const m = /^(-?)(\d{1,12})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const v = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0') || 0);
  return m[1] && v ? -v : v;
}
export function money(minor: number, currency = 'INR'): string {
  const a = Math.abs(minor), whole = Math.floor(a / 100), p = a % 100;
  const n = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(whole);
  return `${minor < 0 ? '−' : ''}${currency === 'INR' ? '₹' : `${currency} `}${n}${p ? `.${String(p).padStart(2, '0')}` : ''}`;
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const paid = (rs: { amount: number }[]) => sum(rs.map((r) => r.amount));
/** value × top ÷ bottom, rounded half up, exact for every amount the app accepts. */
export function share(value: number, top: number, bottom: number): number {
  const v = BigInt(value) * BigInt(top) * 2n + BigInt(bottom), d = BigInt(bottom) * 2n;
  return Number(v >= 0n ? v / d : (v - d + 1n) / d);
}

// ── Dates ──
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(+new Date(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const isPeriod = (s: unknown): s is string => typeof s === 'string' && isDate(`${s}-01`);
export const addDays = (d: string, n: number) => new Date(+new Date(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Days from a to b. */
export const daysTo = (a: string, b: string) => Math.round((+new Date(`${b}T00:00:00Z`) - +new Date(`${a}T00:00:00Z`)) / 86_400_000);
export const monthEnd = (period: string) => { const [y, m] = period.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
export const addMonths = (period: string, n: number) => { const [y, m] = period.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
export const overlaps = (a: { from: string; to: string }, b: { from: string; to: string }) => a.from <= b.to && b.from <= a.to;
/** Today in Mumbai, whatever the server's clock zone. */
export const mumbaiDay = (d = new Date()) => new Date(+d + 5.5 * 3600_000).toISOString().slice(0, 10);

/** Short fingerprint used to notice a repeated file or a changed figure. Not a security seal. */
export function fingerprint(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// ── Access ──
export const activeGrants = (s: Business, person: string) => s.grants.filter((g) => g.person === person && !g.endedAt);
export function can(s: Business, p: Person, entity: string, area: Area, project?: string): boolean {
  if (!s.entities.some((e) => e.id === entity)) return false;
  if (p.duty === 'owner') return true;
  return activeGrants(s, p.id).some((g) => g.entity === entity && g.area === area && (!project || !g.projects || g.projects.includes(project)));
}

// ── C01 to C03 ──
/** A signed change moves the budget. A proposed one shows in the forecast only. The original never changes. */
export function projectFigures(s: Business, p: Project) {
  const signed = p.changes.filter((c) => c.status === 'signed'), proposed = p.changes.filter((c) => c.status === 'proposed');
  const codes = p.packages.map((w) => {
    const budget = w.budget + sum(signed.filter((c) => c.code === w.code).map((c) => c.amount));
    const ordered = sum(s.orders.filter((o) => o.project === p.id && o.code === w.code).map((o) => o.amount));
    const billed = sum(s.bills.filter((b) => b.project === p.id && ['approved', 'paid'].includes(b.status) && s.orders.find((o) => o.id === b.order)?.code === w.code).map((b) => b.amount));
    const waiting = sum(proposed.filter((c) => c.code === w.code).map((c) => c.amount));
    return { code: w.code, name: w.name, original: w.budget, budget, ordered, billed, forecast: Math.max(budget, ordered, billed) + waiting };
  });
  const original = sum(p.packages.map((w) => w.budget)), budget = sum(codes.map((c) => c.budget)), forecast = sum(codes.map((c) => c.forecast));
  return { original, signed: sum(signed.map((c) => c.amount)), proposed: sum(proposed.map((c) => c.amount)), budget, forecast, over: Math.max(0, forecast - budget), billed: sum(codes.map((c) => c.billed)), codes, advanceLeft: p.advance - p.advanceRecovered };
}
/** Certified less retention, advance recovery and deductions, plus retention released on evidence, before tax. */
export function workFigures(m: Measurement) {
  const collectible = m.certified - m.retained - m.deductions - m.advanceCut + m.released;
  const received = paid(m.receipts);
  return { collectible, invoiced: m.invoiceRef ? collectible : 0, received, outstanding: m.invoiceRef ? collectible - received : 0, retentionHeld: m.retained - m.released };
}

// ── B01 to B03 ──
export const bookingEnd = (b: Booking) => (b.cancelledFrom ? addDays(b.cancelledFrom, -1) : b.to);
/** Days this booking really holds the face. A quote holds nothing. */
export const holdsFace = (b: Booking) => (b.status === 'booked' || (b.status === 'cancelled' && !!b.cancelledFrom && b.cancelledFrom > b.from)) ? { from: b.from, to: bookingEnd(b) } : null;
export function faceProblem(s: Business, b: Booking): string | null {
  const f = s.faces.find((x) => x.id === b.face)!;
  if (f.permitFrom > b.from || f.permitTo < b.to) return 'permit_expired';
  if (f.agreementFrom > b.from || f.agreementTo < b.to) return 'agreement_expired';
  if (s.bookings.some((o) => o.id !== b.id && o.face === b.face && holdsFace(o) && overlaps(holdsFace(o)!, b))) return 'face_taken';
  return null;
}
/** Busy dates only: no firm, customer or price. */
export const busyDates = (s: Business, face: Face) => s.bookings.filter((b) => b.face === face.id).map(holdsFace).filter((x): x is { from: string; to: string } => !!x).sort((a, b) => a.from.localeCompare(b.from));
/** What one booking owes for one month, by day. */
export function monthCharge(b: Booking, period: string) {
  const start = `${period}-01`, end = monthEnd(period), periodDays = Number(end.slice(8));
  const held = holdsFace(b);
  if (!held || !overlaps(held, { from: start, to: end })) return null;
  const from = held.from > start ? held.from : start, to = held.to < end ? held.to : end;
  const days = daysTo(from, to) + 1;
  return { days, periodDays, amount: share(b.monthly, days, periodDays) };
}
/** Withholding counts only with its certificate. */
export function invoiceFigures(i: ClientInvoice) {
  const credits = paid(i.credits), received = paid(i.receipts);
  const withheld = sum(i.withholding.filter((w) => w.certificateRef).map((w) => w.amount)), unproved = sum(i.withholding.filter((w) => !w.certificateRef).map((w) => w.amount));
  return { net: i.amount - credits, received, withheld, unproved, due: i.amount - credits - received - withheld };
}
/** Operating result is what was earned and owed for the month. Cash is what moved. Deposits are in neither result. */
export function firmMonth(s: Business, entity: string, period: string) {
  const inv = s.invoices.filter((i) => i.entity === entity), en = s.firmEntries.filter((e) => e.entity === entity);
  const inMonth = (d?: string) => !!d && d.startsWith(period);
  const earned = sum(inv.filter((i) => i.period === period).map((i) => i.amount - paid(i.credits)));
  const rent = sum(en.filter((e) => e.kind === 'landlord' && e.period === period).map((e) => e.amount));
  const commission = sum(en.filter((e) => e.kind === 'commission' && e.period === period).map((e) => e.amount));
  const cashIn = sum(inv.flatMap((i) => i.receipts).filter((r) => inMonth(r.on)).map((r) => r.amount)) + sum(en.filter((e) => e.kind === 'deposit_in' && inMonth(e.paidOn)).map((e) => e.amount));
  const cashOut = sum(en.filter((e) => e.kind !== 'deposit_in' && inMonth(e.paidOn)).map((e) => e.amount));
  const total = (k: string) => sum(en.filter((e) => e.kind === k && e.paidOn).map((e) => e.amount));
  return { period, earned, rent, commission, result: earned - rent - commission, cashIn, cashOut, cash: cashIn - cashOut, depositsHeld: total('deposit_in') - total('deposit_back'), depositsGiven: total('deposit_out') };
}

// ── L01 to L03, F01 to F04 ──
export const shareTotal = (xs: Share[]) => sum(xs.map((x) => x.bps));
export const STALE_DAYS = 365;
export function valueHistory(s: Business, asset: string, today: string) {
  const all = s.valuations.filter((v) => v.asset === asset).sort((a, b) => b.on.localeCompare(a.on));
  const latest = all.find((v) => v.kind === 'valuation') ?? null;
  return { all, latest, stale: !!latest && daysTo(latest.on, today) > STALE_DAYS, missing: !latest };
}
export const leaseLive = (l: Lease) => l.status === 'active' || l.status === 'needs_review';
export const leaseClash = (s: Business, l: { id?: string; flat: string; from: string; to: string }) => s.leases.filter((o) => o.id !== l.id && o.flat === l.flat && o.status !== 'closed' && overlaps(o, l));
export const dueLeft = (d: Due) => d.expected - paid(d.cleared);
export const ownersOf = (s: Business, asset: string): Share[] => (s.parcels.find((p) => p.id === asset) ?? s.flats.find((f) => f.id === asset))?.shares ?? [];
export const REMINDER_DAYS = [90, 30, 7];
/** Which of the 90, 30 and 7 day marks has been reached. */
export function reminderStep(on: string, today: string): 'later' | '90' | '30' | '7' | 'past' {
  const d = daysTo(today, on);
  return d < 0 ? 'past' : d <= 7 ? '7' : d <= 30 ? '30' : d <= 90 ? '90' : 'later';
}
/** One company at a time, or several only when the owner asks for it. Each asset counts once; doubtful values stay apart. */
export function portfolio(s: Business, entities: string[], today: string) {
  const mine = (asset: string) => sum(ownersOf(s, asset).filter((x) => entities.includes(x.holder)).map((x) => x.bps));
  const assets = [...new Set([...s.parcels.map((p) => p.id), ...s.flats.map((f) => f.id)])].filter((a) => mine(a) > 0);
  const flats = assets.filter((a) => s.flats.some((f) => f.id === a));
  const on = (f: string) => s.leases.find((l) => l.flat === f && leaseLive(l) && l.from <= today && l.to >= today);
  let value = 0; const apart: { asset: string; amount: number; currency: string; why: 'currency' | 'unverified' | 'stale' }[] = [], missing: string[] = [];
  for (const a of assets) {
    const h = valueHistory(s, a, today), v: Valuation | null = h.latest;
    if (!v) { missing.push(a); continue; }
    const amount = share(v.amount, mine(a), 10_000);
    const why = v.currency !== 'INR' ? 'currency' as const : !v.verified ? 'unverified' as const : h.stale ? 'stale' as const : null;
    if (why) apart.push({ asset: a, amount, currency: v.currency, why }); else value += amount;
  }
  const dues = s.dues.filter((d) => entities.includes(d.entity));
  const internal = (d: Due) => d.kind === 'rent' && s.leases.some((l) => l.flat === d.asset && entities.some((e) => l.tenantRef === e) && l.from <= d.dueOn && l.to >= d.dueOn);
  const rents = dues.filter((d) => d.kind === 'rent' && !internal(d));
  const costs = dues.filter((d) => d.kind !== 'rent');
  return {
    assets: assets.length, flats: flats.length, let: flats.filter(on).length, value, apart, missing,
    rentExpected: sum(rents.map((d) => d.expected)), rentReceived: sum(rents.map((d) => paid(d.cleared))),
    overdueRent: sum(rents.filter((d) => d.dueOn < today).map(dueLeft)), internalRent: sum(dues.filter(internal).map((d) => d.expected)),
    /** Loan principal repays a debt, so it is never an expense. */
    expenses: sum(costs.map((d) => (d.kind === 'loan' ? d.interest ?? 0 : d.expected))), principal: sum(costs.map((d) => d.principal ?? 0)),
    deposits: sum(flats.flatMap((f) => s.leases.filter((l) => l.flat === f && l.status !== 'closed').map((l) => l.deposit))),
    next: dues.filter((d) => dueLeft(d) > 0).sort((a, b) => a.dueOn.localeCompare(b.dueOn)).slice(0, 5).map((d) => ({ id: d.id, asset: d.asset, kind: d.kind, dueOn: d.dueOn, left: dueLeft(d) })),
  };
}

// ── P01 to P06 ──
const upTo = (js: Journal[], from: string | null, to: string) => js.filter((j) => (!from || j.on >= from) && j.on <= to);
export function balanceOf(js: Journal[], a: Account): number {
  const raw = sum(js.flatMap((j) => j.lines).filter((l) => l.code === a.code).map((l) => (l.side === 'D' ? l.amount : -l.amount)));
  return ['asset', 'cost', 'expense'].includes(a.type) ? raw : raw ? -raw : 0;
}
export const balanced = (lines: JournalLine[]) => lines.length > 1 && lines.every((l) => Number.isSafeInteger(l.amount) && l.amount > 0) && sum(lines.map((l) => (l.side === 'D' ? l.amount : -l.amount))) === 0;
/** Profit and loss for the range and balance sheet at its end, both from one state of the ledger. */
export function readReport(s: Business, entity: string, from: string, to: string): BooksReport {
  const js = s.journals.filter((j) => j.entity === entity), flow = upTo(js, from, to), bal = upTo(js, null, to);
  const of = (xs: Journal[], t: string) => sum(s.accounts.filter((a) => a.type === t).map((a) => balanceOf(xs, a)));
  const income = of(flow, 'income'), cost = of(flow, 'cost'), expense = of(flow, 'expense');
  const earned = of(bal, 'income') - of(bal, 'cost') - of(bal, 'expense');
  const lines = s.accounts.map((a) => ({ ...a, amount: balanceOf(['income', 'cost', 'expense'].includes(a.type) ? flow : bal, a) })).filter((l) => l.amount);
  return { entity, currency: s.entities.find((e) => e.id === entity)!.currency, unit: 'minor', checkpoint: fingerprint(js.map((j) => j.id).join('|')), from, to, income, cost, expense, net: income - cost - expense, assets: of(bal, 'asset'), liabilities: of(bal, 'liability'), equity: of(bal, 'equity') + earned, lines };
}
/** Checked by the server before sending and by the screen before showing. Returns the reason to refuse, or null. */
export function reportProblem(r: BooksReport, want: { entity: string; currency: string; from: string; to: string; checkpoint?: string }): string | null {
  if (!r || r.entity !== want.entity) return 'report_wrong_company';
  if (r.currency !== want.currency || r.unit !== 'minor') return 'report_wrong_currency';
  if (r.from !== want.from || r.to !== want.to) return 'report_wrong_dates';
  if (![r.income, r.cost, r.expense, r.net, r.assets, r.liabilities, r.equity, ...r.lines.map((l) => l.amount)].every(Number.isSafeInteger)) return 'report_not_whole';
  if (!r.checkpoint || (want.checkpoint && r.checkpoint !== want.checkpoint)) return 'report_moved';
  if (r.income - r.cost - r.expense !== r.net || r.assets !== r.liabilities + r.equity) return 'report_not_balanced';
  return null;
}

export interface ParsedStatement { ending: string; currency: string; from: string; to: string; opening: number; closing: number; sourceAt: string; rows: { on: string; ref: string; text: string; amount: number }[] }
/** Reads the bank file: six heading lines, then Date, Reference, Details, Amount. */
export function parseStatement(text: string): ParsedStatement | null {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()));
  const at = lines.findIndex((l) => l[0]?.toLowerCase() === 'date');
  if (at < 0) return null;
  const head = Object.fromEntries(lines.slice(0, at).map((l) => [l[0].toLowerCase(), l[1] ?? '']));
  const opening = toMinor(head.opening ?? ''), closing = toMinor(head.closing ?? '');
  const rows = lines.slice(at + 1).map((l) => ({ on: l[0], ref: l[1] ?? '', text: l[2] ?? '', amount: toMinor(l[3] ?? '') }));
  if (opening === null || closing === null || !isDate(head.from) || !isDate(head.to) || head.from > head.to || rows.length > 2000 || rows.some((r) => !isDate(r.on) || !r.ref || !r.amount)) return null;
  return { ending: head.account ?? '', currency: head.currency ?? '', from: head.from, to: head.to, opening, closing, sourceAt: head.produced || head.to, rows: rows as ParsedStatement['rows'] };
}
export const rowKey = (account: string, r: { on: string; ref: string; text: string; amount: number }) => fingerprint([account, r.on, r.ref, r.amount, r.text].join('|'));
export const bankBalance = (s: Business, a: BankAccount, to: string) => a.opening + sum(s.bankRows.filter((r) => r.account === a.id && r.on <= to).map((r) => r.amount));
/** Any doubt holds the whole file back. Rows seen before are skipped, never added twice. */
export function checkStatement(s: Business, a: BankAccount, p: ParsedStatement) {
  const why: string[] = [], old = s.bankRows.filter((r) => r.account === a.id);
  if (p.ending !== a.ending) why.push('st_account');
  if (p.currency !== a.currency) why.push('st_currency');
  if (p.opening + sum(p.rows.map((r) => r.amount)) !== p.closing) why.push('st_sum');
  if (p.rows.some((r) => r.on < p.from || r.on > p.to)) why.push('st_dates');
  const keys = p.rows.map((r) => rowKey(a.id, r));
  if (new Set(keys).size !== keys.length) why.push('st_repeat');
  if (p.rows.some((r, i) => old.some((o) => o.ref === r.ref && o.id !== keys[i]))) why.push('st_conflict');
  if (!why.length && bankBalance(s, a, addDays(p.from, -1)) !== p.opening) why.push('st_opening');
  const fresh = p.rows.filter((_, i) => !old.some((o) => o.id === keys[i]));
  // A day already covered must show the same rows again.
  if (!why.length && old.some((o) => o.on >= p.from && o.on <= p.to && !keys.includes(o.id))) why.push('st_conflict');
  return { why, fresh };
}
/** Every reason a collection cannot be matched to these bank rows. One paisa is a reason. */
export function matchProblem(st: { entity: string; account: string; currency: string; on: string; gross: number; fee: number; provider: string; evidence?: string }, rows: BankRow[], a: BankAccount): string | null {
  if (!rows.length) return 'mt_no_row';
  if (st.provider !== 'settled') return `mt_${st.provider}`;
  if (!st.evidence) return 'mt_no_evidence';
  if (a.entity !== st.entity || rows.some((r) => r.account !== st.account)) return 'mt_account';
  if (a.currency !== st.currency) return 'mt_currency';
  if (rows.some((r) => r.state === 'matched')) return 'mt_used';
  if (rows.some((r) => r.on < st.on || daysTo(st.on, r.on) > 5)) return 'mt_date';
  if (sum(rows.map((r) => r.amount)) !== st.gross - st.fee) return 'mt_amount';
  return null;
}
/** What the reviewer and signer agreed to. Any change here ends their approval. */
export const paymentKey = (p: Payment) => fingerprint([p.entity, p.vendor, p.payeeVersion, p.amount, p.purpose, p.evidence, p.validTo].join('|'));

export const CLOSE_ACCOUNTS: Record<CloseKind, string> = { bank: '1000', clearing: '1050', receivables: '1100', payables: '2000', withholding: '1300', fx: '6300', deposits: '2100', inventory: '1200' };
export const CLOSE_KINDS = Object.keys(CLOSE_ACCOUNTS) as CloseKind[];
export function closeLines(s: Business, entity: string, period: string, sources: Partial<Record<CloseKind, { amount: number; ref: string }>>): CloseLine[] {
  const js = s.journals.filter((j) => j.entity === entity);
  return CLOSE_KINDS.map((kind) => {
    const a = s.accounts.find((x) => x.code === CLOSE_ACCOUNTS[kind])!;
    const opening = balanceOf(upTo(js, null, addDays(`${period}-01`, -1)), a), books = balanceOf(upTo(js, null, monthEnd(period)), a), src = sources[kind];
    return { kind, opening, books, source: src ? src.amount : null, sourceRef: src?.ref ?? '', variance: src ? books - src.amount : null };
  });
}
export const closeDigest = (lines: CloseLine[]) => fingerprint(lines.map((l) => [l.kind, l.opening, l.books, l.source, l.sourceRef].join(':')).join('|'));
/** The closing balance on the accepted bank statement that covers the month end, if there is one. */
export function bankSource(s: Business, entity: string, period: string) {
  const end = monthEnd(period), accs = s.bankAccounts.filter((a) => a.entity === entity && a.currency === 'INR');
  const st: (Statement | undefined)[] = accs.map((a) => s.statements.find((x) => x.account === a.id && x.status === 'accepted' && x.from <= end && x.to >= end));
  return accs.length && st.every(Boolean) ? { amount: sum(accs.map((a) => bankBalance(s, a, end))), ref: st.map((x) => x!.file).join(', ') } : null;
}
export function closeBlockers(s: Business, c: Close): string[] {
  const out: string[] = [], end = monthEnd(c.period);
  if (c.lines.some((l) => l.source === null || !l.sourceRef)) out.push('cl_missing');
  if (c.lines.some((l) => l.variance && (!l.explanation || !l.accepted))) out.push('cl_variance');
  const refs = s.settlements.filter((x) => x.entity === c.entity && x.on <= end).map((x) => x.providerRef);
  if (new Set(refs).size !== refs.length) out.push('cl_double');
  if (closeDigest(closeLines(s, c.entity, c.period, sourcesOf(c))) !== c.digest) out.push('cl_moved');
  return out;
}
export const sourcesOf = (c: Close) => Object.fromEntries(c.lines.filter((l) => l.source !== null).map((l) => [l.kind, { amount: l.source!, ref: l.sourceRef }])) as Partial<Record<CloseKind, { amount: number; ref: string }>>;
