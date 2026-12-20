/**
 * Private businesses, property and books (master plan pages 5 to 7). One method per server route under
 * /private/business. With no server configured, services/businessMock.ts runs the same shared rules on
 * sample data held in memory only.
 */
import type { BooksReport, Due, FirmEntry } from '@/shared/business/types';
import type { viewAccess, viewBank, viewBillboard, viewCivil, viewMe, viewProperty, Waiting } from '@/shared/business/views';
import { ApiError } from './http';
import { apiInternals } from './api';

const { call } = apiInternals;
const BASE = '/private/business';
const mock = () => import('./businessMock');

export type WithAt<T> = T & { at: string };
export type MeData = WithAt<ReturnType<typeof viewMe>>;
export type CivilData = WithAt<ReturnType<typeof viewCivil>>;
export type BillboardData = WithAt<ReturnType<typeof viewBillboard>>;
export type PropertyData = WithAt<ReturnType<typeof viewProperty>>;
export type BankData = WithAt<ReturnType<typeof viewBank>>;
export type AccessData = WithAt<ReturnType<typeof viewAccess>>;
export type ReportData = WithAt<BooksReport>;
export interface WaitingData { items: Waiting[]; at: string }
export interface ObligationsData {
  dues?: { id: string; asset: string; kind: Due['kind']; period: string; dueOn: string; left: number; late: boolean }[];
  bills?: { id: string; invoiceNo: string; payee: string; date: string; amount: number; status: string }[];
  entries?: { id: string; kind: FirmEntry['kind']; period: string; amount: number }[];
  at: string;
}
export interface ActAnswer { result: unknown; repeated: boolean }

/** The error code from the server ({message, details:{code}}) or from the mock. 'network' means no answer came. */
export function errorCode(e: unknown): string {
  if (e instanceof ApiError) {
    const d = e.details as { code?: unknown } | undefined;
    if (typeof d?.code === 'string') return d.code;
    if (e.status === 429) return 'too_many_tries';
    if (/^[a-z_]+$/.test(e.message)) return e.message;
    return e.status >= 500 ? 'server' : 'unknown_error';
  }
  return 'network';
}

const q = encodeURIComponent;
const get = <T>(path: string, run: (m: Awaited<ReturnType<typeof mock>>) => T) =>
  call<T>({ method: 'GET', path: `${BASE}${path}` }, async () => run(await mock()));

export const businessApi = {
  me: () => get<MeData>('/me', (m) => m.me()),
  waiting: () => get<WaitingData>('/waiting', (m) => m.waiting()),
  civil: (entity: string) => get<CivilData>(`/civil/${q(entity)}`, (m) => m.civil(entity)),
  billboard: (entity: string) => get<BillboardData>(`/billboard/${q(entity)}`, (m) => m.billboard(entity)),
  /** Several companies only when the owner has asked to see them together. */
  property: (entities: string[]) => get<PropertyData>(`/property?entities=${entities.map(q).join(',')}`, (m) => m.property(entities)),
  summary: (entity: string, from: string, to: string) => get<ReportData>(`/entities/${q(entity)}/summary?from=${q(from)}&to=${q(to)}`, (m) => m.summary(entity, from, to)),
  obligations: (entity: string) => get<ObligationsData>(`/entities/${q(entity)}/obligations`, (m) => m.obligations(entity)),
  bank: (entity: string) => get<BankData>(`/entities/${q(entity)}/bank`, (m) => m.bank(entity)),
  access: () => get<AccessData>('/access', (m) => m.access()),
  act: (name: string, body: Record<string, unknown>) =>
    call<ActAnswer>({ method: 'POST', path: `${BASE}/actions/${q(name)}`, body }, async () => (await mock()).action(name, body)),
  /** Showing hidden amounts and names again needs the password. 204 on success. */
  reveal: (password: string) =>
    call<void>({ method: 'POST', path: `${BASE}/reveal`, body: { password } }, async () => (await mock()).reveal(password)),
};
