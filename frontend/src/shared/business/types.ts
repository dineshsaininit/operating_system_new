/**
 * Private businesses, property and books (BOSS master plan v2, pages 5 to 7).
 * Used by the server and by the browser mock, so both follow one set of rules.
 * Every amount is a whole number of paise ("minor units"). Every date is YYYY-MM-DD.
 */
export type Area = 'civil' | 'billboard' | 'property' | 'books';
export type Duty = 'owner' | 'manager' | 'firm' | 'preparer' | 'reviewer';

export interface Entity { id: string; name: string; kind: 'civil' | 'billboard' | 'property' | 'self'; currency: string }
export interface Person { id: string; name: string; duty: Duty }
/** A person sees a company's area only while a grant is active. The owner needs none. */
export interface Grant { id: string; rev: number; person: string; entity: string; area: Area; projects?: string[]; since: string; endedAt?: string }
export interface HistoryItem { id: string; at: string; by: string; entity: string; area: Area | 'access'; project?: string; action: string; ref: string }

// ── Civil contracts (C01 to C03) ──
export interface WorkPackage { code: string; name: string; budget: number }
export interface Variation { id: string; rev: number; title: string; code: string; amount: number; days: number; raisedOn: string; status: 'proposed' | 'signed' | 'declined'; signedRef?: string; signedOn?: string }
export interface Project {
  id: string; rev: number; entity: string; name: string; client: string; contractNo: string; revision: number;
  start: string; end: string; retentionBps: number; advance: number; advanceRecovered: number;
  packages: WorkPackage[]; changes: Variation[];
}
/** Claimed, certified, invoiced and received stay four separate figures. `qty` is in thousandths of the unit. */
export interface Measurement {
  id: string; rev: number; project: string; code: string; item: string; unit: string; rate: number;
  claimedOn: string; claimedQty: number; claimed: number;
  certifiedOn?: string; certifiedQty?: number; certified: number; engineer?: string; certificateRef?: string;
  retained: number; deductions: number; advanceCut: number;
  invoiceRef?: string; invoicedOn?: string;
  receipts: Receipt[];
  released: number; releaseRef?: string;
}
export interface Receipt { id: string; on: string; amount: number; ref: string }
export interface Vendor { id: string; rev: number; entity: string; name: string; account: string; payeeVersion: number; payeeCheck: 'verified' | 'unverified'; checkedBy?: string; checkNote?: string }
export interface WorkOrder { id: string; rev: number; project: string; code: string; vendor: string; kind: 'material' | 'labour' | 'subcontract'; title: string; amount: number; deliveries: Receipt[] }
export type BillHold = 'duplicate' | 'over_order' | 'no_delivery' | 'payee_unverified' | 'payee_changed';
export interface VendorBill {
  id: string; rev: number; project: string; order: string; vendor: string; invoiceNo: string; date: string; amount: number;
  status: 'held' | 'ready' | 'approved' | 'rejected' | 'paid'; holds: BillHold[]; enteredBy: string; approvedBy?: string; approvedPayee?: number; reviewNote?: string; payment?: string;
}

// ── Billboards (B01 to B03) ──
export interface Face {
  id: string; rev: number; label: string; place: string; size: string; lit: boolean; firms: string[];
  landlord: string; agreementRef: string; agreementFrom: string; agreementTo: string; rentMonthly: number; payingFirm: string;
  permitRef: string; permitFrom: string; permitTo: string;
}
export interface Booking {
  id: string; rev: number; entity: string; face: string; customer: string; from: string; to: string; monthly: number;
  status: 'quote' | 'approved' | 'booked' | 'cancelled';
  artwork: { version: number; name: string; on: string }[];
  proof?: { version: number; ref: string; on: string };
  deliveredOn?: string; cancelledFrom?: string; cancelReason?: string;
  commissionTo?: string; commissionBps: number;
}
export interface ClientInvoice {
  id: string; rev: number; no: string; entity: string; booking: string; period: string; on: string; days: number; periodDays: number; amount: number;
  credits: { id: string; on: string; amount: number; reason: string }[];
  receipts: Receipt[];
  withholding: { id: string; on: string; amount: number; certificateRef?: string }[];
}
export interface FirmEntry { id: string; entity: string; kind: 'landlord' | 'commission' | 'deposit_in' | 'deposit_out' | 'deposit_back'; face?: string; booking?: string; period: string; amount: number; paidOn?: string; ref?: string }

// ── Land and flats (L01 to L03, F01 to F04) ──
export interface Share { holder: string; bps: number }
export type CheckKind = 'mutation' | 'tax' | 'encumbrance' | 'boundary' | 'litigation';
export interface LandCheck { state: 'verified' | 'pending' | 'problem'; sourceOn?: string; note?: string }
export interface Parcel {
  id: string; rev: number; name: string; locality: string; surveyNo: string; area: string; unit: string; boughtOn: string; seller: string;
  shares: Share[]; costs: { label: string; amount: number }[];
  title: 'clear' | 'review' | 'disputed'; checks: Record<CheckKind, LandCheck>; adviser: string; nextCheck: string;
  deed: 'missing' | 'confirmed'; deedRef?: string; deedConfirmedOn?: string; pin?: string;
}
export interface Valuation { id: string; asset: string; kind: 'cost' | 'valuation'; on: string; amount: number; currency: string; source: string; shareBps: number; uncertainty: number; verified: boolean }
export interface Flat { id: string; rev: number; building: string; unit: string; shares: Share[]; loanRef?: string }
export interface Lease {
  id: string; rev: number; flat: string; tenantRef: string; from: string; to: string; renewBy?: string; rent: number; deposit: number; escalationBps: number; noticeDays: number;
  status: 'active' | 'needs_review' | 'closing' | 'closed';
  closeout?: { inspectedOn?: string; depositReview?: string; deduction?: number; agreedRef?: string };
}
export interface Due {
  id: string; rev: number; asset: string; entity: string; kind: 'rent' | 'society' | 'tax' | 'maintenance' | 'loan'; period: string; dueOn: string;
  expected: number; principal?: number; interest?: number; cleared: Receipt[];
}
export interface Reminder { id: string; rev: number; asset: string; kind: 'lease_end' | 'tax' | 'society' | 'loan' | 'land_check' | 'other'; on: string; note: string; lease?: string; leaseRev?: number; status: 'active' | 'cancelled' | 'done' }

// ── Books (P01 to P06) ──
export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'cost' | 'expense';
export interface Account { code: string; name: string; type: AccountType }
export interface JournalLine { code: string; side: 'D' | 'C'; amount: number }
export interface Journal { id: string; entity: string; on: string; memo: string; evidence: string; lines: JournalLine[]; by: string; at: string; reversalOf?: string }
export interface BankAccount { id: string; entity: string; name: string; ending: string; currency: string; openedOn: string; opening: number; ledgerCode: string }
export interface Statement {
  id: string; account: string; file: string; digest: string; from: string; to: string; opening: number; closing: number; currency: string; rows: number; added: number;
  status: 'accepted' | 'quarantined'; reasons: string[]; importedAt: string; importedBy: string; sourceAt: string;
}
export interface BankRow { id: string; account: string; statement: string; on: string; ref: string; text: string; amount: number; state: 'candidate' | 'matched' | 'review'; settlement?: string }
export interface Settlement {
  id: string; rev: number; entity: string; account: string; providerRef: string; on: string; currency: string; gross: number; fee: number;
  provider: 'settled' | 'missing' | 'reversed' | 'disputed' | 'unknown'; evidence?: string;
  state: 'open' | 'matched' | 'review'; rows: string[]; reason?: string; confirmedBy?: string;
}
export interface Payment {
  id: string; rev: number; entity: string; vendor: string; payeeVersion: number; amount: number; purpose: string; evidence: string; bill?: string; validTo: string;
  state: 'prepared' | 'reviewed' | 'signed' | 'unknown' | 'paid' | 'void';
  preparedBy: string; reviewedBy?: string; signedBy?: string; approvedKey?: string; voidReason?: string; bankRef?: string; checkedAt?: string;
}
export type CloseKind = 'bank' | 'clearing' | 'receivables' | 'payables' | 'withholding' | 'fx' | 'deposits' | 'inventory';
export interface CloseLine { kind: CloseKind; opening: number; books: number; source: number | null; sourceRef: string; variance: number | null; explanation?: string; accepted?: boolean }
export interface Close { id: string; rev: number; entity: string; period: string; lines: CloseLine[]; digest: string; state: 'prepared' | 'released'; preparedBy: string; preparedAt: string; releasedBy?: string; releasedAt?: string; rechecks: { at: string; by: string; same: boolean }[] }

export interface Business {
  entities: Entity[]; people: Person[]; grants: Grant[]; history: HistoryItem[];
  projects: Project[]; measurements: Measurement[]; vendors: Vendor[]; orders: WorkOrder[]; bills: VendorBill[];
  faces: Face[]; bookings: Booking[]; invoices: ClientInvoice[]; firmEntries: FirmEntry[];
  parcels: Parcel[]; valuations: Valuation[]; flats: Flat[]; leases: Lease[]; dues: Due[]; reminders: Reminder[];
  accounts: Account[]; journals: Journal[]; locks: Record<string, string>;
  bankAccounts: BankAccount[]; statements: Statement[]; bankRows: BankRow[]; settlements: Settlement[]; payments: Payment[]; closes: Close[];
  /** Answers already given, so a repeated request is never done twice. */
  receipts: { key: string; body: string; at: string; result: unknown }[];
}

export interface BooksReport {
  entity: string; currency: string; unit: 'minor'; checkpoint: string; from: string; to: string;
  income: number; cost: number; expense: number; net: number;
  assets: number; liabilities: number; equity: number;
  lines: { code: string; name: string; type: AccountType; amount: number }[];
}
