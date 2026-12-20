/**
 * Private Wealth & Life OS (SCR-46–53) — a separate service.
 *  - Its own store (private.json) and its own session table: official tokens are not recognised here.
 *  - It never reads or writes official stores. The earlier Busy projection into the official calendar
 *    was removed (BOSS v2: no private calendar projection, including the demo Busy write).
 *  - Vault uploads are disabled: owner documents belong in a separate owner-controlled client (BOSS v2 V-series).
 * In production, run this router as its own process with its own identity provider and keys.
 */
import { Router } from 'express';
import type { Expense, FamilyEvent, Holding } from '../../../frontend/src/types/index.js';
import { attachPrivateSession, allowPrivate, PRIVATE_ROLE, PRIVATE_ROLES } from '../auth.js';
import { find } from '../domain.js';
import { fail, requireFields } from '../errors.js';
import { pdb, savePrivate } from '../store.js';
import { now, uid } from '../util.js';
import { business } from './business.js';

export const priv = Router();
priv.use(attachPrivateSession, allowPrivate(...PRIVATE_ROLES));
// The businesses save their own changes, and only when a change succeeds.
priv.use('/business', business);
// Everything below is the owner's own: holdings, loans, vault, family and expenses. Business staff never get here.
priv.use(allowPrivate(PRIVATE_ROLE));
// Persist the private store after every mutating request.
priv.use((req, res, next) => { res.on('finish', () => { if (req.method !== 'GET' && res.statusCode < 500) savePrivate(); }); next(); });

const p = () => pdb();

priv.get('/dashboard', (_req, res) => { res.json({ dues: p().privateDues, holdings: p().holdings, liabilities: p().liabilities }); });

const HOLDING_KINDS = ['Equity', 'Mutual fund', 'Deposit', 'PF', 'Bond', 'Gold', 'Bank'];
priv.get('/holdings', (_req, res) => { res.json(p().holdings); });
priv.post('/holdings', (req, res) => {
  requireFields(req.body, 'name', 'kind', 'owner');
  const b = req.body as Omit<Holding, 'id'>;
  if (!HOLDING_KINDS.includes(b.kind)) fail(422, 'Invalid kind', { kind: HOLDING_KINDS.join(', ') });
  const value = Number(b.value);
  if (!Number.isFinite(value) || value < 0) fail(422, 'value must be a non-negative number', { value: 'Number ≥ 0' });
  const h: Holding = { id: uid('H'), name: String(b.name), kind: b.kind, owner: String(b.owner), value, asOf: b.asOf || now() };
  p().holdings.push(h);
  res.status(201).json(h);
});

priv.get('/liabilities', (_req, res) => { res.json({ loans: p().liabilities, policies: p().policies }); });

// Read-only folder list, used by the Document vault screen (SCR-50). There is no upload route.
priv.get('/vault', (_req, res) => { res.json(p().vault); });

priv.get('/family-events', (_req, res) => { res.json(p().familyEvents); });
priv.post('/family-events', (req, res) => {
  requireFields(req.body, 'title', 'start', 'end');
  const b = req.body as Omit<FamilyEvent, 'id'>;
  if (isNaN(+new Date(b.start)) || isNaN(+new Date(b.end)) || new Date(b.end) <= new Date(b.start)) fail(422, 'start/end must be ISO-8601 and end after start');
  const fe: FamilyEvent = { id: uid('FE'), title: String(b.title), start: b.start, end: b.end, blockWork: !!b.blockWork, who: String(b.who || 'Self') };
  p().familyEvents.push(fe);
  res.status(201).json(fe);
});
priv.post('/family-events/:id/toggle-block', (req, res) => {
  const fe = find(p().familyEvents, req.params.id, 'Event');
  fe.blockWork = !fe.blockWork;
  res.json(fe);
});

priv.get('/expenses', (_req, res) => { res.json(p().expenses); });
priv.post('/expenses', (req, res) => {
  requireFields(req.body, 'date', 'category');
  const b = req.body as Omit<Expense, 'id'>;
  const amount = Number(b.amount);
  if (!Number.isFinite(amount) || amount <= 0) fail(422, 'amount must be a positive number', { amount: 'Number > 0' });
  const e: Expense = { id: uid('EX'), date: b.date, category: String(b.category), amount, note: String(b.note ?? '') };
  p().expenses.unshift(e);
  res.status(201).json(e);
});

priv.get('/compliance', (_req, res) => { res.json(p().compliance); });
