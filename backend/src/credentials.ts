/**
 * Password storage. Kept apart from every other store:
 *   - data/credentials.json    → one scrypt hash per username (mode 0600). Written only by `npm run set-password`.
 *   - data/demo-password.txt   → the generated demo password when DEMO_PASSWORD is not set (mode 0600, demo mode only).
 * Neither file is part of official.json or private.json, no route returns them, and a demo reset does not touch them.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 256;

/** scrypt cost: N=2^15, r=8, p=1 (about 32 MiB, tens of milliseconds per check). */
const COST = { N: 32768, r: 8, p: 1 };
const KEYLEN = 64;
const MAXMEM = 64 * 1024 * 1024;

export interface Credential { salt: string; hash: string; N: number; r: number; p: number; setAt: string }
interface CredentialFile { version: 1; accounts: Record<string, Credential> }

const credentialsPath = () => path.join(config.dataDir, 'credentials.json');
const demoPasswordPath = () => path.join(config.dataDir, 'demo-password.txt');

function derive(password: string, salt: Buffer, c: { N: number; r: number; p: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, KEYLEN, { N: c.N, r: c.r, p: c.p, maxmem: MAXMEM }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<Credential> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return { salt: salt.toString('hex'), hash: key.toString('hex'), ...COST, setAt: new Date().toISOString() };
}

/** Constant-time comparison of the derived key. */
export async function verifyPassword(password: string, c: Credential): Promise<boolean> {
  const expected = Buffer.from(c.hash, 'hex');
  const key = await derive(password, Buffer.from(c.salt, 'hex'), c);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Write a file only the server's own user can read, atomically. */
function writePrivateFile(file: string, content: string) {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, content, { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, file);
}

function tighten(file: string) {
  try { if ((statSync(file).mode & 0o077) !== 0) chmodSync(file, 0o600); } catch { /* best effort (e.g. Windows) */ }
}

// The server only reads this file; `npm run set-password` (another process) writes it. Re-read when it changes.
let cache: { file: string; mtimeMs: number; size: number; data: CredentialFile } | undefined;

function readFile(): CredentialFile {
  const file = credentialsPath();
  if (!existsSync(file)) { cache = undefined; return { version: 1, accounts: {} }; }
  const st = statSync(file);
  if (cache && cache.file === file && cache.mtimeMs === st.mtimeMs && cache.size === st.size) return cache.data;
  tighten(file);
  let data: CredentialFile;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<CredentialFile>;
    data = { version: 1, accounts: parsed && typeof parsed.accounts === 'object' && parsed.accounts ? parsed.accounts : {} };
  } catch (e) {
    // Fail closed: an unreadable file means nobody has a stored password, never that anyone gets in.
    console.warn(`[credentials] ${path.basename(file)} is unreadable (${(e as Error).message}); stored passwords are ignored until it is fixed`);
    data = { version: 1, accounts: {} };
  }
  cache = { file, mtimeMs: st.mtimeMs, size: st.size, data };
  return data;
}

export function storedCredential(username: string): Credential | undefined {
  const accounts = readFile().accounts;
  // Own keys only: a typed "__proto__" or "constructor" must not reach Object.prototype.
  const c = Object.prototype.hasOwnProperty.call(accounts, username) ? accounts[username] : undefined;
  return c && typeof c.hash === 'string' && typeof c.salt === 'string' ? c : undefined;
}

/** When this username's password was last set (sessions that started earlier are no longer valid). */
export const passwordSetAt = (username: string): string | undefined => storedCredential(username)?.setAt;

export function validatePassword(password: string): string | undefined {
  if (password.length < MIN_PASSWORD_LENGTH) return `The password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `The password must be at most ${MAX_PASSWORD_LENGTH} characters.`;
  return undefined;
}

/** Store a new password for `username`. Every session that user started before now stops working. */
export async function setPassword(username: string, password: string): Promise<void> {
  const problem = validatePassword(password);
  if (problem) throw new Error(problem);
  const cred = await hashPassword(password);
  const data = readFile();
  const next: CredentialFile = { version: 1, accounts: { ...data.accounts, [username]: cred } };
  writePrivateFile(credentialsPath(), `${JSON.stringify(next, null, 1)}\n`);
  cache = undefined;
}

// ───────────── Demo password (demo mode only) ─────────────
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no l, i, o, 0, 1: easy to read aloud and type on a phone

function readablePassword(): string {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${group()}-${group()}-${group()}`;
}

let demo: { password: string; source: 'env' | 'file' | 'generated' } | undefined;

/** The shared demo password: DEMO_PASSWORD, else the one kept in the data dir, else a new one written there. */
export function demoPassword(): { password: string; source: 'env' | 'file' | 'generated' } {
  if (demo) return demo;
  if (config.demoPassword) return (demo = { password: config.demoPassword, source: 'env' });
  const file = demoPasswordPath();
  if (existsSync(file)) {
    tighten(file);
    const saved = readFileSync(file, 'utf8').trim();
    if (saved) return (demo = { password: saved, source: 'file' });
  }
  const password = readablePassword();
  writePrivateFile(file, `${password}\n`);
  return (demo = { password, source: 'generated' });
}

let demoCredential: Promise<Credential> | undefined;
/** Hash of the demo password, made once per process with its own random salt. */
export const demoCredentialHash = () => (demoCredential ??= hashPassword(demoPassword().password));

let dummy: Promise<Credential> | undefined;
/** A hash nobody knows the password for: checked when there is no account, so every failure costs the same time. */
export const dummyCredential = () => (dummy ??= hashPassword(randomBytes(24).toString('hex')));

/** Test hook: forget the per-process demo password and caches. */
export function resetCredentialCaches() { demo = undefined; demoCredential = undefined; cache = undefined; }
