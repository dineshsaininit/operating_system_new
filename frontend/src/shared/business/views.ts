/** What each person may read. Every screen gets one of these, already cut down to that person's access. */
import type { Area, Booking, Business, ClientInvoice, Face, Parcel, Person, Project, WorkOrder } from './types.js';
import {
  activeGrants, bankBalance, bookingEnd, busyDates, can, closeBlockers, daysTo, dueLeft, faceProblem, firmMonth, invoiceFigures, leaseLive, addMonths, ownersOf, portfolio, projectFigures, refuse,
  reminderStep, shareTotal, valueHistory, workFigures,
} from './rules.js';

const entityOf = (s: Business, p: Person, entity: string, area: Area) => (can(s, p, entity, area) ? s.entities.find((e) => e.id === entity)! : refuse(404, 'not_found'));
const history = (s: Business, p: Person, entity: string, area: Area) => s.history.filter((h) => h.entity === entity && h.area === area && (!h.project || can(s, p, entity, area, h.project))).slice(0, 20);

/** The signed-in person, and the companies and areas they can open. */
export function viewMe(s: Business, p: Person) {
  const areas: Area[] = ['civil', 'billboard', 'property', 'books'];
  const fits = (kind: string, a: Area) => a === 'books' ? kind !== 'self' : a === 'property' ? true : a === kind;
  const companies = s.entities.map((e) => ({ ...e, areas: areas.filter((a) => fits(e.kind, a) && can(s, p, e.id, a) && (p.duty !== 'owner' || a !== 'property' || ['property', 'self'].includes(e.kind) || [...s.parcels, ...s.flats].some((x) => x.shares.some((h) => h.holder === e.id)))) })).filter((e) => e.areas.length);
  return { person: p, companies };
}

export function viewCivil(s: Business, p: Person, entity: string) {
  entityOf(s, p, entity, 'civil');
  const projects = s.projects.filter((x) => x.entity === entity && can(s, p, entity, 'civil', x.id)), ids = new Set(projects.map((x) => x.id));
  const orders = s.orders.filter((o) => ids.has(o.project)), seen = new Set(orders.map((o) => o.vendor));
  return {
    projects: projects.map((x: Project) => ({ ...x, figures: projectFigures(s, x) })),
    work: s.measurements.filter((m) => ids.has(m.project)).map((m) => ({ ...m, figures: workFigures(m) })),
    orders: orders.map((o: WorkOrder) => ({ ...o, delivered: o.deliveries.reduce((n, d) => n + d.amount, 0) })),
    bills: s.bills.filter((b) => ids.has(b.project)),
    // A project manager works with the vendor's name, never the bank account.
    vendors: s.vendors.filter((v) => v.entity === entity && (p.duty === 'owner' || seen.has(v.id) || v.payeeCheck === 'unverified')).map((v) => ({ id: v.id, rev: v.rev, name: v.name, payeeCheck: v.payeeCheck, account: p.duty === 'owner' ? v.account : '' })),
    history: history(s, p, entity, 'civil'),
  };
}

export function viewBillboard(s: Business, p: Person, entity: string, today: string) {
  entityOf(s, p, entity, 'billboard');
  const faces = s.faces.filter((f) => f.firms.includes(entity)), bookings = s.bookings.filter((b) => b.entity === entity), invoices = s.invoices.filter((i) => i.entity === entity);
  const thisMonth = today.slice(0, 7);
  return {
    // Rent and landlord belong to the firm that pays them. The other firm sees the face and its busy dates.
    faces: faces.map((f: Face) => ({ id: f.id, rev: f.rev, label: f.label, place: f.place, size: f.size, lit: f.lit, permitTo: f.permitTo, agreementTo: f.agreementTo, permitLeft: daysTo(today, f.permitTo), agreementLeft: daysTo(today, f.agreementTo), busy: busyDates(s, f), ...(f.payingFirm === entity ? { landlord: f.landlord, rentMonthly: f.rentMonthly, permitRef: f.permitRef, agreementRef: f.agreementRef } : {}) })),
    bookings: bookings.map((b: Booking) => ({ ...b, endsOn: bookingEnd(b), problem: b.status === 'approved' ? faceProblem(s, b) : null, proofCurrent: !!b.proof && b.proof.version === b.artwork.length })),
    invoices: invoices.map((i: ClientInvoice) => ({ ...i, figures: invoiceFigures(i) })),
    entries: s.firmEntries.filter((e) => e.entity === entity),
    months: [-2, -1, 0].map((n) => firmMonth(s, entity, addMonths(thisMonth, n))),
    history: history(s, p, entity, 'billboard'),
  };
}

/** `entities` holds one company unless the owner has asked for several together. */
export function viewProperty(s: Business, p: Person, entities: string[], today: string) {
  if (!entities.length || (entities.length > 1 && p.duty !== 'owner')) refuse(404, 'not_found');
  entities.forEach((e) => entityOf(s, p, e, 'property'));
  const mine = (a: { shares: { holder: string }[] }) => a.shares.some((x) => entities.includes(x.holder));
  const parcels = s.parcels.filter(mine), flats = s.flats.filter(mine), ids = new Set([...parcels, ...flats].map((x) => x.id));
  return {
    names: Object.fromEntries([...parcels.map((x) => [x.id, x.name]), ...flats.map((f) => [f.id, `${f.building}, ${f.unit}`])]) as Record<string, string>,
    holders: Object.fromEntries(s.entities.map((e) => [e.id, e.name])) as Record<string, string>,
    portfolio: portfolio(s, entities, today),
    parcels: parcels.map((x: Parcel) => ({ ...x, shareTotal: shareTotal(x.shares), checkLeft: daysTo(today, x.nextCheck), values: valueHistory(s, x.id, today) })),
    flats: flats.map((f) => ({ ...f, shareTotal: shareTotal(ownersOf(s, f.id)), let: s.leases.some((l) => l.flat === f.id && leaseLive(l) && l.from <= today && l.to >= today), values: valueHistory(s, f.id, today) })),
    leases: s.leases.filter((l) => ids.has(l.flat)).map((l) => ({ ...l, daysLeft: daysTo(today, l.to) })),
    dues: s.dues.filter((d) => ids.has(d.asset) && entities.includes(d.entity)).sort((a, b) => a.dueOn.localeCompare(b.dueOn)).map((d) => ({ ...d, left: dueLeft(d), late: dueLeft(d) > 0 && d.dueOn < today })),
    reminders: s.reminders.filter((r) => ids.has(r.asset)).sort((a, b) => a.on.localeCompare(b.on)).map((r) => ({ ...r, step: reminderStep(r.on, today) })),
  };
}

export function viewBank(s: Business, p: Person, entity: string, today: string) {
  entityOf(s, p, entity, 'books');
  const accounts = s.bankAccounts.filter((a) => a.entity === entity), ids = new Set(accounts.map((a) => a.id));
  const name = (id?: string) => s.people.find((x) => x.id === id)?.name ?? '';
  return {
    accounts: accounts.map((a) => ({ ...a, balance: bankBalance(s, a, today), upTo: s.statements.filter((x) => x.account === a.id && x.status === 'accepted').map((x) => x.to).sort().pop() ?? null })),
    statements: s.statements.filter((x) => ids.has(x.account)).slice().reverse(),
    rows: s.bankRows.filter((r) => ids.has(r.account)).sort((a, b) => b.on.localeCompare(a.on)),
    settlements: s.settlements.filter((x) => x.entity === entity),
    payments: s.payments.filter((x) => x.entity === entity).map((x) => { const v = s.vendors.find((k) => k.id === x.vendor); return { ...x, payee: v?.name ?? '', ending: v?.account ?? '', payeeCheck: v?.payeeCheck ?? 'unverified', expired: x.validTo < today && !['paid', 'void'].includes(x.state), prepared: name(x.preparedBy), reviewed: name(x.reviewedBy), signed: name(x.signedBy) }; }).reverse(),
    payees: s.vendors.filter((v) => v.entity === entity).map((v) => ({ id: v.id, name: v.name, payeeCheck: v.payeeCheck })),
    payableBills: s.bills.filter((b) => b.status === 'approved' && s.projects.find((k) => k.id === b.project)?.entity === entity && !s.payments.some((x) => x.bill === b.id && x.state !== 'void')).map((b) => ({ id: b.id, invoiceNo: b.invoiceNo, amount: b.amount, payee: s.vendors.find((v) => v.id === b.vendor)?.name ?? '' })),
    chart: s.accounts, journals: s.journals.filter((j) => j.entity === entity).slice(-60).reverse(),
    lockedTo: s.locks[entity] ?? null,
    closes: s.closes.filter((c) => c.entity === entity).map((c) => ({ ...c, prepared: name(c.preparedBy), blockers: c.state === 'released' ? [] : closeBlockers(s, c) })).sort((a, b) => b.period.localeCompare(a.period)),
    history: history(s, p, entity, 'books'),
  };
}

export function viewAccess(s: Business, p: Person) {
  if (p.duty !== 'owner') refuse(404, 'not_found');
  return { people: s.people.filter((x) => x.duty !== 'owner').map((x) => ({ ...x, grants: activeGrants(s, x.id) })), entities: s.entities, projects: s.projects.map((x) => ({ id: x.id, entity: x.entity, name: x.name })), history: s.history.slice(0, 40) };
}

/** The owner's list of things waiting, worst first. Codes and amounts only; the screen writes the words. */
export interface Waiting { code: 'forecast_over' | 'bill_held' | 'change_open' | 'permit_soon' | 'statement_held' | 'match_review' | 'sign_payment' | 'check_bank' | 'disputed' | 'rent_late' | 'lease_review'; level: 'red' | 'amber'; entity: string; area: Area; project?: string; name: string; amount?: number; on?: string }
export function viewWaiting(s: Business, p: Person, today: string): Waiting[] {
  const out: Waiting[] = [];
  for (const x of s.projects) { const f = projectFigures(s, x); if (f.over) out.push({ code: 'forecast_over', level: 'red', entity: x.entity, area: 'civil', project: x.id, name: x.name, amount: f.over }); for (const c of x.changes) if (c.status === 'proposed') out.push({ code: 'change_open', level: 'amber', entity: x.entity, area: 'civil', project: x.id, name: c.title, amount: c.amount }); }
  for (const b of s.bills) if (b.status === 'held') out.push({ code: 'bill_held', level: 'amber', entity: s.projects.find((x) => x.id === b.project)!.entity, area: 'civil', project: b.project, name: s.vendors.find((v) => v.id === b.vendor)!.name, amount: b.amount });
  for (const f of s.faces) { const on = f.permitTo < f.agreementTo ? f.permitTo : f.agreementTo, d = daysTo(today, on); if (d <= 30) out.push({ code: 'permit_soon', level: d < 0 ? 'red' : 'amber', entity: f.payingFirm, area: 'billboard', name: f.label, on }); }
  for (const x of s.statements) if (x.status === 'quarantined') out.push({ code: 'statement_held', level: 'amber', entity: s.bankAccounts.find((a) => a.id === x.account)!.entity, area: 'books', name: x.file });
  for (const x of s.settlements) if (x.state === 'review') out.push({ code: 'match_review', level: 'amber', entity: x.entity, area: 'books', name: x.providerRef, amount: x.gross - x.fee });
  for (const x of s.payments) { const n = s.vendors.find((v) => v.id === x.vendor)!.name; if (x.state === 'reviewed') out.push({ code: 'sign_payment', level: 'amber', entity: x.entity, area: 'books', name: n, amount: x.amount }); if (x.state === 'unknown') out.push({ code: 'check_bank', level: 'red', entity: x.entity, area: 'books', name: n, amount: x.amount }); }
  for (const x of s.parcels) if (x.title === 'disputed') { const own = x.shares.find((h) => can(s, p, h.holder, 'property')); if (own) out.push({ code: 'disputed', level: 'red', entity: own.holder, area: 'property', name: x.name }); }
  for (const d of s.dues) if (d.kind === 'rent' && d.dueOn < today && dueLeft(d) > 0) { const f = s.flats.find((k) => k.id === d.asset); out.push({ code: 'rent_late', level: 'red', entity: d.entity, area: 'property', name: f ? `${f.building}, ${f.unit}` : '', amount: dueLeft(d), on: d.dueOn }); }
  for (const l of s.leases) if (l.status === 'needs_review') { const f = s.flats.find((k) => k.id === l.flat)!; out.push({ code: 'lease_review', level: 'amber', entity: f.shares[0].holder, area: 'property', name: `${f.building}, ${f.unit}` }); }
  // A project manager sees only the projects granted to them, not the names or overruns of the others.
  return out.filter((w) => can(s, p, w.entity, w.area, w.project)).sort((a, b) => Number(b.level === 'red') - Number(a.level === 'red'));
}
export type CivilView = ReturnType<typeof viewCivil>;
export type BillboardView = ReturnType<typeof viewBillboard>;
export type PropertyView = ReturnType<typeof viewProperty>;
export type BankView = ReturnType<typeof viewBank>;
export type AccessView = ReturnType<typeof viewAccess>;
export type MeView = ReturnType<typeof viewMe>;
