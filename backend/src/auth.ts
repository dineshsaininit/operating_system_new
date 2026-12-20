/**
 * Identity, sessions and RBAC (SEC-FR-003, NFR-029).
 * The UI hides buttons by role, but that is UX only: every route below declares the roles it allows.
 *
 * Sign-in is username + password. The role always comes from the user record, never from the client.
 * Passwords live in credentials.ts (separate file, scrypt); this module never stores or logs one.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { RoleId, User } from '../../frontend/src/types/index.js';
import { ACCOUNT_USERNAMES, PRIVATE_ROLES, isPrivateRole, normalizeUsername, usernameOf } from '../../frontend/src/config/accounts.js';
import { audit, type Actor } from './audit.js';
import { config } from './config.js';
import { demoCredentialHash, dummyCredential, passwordSetAt, storedCredential, verifyPassword, type Credential } from './credentials.js';
import { HttpError, fail } from './errors.js';
import { db, pdb, save, savePrivate, type StoredSession } from './store.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request { session?: StoredSession }
  }
}

export const COOKIE = 'aasiom_sid';
export const PRIVATE_ROLE: RoleId = 'ROLE-11';
export { PRIVATE_ROLES, isPrivateRole };

/** Role groups mirroring src/config/navigation.ts. */
export const R = {
  EXEC: ['ROLE-01'] as RoleId[],
  PA: ['ROLE-02'] as RoleId[],
  EXEC_PA: ['ROLE-01', 'ROLE-02'] as RoleId[],
  OFFICERS: ['ROLE-05', 'ROLE-06'] as RoleId[],
  OFFICIAL: ['ROLE-01', 'ROLE-02', 'ROLE-03', 'ROLE-04', 'ROLE-05', 'ROLE-06', 'ROLE-07', 'ROLE-08', 'ROLE-09', 'ROLE-10'] as RoleId[],
};

export const actorOf = (req: Request): Actor => req.session ? { name: req.session.user.name, role: req.session.user.role } : { name: 'anonymous', role: 'ROLE-12' };
export const roleOf = (req: Request): RoleId => req.session?.user.role ?? 'ROLE-12';

function tokenFrom(req: Request): string | undefined {
  const h = req.headers.authorization;
  if (h?.startsWith('Bearer ')) return h.slice(7).trim();
  return req.cookies?.[COOKIE];
}

function lookup(table: Record<string, StoredSession>, token: string | undefined): StoredSession | undefined {
  if (!token) return undefined;
  const s = Object.prototype.hasOwnProperty.call(table, token) ? table[token] : undefined;
  if (!s) return undefined;
  if (new Date(s.expiresAt) < new Date()) { delete table[token]; return undefined; }
  // A password set after this session started ends it (also when set from another process).
  const changed = passwordSetAt(usernameOf(s.user));
  if (changed && changed > s.signedInAt) { delete table[token]; return undefined; }
  return s;
}

/** Attaches the session if a valid official token is present. Does not reject. */
export const attachSession: RequestHandler = (req, _res, next) => {
  req.session = lookup(db().sessions, tokenFrom(req));
  next();
};

/** Attaches a session from the private store only (used by the /private service). */
export const attachPrivateSession: RequestHandler = (req, _res, next) => {
  req.session = lookup(pdb().sessions, tokenFrom(req));
  next();
};

/** Route guard: 401 without a session, 403 (audited) for a role outside `roles`. */
export function allow(...roles: RoleId[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.session) fail(401, 'Session expired — please sign in again');
    if (!roles.includes(req.session.user.role)) {
      audit(actorOf(req), 'access.denied', `${req.method} ${req.baseUrl}${req.path}`, 'denied');
      save();
      fail(403, 'You are not permitted to do this');
    }
    next();
  };
}

/** Route guard for the private service. A refusal goes to the private log, never to the official ledger. */
export function allowPrivate(...roles: RoleId[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.session) fail(401, 'Session expired — please sign in again');
    if (!roles.includes(req.session.user.role)) { privateLog('access.denied', 'denied'); fail(403, 'You are not permitted to do this'); }
    next();
  };
}

/** Inline check inside a handler (for rules that depend on the record, e.g. RES documents). */
export function deny(req: Request, object: string, message = 'You are not permitted to do this'): never {
  audit(actorOf(req), 'access.denied', object, 'denied');
  save();
  fail(403, message);
}

function createSession(user: User, deviceName: string): StoredSession {
  const official = !isPrivateRole(user.role);
  const token = randomBytes(32).toString('hex');
  const t = new Date();
  const session: StoredSession = {
    user: { ...user, lastSignIn: t.toISOString() },
    token,
    deviceName,
    signedInAt: t.toISOString(),
    lastSeenAt: t.toISOString(),
    expiresAt: new Date(t.getTime() + config.sessionTtlHours * 3600_000).toISOString(),
  };
  user.lastSignIn = t.toISOString();
  if (official) db().sessions[token] = session;
  else { pdb().sessions[token] = session; savePrivate(); }
  return session;
}

export function destroySession(token: string | undefined) {
  if (!token) return;
  if (Object.prototype.hasOwnProperty.call(db().sessions, token)) delete db().sessions[token];
  if (Object.prototype.hasOwnProperty.call(pdb().sessions, token)) { delete pdb().sessions[token]; savePrivate(); }
}

export const tokenOf = tokenFrom;

// ───────────── Failed-attempt limits ─────────────
interface Counter { failures: number[]; lockedUntil: number }
const byUsername = new Map<string, Counter>();
const byClient = new Map<string, Counter>();

function remainingLock(map: Map<string, Counter>, key: string, t: number): number {
  const c = map.get(key);
  return c && c.lockedUntil > t ? c.lockedUntil - t : 0;
}

/** Count one failure; returns true when this failure starts a lockout. */
function countFailure(map: Map<string, Counter>, key: string, max: number, t: number): boolean {
  if (map.size > 10_000) for (const [k, c] of map) if (c.lockedUntil <= t && !c.failures.some((f) => f > t - config.signIn.windowSeconds * 1000)) map.delete(k);
  const c = map.get(key) ?? { failures: [], lockedUntil: 0 };
  c.failures = [...c.failures.filter((f) => f > t - config.signIn.windowSeconds * 1000), t];
  map.set(key, c);
  if (c.failures.length >= max) { c.lockedUntil = t + config.signIn.lockSeconds * 1000; c.failures = []; return true; }
  return false;
}

const byReveal = new Map<string, Counter>();

/** Test hook. */
export function resetSignInLimits() { byUsername.clear(); byClient.clear(); byReveal.clear(); }

function lockedOut(res: Response, ms: number): never {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  const minutes = Math.ceil(seconds / 60);
  res.setHeader('Retry-After', String(seconds));
  throw new HttpError(429, `Too many failed sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`, { retryAfterSeconds: String(seconds) });
}

// ───────────── Sign-in audit ─────────────
/**
 * Official accounts are audited in the official ledger. The private account (ROLE-11) is a separate environment
 * (ARC-04), so its events go to a private log file instead. Neither ever contains a password, and a username is
 * recorded only when it belongs to a real account.
 */
/** The private log: no names and no objects, and never the official ledger. */
export function privateLog(action: string, result: 'ok' | 'denied') {
  try {
    mkdirSync(config.dataDir, { recursive: true });
    appendFileSync(path.join(config.dataDir, 'private-signins.log'), `${JSON.stringify({ at: new Date().toISOString(), action, result })}\n`, { mode: 0o600 });
  } catch { /* best effort */ }
}

function recordAuth(user: User | undefined, action: string, object: string, result: 'ok' | 'denied') {
  if (isPrivateRole(user?.role)) { privateLog(action, result); return; }
  audit(user ? { name: user.name, role: user.role } : { name: 'anonymous', role: 'ROLE-12' }, action, object, result);
}

/** Demo mode: every seeded synthetic account shares the demo password, unless it has its own stored password. */
async function credentialFor(user: User | undefined, username: string): Promise<Credential | undefined> {
  const own = storedCredential(username);
  if (own) return own;
  if (config.demoMode && user && ACCOUNT_USERNAMES[user.id] === username) return demoCredentialHash();
  return undefined;
}

function deviceLabel(req: Request): string {
  const given = typeof req.body?.deviceName === 'string' ? req.body.deviceName.trim().slice(0, 80) : '';
  if (given) return given;
  return /Mobi|Android|iPhone/i.test(req.headers['user-agent'] ?? '') ? 'Phone browser' : 'Desktop browser';
}

export const BAD_CREDENTIALS = 'The username or password is not correct.';

/**
 * Username + password sign-in. Unknown user, wrong password, deactivated user and "no password set" all
 * give the same 401 after the same single scrypt check.
 */
export async function signInWithPassword(req: Request, res: Response): Promise<StoredSession> {
  const username = normalizeUsername(req.body?.username);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password) fail(422, 'Enter your username and password.', { ...(!username ? { username: 'Required' } : {}), ...(!password ? { password: 'Required' } : {}) });
  if (password.length > 1024) fail(401, BAD_CREDENTIALS);

  const t = Date.now();
  const client = req.ip ?? 'unknown';
  const locked = Math.max(remainingLock(byClient, client, t), remainingLock(byUsername, username, t));
  if (locked) lockedOut(res, locked);

  const user = db().users.find((u) => usernameOf(u) === username);
  const cred = await credentialFor(user, username);
  const match = await verifyPassword(password, cred ?? (await dummyCredential()));
  const ok = match && !!cred && !!user && user.status === 'active';

  // Guesses sent in parallel all pass the first check, so look again once the password work is done.
  const lockedMeanwhile = Math.max(remainingLock(byClient, client, t), remainingLock(byUsername, username, t));
  if (lockedMeanwhile) lockedOut(res, lockedMeanwhile);

  if (!ok) {
    const object = user ? `account ${username}` : 'unknown account';
    recordAuth(user, 'auth.sign_in_failed', object, 'denied');
    const userLocked = countFailure(byUsername, username, config.signIn.maxFailuresPerUser, t);
    const clientLocked = countFailure(byClient, client, config.signIn.maxFailuresPerClient, t);
    if (userLocked) recordAuth(user, 'auth.lockout', object, 'denied');
    if (clientLocked) recordAuth(undefined, 'auth.lockout', 'client address', 'denied');
    if (userLocked || clientLocked) lockedOut(res, config.signIn.lockSeconds * 1000);
    fail(401, BAD_CREDENTIALS);
  }

  byUsername.delete(username);
  destroySession(tokenFrom(req)); // a fresh token on every sign-in; the old one stops working
  const deviceName = deviceLabel(req);
  const s = createSession(user, deviceName);
  recordAuth(user, 'auth.sign_in', deviceName, 'ok');
  return s;
}

/**
 * A fresh password check for someone already signed in to the private app, before hidden amounts show again.
 * The same password check and the same kind of lockout as sign-in. True when the password is right.
 */
export async function checkOwnPassword(req: Request, res: Response): Promise<boolean> {
  const user = req.session!.user, username = usernameOf(user), t = Date.now();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const locked = remainingLock(byReveal, user.id, t);
  if (locked) lockedOut(res, locked);
  const current = db().users.find((u) => u.id === user.id);
  const cred = password && password.length <= 1024 ? await credentialFor(current, username) : undefined;
  const ok = (await verifyPassword(password || '-', cred ?? (await dummyCredential()))) && !!cred && current?.status === 'active';
  const lockedMeanwhile = remainingLock(byReveal, user.id, t);
  if (lockedMeanwhile) lockedOut(res, lockedMeanwhile);
  if (ok) { byReveal.delete(user.id); privateLog('auth.reveal', 'ok'); return true; }
  privateLog('auth.reveal_failed', 'denied');
  if (countFailure(byReveal, user.id, config.signIn.maxFailuresPerUser, t)) { privateLog('auth.lockout', 'denied'); lockedOut(res, config.signIn.lockSeconds * 1000); }
  return false;
}

/** Demo mode: the seeded accounts that can sign in, by job title. Usernames and titles only, nothing else. */
export function demoAccountList(): { username: string; post: string; role: RoleId }[] {
  return db().users
    .filter((u) => u.status === 'active' && ACCOUNT_USERNAMES[u.id])
    .map((u) => ({ username: ACCOUNT_USERNAMES[u.id], post: u.post, role: u.role }));
}

/** Secure cookie: forced by COOKIE_SECURE, else follows the request in demo mode and is always on outside it. */
export function cookieSecure(req: Request): boolean {
  if (config.cookieSecure !== 'auto') return config.cookieSecure;
  return config.demoMode ? req.secure : true;
}
