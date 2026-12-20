/**
 * The owner's private businesses, property and books (master plan v2, pages 5 to 7), under /private/business.
 * Signed-in private sessions only (the owner and the business staff); the parent router has checked that.
 * Every rule lives in frontend/src/shared/business. This file only reads, checks access, saves and sends.
 *  - Reads are cut down to what the person may see by the shared views. Every answer carries `at`.
 *  - Changes go through `act`, which works on a copy. The copy is saved only when the change succeeded.
 *  - The Books summary is read through a small replaceable transport with an exact list of allowed paths.
 *    Access is checked before the read and again just before sending, and the report is checked before it goes out.
 */
import { Router, type ErrorRequestHandler, type Request } from 'express';
import type { Ctx } from '../../../frontend/src/shared/business/actions.js';
import { act } from '../../../frontend/src/shared/business/actions.js';
import { ledgerCheckpoint, buildReport } from '../../../frontend/src/shared/business/report.js';
import { can, dueLeft, isDate, mumbaiDay, refuse, reportProblem, RuleError } from '../../../frontend/src/shared/business/rules.js';
import type { BooksReport, Business, Person } from '../../../frontend/src/shared/business/types.js';
import { viewAccess, viewBank, viewBillboard, viewCivil, viewMe, viewProperty, viewWaiting } from '../../../frontend/src/shared/business/views.js';
import { checkOwnPassword, tokenOf } from '../auth.js';
import { HttpError } from '../errors.js';
import { commitBusiness, pdb } from '../store.js';
import { uid } from '../util.js';

export const business = Router();
business.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); res.setHeader('Pragma', 'no-cache'); next(); });

const state = (): Business => pdb().business;
const now = () => new Date().toISOString();
const param = (v: unknown) => (typeof v === 'string' ? v : '');

/** The person behind this session. A private account with no place in the businesses sees nothing here. */
const personOf = (req: Request): Person => state().people.find((p) => p.id === req.session!.user.id) ?? refuse(404, 'not_found');

business.get('/me', (req, res) => { res.json({ ...viewMe(state(), personOf(req)), at: now() }); });
business.get('/waiting', (req, res) => { res.json({ items: viewWaiting(state(), personOf(req), mumbaiDay()), at: now() }); });
business.get('/civil/:entity', (req, res) => { res.json({ ...viewCivil(state(), personOf(req), param(req.params.entity)), at: now() }); });
business.get('/billboard/:entity', (req, res) => { res.json({ ...viewBillboard(state(), personOf(req), param(req.params.entity), mumbaiDay()), at: now() }); });
business.get('/property', (req, res) => {
  const entities = [...new Set(param(req.query.entities).split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 10);
  res.json({ ...viewProperty(state(), personOf(req), entities, mumbaiDay()), at: now() });
});
business.get('/entities/:id/bank', (req, res) => { res.json({ ...viewBank(state(), personOf(req), param(req.params.id), mumbaiDay()), at: now() }); });
business.get('/access', (req, res) => { res.json({ ...viewAccess(state(), personOf(req)), at: now() }); });

/** What the company still has to pay or collect, with dates: property dues, vendor bills and firm payments. */
business.get('/entities/:id/obligations', (req, res) => {
  const s = state(), entity = param(req.params.id), today = mumbaiDay();
  if (!can(s, personOf(req), entity, 'books')) refuse(404, 'not_found');
  const projects = new Set(s.projects.filter((x) => x.entity === entity).map((x) => x.id));
  res.json({
    dues: s.dues.filter((d) => d.entity === entity && dueLeft(d) > 0).sort((a, b) => a.dueOn.localeCompare(b.dueOn))
      .map((d) => ({ id: d.id, asset: d.asset, kind: d.kind, period: d.period, dueOn: d.dueOn, left: dueLeft(d), late: d.dueOn < today })),
    bills: s.bills.filter((b) => projects.has(b.project) && !['paid', 'rejected'].includes(b.status)).sort((a, b) => a.date.localeCompare(b.date))
      .map((b) => ({ id: b.id, invoiceNo: b.invoiceNo, payee: s.vendors.find((v) => v.id === b.vendor)?.name ?? '', date: b.date, amount: b.amount, status: b.status })),
    entries: s.firmEntries.filter((e) => e.entity === entity && !e.paidOn && (e.kind === 'landlord' || e.kind === 'commission'))
      .map((e) => ({ id: e.id, kind: e.kind, period: e.period, amount: e.amount })),
    at: now(),
  });
});

// ── Books transport ──
/** Reads one Books path. The headers carry the server's own credential for the Books system; they never leave the server. */
export type BooksTransport = (path: string, headers: Readonly<Record<string, string>>) => Promise<unknown>;
const SUMMARY = /^\/entities\/(E-[A-Z0-9]{1,20})\/summary\?from=(\d{4}-\d{2}-\d{2})&to=(\d{4}-\d{2}-\d{2})$/;
/** The only paths the server will ever ask the Books system for. */
const ALLOWED_PATHS = [SUMMARY];
const localBooks: BooksTransport = async (path) => { const [, entity, from, to] = SUMMARY.exec(path)!; return buildReport(state(), entity, from, to, now()); };
let transport: BooksTransport = localBooks;
/** Test hook and the place to plug in a real Books system. No argument puts the local one back. */
export function setBooksTransport(t?: BooksTransport) { transport = t ?? localBooks; }
const booksTimeout = () => Number(process.env.BOOKS_TIMEOUT_MS || 15_000);

export async function readBooks(path: string): Promise<unknown> {
  if (!ALLOWED_PATHS.some((p) => p.test(path))) refuse(403, 'path_not_allowed');
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      transport(path, { authorization: `Bearer ${process.env.BOOKS_TOKEN || 'local-books'}` }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new RuleError(503, 'books_timeout')), booksTimeout()); }),
    ]);
  } catch (e) {
    throw e instanceof RuleError && e.status === 503 ? e : new RuleError(503, 'books_unavailable');
  } finally { clearTimeout(timer); }
}

/** Only the figures of a report, never anything else the Books system may have sent with them. */
function figuresOnly(r: BooksReport): BooksReport {
  const { entity, currency, unit, checkpoint, from, to, income, cost, expense, net, assets, liabilities, equity } = r;
  return { entity, currency, unit, checkpoint, from, to, income, cost, expense, net, assets, liabilities, equity, lines: r.lines.map(({ code, name, type, amount }) => ({ code, name, type, amount })) };
}

business.get('/entities/:id/summary', async (req, res) => {
  const entity = param(req.params.id), from = param(req.query.from), to = param(req.query.to), token = tokenOf(req) ?? '';
  personOf(req);
  if (!isDate(from) || !isDate(to)) refuse(422, 'bad_date');
  if (from > to) refuse(422, 'bad_range');
  // Asked again with the stores as they are now: the session may have ended or the grant may have been taken back.
  const allowed = () => {
    const p = pdb(), session = Object.prototype.hasOwnProperty.call(p.sessions, token) ? p.sessions[token] : undefined;
    if (!session || new Date(session.expiresAt) < new Date()) return refuse(401, 'signed_out');
    const person = p.business.people.find((x) => x.id === session.user.id);
    const e = p.business.entities.find((x) => x.id === entity && x.kind !== 'self');
    return person && e && can(p.business, person, entity, 'books') ? e : refuse(404, 'not_found');
  };
  allowed();
  const report = await readBooks(`/entities/${entity}/summary?from=${from}&to=${to}`);
  const e = allowed();
  const r = report as BooksReport;
  if (!r || typeof r !== 'object' || !Array.isArray(r.lines) || !r.lines.every((l) => l && typeof l === 'object')) refuse(503, 'report_unreadable');
  const why = reportProblem(r, { entity, currency: e.currency, from, to, checkpoint: ledgerCheckpoint(state(), entity, now()) });
  if (why) refuse(503, why);
  res.json({ ...figuresOnly(r), at: now() });
});

// ── Changes ──
business.post('/actions/:name', (req, res) => {
  const person = personOf(req), body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body as Record<string, unknown> : {};
  const ctx: Ctx = { person, today: mumbaiDay(), now: now(), uid };
  const r = act(state(), param(req.params.name), body, ctx);
  if (!r.repeated) {
    try { commitBusiness(r.state); } catch (e) {
      console.error('[business] save failed; the change was not kept', (e as Error).message);
      throw new HttpError(500, 'The change could not be saved. Nothing was changed.', { code: 'save_failed' });
    }
  }
  res.json({ result: r.result, repeated: r.repeated });
});

/** Shows hidden amounts again after a fresh password check. */
business.post('/reveal', async (req, res) => {
  if (!(await checkOwnPassword(req, res))) refuse(401, 'bad_password');
  res.status(204).end();
});

business.use((_req, _res, next) => next(new RuleError(404, 'not_found')));

const MESSAGES: Record<number, string> = {
  401: 'Please sign in again.',
  403: 'You cannot do this.',
  404: 'Not found.',
  409: 'This was changed or done already. Look again before you try.',
  422: 'Please check what you entered.',
  503: 'The figures could not be checked, so none are shown.',
};
/** Refusals keep the usual error shape, with the code the screen turns into words. They are never written to the official ledger. */
const toHttp: ErrorRequestHandler = (err, _req, _res, next) => {
  if (err instanceof RuleError) return next(new HttpError(err.status, MESSAGES[err.status] ?? 'Something went wrong.', { code: err.code }));
  if (err instanceof HttpError && err.status === 429) return next(new HttpError(429, err.message, { ...err.details, code: 'too_many_tries' }));
  next(err);
};
business.use(toHttp);
