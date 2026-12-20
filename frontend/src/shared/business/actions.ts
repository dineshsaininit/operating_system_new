/**
 * Everything a person can change in the private businesses. One function, `act`, checks in this order:
 * who may do it, has this request been done already, is the record still the one they saw, is it allowed by the rules.
 * It works on a copy, so a refused action leaves nothing half done.
 */
import type { Area, BillHold, Business, CheckKind, CloseKind, Duty, Flat, JournalLine, Lease, Payment, Person, Share, VendorBill } from './types.js';
import {
  addDays, balanced, bankSource, bookingEnd, can, checkStatement, closeBlockers, closeDigest, closeLines, CLOSE_KINDS, dueLeft, faceProblem, fingerprint, holdsFace, invoiceFigures, isDate, isPeriod,
  leaseClash, leaseLive, matchProblem, monthCharge, monthEnd, parseStatement, paymentKey, refuse, rowKey, share, shareTotal, sourcesOf, toMinor, workFigures,
} from './rules.js';

export interface Ctx { person: Person; today: string; now: string; uid: (prefix: string) => string }
type Body = Record<string, unknown>;
interface Place { entity: string; area: Area | 'access'; project?: string; target?: { id?: string; rev?: number } }
interface Action { who: Duty[]; at: (s: Business, b: Body) => Place; run: (s: Business, b: Body, c: Ctx, p: Place) => unknown }

// ── Reading what was sent ──
const text = (b: Body, k: string, max = 200): string => { const v = b[k]; return typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : refuse(422, 'need_fields'); };
const maybe = (b: Body, k: string, max = 200) => (typeof b[k] === 'string' && (b[k] as string).trim() ? text(b, k, max) : undefined);
const date = (b: Body, k: string): string => (isDate(b[k]) ? b[k] as string : refuse(422, 'bad_date'));
const period = (b: Body, k = 'period'): string => (isPeriod(b[k]) ? b[k] as string : refuse(422, 'bad_date'));
function amount(b: Body, k: string, opts: { zero?: boolean; signed?: boolean } = {}): number {
  const v = typeof b[k] === 'string' || typeof b[k] === 'number' ? toMinor(b[k] as string) : null;
  if (v === null || (!opts.signed && v < 0) || (v === 0 && !opts.zero)) return refuse(422, 'bad_amount');
  return v;
}
/** Thousandths, for quantities such as 12.5 cubic metres. */
const quantity = (b: Body, k: string): number => { const m = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(String(b[k] ?? '').replace(/,/g, '').trim()); const v = m ? Number(m[1]) * 1000 + Number((m[2] ?? '').padEnd(3, '0')) : 0; return v > 0 ? v : refuse(422, 'bad_quantity'); };
/** A percentage with up to two decimals, as hundredths of a percent. */
const percent = (b: Body, k: string): number => { const v = toMinor(String(b[k] ?? '')); return v !== null && v >= 0 && v <= 10_000 ? v : refuse(422, 'bad_percent'); };
const oneOf = <T extends string>(b: Body, k: string, all: readonly T[]): T => (all.includes(b[k] as T) ? b[k] as T : refuse(422, 'need_fields'));
function get<T extends { id: string }>(list: T[], id: unknown): T { return list.find((x) => x.id === id) ?? refuse(404, 'not_found'); }
const inOrder = (from: string, to: string) => { if (from > to) refuse(422, 'bad_range'); };
const notFuture = (d: string, c: Ctx) => { if (d > c.today) refuse(422, 'future_date'); return d; };
const receipt = (b: Body, c: Ctx) => ({ id: c.uid('RC'), on: notFuture(date(b, 'on'), c), amount: amount(b, 'amount'), ref: text(b, 'ref') });

// ── Where each record belongs ──
const atEntity = (area: Area) => (_: Business, b: Body): Place => ({ entity: text(b, 'entity'), area });
const atProject = (s: Business, b: Body): Place => { const p = get(s.projects, b.project ?? b.id); return { entity: p.entity, area: 'civil', project: p.id, target: p }; };
const atMeasure = (s: Business, b: Body): Place => { const m = get(s.measurements, b.id), p = get(s.projects, m.project); return { entity: p.entity, area: 'civil', project: p.id, target: m }; };
const atBill = (s: Business, b: Body): Place => { const m = get(s.bills, b.id), p = get(s.projects, m.project); return { entity: p.entity, area: 'civil', project: p.id, target: m }; };
const atVendor = (s: Business, b: Body): Place => { const v = get(s.vendors, b.id); return { entity: v.entity, area: 'civil', target: v }; };
const atBooking = (s: Business, b: Body): Place => { const x = get(s.bookings, b.id); return { entity: x.entity, area: 'billboard', target: x }; };
const atInvoice = (s: Business, b: Body): Place => { const x = get(s.invoices, b.id); return { entity: x.entity, area: 'billboard', target: x }; };
const atAsset = (s: Business, id: unknown, target?: { rev?: number }): Place => { const a = s.parcels.find((p) => p.id === id) ?? s.flats.find((f) => f.id === id) ?? refuse(404, 'not_found'); return { entity: a.shares[0].holder, area: 'property', target: target ?? a }; };
const atLease = (s: Business, b: Body): Place => { const l = get(s.leases, b.id); return atAsset(s, l.flat, l); };
const atSettlement = (s: Business, b: Body): Place => { const x = get(s.settlements, b.id); return { entity: x.entity, area: 'books', target: x }; };
const atPayment = (s: Business, b: Body): Place => { const x = get(s.payments, b.id); return { entity: x.entity, area: 'books', target: x }; };
const atClose = (s: Business, b: Body): Place => { const x = get(s.closes, b.id); return { entity: x.entity, area: 'books', target: x }; };

function shares(s: Business, b: Body, full: boolean): Share[] {
  const raw = Array.isArray(b.shares) ? b.shares as Body[] : [];
  const out = raw.map((x) => ({ holder: get(s.entities, x.holder).id, bps: percent(x, 'percent') })).filter((x) => x.bps);
  if (!out.length) refuse(422, 'need_fields');
  if (new Set(out.map((x) => x.holder)).size !== out.length) refuse(422, 'share_twice');
  if (shareTotal(out) > 10_000) refuse(422, 'share_over');
  if (full && shareTotal(out) < 10_000) refuse(422, 'share_under');
  return out;
}
const open = (s: Business, entity: string, on: string) => { if (s.locks[entity] && on <= s.locks[entity]) refuse(422, 'period_locked'); };
function post(s: Business, c: Ctx, entity: string, on: string, memo: string, evidence: string, lines: JournalLine[], reversalOf?: string) {
  open(s, entity, on);
  if (!balanced(lines)) refuse(422, 'not_balanced');
  if (lines.some((l) => !s.accounts.some((a) => a.code === l.code))) refuse(422, 'need_fields');
  const j = { id: c.uid('JR'), entity, on, memo, evidence, lines, by: c.person.name, at: c.now, ...(reversalOf ? { reversalOf } : {}) };
  s.journals.push(j);
  return j;
}

/** Reasons a vendor bill must wait for a person to look at it. */
export function billHolds(s: Business, bill: VendorBill): BillHold[] {
  const o = s.orders.find((x) => x.id === bill.order)!, v = s.vendors.find((x) => x.id === bill.vendor)!, out: BillHold[] = [];
  const same = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
  const others = s.bills.filter((b) => b.id !== bill.id && b.status !== 'rejected');
  if (others.some((b) => b.vendor === bill.vendor && same(b.invoiceNo) === same(bill.invoiceNo))) out.push('duplicate');
  const billed = bill.amount + others.filter((b) => b.order === o.id).reduce((n, b) => n + b.amount, 0);
  if (billed > o.amount) out.push('over_order');
  if (billed > o.deliveries.reduce((n, d) => n + d.amount, 0)) out.push('no_delivery');
  if (v.payeeCheck !== 'verified') out.push('payee_unverified');
  return out;
}
function voidPayment(p: Payment, why: string) { p.state = 'prepared'; p.reviewedBy = p.signedBy = p.approvedKey = undefined; p.voidReason = why; p.rev += 1; }
/** A changed payee ends every approval that named the old one. A payment whose bank result is unknown is left to be checked first. */
function payeeMoved(s: Business, vendor: string) {
  for (const b of s.bills) if (b.vendor === vendor && b.status === 'approved') { b.status = 'held'; b.holds = ['payee_changed']; b.approvedBy = undefined; b.approvedPayee = undefined; b.rev += 1; }
  const v = s.vendors.find((x) => x.id === vendor)!;
  for (const p of s.payments) if (p.vendor === vendor && ['prepared', 'reviewed', 'signed'].includes(p.state)) { p.payeeVersion = v.payeeVersion; voidPayment(p, 'payee_changed'); }
}
/** The approval must still stand: same amount and payee, mandate not over, payee checked. */
function approvalStands(s: Business, p: Payment, c: Ctx) {
  const v = get(s.vendors, p.vendor);
  if (p.validTo < c.today) return 'mandate_over';
  if (v.payeeVersion !== p.payeeVersion || v.payeeCheck !== 'verified') return 'payee_changed';
  return p.approvedKey && p.approvedKey !== paymentKey(p) ? 'amount_changed' : null;
}
function remind(s: Business, c: Ctx, l: Lease) {
  for (const r of s.reminders) if (r.lease === l.id && r.status === 'active') { r.status = 'cancelled'; r.rev += 1; }
  s.reminders.push({ id: c.uid('RM'), rev: 1, asset: l.flat, kind: 'lease_end', on: l.to, note: '', lease: l.id, leaseRev: l.rev, status: 'active' });
}

const OWNER: Duty[] = ['owner'], SITE: Duty[] = ['owner', 'manager'], FIRM: Duty[] = ['owner', 'firm'], PROP: Duty[] = ['owner', 'manager'], PREP: Duty[] = ['preparer'], PREP_OWN: Duty[] = ['owner', 'preparer'];

export const ACTIONS: Record<string, Action> = {
  // ── C01 ──
  'project.add': { who: OWNER, at: atEntity('civil'), run: (s, b, c, p) => {
    if (get(s.entities, p.entity).kind !== 'civil') refuse(422, 'wrong_company');
    const start = date(b, 'start'), end = date(b, 'end'); inOrder(start, end);
    s.projects.push({ id: c.uid('PR'), rev: 1, entity: p.entity, name: text(b, 'name'), client: text(b, 'client'), contractNo: text(b, 'contractNo'), revision: 1, start, end, retentionBps: percent(b, 'retention'), advance: amount(b, 'advance', { zero: true }), advanceRecovered: 0, packages: [{ code: text(b, 'code', 20), name: text(b, 'package'), budget: amount(b, 'budget') }], changes: [] });
  } },
  /** The original budget is set once per cost code. Later amounts come in as signed changes. */
  'package.add': { who: OWNER, at: atProject, run: (s, b) => { const p = get(s.projects, b.project), code = text(b, 'code', 20); if (p.packages.some((w) => w.code === code)) refuse(409, 'code_used'); if (p.changes.some((x) => x.status === 'signed')) refuse(422, 'budget_fixed'); p.packages.push({ code, name: text(b, 'name'), budget: amount(b, 'budget') }); p.rev += 1; } },
  'change.add': { who: SITE, at: atProject, run: (s, b, c) => { const p = get(s.projects, b.project), code = text(b, 'code', 20); if (!p.packages.some((w) => w.code === code)) refuse(422, 'bad_code'); p.changes.push({ id: c.uid('CH'), rev: 1, title: text(b, 'title'), code, amount: amount(b, 'amount', { signed: true }), days: Math.max(0, Math.min(999, Math.trunc(Number(b.days) || 0))), raisedOn: c.today, status: 'proposed' }); p.rev += 1; } },
  'change.decide': { who: OWNER, at: atProject, run: (s, b, c) => {
    const p = get(s.projects, b.project), x = get(p.changes, b.change), yes = oneOf(b, 'decision', ['signed', 'declined'] as const);
    if (x.status !== 'proposed') refuse(409, 'already_decided');
    if (yes === 'signed') { x.signedRef = text(b, 'ref'); x.signedOn = c.today; p.revision += 1; if (x.days) p.end = addDays(p.end, x.days); }
    x.status = yes; x.rev += 1; p.rev += 1;
  } },
  // ── C02 ──
  'work.claim': { who: SITE, at: atProject, run: (s, b, c) => {
    const p = get(s.projects, b.project), code = text(b, 'code', 20); if (!p.packages.some((w) => w.code === code)) refuse(422, 'bad_code');
    const claimedQty = quantity(b, 'qty'), rate = amount(b, 'rate');
    s.measurements.push({ id: c.uid('MB'), rev: 1, project: p.id, code, item: text(b, 'item'), unit: text(b, 'unit', 20), rate, claimedOn: c.today, claimedQty, claimed: share(rate, claimedQty, 1000), certified: 0, retained: 0, deductions: 0, advanceCut: 0, receipts: [], released: 0 });
  } },
  'work.certify': { who: SITE, at: atMeasure, run: (s, b, c) => {
    const m = get(s.measurements, b.id), p = get(s.projects, m.project);
    if (m.certifiedOn) refuse(409, 'already_certified');
    const qty = quantity(b, 'qty'); if (qty > m.claimedQty) refuse(422, 'over_claim');
    const certified = share(m.rate, qty, 1000), retained = share(certified, p.retentionBps, 10_000), deductions = amount(b, 'deductions', { zero: true }), advanceCut = amount(b, 'advanceCut', { zero: true });
    if (advanceCut > p.advance - p.advanceRecovered) refuse(422, 'over_advance');
    if (retained + deductions + advanceCut > certified) refuse(422, 'over_certified');
    Object.assign(m, { certifiedOn: c.today, certifiedQty: qty, certified, retained, deductions, advanceCut, engineer: text(b, 'engineer'), certificateRef: text(b, 'ref'), rev: m.rev + 1 });
    p.advanceRecovered += advanceCut; p.rev += 1;
  } },
  'work.invoice': { who: SITE, at: atMeasure, run: (s, b, c) => { const m = get(s.measurements, b.id); if (!m.certifiedOn) refuse(422, 'not_certified'); if (m.invoiceRef) refuse(409, 'already_invoiced'); const ref = text(b, 'ref'); if (s.measurements.some((x) => x.invoiceRef === ref)) refuse(409, 'number_used'); m.invoiceRef = ref; m.invoicedOn = c.today; m.rev += 1; } },
  'work.receive': { who: OWNER, at: atMeasure, run: (s, b, c) => { const m = get(s.measurements, b.id); if (!m.invoiceRef) refuse(422, 'not_invoiced'); const r = receipt(b, c); if (m.receipts.some((x) => x.ref === r.ref)) refuse(409, 'number_used'); if (r.amount > workFigures(m).outstanding) refuse(422, 'over_due'); m.receipts.push(r); m.rev += 1; } },
  'work.release': { who: OWNER, at: atMeasure, run: (s, b) => { const m = get(s.measurements, b.id), a = amount(b, 'amount'); if (a > m.retained - m.released) refuse(422, 'over_retention'); m.releaseRef = text(b, 'ref'); m.released += a; m.rev += 1; } },
  // ── C03 ──
  'vendor.add': { who: SITE, at: atEntity('civil'), run: (s, b, c, p) => { s.vendors.push({ id: c.uid('VN'), rev: 1, entity: p.entity, name: text(b, 'name'), account: /^\d{4}$/.test(String(b.ending)) ? String(b.ending) : refuse(422, 'bad_ending'), payeeVersion: 1, payeeCheck: 'unverified' }); } },
  'vendor.payee': { who: SITE, at: atVendor, run: (s, b) => { const v = get(s.vendors, b.id); v.account = /^\d{4}$/.test(String(b.ending)) ? String(b.ending) : refuse(422, 'bad_ending'); v.payeeVersion += 1; v.payeeCheck = 'unverified'; v.checkedBy = v.checkNote = undefined; v.rev += 1; payeeMoved(s, v.id); } },
  /** Checked by calling a number already known, not one given with the change. */
  'vendor.verify': { who: OWNER, at: atVendor, run: (s, b, c) => { const v = get(s.vendors, b.id); v.checkNote = text(b, 'note'); v.payeeCheck = 'verified'; v.checkedBy = c.person.name; v.rev += 1; for (const x of s.bills) if (x.vendor === v.id && x.status === 'held') { x.holds = billHolds(s, x); if (!x.holds.length) x.status = 'ready'; x.rev += 1; } } },
  'order.add': { who: SITE, at: atProject, run: (s, b, c, p) => { const pr = get(s.projects, b.project), code = text(b, 'code', 20), v = get(s.vendors, b.vendor); if (!pr.packages.some((w) => w.code === code)) refuse(422, 'bad_code'); if (v.entity !== p.entity) refuse(422, 'wrong_company'); s.orders.push({ id: c.uid('WO'), rev: 1, project: pr.id, code, vendor: v.id, kind: oneOf(b, 'kind', ['material', 'labour', 'subcontract'] as const), title: text(b, 'title'), amount: amount(b, 'amount'), deliveries: [] }); } },
  'order.deliver': { who: SITE, at: (s, b) => { const o = get(s.orders, b.id); return { ...atProject(s, { project: o.project }), target: o }; }, run: (s, b, c) => { const o = get(s.orders, b.id), r = receipt(b, c); if (o.deliveries.reduce((n, d) => n + d.amount, r.amount) > o.amount) refuse(422, 'over_order'); o.deliveries.push(r); o.rev += 1; for (const x of s.bills) if (x.order === o.id && x.status === 'held') { x.holds = billHolds(s, x); if (!x.holds.length) x.status = 'ready'; x.rev += 1; } } },
  'bill.add': { who: SITE, at: (s, b) => atProject(s, { project: get(s.orders, b.order).project }), run: (s, b, c) => {
    const o = get(s.orders, b.order);
    const bill: VendorBill = { id: c.uid('VB'), rev: 1, project: o.project, order: o.id, vendor: o.vendor, invoiceNo: text(b, 'invoiceNo', 60), date: notFuture(date(b, 'date'), c), amount: amount(b, 'amount'), status: 'ready', holds: [], enteredBy: c.person.id };
    bill.holds = billHolds(s, bill); if (bill.holds.length) bill.status = 'held';
    s.bills.push(bill);
    return { id: bill.id, status: bill.status, holds: bill.holds };
  } },
  /** Order, delivery and bill must agree. An exception needs the owner's written reason, but a repeated bill or an unchecked payee never passes. */
  'bill.approve': { who: OWNER, at: atBill, run: (s, b, c) => {
    const x = get(s.bills, b.id); if (!['ready', 'held'].includes(x.status)) refuse(409, 'already_decided');
    if (x.enteredBy === c.person.id) refuse(403, 'same_person');
    const holds = billHolds(s, x); x.holds = holds;
    if (holds.includes('duplicate')) refuse(422, 'hold_duplicate');
    if (holds.includes('payee_unverified')) refuse(422, 'hold_payee');
    if (holds.length) x.reviewNote = maybe(b, 'note') ?? refuse(422, 'need_reason');
    x.status = 'approved'; x.approvedBy = c.person.name; x.approvedPayee = get(s.vendors, x.vendor).payeeVersion; x.rev += 1;
  } },
  'bill.reject': { who: OWNER, at: atBill, run: (s, b) => { const x = get(s.bills, b.id); if (!['ready', 'held'].includes(x.status)) refuse(409, 'already_decided'); x.reviewNote = text(b, 'note'); x.status = 'rejected'; x.rev += 1; } },

  // ── B01 ──
  'face.add': { who: OWNER, at: atEntity('billboard'), run: (s, b, c, p) => {
    const agreementFrom = date(b, 'agreementFrom'), agreementTo = date(b, 'agreementTo'), permitFrom = date(b, 'permitFrom'), permitTo = date(b, 'permitTo'); inOrder(agreementFrom, agreementTo); inOrder(permitFrom, permitTo);
    const label = text(b, 'label', 40); if (s.faces.some((f) => f.label.toLowerCase() === label.toLowerCase())) refuse(409, 'face_exists');
    s.faces.push({ id: c.uid('FC'), rev: 1, label, place: text(b, 'place'), size: text(b, 'size', 40), lit: !!b.lit, firms: s.entities.filter((e) => e.kind === 'billboard').map((e) => e.id), landlord: text(b, 'landlord'), agreementRef: text(b, 'agreementRef'), agreementFrom, agreementTo, rentMonthly: amount(b, 'rent'), payingFirm: p.entity, permitRef: text(b, 'permitRef'), permitFrom, permitTo });
  } },
  'face.renew': { who: OWNER, at: (s, b) => { const f = get(s.faces, b.id); return { entity: f.payingFirm, area: 'billboard', target: f }; }, run: (s, b) => { const f = get(s.faces, b.id); const to = date(b, 'to'), ref = text(b, 'ref'); if (oneOf(b, 'paper', ['permit', 'agreement'] as const) === 'permit') { inOrder(f.permitFrom, to); f.permitTo = to; f.permitRef = ref; } else { inOrder(f.agreementFrom, to); f.agreementTo = to; f.agreementRef = ref; } f.rev += 1; } },
  'quote.add': { who: FIRM, at: atEntity('billboard'), run: (s, b, c, p) => { const f = get(s.faces, b.face); if (!f.firms.includes(p.entity)) refuse(404, 'not_found'); const from = date(b, 'from'), to = date(b, 'to'); inOrder(from, to); s.bookings.push({ id: c.uid('BK'), rev: 1, entity: p.entity, face: f.id, customer: text(b, 'customer'), from, to, monthly: amount(b, 'monthly'), status: 'quote', artwork: [], commissionTo: maybe(b, 'commissionTo'), commissionBps: b.commission ? percent(b, 'commission') : 0 }); } },
  'quote.approve': { who: FIRM, at: atBooking, run: (s, b) => { const x = get(s.bookings, b.id); if (x.status !== 'quote') refuse(409, 'already_decided'); x.status = 'approved'; x.rev += 1; } },
  /** The first confirmation holds the dates for the physical face, whichever firm sold it. */
  'booking.confirm': { who: FIRM, at: atBooking, run: (s, b) => { const x = get(s.bookings, b.id); if (x.status !== 'approved') refuse(409, 'not_approved'); const why = faceProblem(s, x); if (why) refuse(why === 'face_taken' ? 409 : 422, why); x.status = 'booked'; x.rev += 1; } },
  // ── B02 ──
  'artwork.add': { who: FIRM, at: atBooking, run: (s, b, c) => { const x = get(s.bookings, b.id); if (x.status === 'cancelled') refuse(422, 'booking_over'); x.artwork.push({ version: x.artwork.length + 1, name: text(b, 'name'), on: c.today }); x.deliveredOn = undefined; x.rev += 1; } },
  'proof.add': { who: FIRM, at: atBooking, run: (s, b, c) => { const x = get(s.bookings, b.id); if (x.status !== 'booked') refuse(422, 'not_booked'); const version = Number(b.version); if (!x.artwork.some((a) => a.version === version)) refuse(422, 'no_artwork'); x.proof = { version, ref: text(b, 'ref'), on: c.today }; x.rev += 1; } },
  'booking.deliver': { who: FIRM, at: atBooking, run: (s, b, c) => { const x = get(s.bookings, b.id); if (x.status !== 'booked') refuse(422, 'not_booked'); if (!x.proof) refuse(422, 'no_proof'); if (x.proof!.version !== x.artwork.length) refuse(422, 'old_proof'); x.deliveredOn = c.today; x.rev += 1; } },
  /** Ends the booking on a date. Days already invoiced after it come back as a credit note. */
  'booking.cancel': { who: OWNER, at: atBooking, run: (s, b, c) => {
    const x = get(s.bookings, b.id); if (x.status !== 'booked') refuse(422, 'not_booked');
    const from = date(b, 'from'), reason = text(b, 'reason'); if (from < x.from || from > x.to) refuse(422, 'bad_range');
    x.cancelledFrom = from; x.cancelReason = reason; x.status = 'cancelled'; x.rev += 1;
    const notes: number[] = [];
    for (const i of s.invoices.filter((v) => v.booking === x.id)) {
      const back = i.amount - i.credits.reduce((n, k) => n + k.amount, 0) - (monthCharge(x, i.period)?.amount ?? 0);
      if (back > 0) { i.credits.push({ id: c.uid('CN'), on: c.today, amount: back, reason }); i.rev += 1; notes.push(back); }
    }
    return { credits: notes };
  } },
  /** Running the same month again finds the invoices already there and adds none. */
  'billing.run': { who: FIRM, at: atEntity('billboard'), run: (s, b, c, p) => {
    const m = period(b); if (`${m}-01` > c.today) refuse(422, 'future_date'); let made = 0;
    for (const x of s.bookings.filter((k) => k.entity === p.entity && holdsFace(k))) {
      const ch = monthCharge(x, m); if (!ch || !ch.amount || s.invoices.some((i) => i.entity === p.entity && i.booking === x.id && i.period === m)) continue;
      const n = s.invoices.filter((i) => i.entity === p.entity).length + 1;
      s.invoices.push({ id: c.uid('IN'), rev: 1, no: `${p.entity.replace('E-', '')}-${m.replace('-', '')}-${String(n).padStart(3, '0')}`, entity: p.entity, booking: x.id, period: m, on: c.today, days: ch.days, periodDays: ch.periodDays, amount: ch.amount, credits: [], receipts: [], withholding: [] });
      if (x.commissionTo && x.commissionBps) s.firmEntries.push({ id: c.uid('FE'), entity: p.entity, kind: 'commission', booking: x.id, period: m, amount: share(ch.amount, x.commissionBps, 10_000) });
      made += 1;
    }
    for (const f of s.faces.filter((k) => k.payingFirm === p.entity && k.agreementFrom <= monthEnd(m) && k.agreementTo >= `${m}-01`)) if (!s.firmEntries.some((e) => e.kind === 'landlord' && e.face === f.id && e.period === m)) s.firmEntries.push({ id: c.uid('FE'), entity: p.entity, kind: 'landlord', face: f.id, period: m, amount: f.rentMonthly });
    return { made };
  } },
  'invoice.credit': { who: OWNER, at: atInvoice, run: (s, b, c) => { const i = get(s.invoices, b.id), a = amount(b, 'amount'); if (a > invoiceFigures(i).net) refuse(422, 'over_due'); i.credits.push({ id: c.uid('CN'), on: c.today, amount: a, reason: text(b, 'reason') }); i.rev += 1; } },
  // ── B03 ──
  'invoice.receive': { who: FIRM, at: atInvoice, run: (s, b, c) => { const i = get(s.invoices, b.id), r = receipt(b, c); if (s.invoices.some((x) => x.entity === i.entity && x.receipts.some((y) => y.ref === r.ref))) refuse(409, 'number_used'); if (r.amount > invoiceFigures(i).due) refuse(422, 'over_due'); i.receipts.push(r); i.rev += 1; } },
  /** Tax the client says it kept back. It lowers the amount due only when the certificate is recorded. */
  'invoice.withhold': { who: FIRM, at: atInvoice, run: (s, b, c) => { const i = get(s.invoices, b.id), a = amount(b, 'amount'), f = invoiceFigures(i); if (a + f.unproved > f.due) refuse(422, 'over_due'); i.withholding.push({ id: c.uid('WH'), on: c.today, amount: a, certificateRef: maybe(b, 'ref') }); i.rev += 1; } },
  'invoice.certificate': { who: FIRM, at: atInvoice, run: (s, b) => { const i = get(s.invoices, b.id), w = get(i.withholding, b.withholding); if (w.certificateRef) refuse(409, 'already_decided'); const ref = text(b, 'ref'); if (s.invoices.some((x) => x.withholding.some((y) => y.certificateRef === ref))) refuse(409, 'number_used'); if (w.amount > invoiceFigures(i).due) refuse(422, 'over_due'); w.certificateRef = ref; i.rev += 1; } },
  'firm.pay': { who: FIRM, at: (s, b) => ({ entity: get(s.firmEntries, b.id).entity, area: 'billboard' }), run: (s, b, c) => { const e = get(s.firmEntries, b.id); if (e.paidOn) refuse(409, 'already_paid'); e.paidOn = notFuture(date(b, 'on'), c); e.ref = text(b, 'ref'); } },
  'firm.deposit': { who: FIRM, at: atEntity('billboard'), run: (s, b, c, p) => { const on = notFuture(date(b, 'on'), c), kind = oneOf(b, 'kind', ['deposit_in', 'deposit_out', 'deposit_back'] as const), a = amount(b, 'amount'); const held = s.firmEntries.filter((e) => e.entity === p.entity).reduce((n, e) => n + (e.kind === 'deposit_in' ? e.amount : e.kind === 'deposit_back' ? -e.amount : 0), 0); if (kind === 'deposit_back' && a > held) refuse(422, 'over_deposit'); s.firmEntries.push({ id: c.uid('FE'), entity: p.entity, kind, period: on.slice(0, 7), amount: a, paidOn: on, ref: text(b, 'ref') }); } },

  // ── L01 to L03 ──
  'parcel.add': { who: OWNER, at: (s, b) => ({ entity: shares(s, b, false)[0].holder, area: 'property' }), run: (s, b, c) => {
    const sh = shares(s, b, false), id = c.uid('LD'), boughtOn = date(b, 'boughtOn'), cost = amount(b, 'cost'), survey = text(b, 'surveyNo'), locality = text(b, 'locality');
    if (s.parcels.some((p) => p.surveyNo.toLowerCase() === survey.toLowerCase() && p.locality.toLowerCase() === locality.toLowerCase())) refuse(409, 'parcel_exists');
    const pending = { state: 'pending' as const };
    s.parcels.push({ id, rev: 1, name: text(b, 'name'), locality, surveyNo: survey, area: text(b, 'area', 20), unit: text(b, 'unit', 20), boughtOn, seller: text(b, 'seller'), shares: sh, costs: [{ label: 'Purchase price', amount: cost }], title: 'review', checks: { mutation: pending, tax: { ...pending }, encumbrance: { ...pending }, boundary: { ...pending }, litigation: { ...pending } }, adviser: maybe(b, 'adviser') ?? '', nextCheck: addDays(c.today, 30), deed: 'missing' });
    s.valuations.push({ id: c.uid('VL'), asset: id, kind: 'cost', on: boughtOn, amount: cost, currency: 'INR', source: 'Purchase record', shareBps: 10_000, uncertainty: 0, verified: true });
  } },
  'asset.shares': { who: OWNER, at: (s, b) => atAsset(s, b.id), run: (s, b) => { const a = s.parcels.find((p) => p.id === b.id) ?? s.flats.find((f) => f.id === b.id)!; a.shares = shares(s, b, false); a.rev += 1; } },
  'parcel.cost': { who: OWNER, at: (s, b) => atAsset(s, b.id), run: (s, b) => { const p = get(s.parcels, b.id); p.costs.push({ label: text(b, 'label'), amount: amount(b, 'amount') }); p.rev += 1; } },
  'parcel.check': { who: PROP, at: (s, b) => atAsset(s, b.id), run: (s, b, c) => {
    const p = get(s.parcels, b.id), k = oneOf(b, 'check', ['mutation', 'tax', 'encumbrance', 'boundary', 'litigation'] as const) as CheckKind, state = oneOf(b, 'state', ['verified', 'pending', 'problem'] as const);
    p.checks[k] = { state, sourceOn: state === 'verified' ? notFuture(date(b, 'sourceOn'), c) : maybe(b, 'sourceOn'), note: state === 'problem' ? text(b, 'note') : maybe(b, 'note') };
    if (b.nextCheck) p.nextCheck = date(b, 'nextCheck');
    const all = Object.values(p.checks);
    // A problem always shows. Nothing turns clear by itself: the owner confirms the title.
    p.title = p.checks.litigation.state === 'problem' || p.checks.boundary.state === 'problem' ? 'disputed' : p.title === 'clear' && all.every((x) => x.state === 'verified') ? 'clear' : 'review'; p.rev += 1;
  } },
  'parcel.clear': { who: OWNER, at: (s, b) => atAsset(s, b.id), run: (s, b) => { const p = get(s.parcels, b.id); if (p.deed !== 'confirmed' || Object.values(p.checks).some((x) => x.state !== 'verified') || shareTotal(p.shares) !== 10_000) refuse(422, 'title_open'); p.title = 'clear'; p.rev += 1; } },
  /** The deed itself stays in the owner's own vault. Only the owner's word that it was seen is kept here. */
  'parcel.deed': { who: OWNER, at: (s, b) => atAsset(s, b.id), run: (s, b, c) => { const p = get(s.parcels, b.id); if (b.seen !== true) refuse(422, 'deed_confirm'); p.deed = 'confirmed'; p.deedConfirmedOn = c.today; p.deedRef = b.keepRef === true ? c.uid('REF') : undefined; p.rev += 1; } },
  'value.add': { who: OWNER, at: (s, b) => atAsset(s, b.asset, {}), run: (s, b, c) => { const a = get([...s.parcels, ...s.flats] as { id: string }[], b.asset); s.valuations.push({ id: c.uid('VL'), asset: a.id, kind: 'valuation', on: notFuture(date(b, 'on'), c), amount: amount(b, 'amount'), currency: /^[A-Z]{3}$/.test(String(b.currency)) ? String(b.currency) : refuse(422, 'need_fields'), source: text(b, 'source'), shareBps: 10_000, uncertainty: b.uncertainty ? percent(b, 'uncertainty') : 0, verified: b.verified === true }); } },
  // ── F01 to F03 ──
  'flat.add': { who: OWNER, at: (s, b) => ({ entity: shares(s, b, false)[0].holder, area: 'property' }), run: (s, b, c) => { const f: Flat = { id: c.uid('FL'), rev: 1, building: text(b, 'building'), unit: text(b, 'unit', 40), shares: shares(s, b, false), loanRef: maybe(b, 'loanRef') }; if (s.flats.some((x) => x.building.toLowerCase() === f.building.toLowerCase() && x.unit.toLowerCase() === f.unit.toLowerCase())) refuse(409, 'flat_exists'); s.flats.push(f); } },
  'lease.add': { who: PROP, at: (s, b) => atAsset(s, b.flat, {}), run: (s, b, c) => {
    const f = get(s.flats, b.flat), from = date(b, 'from'), to = date(b, 'to'); inOrder(from, to);
    const l: Lease = { id: c.uid('LS'), rev: 1, flat: f.id, tenantRef: text(b, 'tenantRef', 60), from, to, rent: amount(b, 'rent'), deposit: amount(b, 'deposit', { zero: true }), escalationBps: b.escalation ? percent(b, 'escalation') : 0, noticeDays: Math.max(0, Math.min(365, Math.trunc(Number(b.noticeDays) || 0))), status: 'active' };
    const clash = leaseClash(s, l); if (clash.length) { l.status = 'needs_review'; for (const x of clash) if (x.status === 'active') { x.status = 'needs_review'; x.rev += 1; } }
    s.leases.push(l); remind(s, c, l);
    return { id: l.id, status: l.status };
  } },
  /** New dates or rent. Reminders made for the old dates are cancelled. */
  'lease.revise': { who: PROP, at: atLease, run: (s, b, c) => { const l = get(s.leases, b.id); if (!leaseLive(l)) refuse(422, 'lease_over'); const to = date(b, 'to'); inOrder(l.from, to); l.to = to; l.rent = amount(b, 'rent'); l.rev += 1; l.status = leaseClash(s, l).length ? 'needs_review' : 'active'; for (const o of s.leases) if (o.flat === l.flat && o.status === 'needs_review' && !leaseClash(s, o).length) { o.status = 'active'; } remind(s, c, l); } },
  'lease.end': { who: PROP, at: atLease, run: (s, b, c) => { const l = get(s.leases, b.id); if (!leaseLive(l)) refuse(422, 'lease_over'); const on = date(b, 'on'); if (on < l.from) refuse(422, 'bad_range'); l.to = on; l.status = 'closing'; l.closeout = {}; l.rev += 1; for (const r of s.reminders) if (r.lease === l.id && r.status === 'active') { r.status = 'cancelled'; r.rev += 1; } for (const o of s.leases) if (o.flat === l.flat && o.status === 'needs_review' && !leaseClash(s, o).length) o.status = 'active'; void c; } },
  'lease.inspect': { who: PROP, at: atLease, run: (s, b, c) => { const l = get(s.leases, b.id); if (l.status !== 'closing') refuse(422, 'lease_not_ending'); l.closeout = { ...l.closeout, inspectedOn: notFuture(date(b, 'on'), c) }; l.rev += 1; } },
  /** Nothing is taken from a deposit by itself. A deduction needs a reason and the tenant's agreement. */
  'lease.deposit': { who: OWNER, at: atLease, run: (s, b) => { const l = get(s.leases, b.id); if (l.status !== 'closing' || !l.closeout?.inspectedOn) refuse(422, 'inspect_first'); const d = amount(b, 'deduction', { zero: true }); if (d > l.deposit) refuse(422, 'over_deposit'); if (d && !b.agreedRef) refuse(422, 'need_agreement'); l.closeout = { ...l.closeout, deduction: d, depositReview: text(b, 'note'), agreedRef: maybe(b, 'agreedRef') }; l.rev += 1; } },
  'lease.close': { who: OWNER, at: atLease, run: (s, b) => { const l = get(s.leases, b.id); if (l.status !== 'closing' || !l.closeout?.inspectedOn || !l.closeout.depositReview) refuse(422, 'closeout_open'); l.status = 'closed'; l.rev += 1; } },
  'due.add': { who: PROP, at: (s, b) => atAsset(s, b.asset, {}), run: (s, b, c, p) => {
    const kind = oneOf(b, 'kind', ['rent', 'society', 'tax', 'maintenance', 'loan'] as const), dueOn = date(b, 'dueOn'), principal = kind === 'loan' ? amount(b, 'principal', { zero: true }) : undefined, interest = kind === 'loan' ? amount(b, 'interest', { zero: true }) : undefined;
    const expected = kind === 'loan' ? principal! + interest! : amount(b, 'amount'); if (!expected) refuse(422, 'bad_amount');
    if (s.dues.some((d) => d.asset === b.asset && d.kind === kind && d.period === dueOn.slice(0, 7))) refuse(409, 'due_exists');
    s.dues.push({ id: c.uid('DU'), rev: 1, asset: String(b.asset), entity: p.entity, kind, period: dueOn.slice(0, 7), dueOn, expected, principal, interest, cleared: [] });
  } },
  'due.clear': { who: PROP, at: (s, b) => { const d = get(s.dues, b.id); return { entity: d.entity, area: 'property', target: d }; }, run: (s, b, c) => { const d = get(s.dues, b.id), r = receipt(b, c); if (d.cleared.some((x) => x.ref === r.ref)) refuse(409, 'number_used'); if (r.amount > dueLeft(d)) refuse(422, 'over_due'); d.cleared.push(r); d.rev += 1; } },
  'reminder.add': { who: PROP, at: (s, b) => atAsset(s, b.asset, {}), run: (s, b, c) => { s.reminders.push({ id: c.uid('RM'), rev: 1, asset: String(b.asset), kind: oneOf(b, 'kind', ['tax', 'society', 'loan', 'land_check', 'other'] as const), on: date(b, 'on'), note: maybe(b, 'note') ?? '', status: 'active' }); } },
  'reminder.done': { who: PROP, at: (s, b) => { const r = get(s.reminders, b.id); return atAsset(s, r.asset, r); }, run: (s, b) => { const r = get(s.reminders, b.id); if (r.status !== 'active') refuse(409, 'already_decided'); r.status = 'done'; r.rev += 1; } },

  // ── P03 ──
  'statement.import': { who: PREP_OWN, at: (s, b) => ({ entity: get(s.bankAccounts, b.account).entity, area: 'books' }), run: (s, b, c) => {
    const a = get(s.bankAccounts, b.account), file = text(b, 'file'), raw = text(b, 'text', 400_000), digest = fingerprint(raw.replace(/\r\n/g, '\n').trim());
    if (s.statements.some((x) => x.account === a.id && x.digest === digest)) refuse(409, 'st_again');
    const p = parseStatement(raw) ?? refuse(422, 'st_unreadable');
    const { why, fresh } = checkStatement(s, a, p), id = c.uid('ST');
    if (!why.length) for (const r of fresh) s.bankRows.push({ id: rowKey(a.id, r), account: a.id, statement: id, ...r, state: 'candidate' });
    const st = { id, account: a.id, file, digest, from: p.from, to: p.to, opening: p.opening, closing: p.closing, currency: p.currency, rows: p.rows.length, added: why.length ? 0 : fresh.length, status: why.length ? 'quarantined' as const : 'accepted' as const, reasons: why, importedAt: c.now, importedBy: c.person.name, sourceAt: p.sourceAt };
    s.statements.push(st);
    return { status: st.status, added: st.added, skipped: why.length ? 0 : p.rows.length - fresh.length, reasons: why };
  } },
  // ── P04 ──
  'settlement.add': { who: PREP, at: atEntity('books'), run: (s, b, c, p) => { const a = get(s.bankAccounts, b.account); if (a.entity !== p.entity) refuse(404, 'not_found'); const gross = amount(b, 'gross'), fee = amount(b, 'fee', { zero: true }); if (fee >= gross) refuse(422, 'bad_amount'); s.settlements.push({ id: c.uid('SE'), rev: 1, entity: p.entity, account: a.id, providerRef: text(b, 'providerRef', 60), on: date(b, 'on'), currency: a.currency, gross, fee, provider: oneOf(b, 'provider', ['settled', 'missing', 'reversed', 'disputed', 'unknown'] as const), evidence: maybe(b, 'evidence'), state: 'open', rows: [] }); } },
  'settlement.update': { who: PREP, at: atSettlement, run: (s, b) => { const x = get(s.settlements, b.id); if (x.state === 'matched') refuse(409, 'already_decided'); x.provider = oneOf(b, 'provider', ['settled', 'missing', 'reversed', 'disputed', 'unknown'] as const); x.evidence = maybe(b, 'evidence') ?? x.evidence; x.state = 'open'; x.reason = undefined; x.rev += 1; } },
  /** A match is advice only. Nothing is posted to the books by it. */
  'settlement.match': { who: PREP, at: atSettlement, run: (s, b, c) => {
    const x = get(s.settlements, b.id); if (x.state === 'matched') refuse(409, 'already_decided');
    const ids = Array.isArray(b.rows) ? [...new Set(b.rows as string[])] : [], rows = ids.map((i) => get(s.bankRows, i)), a = get(s.bankAccounts, x.account);
    if (rows.some((r) => s.bankAccounts.find((k) => k.id === r.account)?.entity !== x.entity)) refuse(404, 'not_found');
    const why = matchProblem(x, rows, a) ?? (s.settlements.some((o) => o.id !== x.id && o.entity === x.entity && o.providerRef === x.providerRef) ? 'mt_double' : null);
    x.rev += 1; x.rows = why ? [] : ids; x.state = why ? 'review' : 'matched'; x.reason = why ?? undefined; x.confirmedBy = why ? undefined : c.person.name;
    for (const r of rows) if (r.state !== 'matched') { r.state = why ? 'review' : 'matched'; r.settlement = why ? undefined : x.id; }
    return { state: x.state, reason: x.reason };
  } },
  // ── P05 ──
  'payment.prepare': { who: PREP, at: atEntity('books'), run: (s, b, c, p) => {
    const bill = b.bill ? get(s.bills, b.bill) : undefined, v = get(s.vendors, bill?.vendor ?? b.vendor); if (v.entity !== p.entity) refuse(404, 'not_found');
    if (bill && bill.status !== 'approved') refuse(422, 'bill_not_approved');
    if (bill && s.payments.some((x) => x.bill === bill.id && x.state !== 'void')) refuse(409, 'bill_in_payment');
    const validTo = date(b, 'validTo'); if (validTo < c.today) refuse(422, 'mandate_over');
    s.payments.push({ id: c.uid('PY'), rev: 1, entity: p.entity, vendor: v.id, payeeVersion: v.payeeVersion, amount: bill ? bill.amount : amount(b, 'amount'), purpose: text(b, 'purpose'), evidence: text(b, 'evidence'), bill: bill?.id, validTo, state: 'prepared', preparedBy: c.person.id });
  } },
  'payment.change': { who: PREP, at: atPayment, run: (s, b, c) => { const p = get(s.payments, b.id); if (!['prepared', 'reviewed', 'signed'].includes(p.state)) refuse(409, p.state === 'unknown' ? 'check_bank_first' : 'already_decided'); const had = p.state !== 'prepared'; if (p.bill && b.amount !== undefined && amount(b, 'amount') !== get(s.bills, p.bill).amount) refuse(422, 'bill_amount'); p.amount = amount(b, 'amount'); p.validTo = date(b, 'validTo'); if (p.validTo < c.today) refuse(422, 'mandate_over'); p.preparedBy = c.person.id; if (had) voidPayment(p, 'amount_changed'); else p.rev += 1; } },
  'payment.review': { who: ['reviewer'], at: atPayment, run: (s, b, c) => { const p = get(s.payments, b.id); if (p.state !== 'prepared') refuse(409, 'already_decided'); if (p.preparedBy === c.person.id) refuse(403, 'same_person'); const why = approvalStands(s, p, c); if (why) refuse(422, why); p.state = 'reviewed'; p.reviewedBy = c.person.id; p.approvedKey = paymentKey(p); p.voidReason = undefined; p.rev += 1; } },
  'payment.sign': { who: OWNER, at: atPayment, run: (s, b, c) => { const p = get(s.payments, b.id); if (p.state !== 'reviewed') refuse(409, 'not_reviewed'); if ([p.preparedBy, p.reviewedBy].includes(c.person.id)) refuse(403, 'same_person'); const why = approvalStands(s, p, c); if (why) refuse(422, why); p.state = 'signed'; p.signedBy = c.person.id; p.rev += 1; } },
  /** The transfer is made by the signer inside the bank. This records what the bank said. */
  'payment.bank': { who: OWNER, at: atPayment, run: (s, b, c) => {
    const p = get(s.payments, b.id), said = oneOf(b, 'said', ['paid', 'unknown', 'not_paid'] as const);
    if (p.state !== 'signed' && p.state !== 'unknown') refuse(409, 'not_signed');
    if (p.state === 'signed') { const why = approvalStands(s, p, c); if (why) refuse(422, why); }
    if (said === 'not_paid' && p.state !== 'unknown') refuse(422, 'nothing_to_check');
    if (said === 'unknown' && p.state === 'unknown') refuse(409, 'check_bank_first');
    if (said === 'paid') { const ref = text(b, 'ref'); if (s.payments.some((x) => x.entity === p.entity && x.bankRef === ref)) refuse(409, 'number_used'); p.bankRef = ref; p.state = 'paid'; const bill = s.bills.find((x) => x.id === p.bill); if (bill) { bill.status = 'paid'; bill.payment = p.id; bill.rev += 1; } } else p.state = said === 'unknown' ? 'unknown' : 'signed';
    p.checkedAt = c.now; p.rev += 1;
  } },
  'payment.void': { who: PREP_OWN, at: atPayment, run: (s, b) => { const p = get(s.payments, b.id); if (p.state === 'unknown') refuse(409, 'check_bank_first'); if (['paid', 'void'].includes(p.state)) refuse(409, 'already_decided'); p.state = 'void'; p.voidReason = text(b, 'note'); p.rev += 1; } },
  'journal.post': { who: PREP, at: atEntity('books'), run: (s, b, c, p) => { const raw = Array.isArray(b.lines) ? b.lines as Body[] : []; return { id: post(s, c, p.entity, notFuture(date(b, 'on'), c), text(b, 'memo'), text(b, 'evidence'), raw.map((l) => ({ code: text(l, 'code', 10), side: oneOf(l, 'side', ['D', 'C'] as const), amount: amount(l, 'amount') }))).id }; } },
  /** A posted entry is never edited. It is turned round by an equal and opposite one. */
  'journal.reverse': { who: PREP, at: (s, b) => ({ entity: get(s.journals, b.id).entity, area: 'books' }), run: (s, b, c) => { const j = get(s.journals, b.id); if (j.reversalOf || s.journals.some((x) => x.reversalOf === j.id)) refuse(409, 'already_reversed'); const on = notFuture(date(b, 'on'), c); if (on < j.on) refuse(422, 'bad_range'); return { id: post(s, c, j.entity, on, text(b, 'reason'), j.evidence, j.lines.map((l) => ({ ...l, side: l.side === 'D' ? 'C' as const : 'D' as const })), j.id).id }; } },
  // ── P06 ──
  'close.prepare': { who: PREP, at: atEntity('books'), run: (s, b, c, p) => {
    const m = period(b); if (monthEnd(m) >= c.today) refuse(422, 'month_open');
    const old = s.closes.find((x) => x.entity === p.entity && x.period === m); if (old?.state === 'released') refuse(409, 'already_released');
    const sent = (typeof b.sources === 'object' && b.sources ? b.sources : {}) as Record<string, Body>, src: Partial<Record<CloseKind, { amount: number; ref: string }>> = {};
    for (const k of CLOSE_KINDS) { const x = sent[k]; if (k !== 'bank' && x && String(x.amount ?? '').trim()) src[k] = { amount: amount(x, 'amount', { zero: true, signed: true }), ref: text(x, 'ref') }; }
    const bank = bankSource(s, p.entity, m); if (bank) src.bank = bank;
    const lines = closeLines(s, p.entity, m, src);
    const next = { id: old?.id ?? c.uid('CL'), rev: (old?.rev ?? 0) + 1, entity: p.entity, period: m, lines, digest: closeDigest(lines), state: 'prepared' as const, preparedBy: c.person.id, preparedAt: c.now, rechecks: [] };
    s.closes = [...s.closes.filter((x) => x !== old), next];
    return { blockers: closeBlockers(s, next) };
  } },
  'close.explain': { who: PREP, at: atClose, run: (s, b) => { const x = get(s.closes, b.id); if (x.state === 'released') refuse(409, 'already_released'); const l = x.lines.find((k) => k.kind === b.kind) ?? refuse(404, 'not_found'); if (!l.variance) refuse(422, 'no_variance'); l.explanation = text(b, 'note', 500); l.accepted = false; x.rev += 1; } },
  'close.accept': { who: ['reviewer'], at: atClose, run: (s, b, c) => { const x = get(s.closes, b.id); if (x.preparedBy === c.person.id) refuse(403, 'same_person'); const l = x.lines.find((k) => k.kind === b.kind) ?? refuse(404, 'not_found'); if (!l.explanation) refuse(422, 'need_reason'); l.accepted = true; x.rev += 1; } },
  'close.release': { who: ['reviewer'], at: atClose, run: (s, b, c) => { const x = get(s.closes, b.id); if (x.state === 'released') refuse(409, 'already_released'); if (x.preparedBy === c.person.id) refuse(403, 'same_person'); const why = closeBlockers(s, x); if (why.length) refuse(422, why[0]); x.state = 'released'; x.releasedBy = c.person.name; x.releasedAt = c.now; x.rev += 1; const end = monthEnd(x.period); if (!s.locks[x.entity] || s.locks[x.entity] < end) s.locks[x.entity] = end; } },
  /** Works the month out again from the ledger and says whether it is still the same. */
  'close.recheck': { who: ['reviewer', 'owner'], at: atClose, run: (s, b, c) => { const x = get(s.closes, b.id), same = closeDigest(closeLines(s, x.entity, x.period, sourcesOf(x))) === x.digest; x.rechecks = [...x.rechecks, { at: c.now, by: c.person.name, same }].slice(-10); x.rev += 1; return { same }; } },

  // ── Access (P01) ──
  'access.grant': { who: OWNER, at: (s, b) => ({ entity: get(s.entities, b.entity).id, area: 'access' }), run: (s, b, c, p) => {
    const who = get(s.people, b.person), area = oneOf(b, 'area', ['civil', 'billboard', 'property', 'books'] as const); if (who.duty === 'owner') refuse(422, 'need_fields');
    const projects = Array.isArray(b.projects) && b.projects.length ? (b.projects as string[]).map((i) => get(s.projects.filter((x) => x.entity === p.entity), i).id) : undefined;
    if (area === 'civil' && !projects) refuse(422, 'need_project');
    if (s.grants.some((g) => !g.endedAt && g.person === who.id && g.entity === p.entity && g.area === area)) refuse(409, 'already_granted');
    s.grants.push({ id: c.uid('GR'), rev: 1, person: who.id, entity: p.entity, area, projects, since: c.today });
  } },
  'access.end': { who: OWNER, at: (s, b) => { const g = get(s.grants, b.id); return { entity: g.entity, area: 'access', target: g }; }, run: (s, b, c) => { const g = get(s.grants, b.id); if (g.endedAt) refuse(409, 'already_decided'); g.endedAt = c.now; g.rev += 1; } },
};

export interface ActResult { state: Business; result: unknown; repeated: boolean }
export function act(state: Business, name: string, body: Body, c: Ctx): ActResult {
  const a = Object.prototype.hasOwnProperty.call(ACTIONS, name) ? ACTIONS[name] : refuse(404, 'not_found');
  const place = a.at(state, body);
  // Hidden, not refused: a person outside this company learns nothing about what it holds.
  if (place.area === 'access' ? c.person.duty !== 'owner' : !can(state, c.person, place.entity, place.area, place.project)) refuse(404, 'not_found');
  if (!a.who.includes(c.person.duty)) refuse(403, 'not_yours');
  const { requestId, rev, ...rest } = body;
  if (typeof requestId !== 'string' || !/^[\w-]{8,80}$/.test(requestId)) refuse(422, 'need_request_id');
  const key = `${c.person.id}:${requestId}`, sent = fingerprint(name + JSON.stringify(rest)), done = state.receipts.find((r) => r.key === key);
  if (done) return done.body === sent ? { state, result: done.result, repeated: true } : refuse(409, 'request_reused');
  if (place.target?.rev !== undefined && place.target.id === body.id && rev !== undefined && rev !== place.target.rev) refuse(409, 'changed_meanwhile');
  const next = structuredClone(state), result = a.run(next, rest, c, place) ?? { ok: true };
  next.history.unshift({ id: c.uid('HS'), at: c.now, by: c.person.name, entity: place.entity, area: place.area, project: place.project, action: name, ref: place.target?.id ?? (result as { id?: string }).id ?? '' });
  next.history = next.history.slice(0, 500);
  next.receipts = [{ key, body: sent, at: c.now, result }, ...next.receipts].slice(0, 500);
  return { state: next, result, repeated: false };
}
export { bookingEnd };
