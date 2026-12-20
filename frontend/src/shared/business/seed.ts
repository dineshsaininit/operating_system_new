/**
 * Sample data for the private businesses. Every company, person and place here is made up.
 * All dates are counted from `today`, so the sample always looks current. Nothing is dated today or later
 * unless it is a plan (a due date, a lease end, a booking still to run).
 * Bank rows and Books entries are made from the same records, so the figures agree with each other.
 */
import type {
  Account, BankAccount, BankRow, Booking, Business, ClientInvoice, Close, CloseKind, Due, Face, FirmEntry, Flat, Grant, HistoryItem, JournalLine,
  LandCheck, Lease, Measurement, Parcel, Payment, Person, Project, Reminder, Settlement, Statement, Valuation, Vendor, VendorBill, WorkOrder,
} from './types.js';
import { addDays, addMonths, bankSource, CLOSE_KINDS, closeDigest, closeLines, fingerprint, monthCharge, monthEnd, paymentKey, rowKey, share } from './rules.js';
import { billHolds } from './actions.js';

export const CHART: Account[] = [
  { code: '1000', name: 'Bank', type: 'asset' },
  { code: '1050', name: 'Clearing', type: 'asset' },
  { code: '1100', name: 'Receivables', type: 'asset' },
  { code: '1200', name: 'Inventory', type: 'asset' },
  { code: '1300', name: 'TDS receivable', type: 'asset' },
  { code: '1400', name: 'Refundable deposits', type: 'asset' },
  { code: '1500', name: 'Fixed assets', type: 'asset' },
  { code: '2000', name: 'Payables', type: 'liability' },
  { code: '2100', name: 'Deposits held', type: 'liability' },
  { code: '2200', name: 'Loan', type: 'liability' },
  { code: '3000', name: 'Capital', type: 'equity' },
  { code: '4000', name: 'Income', type: 'income' },
  { code: '5000', name: 'Direct costs', type: 'cost' },
  { code: '6000', name: 'Expenses', type: 'expense' },
  { code: '6100', name: 'Interest', type: 'expense' },
  { code: '6200', name: 'Bank fees', type: 'expense' },
  { code: '6300', name: 'FX', type: 'expense' },
];

export const OWNER: Person = { id: 'U-11', name: 'A. Deshmukh', duty: 'owner' };

/** The chart of accounts and the owner. Nothing else. */
export function emptyBusiness(): Business {
  return {
    entities: [], people: [{ ...OWNER }], grants: [], history: [],
    projects: [], measurements: [], vendors: [], orders: [], bills: [],
    faces: [], bookings: [], invoices: [], firmEntries: [],
    parcels: [], valuations: [], flats: [], leases: [], dues: [], reminders: [],
    accounts: CHART.map((a) => ({ ...a })), journals: [], locks: {},
    bankAccounts: [], statements: [], bankRows: [], settlements: [], payments: [], closes: [],
    receipts: [],
  };
}

/** Rupees to paise. */
const R = (rupees: number) => Math.round(rupees * 100);

export function createBusinessSeed(today: string): Business {
  const s = emptyBusiness();
  const d = (n: number) => addDays(today, n);
  const P = (n: number) => addMonths(today.slice(0, 7), n);
  const on = (n: number, day: number) => `${P(n)}-${String(day).padStart(2, '0')}`;
  const stamp = (date: string) => `${date}T05:00:00.000Z`;
  const past = (date: string) => date < today;
  const owner = OWNER.name, accountant = 'P. Joshi (sample)', ca = 'K. Bhatt (sample)';

  s.entities = [
    { id: 'E-CIV', name: 'Sahyadri Civil Works LLP (sample)', kind: 'civil', currency: 'INR' },
    { id: 'E-BB1', name: 'Harbour Outdoor Pvt Ltd (sample)', kind: 'billboard', currency: 'INR' },
    { id: 'E-BB2', name: 'Palm Line Media LLP (sample)', kind: 'billboard', currency: 'INR' },
    { id: 'E-EST', name: 'Banyan Estates LLP (sample)', kind: 'property', currency: 'INR' },
    { id: 'E-SELF', name: 'A. Deshmukh (own name)', kind: 'self', currency: 'INR' },
  ];
  s.people = [
    { ...OWNER },
    { id: 'U-13', name: 'R. Gokhale (sample)', duty: 'manager' },
    { id: 'U-14', name: 'S. Naik (sample)', duty: 'firm' },
    { id: 'U-15', name: accountant, duty: 'preparer' },
    { id: 'U-16', name: ca, duty: 'reviewer' },
  ];
  const grants: Grant[] = [
    { id: 'GR-1', rev: 1, person: 'U-13', entity: 'E-CIV', area: 'civil', projects: ['PR-1'], since: d(-120) },
    { id: 'GR-2', rev: 1, person: 'U-14', entity: 'E-BB1', area: 'billboard', since: d(-200) },
    { id: 'GR-3', rev: 1, person: 'U-15', entity: 'E-CIV', area: 'books', since: d(-210) },
    { id: 'GR-4', rev: 1, person: 'U-16', entity: 'E-CIV', area: 'books', since: d(-210) },
  ];
  s.grants = grants;

  // ── Books entries ──
  let jn = 0;
  const J = (entity: string, date: string, memo: string, evidence: string, lines: [string, 'D' | 'C', number][], by = accountant) => {
    if (!past(date)) return;
    const ls: JournalLine[] = lines.filter((l) => l[2] > 0).map(([code, side, amount]) => ({ code, side, amount }));
    s.journals.push({ id: `JR-${++jn}`, entity, on: date, memo, evidence, lines: ls, by, at: stamp(date) });
  };

  // ── Civil projects (C01 to C03) ──
  const projects: Project[] = [
    { id: 'PR-1', rev: 6, entity: 'E-CIV', name: 'Sagar Heights structural repair', client: 'Sagar Heights Co-operative Housing Society (sample)', contractNo: 'SCW/SH/2026-01', revision: 2,
      start: d(-150), end: d(140), retentionBps: 500, advance: R(200000), advanceRecovered: R(50000),
      packages: [{ code: 'SH-STR', name: 'Structural repair', budget: R(1800000) }, { code: 'SH-WP', name: 'Waterproofing', budget: R(600000) }],
      changes: [{ id: 'CH-1', rev: 2, title: 'Extra parapet waterproofing', code: 'SH-WP', amount: R(50000), days: 0, raisedOn: d(-60), status: 'signed', signedRef: 'Client letter SH/CL/09', signedOn: d(-52) }] },
    { id: 'PR-2', rev: 3, entity: 'E-CIV', name: 'Nirmal warehouse access road', client: 'Nirmal Logistics Park Pvt Ltd (sample)', contractNo: 'SCW/NL/2026-02', revision: 1,
      start: d(-110), end: d(70), retentionBps: 500, advance: 0, advanceRecovered: 0,
      packages: [{ code: 'NW-EAR', name: 'Earthwork', budget: R(900000) }, { code: 'NW-PAV', name: 'Paving', budget: R(1400000) }], changes: [] },
    { id: 'PR-3', rev: 4, entity: 'E-CIV', name: 'Mangrove View boundary wall', client: 'Mangrove View Developers (sample)', contractNo: 'SCW/MV/2026-03', revision: 2,
      start: d(-80), end: d(115), retentionBps: 1000, advance: R(100000), advanceRecovered: 0,
      packages: [{ code: 'MV-WAL', name: 'Boundary wall', budget: R(1200000) }, { code: 'MV-GAT', name: 'Gate and guard room', budget: R(300000) }],
      changes: [
        { id: 'CH-2', rev: 2, title: 'Extra 40 m of wall on the creek side', code: 'MV-WAL', amount: R(120000), days: 15, raisedOn: d(-45), status: 'signed', signedRef: 'Signed change SC-02', signedOn: d(-40) },
        { id: 'CH-3', rev: 1, title: 'Wider gate for fire engines', code: 'MV-GAT', amount: R(80000), days: 10, raisedOn: d(-6), status: 'proposed' },
      ] },
  ];
  s.projects = projects;
  s.vendors = [
    { id: 'VN-1', rev: 2, entity: 'E-CIV', name: 'Shree Mahalaxmi Steel (sample)', account: '4321', payeeVersion: 1, payeeCheck: 'verified', checkedBy: owner, checkNote: 'Called the number on our first purchase order' },
    { id: 'VN-2', rev: 2, entity: 'E-CIV', name: 'Om Sai Labour Services (sample)', account: '7788', payeeVersion: 1, payeeCheck: 'verified', checkedBy: owner, checkNote: 'Confirmed at the site office in person' },
    { id: 'VN-3', rev: 3, entity: 'E-CIV', name: 'Dryline Waterproofing (sample)', account: '1209', payeeVersion: 2, payeeCheck: 'unverified' },
    { id: 'VN-4', rev: 2, entity: 'E-CIV', name: 'Konkan Ready Mix (sample)', account: '5566', payeeVersion: 1, payeeCheck: 'verified', checkedBy: owner, checkNote: 'Called the plant number from the old bill' },
    { id: 'VN-5', rev: 2, entity: 'E-CIV', name: 'Bharat Earthmovers (sample)', account: '3030', payeeVersion: 1, payeeCheck: 'verified', checkedBy: owner, checkNote: 'Called the owner on the known number' },
  ] satisfies Vendor[];
  const rc = (id: string, date: string, rupees: number, ref: string) => ({ id, on: date, amount: R(rupees), ref });
  s.orders = [
    { id: 'WO-1', rev: 2, project: 'PR-1', code: 'SH-STR', vendor: 'VN-1', kind: 'material', title: 'TMT steel, 12 tonnes', amount: R(450000), deliveries: [rc('RC-1', d(-50), 450000, 'Delivery note DN-883')] },
    { id: 'WO-2', rev: 2, project: 'PR-1', code: 'SH-STR', vendor: 'VN-2', kind: 'labour', title: 'Jacketing gang, 60 days', amount: R(300000), deliveries: [rc('RC-2', d(-20), 200000, 'Muster roll MR-44')] },
    { id: 'WO-3', rev: 2, project: 'PR-1', code: 'SH-WP', vendor: 'VN-3', kind: 'subcontract', title: 'Terrace waterproofing', amount: R(350000), deliveries: [rc('RC-3', d(-6), 100000, 'Site note SN-12')] },
    { id: 'WO-4', rev: 2, project: 'PR-2', code: 'NW-PAV', vendor: 'VN-4', kind: 'material', title: 'M30 ready-mix concrete', amount: R(1100000), deliveries: [rc('RC-4', d(-25), 400000, 'Delivery notes RM-221 to RM-229')] },
    { id: 'WO-5', rev: 2, project: 'PR-2', code: 'NW-EAR', vendor: 'VN-5', kind: 'subcontract', title: 'Excavation and haulage', amount: R(1050000), deliveries: [rc('RC-5', d(-35), 600000, 'Measurement MB-5')] },
    { id: 'WO-6', rev: 2, project: 'PR-3', code: 'MV-WAL', vendor: 'VN-4', kind: 'material', title: 'Bricks and mortar', amount: R(200000), deliveries: [rc('RC-6', d(-30), 200000, 'Delivery note BK-77')] },
  ] satisfies WorkOrder[];
  const bills: VendorBill[] = [
    { id: 'VB-1', rev: 4, project: 'PR-1', order: 'WO-1', vendor: 'VN-1', invoiceNo: 'SM/1042', date: d(-48), amount: R(450000), status: 'paid', holds: [], enteredBy: 'U-13', approvedBy: owner, approvedPayee: 1, payment: 'PY-1' },
    { id: 'VB-2', rev: 1, project: 'PR-1', order: 'WO-1', vendor: 'VN-1', invoiceNo: 'SM-1042', date: d(-9), amount: R(450000), status: 'held', holds: [], enteredBy: 'U-13' },
    { id: 'VB-3', rev: 2, project: 'PR-1', order: 'WO-2', vendor: 'VN-2', invoiceNo: 'OSL-77', date: d(-15), amount: R(180000), status: 'approved', holds: [], enteredBy: 'U-13', approvedBy: owner, approvedPayee: 1 },
    { id: 'VB-4', rev: 1, project: 'PR-1', order: 'WO-3', vendor: 'VN-3', invoiceNo: 'DW-0091', date: d(-4), amount: R(100000), status: 'held', holds: [], enteredBy: 'U-13' },
    { id: 'VB-5', rev: 2, project: 'PR-2', order: 'WO-4', vendor: 'VN-4', invoiceNo: 'KRM/2207', date: d(-22), amount: R(320000), status: 'approved', holds: [], enteredBy: 'U-13', approvedBy: owner, approvedPayee: 1 },
  ];
  s.bills = bills;
  for (const b of bills) if (b.status === 'held') b.holds = billHolds(s, b);

  const mb = (m: Omit<Measurement, 'rev' | 'certified' | 'retained' | 'deductions' | 'advanceCut' | 'receipts' | 'released' | 'claimed'> & Partial<Measurement>): Measurement => {
    const claimed = share(m.rate, m.claimedQty, 1000), certified = m.certifiedQty ? share(m.rate, m.certifiedQty, 1000) : 0;
    const bps = projects.find((p) => p.id === m.project)!.retentionBps;
    return { rev: 1, claimed, certified, retained: share(certified, bps, 10_000), deductions: 0, advanceCut: 0, receipts: [], released: 0, ...m };
  };
  s.measurements = [
    // The acceptance example: ₹1,00,000 certified less ₹5,000 retained leaves ₹95,000 to collect.
    mb({ id: 'MB-1', rev: 4, project: 'PR-1', code: 'SH-STR', item: 'RCC column jacketing', unit: 'cu m', rate: R(1000), claimedOn: d(-40), claimedQty: 105_000,
      certifiedOn: d(-33), certifiedQty: 100_000, engineer: 'Er. V. Kamat (sample)', certificateRef: 'EC-SH-014', invoiceRef: 'SCW-RB-031', invoicedOn: d(-30), receipts: [rc('RC-7', d(-12), 60000, 'NEFT SH-8812')] }),
    mb({ id: 'MB-2', rev: 4, project: 'PR-1', code: 'SH-STR', item: 'Column plastering', unit: 'sq m', rate: R(450), claimedOn: d(-80), claimedQty: 820_000,
      certifiedOn: d(-74), certifiedQty: 800_000, deductions: R(4000), advanceCut: R(50000), engineer: 'Er. V. Kamat (sample)', certificateRef: 'EC-SH-011', invoiceRef: 'SCW-RB-027', invoicedOn: d(-70), receipts: [rc('RC-8', d(-55), 288000, 'NEFT SH-8640')] }),
    mb({ id: 'MB-3', project: 'PR-1', code: 'SH-WP', item: 'Terrace waterproofing', unit: 'sq m', rate: R(650), claimedOn: d(-5), claimedQty: 300_000 }),
    mb({ id: 'MB-4', rev: 5, project: 'PR-1', code: 'SH-STR', item: 'Shoring and propping', unit: 'set', rate: R(2000), claimedOn: d(-130), claimedQty: 100_000,
      certifiedOn: d(-125), certifiedQty: 100_000, engineer: 'Er. V. Kamat (sample)', certificateRef: 'EC-SH-006', invoiceRef: 'SCW-RB-019', invoicedOn: d(-122), receipts: [rc('RC-9', d(-100), 200000, 'NEFT SH-8102')], released: R(10000), releaseRef: 'Defect check DC-07, signed by the client' }),
    mb({ id: 'MB-5', rev: 4, project: 'PR-2', code: 'NW-EAR', item: 'Excavation in soft rock', unit: 'cu m', rate: R(320), claimedOn: d(-38), claimedQty: 2_000_000,
      certifiedOn: d(-35), certifiedQty: 1_950_000, engineer: 'Er. N. Sawant (sample)', certificateRef: 'EC-NL-003', invoiceRef: 'SCW-RB-029', invoicedOn: d(-34), receipts: [rc('RC-10', d(-14), 300000, 'RTGS NL-0419')] }),
    mb({ id: 'MB-6', project: 'PR-3', code: 'MV-WAL', item: 'Brick wall, 230 mm', unit: 'cu m', rate: R(6500), claimedOn: d(-3), claimedQty: 40_000 }),
  ];

  // ── Sahyadri Civil Works: six months and more of books, with the bank account they move through ──
  const C = 'E-CIV';
  J(C, on(-6, 2), 'Partners bring in capital', 'Partners resolution PR-01', [['1000', 'D', R(2500000)], ['3000', 'C', R(2500000)]], owner);
  J(C, on(-6, 3), 'Term loan received', 'Loan sanction letter TL-5531 (sample)', [['1000', 'D', R(1500000)], ['2200', 'C', R(1500000)]]);
  J(C, on(-6, 4), 'Concrete mixer and scaffolding bought', 'Bills EQ-14, EQ-15', [['1500', 'D', R(950000)], ['1000', 'C', R(950000)]]);
  J(C, on(-6, 6), 'Site office rent deposit paid', 'Leave and licence, site office', [['1400', 'D', R(150000)], ['1000', 'C', R(150000)]]);
  J(C, on(-6, 9), 'Steel stock bought on credit', 'Bill SM/0911', [['1200', 'D', R(240000)], ['2000', 'C', R(240000)]]);
  J(C, on(-6, 10), 'Security deposit from a subcontractor', 'Deposit receipt DR-03', [['1000', 'D', R(75000)], ['2100', 'C', R(75000)]]);
  J(C, on(-6, 18), 'Steel stock bill paid', 'Bill SM/0911', [['2000', 'D', R(240000)], ['1000', 'C', R(240000)]]);
  const billed = [640000, 720000, 580000, 810000, 695000, 745000, 420000];
  const material = [210000, 260000, 190000, 300000, 240000, 255000, 150000];
  const labour = [140000, 155000, 130000, 170000, 150000, 160000, 90000];
  const office = [52000, 48000, 55000, 61000, 50000, 58000, 30000];
  for (let n = -6; n <= 0; n++) {
    const i = n + 6, m = P(n);
    J(C, on(n, 5), `Running bills to clients, ${m}`, `Engineer certificates, ${m}`, [['1100', 'D', R(billed[i])], ['4000', 'C', R(billed[i])]]);
    J(C, on(n, 8), `Materials on credit, ${m}`, `Supplier bills, ${m}`, [['5000', 'D', R(material[i])], ['2000', 'C', R(material[i])]]);
    const got = billed[i] * 0.9;
    J(C, on(n, 12), `Clients paid, ${m}`, `Bank credits and TDS statements, ${m}`, [['1000', 'D', R(got * 0.98)], ['1300', 'D', R(got * 0.02)], ['1100', 'C', R(got)]]);
    if (i) J(C, on(n, 18), `Suppliers paid for ${P(n - 1)}`, `Payment list, ${m}`, [['2000', 'D', R(material[i - 1])], ['1000', 'C', R(material[i - 1])]]);
    J(C, on(n, 25), `Site labour, ${m}`, `Muster rolls, ${m}`, [['5000', 'D', R(labour[i])], ['1000', 'C', R(labour[i])]]);
    J(C, on(n, 26), `Office and site running costs, ${m}`, `Expense vouchers, ${m}`, [['6000', 'D', R(office[i])], ['1000', 'C', R(office[i])]]);
    J(C, on(n, 28), `Loan interest, ${m}`, 'Loan account statement', [['6100', 'D', R(18500)], ['1000', 'C', R(18500)]]);
    J(C, on(n, 28), `Bank charges, ${m}`, 'Bank statement', [['6200', 'D', R(354)], ['1000', 'C', R(354)]]);
  }
  J(C, on(-4, 14), 'Pump spare part bought from abroad (USD 1,440)', 'Import bill IM-07', [['1500', 'D', R(120000)], ['2000', 'C', R(120000)]]);
  J(C, on(-4, 22), 'Import bill paid, rate moved', 'Bank advice FX-221', [['2000', 'D', R(120000)], ['6300', 'D', R(2150)], ['1000', 'C', R(122150)]]);
  // Collections through the payment provider: first to clearing, then to the bank less the provider's fee.
  J(C, on(-2, 19), 'Client paid online (PGS-24117)', 'Provider report', [['1050', 'D', R(50000)], ['1100', 'C', R(50000)]]);
  J(C, on(-2, 21), 'Provider paid out PGS-24117', 'Provider payout report', [['1000', 'D', R(49000)], ['6200', 'D', R(1000)], ['1050', 'C', R(50000)]]);
  J(C, on(-1, 8), 'Steel bill SM/1042', 'Bill SM/1042, delivery note DN-883', [['5000', 'D', R(450000)], ['2000', 'C', R(450000)]]);
  J(C, on(-1, 8), 'Ready-mix bill KRM/2207', 'Bill KRM/2207', [['5000', 'D', R(320000)], ['2000', 'C', R(320000)]]);
  J(C, on(-1, 9), 'Client paid online (PGS-24502)', 'Provider report', [['1050', 'D', R(25000)], ['1100', 'C', R(25000)]]);
  J(C, on(-1, 11), 'Provider paid out PGS-24502', 'Provider payout report', [['1000', 'D', R(24499)], ['6200', 'D', R(501)], ['1050', 'C', R(25000)]]);
  J(C, on(-1, 15), 'Steel bill SM/1042 paid', 'Bank reference UTR-SCW-0001', [['2000', 'D', R(450000)], ['1000', 'C', R(450000)]]);
  J(C, on(-1, 18), 'Client paid online (PGS-24611)', 'Provider report', [['1050', 'D', R(1000)], ['1100', 'C', R(1000)]]);
  J(C, on(-1, 20), 'Provider paid out PGS-24611', 'Provider payout report', [['1000', 'D', R(980)], ['6200', 'D', R(20)], ['1050', 'C', R(1000)]]);
  J(C, on(-1, 26), 'Client paid online (PGS-24689)', 'Provider report', [['1050', 'D', R(12000)], ['1100', 'C', R(12000)]]);

  // Bank account and three accepted statements, made from the entries above. The bank's own charge on the 28th
  // of last month is in the statement but not yet in the books: that is the variance in the open close.
  const BA: BankAccount = { id: 'BA-1', entity: C, name: 'Current account', ending: '4417', currency: 'INR', openedOn: on(-6, 1), opening: 0, ledgerCode: '1000' };
  s.bankAccounts = [BA,
    { id: 'BA-2', entity: 'E-BB1', name: 'Current account', ending: '2290', currency: 'INR', openedOn: on(-4, 1), opening: 0, ledgerCode: '1000' },
    { id: 'BA-3', entity: 'E-BB2', name: 'Current account', ending: '6612', currency: 'INR', openedOn: on(-4, 1), opening: 0, ledgerCode: '1000' },
    { id: 'BA-4', entity: 'E-EST', name: 'Rent collection account', ending: '0835', currency: 'INR', openedOn: on(-4, 1), opening: 0, ledgerCode: '1000' }];
  const lastEnd = monthEnd(P(-1));
  const raw = s.journals.filter((j) => j.entity === C && j.on <= lastEnd && j.lines.some((l) => l.code === '1000')).map((j, k) => ({
    on: j.on, ref: `SCW${j.on.replace(/-/g, '')}${String(k + 1).padStart(3, '0')}`, text: j.memo.toUpperCase().slice(0, 40),
    amount: j.lines.filter((l) => l.code === '1000').reduce((n, l) => n + (l.side === 'D' ? l.amount : -l.amount), 0),
  }));
  raw.push({ on: on(-1, 28), ref: `SCW${on(-1, 28).replace(/-/g, '')}999`, text: 'CASH HANDLING CHARGES', amount: -R(590) });
  const ranges = [{ id: 'ST-1', from: on(-6, 1), to: monthEnd(P(-4)) }, { id: 'ST-2', from: on(-3, 1), to: monthEnd(P(-2)) }, { id: 'ST-3', from: on(-1, 1), to: lastEnd }];
  let balance = BA.opening;
  for (const r of ranges) {
    const rows = raw.filter((x) => x.on >= r.from && x.on <= r.to).sort((a, b) => a.on.localeCompare(b.on));
    const opening = balance; balance += rows.reduce((n, x) => n + x.amount, 0);
    const file = `sahyadri-current-4417-${r.from}-to-${r.to}.csv`;
    s.statements.push({ id: r.id, account: BA.id, file, digest: fingerprint(file), from: r.from, to: r.to, opening, closing: balance, currency: 'INR', rows: rows.length, added: rows.length,
      status: 'accepted', reasons: [], importedAt: stamp(addDays(r.to, 2)), importedBy: accountant, sourceAt: `${r.to}T18:30:00.000Z` });
    for (const x of rows) s.bankRows.push({ id: rowKey(BA.id, x), account: BA.id, statement: r.id, ...x, state: 'candidate' } satisfies BankRow);
  }
  // A file for this month whose movements do not add up to its closing balance. Held back whole.
  const heldFile = `sahyadri-current-4417-${P(0)}-part.csv`;
  s.statements.push({ id: 'ST-4', account: BA.id, file: heldFile, digest: fingerprint(heldFile), from: on(0, 1), to: on(0, 1) < d(-1) ? d(-1) : on(0, 1), opening: balance, closing: balance + R(12000), currency: 'INR', rows: 3, added: 0,
    status: 'quarantined', reasons: ['st_sum'], importedAt: stamp(d(-1) > on(0, 1) ? d(-1) : on(0, 1)), importedBy: accountant, sourceAt: `${d(-1)}T18:30:00.000Z` } satisfies Statement);
  const rowOf = (amount: number) => s.bankRows.find((r) => r.amount === amount)!;
  const paid1 = rowOf(R(49000)), paid2 = rowOf(R(24499));
  paid1.state = 'matched'; paid1.settlement = 'SE-1'; paid2.state = 'review';
  s.settlements = [
    { id: 'SE-1', rev: 2, entity: C, account: BA.id, providerRef: 'PGS-24117', on: on(-2, 19), currency: 'INR', gross: R(50000), fee: R(1000), provider: 'settled', evidence: 'Provider payout report', state: 'matched', rows: [paid1.id], confirmedBy: accountant },
    // The provider says ₹500 fee, the bank paid ₹1 less: one rupee off, so a person looks at it.
    { id: 'SE-2', rev: 2, entity: C, account: BA.id, providerRef: 'PGS-24502', on: on(-1, 9), currency: 'INR', gross: R(25000), fee: R(500), provider: 'settled', evidence: 'Provider payout report', state: 'review', rows: [], reason: 'mt_amount' },
    { id: 'SE-3', rev: 1, entity: C, account: BA.id, providerRef: 'PGS-24689', on: on(-1, 26), currency: 'INR', gross: R(12000), fee: R(240), provider: 'missing', state: 'open', rows: [] },
  ] satisfies Settlement[];

  const pay = (p: Omit<Payment, 'rev' | 'entity' | 'payeeVersion'> & { rev?: number }): Payment => {
    const x: Payment = { rev: 1, entity: C, payeeVersion: s.vendors.find((v) => v.id === p.vendor)!.payeeVersion, ...p };
    if (x.reviewedBy) x.approvedKey = paymentKey(x);
    return x;
  };
  s.payments = [
    pay({ id: 'PY-1', rev: 5, vendor: 'VN-1', amount: R(450000), purpose: 'Steel bill SM/1042', evidence: 'Bill SM/1042, delivery note DN-883', bill: 'VB-1', validTo: on(-1, 20), state: 'paid', preparedBy: 'U-15', reviewedBy: 'U-16', signedBy: 'U-11', bankRef: 'UTR-SCW-0001', checkedAt: stamp(on(-1, 15)) }),
    pay({ id: 'PY-2', rev: 2, vendor: 'VN-2', amount: R(180000), purpose: 'Labour bill OSL-77', evidence: 'Bill OSL-77, muster roll MR-44', bill: 'VB-3', validTo: d(20), state: 'reviewed', preparedBy: 'U-15', reviewedBy: 'U-16' }),
    // Sent to the bank, then the screen timed out. Nobody knows yet whether it went.
    pay({ id: 'PY-3', rev: 4, vendor: 'VN-4', amount: R(320000), purpose: 'Ready-mix bill KRM/2207', evidence: 'Bill KRM/2207, delivery notes RM-221 to RM-229', bill: 'VB-5', validTo: d(10), state: 'unknown', preparedBy: 'U-15', reviewedBy: 'U-16', signedBy: 'U-11', checkedAt: stamp(d(-1)) }),
    pay({ id: 'PY-4', vendor: 'VN-5', amount: R(210000), purpose: 'Excavation running bill 2', evidence: 'Certificate EC-NL-003', validTo: d(30), state: 'prepared', preparedBy: 'U-15' }),
    pay({ id: 'PY-5', rev: 2, vendor: 'VN-4', amount: R(75000), purpose: 'Concrete pump hire', evidence: 'Hire slip PH-12', validTo: d(-1), state: 'reviewed', preparedBy: 'U-15', reviewedBy: 'U-16' }),
  ];

  // ── Billboard faces (B01) ──
  const BB1 = 'E-BB1', BB2 = 'E-BB2', both = [BB1, BB2];
  const face = (id: string, label: string, place: string, size: string, lit: boolean, firms: string[], landlord: string, rent: number, payingFirm: string, permitTo: string, agreementTo: string): Face =>
    ({ id, rev: 1, label, place, size, lit, firms, landlord, agreementRef: `LA-${label}`, agreementFrom: d(-640), agreementTo, rentMonthly: R(rent), payingFirm, permitRef: `AP-${label}-26`, permitFrom: d(-380), permitTo });
  s.faces = [
    face('FC-1', 'HB-01', 'Bandarwadi Junction, east side', '40 x 20 ft', true, both, 'Bandarwadi Traders Association (sample)', 45000, BB1, d(330), d(600)),
    face('FC-2', 'HB-02', 'Kharvi Flyover, north ramp', '30 x 15 ft', true, both, 'Kharvi Pada Residents Society (sample)', 38000, BB2, d(400), d(700)),
    face('FC-3', 'HB-03', 'Sagar Setu approach road', '20 x 10 ft', false, both, 'Setu Motors (sample)', 22000, BB1, d(250), d(500)),
    face('FC-4', 'HB-04', 'Gulmohar Circle', '40 x 20 ft', true, [BB1], 'Gulmohar Circle Co-op Society (sample)', 52000, BB1, d(21), d(300)),
    face('FC-5', 'HB-05', 'Chinchpada Station Road', '20 x 10 ft', false, [BB1], 'Chinchpada Market Trust (sample)', 18000, BB1, d(500), d(520)),
    face('FC-6', 'PL-01', 'Lotus Market signal', '30 x 15 ft', true, [BB2], 'Lotus Market Shop Owners (sample)', 24000, BB2, d(-12), d(400)),
    face('FC-7', 'PL-02', 'Old Mill Compound gate', '20 x 10 ft', false, [BB2], 'Old Mill Compound Society (sample)', 16000, BB2, d(200), d(450)),
  ];
  const art = (n: number, name: string, date: string) => Array.from({ length: n }, (_, k) => ({ version: k + 1, name: `${name}-v${k + 1}.pdf`, on: addDays(date, k * 3) }));
  const bk = (b: Omit<Booking, 'rev' | 'artwork' | 'commissionBps'> & Partial<Booking>): Booking => ({ rev: 1, artwork: [], commissionBps: 0, ...b });
  s.bookings = [
    bk({ id: 'BK-1', rev: 5, entity: BB1, face: 'FC-1', customer: 'Coastline Mobiles (sample)', from: on(-3, 1), to: monthEnd(P(2)), monthly: R(120000), status: 'booked',
      artwork: art(2, 'coastline', addDays(on(-3, 1), -10)), proof: { version: 2, ref: 'Mounting photo MP-HB01-0042', on: on(-3, 1) }, deliveredOn: on(-3, 1), commissionTo: 'Media Bridge Agency (sample)', commissionBps: 1000 }),
    // The proof shows the first artwork, but a second one came after it: delivery cannot be marked done.
    bk({ id: 'BK-2', rev: 4, entity: BB1, face: 'FC-4', customer: 'Sunrise Paints (sample)', from: on(-1, 10), to: d(10), monthly: R(90000), status: 'booked',
      artwork: [{ version: 1, name: 'sunrise-v1.pdf', on: on(-1, 3) }, { version: 2, name: 'sunrise-v2.pdf', on: on(-1, 12) }], proof: { version: 1, ref: 'Mounting photo MP-HB04-0007', on: on(-1, 10) } }),
    bk({ id: 'BK-3', rev: 2, entity: BB1, face: 'FC-2', customer: 'Metro Sweets (sample)', from: d(20), to: d(80), monthly: R(60000), status: 'approved' }),
    bk({ id: 'BK-4', entity: BB1, face: 'FC-5', customer: 'Greenleaf Realty (sample)', from: d(15), to: d(105), monthly: R(35000), status: 'quote' }),
    bk({ id: 'BK-5', rev: 5, entity: BB1, face: 'FC-3', customer: 'Zest Foods (sample)', from: on(-3, 1), to: monthEnd(P(0)), monthly: R(40000), status: 'booked',
      artwork: art(1, 'zest', addDays(on(-3, 1), -5)), proof: { version: 1, ref: 'Mounting photo MP-HB03-0019', on: on(-3, 1) }, deliveredOn: on(-3, 1) }),
    // The acceptance example for B03: ₹80,000 invoiced, ₹30,000 paid.
    bk({ id: 'BK-6', rev: 4, entity: BB1, face: 'FC-2', customer: 'Coral Travels (sample)', from: on(-2, 1), to: monthEnd(P(-2)), monthly: R(80000), status: 'booked',
      artwork: art(1, 'coral', addDays(on(-2, 1), -6)), proof: { version: 1, ref: 'Mounting photo MP-HB02-0031', on: on(-2, 1) }, deliveredOn: on(-2, 1) }),
    bk({ id: 'BK-7', rev: 2, entity: BB2, face: 'FC-2', customer: 'Blue Ocean Insurance (sample)', from: d(30), to: d(90), monthly: R(62000), status: 'approved' }),
    bk({ id: 'BK-8', rev: 2, entity: BB2, face: 'FC-6', customer: 'Kesar Dairy (sample)', from: d(5), to: d(35), monthly: R(28000), status: 'approved' }),
    bk({ id: 'BK-9', rev: 3, entity: BB2, face: 'FC-3', customer: 'Starline Cinemas (sample)', from: on(0, 1), to: d(60), monthly: R(36000), status: 'booked', artwork: art(1, 'starline', addDays(on(0, 1), -7)) }),
    bk({ id: 'BK-10', rev: 5, entity: BB2, face: 'FC-7', customer: 'Riverside Clinic (sample)', from: on(-3, 1), to: d(100), monthly: R(45000), status: 'booked',
      artwork: art(1, 'riverside', addDays(on(-3, 1), -4)), proof: { version: 1, ref: 'Mounting photo MP-PL02-0004', on: on(-3, 1) }, deliveredOn: on(-3, 1) }),
    bk({ id: 'BK-11', rev: 5, entity: BB2, face: 'FC-6', customer: 'Lakeview Schools (sample)', from: on(-3, 1), to: monthEnd(P(-2)), monthly: R(55000), status: 'booked',
      artwork: art(1, 'lakeview', addDays(on(-3, 1), -6)), proof: { version: 1, ref: 'Mounting photo MP-PL01-0011', on: on(-3, 1) }, deliveredOn: on(-3, 1) }),
    bk({ id: 'BK-12', rev: 5, entity: BB2, face: 'FC-2', customer: 'Blue Ocean Insurance (sample)', from: on(-3, 1), to: monthEnd(P(-3)), monthly: R(62000), status: 'booked',
      artwork: art(1, 'blueocean', addDays(on(-3, 1), -6)), proof: { version: 1, ref: 'Mounting photo MP-HB02-0027', on: on(-3, 1) }, deliveredOn: on(-3, 1) }),
  ];

  // Monthly invoices for the last three months, numbered the way the billing run numbers them.
  let inv = 0, fe = 0;
  const count: Record<string, number> = {};
  // Zest Foods stopped half way through the month before last, after that month was billed.
  // The days after it come back as a credit note, and last month is not billed at all.
  const zest = s.bookings.find((b) => b.id === 'BK-5')!;
  const cancelZest = () => {
    Object.assign(zest, { status: 'cancelled', cancelledFrom: on(-2, 16), cancelReason: 'The client ended the campaign early', rev: zest.rev + 1 });
    for (const i of s.invoices.filter((x) => x.booking === zest.id)) {
      const back = i.amount - (monthCharge(zest, i.period)?.amount ?? 0);
      if (back > 0) { i.credits.push({ id: `CN-${i.id}`, on: on(-1, 3), amount: back, reason: zest.cancelReason! }); i.rev += 1; }
    }
  };
  for (const m of [P(-3), P(-2), P(-1)]) for (const b of s.bookings) {
    if (m === P(-1) && b === s.bookings[0]) cancelZest();
    const ch = monthCharge(b, m); if (!ch) continue;
    const n = (count[b.entity] = (count[b.entity] ?? 0) + 1), issued = `${addMonths(m, 1)}-01` < today ? `${addMonths(m, 1)}-01` : today;
    s.invoices.push({ id: `IN-${++inv}`, rev: 1, no: `${b.entity.replace('E-', '')}-${m.replace('-', '')}-${String(n).padStart(3, '0')}`, entity: b.entity, booking: b.id, period: m, on: issued,
      days: ch.days, periodDays: ch.periodDays, amount: ch.amount, credits: [], receipts: [], withholding: [] } satisfies ClientInvoice);
    if (b.commissionTo) s.firmEntries.push({ id: `FE-${++fe}`, entity: b.entity, kind: 'commission', booking: b.id, period: m, amount: share(ch.amount, b.commissionBps, 10_000), ...(m < P(-1) ? { paidOn: on(m === P(-3) ? -2 : -1, 5), ref: `Commission voucher CV-${fe}` } : {}) });
  }
  const invoiceOf = (booking: string, m: string) => s.invoices.find((i) => i.booking === booking && i.period === m)!;
  const settle = (i: ClientInvoice, rupees: number, tds: number, certificate?: string) => {
    const when = addDays(i.on, 9); if (!past(when)) return;
    i.receipts.push({ id: `RC-${i.id}`, on: when, amount: R(rupees), ref: `NEFT ${i.no}` });
    if (tds) i.withholding.push({ id: `WH-${i.id}`, on: when, amount: R(tds), certificateRef: certificate });
    i.rev += 1;
  };
  settle(invoiceOf('BK-1', P(-3)), 117600, 2400, 'TDS certificate Q-0311');
  settle(invoiceOf('BK-1', P(-2)), 117600, 2400, 'TDS certificate Q-0312');
  settle(invoiceOf('BK-1', P(-1)), 117600, 2400); // the client says it kept ₹2,400 back, but no certificate yet
  settle(invoiceOf('BK-5', P(-3)), 40000, 0);
  settle(invoiceOf('BK-6', P(-2)), 30000, 0);
  for (const m of [P(-3), P(-2), P(-1)]) settle(invoiceOf('BK-10', m), 44100, 900, 'TDS certificate PL-Q-07');
  for (const m of [P(-3), P(-2)]) settle(invoiceOf('BK-11', m), 55000, 0);
  settle(invoiceOf('BK-12', P(-3)), 62000, 0);
  for (const m of [P(-3), P(-2), P(-1)]) for (const f of s.faces) {
    const late = m === P(-1) && f.id === 'FC-4';
    s.firmEntries.push({ id: `FE-${++fe}`, entity: f.payingFirm, kind: 'landlord', face: f.id, period: m, amount: f.rentMonthly, ...(late ? {} : { paidOn: `${m}-07`, ref: `Rent cheque ${f.label}-${m}` }) } satisfies FirmEntry);
  }
  const dep = (entity: string, kind: FirmEntry['kind'], date: string, rupees: number, ref: string) => s.firmEntries.push({ id: `FE-${++fe}`, entity, kind, period: date.slice(0, 7), amount: R(rupees), paidOn: date, ref });
  dep(BB1, 'deposit_in', on(-3, 2), 75000, 'Security deposit, Coastline Mobiles');
  dep(BB1, 'deposit_in', on(-3, 3), 25000, 'Security deposit, Zest Foods');
  dep(BB1, 'deposit_out', on(-3, 5), 150000, 'Deposit to Gulmohar Circle Co-op Society');
  dep(BB1, 'deposit_back', on(-1, 20), 25000, 'Deposit returned to Zest Foods');
  dep(BB2, 'deposit_in', on(-3, 4), 50000, 'Security deposit, Riverside Clinic');

  // Books for the two firms, made from their invoices, receipts and payments.
  for (const [e, capital] of [[BB1, 1000000], [BB2, 600000]] as const) J(e, on(-4, 1), 'Capital brought in', 'Board resolution', [['1000', 'D', R(capital)], ['3000', 'C', R(capital)]], owner);
  for (const i of s.invoices) {
    J(i.entity, i.on, `Invoice ${i.no}`, i.no, [['1100', 'D', i.amount], ['4000', 'C', i.amount]]);
    for (const r of i.receipts) J(i.entity, r.on, `Payment for ${i.no}`, r.ref, [['1000', 'D', r.amount], ['1100', 'C', r.amount]]);
    for (const w of i.withholding.filter((x) => x.certificateRef)) J(i.entity, w.on, `TDS on ${i.no}`, w.certificateRef!, [['1300', 'D', w.amount], ['1100', 'C', w.amount]]);
    for (const k of i.credits) J(i.entity, k.on, `Credit note on ${i.no}`, k.id, [['4000', 'D', k.amount], ['1100', 'C', k.amount]]);
  }
  for (const x of s.firmEntries) {
    const label = x.kind === 'landlord' ? `Landlord rent ${s.faces.find((f) => f.id === x.face)!.label}, ${x.period}` : x.kind === 'commission' ? `Agency commission, ${x.period}` : x.ref!;
    if (x.kind === 'landlord') J(x.entity, `${x.period}-01`, label, 'Agreement', [['5000', 'D', x.amount], ['2000', 'C', x.amount]]);
    if (x.kind === 'commission') J(x.entity, invoiceOf(x.booking!, x.period).on, label, 'Agency agreement', [['6000', 'D', x.amount], ['2000', 'C', x.amount]]);
    if (!x.paidOn) continue;
    const side: Record<FirmEntry['kind'], [string, string]> = { landlord: ['2000', '1000'], commission: ['2000', '1000'], deposit_in: ['1000', '2100'], deposit_out: ['1400', '1000'], deposit_back: ['2100', '1000'] };
    J(x.entity, x.paidOn, `${label} paid`, x.ref ?? '', [[side[x.kind][0], 'D', x.amount], [side[x.kind][1], 'C', x.amount]]);
  }

  // ── Land (L01 to L03) ──
  const ok = (n: number): LandCheck => ({ state: 'verified', sourceOn: d(n) });
  s.parcels = [
    { id: 'LD-1', rev: 6, name: 'Mango orchard plot', locality: 'Ambewadi village (sample)', surveyNo: 'Survey 41/2', area: '1.20', unit: 'hectare', boughtOn: d(-1600), seller: 'Seller ref S-104',
      shares: [{ holder: 'E-SELF', bps: 10_000 }], costs: [{ label: 'Purchase price', amount: R(1850000) }, { label: 'Stamp duty', amount: R(111000) }, { label: 'Registration', amount: R(30000) }],
      title: 'clear', checks: { mutation: ok(-200), tax: ok(-40), encumbrance: ok(-60), boundary: ok(-300), litigation: ok(-60) }, adviser: 'Adv. M. Patil (sample)', nextCheck: d(120), deed: 'confirmed', deedConfirmedOn: d(-1500) },
    { id: 'LD-2', rev: 5, name: 'Roadside plot', locality: 'Kharvi Pada (sample)', surveyNo: 'CTS 1187', area: '850', unit: 'sq m', boughtOn: d(-900), seller: 'Seller ref S-221',
      shares: [{ holder: 'E-EST', bps: 6000 }, { holder: 'E-SELF', bps: 4000 }], costs: [{ label: 'Purchase price', amount: R(4200000) }, { label: 'Stamp duty', amount: R(252000) }],
      title: 'disputed', checks: { mutation: ok(-100), tax: ok(-30), encumbrance: ok(-100), boundary: { state: 'pending' }, litigation: { state: 'problem', sourceOn: d(-20), note: 'A neighbour claims a 40 sq m strip. Case pending.' } },
      adviser: 'Adv. S. Rane (sample)', nextCheck: d(14), deed: 'confirmed', deedConfirmedOn: d(-880) },
    // Only 75% of the ownership is written down, and the owner has not yet seen the deed.
    { id: 'LD-3', rev: 3, name: 'Hill-side plot', locality: 'Devrai Tekdi (sample)', surveyNo: 'Survey 9/1A', area: '0.45', unit: 'hectare', boughtOn: d(-760), seller: 'Seller ref S-187',
      shares: [{ holder: 'E-EST', bps: 7500 }], costs: [{ label: 'Purchase price', amount: R(1250000) }],
      title: 'review', checks: { mutation: ok(-400), tax: ok(-90), encumbrance: { state: 'pending' }, boundary: { state: 'pending' }, litigation: ok(-90) }, adviser: 'Adv. M. Patil (sample)', nextCheck: d(30), deed: 'missing', pin: '19.0412, 73.1820' },
  ] satisfies Parcel[];
  const val = (id: string, asset: string, kind: Valuation['kind'], n: number, amount: number, source: string, extra: Partial<Valuation> = {}): Valuation =>
    ({ id, asset, kind, on: d(n), amount, currency: 'INR', source, shareBps: 10_000, uncertainty: 0, verified: true, ...extra });
  s.valuations = [
    val('VL-1', 'LD-1', 'cost', -1600, R(1991000), 'Purchase record'),
    val('VL-2', 'LD-1', 'valuation', -800, R(2800000), 'Valuer report V-24-17 (sample)', { uncertainty: 1000 }),
    val('VL-3', 'LD-1', 'valuation', -60, R(3450000), 'Valuer report V-26-03 (sample)', { uncertainty: 800 }),
    val('VL-4', 'LD-2', 'cost', -900, R(4452000), 'Purchase record'),
    val('VL-5', 'LD-2', 'valuation', -120, R(6200000), 'Broker opinion, not checked', { uncertainty: 2000, verified: false }),
    val('VL-6', 'LD-3', 'cost', -760, R(1250000), 'Purchase record'),
    val('VL-7', 'LD-3', 'valuation', -700, R(1500000), 'Valuer report V-25-02 (sample)', { uncertainty: 1500 }),
    val('VL-8', 'FL-1', 'cost', -2000, R(11000000), 'Purchase record'),
    val('VL-9', 'FL-1', 'valuation', -90, R(16500000), 'Valuer report V-26-05 (sample)', { uncertainty: 500 }),
    val('VL-10', 'FL-2', 'cost', -2400, R(8500000), 'Purchase record'),
    val('VL-11', 'FL-2', 'valuation', -200, R(12500000), 'Valuer report V-26-01 (sample)', { uncertainty: 700 }),
    val('VL-12', 'FL-3', 'cost', -1300, R(9000000), 'Purchase record'),
    val('VL-13', 'FL-3', 'valuation', -30, R(190000), 'Offer from a buyer abroad', { currency: 'USD', uncertainty: 1500 }),
    val('VL-14', 'FL-4', 'cost', -1100, R(9800000), 'Purchase record'),
  ];

  // ── Flats (F01 to F04) ──
  s.flats = [
    { id: 'FL-1', rev: 2, building: 'Gulmohar Heights', unit: 'A-1203', shares: [{ holder: 'E-EST', bps: 10_000 }], loanRef: 'Home loan HL-2231 (sample)' },
    { id: 'FL-2', rev: 1, building: 'Sea Breeze CHS', unit: 'B-402', shares: [{ holder: 'E-SELF', bps: 10_000 }] },
    { id: 'FL-3', rev: 1, building: 'Lotus Court', unit: 'C-7', shares: [{ holder: 'E-EST', bps: 5000 }, { holder: 'E-SELF', bps: 5000 }] },
    { id: 'FL-4', rev: 1, building: 'Palm Residency', unit: '1102', shares: [{ holder: 'E-SELF', bps: 10_000 }] },
  ] satisfies Flat[];
  const lease = (id: string, flat: string, tenantRef: string, from: number, to: number, rent: number, deposit: number, status: Lease['status'], extra: Partial<Lease> = {}): Lease =>
    ({ id, rev: 1, flat, tenantRef, from: d(from), to: d(to), rent: R(rent), deposit: R(deposit), escalationBps: 500, noticeDays: 60, status, ...extra });
  s.leases = [
    lease('LS-1', 'FL-1', 'Tenant T-118', -300, 430, 65000, 300000, 'active'),
    lease('LS-2', 'FL-2', 'Tenant T-204', -340, 25, 48000, 200000, 'active', { renewBy: d(-5) }),
    // Two agreements for the same flat overlap by more than four months: both wait for a person.
    lease('LS-3', 'FL-3', 'Tenant T-311', -200, 165, 38000, 150000, 'needs_review'),
    lease('LS-4', 'FL-3', 'Tenant T-322', 30, 395, 40000, 160000, 'needs_review'),
    // The owner's own flat used as the estates company's office: rent between the owner's own books.
    lease('LS-5', 'FL-4', 'E-EST', -150, 580, 55000, 0, 'active', { escalationBps: 0, noticeDays: 90 }),
  ];
  let du = 0, rm = 0;
  const due = (asset: string, entity: string, kind: Due['kind'], date: string, rupees: number, paidRupees: number, loan?: { principal: number; interest: number }) => {
    const paidOn = addDays(date, 2), x: Due = { id: `DU-${++du}`, rev: 1, asset, entity, kind, period: date.slice(0, 7), dueOn: date, expected: R(rupees), cleared: [], ...(loan ? { principal: R(loan.principal), interest: R(loan.interest) } : {}) };
    if (paidRupees && past(paidOn)) { x.cleared.push({ id: `RC-${x.id}`, on: paidOn, amount: R(paidRupees), ref: `${kind === 'rent' ? 'Rent' : 'Paid'} ${x.period} ${asset}` }); x.rev += 1; }
    s.dues.push(x);
  };
  for (const n of [-2, -1, 0]) {
    due('FL-1', 'E-EST', 'rent', on(n, 5), 65000, n === -1 ? 55000 : n === -2 ? 65000 : 0);
    due('FL-1', 'E-EST', 'loan', on(n, 10), 100000, 100000, { principal: 42000 + 300 * (n + 2), interest: 58000 - 300 * (n + 2) });
    due('FL-1', 'E-EST', 'society', on(n, 15), 6500, 6500);
    due('FL-2', 'E-SELF', 'rent', on(n, 5), 48000, 48000);
    due('FL-2', 'E-SELF', 'society', on(n, 15), 5200, 5200);
    due('FL-3', 'E-EST', 'rent', on(n, 5), 38000, 38000);
    due('FL-4', 'E-SELF', 'rent', on(n, 1), 55000, 55000);
  }
  due('FL-2', 'E-SELF', 'maintenance', on(-1, 20), 12000, 12000);
  due('FL-3', 'E-EST', 'tax', d(40), 24000, 0);
  for (const l of s.leases) s.reminders.push({ id: `RM-${++rm}`, rev: 1, asset: l.flat, kind: 'lease_end', on: l.to, note: '', lease: l.id, leaseRev: l.rev, status: 'active' });
  const note = (asset: string, kind: Reminder['kind'], n: number, text: string) => s.reminders.push({ id: `RM-${++rm}`, rev: 1, asset, kind, on: d(n), note: text, status: 'active' });
  note('FL-3', 'tax', 80, 'Half-year tax');
  note('FL-1', 'society', 28, 'Society meeting');
  note('FL-1', 'loan', 5, 'Loan instalment');
  note('LD-2', 'land_check', 14, 'Ask the adviser about the case');

  // Banyan Estates books from its rent, dues and loan. The owner's own name keeps no Books here.
  J('E-EST', on(-4, 1), 'Opening balances: flat, home loan and capital', 'Opening statement', [['1500', 'D', R(11000000)], ['1000', 'D', R(400000)], ['2200', 'C', R(7000000)], ['3000', 'C', R(4400000)]], owner);
  for (const x of s.dues) {
    const paidRow = x.cleared[0];
    if (x.entity === 'E-EST') {
      if (x.kind === 'rent') J('E-EST', x.dueOn, `Rent due ${x.period}, ${x.asset}`, 'Lease', [['1100', 'D', x.expected], ['4000', 'C', x.expected]]);
      else if (x.kind === 'loan') J('E-EST', x.dueOn, `Loan instalment ${x.period}`, 'Loan schedule', [['2200', 'D', x.principal!], ['6100', 'D', x.interest!], ['2000', 'C', x.expected]]);
      else J('E-EST', x.dueOn, `${x.kind === 'tax' ? 'Property tax' : 'Society charges'} ${x.period}, ${x.asset}`, 'Bill', [['6000', 'D', x.expected], ['2000', 'C', x.expected]]);
      if (paidRow) J('E-EST', paidRow.on, `${x.kind === 'rent' ? 'Rent received' : 'Paid'} ${x.period}, ${x.asset}`, paidRow.ref, x.kind === 'rent' ? [['1000', 'D', paidRow.amount], ['1100', 'C', paidRow.amount]] : [['2000', 'D', paidRow.amount], ['1000', 'C', paidRow.amount]]);
    } else if (x.kind === 'rent' && paidRow && x.asset === 'FL-4') J('E-EST', paidRow.on, `Office rent ${x.period} to the owner`, paidRow.ref, [['6000', 'D', paidRow.amount], ['1000', 'C', paidRow.amount]]);
  }
  s.journals.sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id, 'en', { numeric: true }));

  // ── Month-end closes (P06): the month before last is released and locked; last month waits on the bank variance ──
  const close = (id: string, n: number, released: boolean): Close => {
    const m = P(n), src: Partial<Record<CloseKind, { amount: number; ref: string }>> = {};
    const books = closeLines(s, C, m, {});
    const refs: Record<CloseKind, string> = { bank: '', clearing: `Provider report ${m}`, receivables: `Client ledger ${m}`, payables: `Supplier statements ${m}`, withholding: `TDS statement ${m}`, fx: `Bank FX advice ${m}`, deposits: `Deposit register ${m}`, inventory: `Stock count ${m}` };
    for (const k of CLOSE_KINDS) if (k !== 'bank') src[k] = { amount: books.find((l) => l.kind === k)!.books, ref: refs[k] };
    const bank = bankSource(s, C, m); if (bank) src.bank = bank;
    const lines = closeLines(s, C, m, src), at = stamp(addDays(monthEnd(m), 4));
    return { id, rev: released ? 4 : 1, entity: C, period: m, lines, digest: closeDigest(lines), state: released ? 'released' : 'prepared', preparedBy: 'U-15', preparedAt: at,
      ...(released ? { releasedBy: ca, releasedAt: stamp(addDays(monthEnd(m), 6)) } : {}), rechecks: [] };
  };
  s.closes = [close('CL-1', -2, true), close('CL-2', -1, false)];
  s.locks = { [C]: monthEnd(P(-2)) };

  const h = (n: number, by: string, entity: string, area: HistoryItem['area'], action: string, ref: string, project?: string): HistoryItem => ({ id: `HS-${n}`, at: stamp(d(-n)), by, entity, area, action, ref, ...(project ? { project } : {}) });
  s.history = [
    h(1, accountant, C, 'books', 'statement.import', 'ST-4'),
    h(3, owner, C, 'books', 'payment.bank', 'PY-3'),
    h(4, 'R. Gokhale (sample)', C, 'civil', 'bill.add', 'VB-4', 'PR-1'),
    h(6, 'R. Gokhale (sample)', C, 'civil', 'change.add', 'PR-3', 'PR-3'),
    h(9, 'R. Gokhale (sample)', C, 'civil', 'bill.add', 'VB-2', 'PR-1'),
    h(12, 'S. Naik (sample)', BB1, 'billboard', 'proof.add', 'BK-2'),
    h(33, 'R. Gokhale (sample)', C, 'civil', 'work.certify', 'MB-1', 'PR-1'),
    h(40, owner, C, 'civil', 'change.decide', 'PR-3', 'PR-3'),
  ];
  return s;
}
