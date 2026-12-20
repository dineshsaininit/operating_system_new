import type { RoleId } from '../types/index.js';

/**
 * Sign-in usernames, shared by the backend (credentials, sign-in) and the frontend (mock sign-in, demo list).
 * Short and named by job, never by person. Accounts created later (approved access requests) fall back to
 * their user id in lower case, e.g. `u-13`.
 */
export const ACCOUNT_USERNAMES: Readonly<Record<string, string>> = {
  'U-01': 'dmc',
  'U-02': 'pa',
  'U-03': 'office-admin',
  'U-04': 'reception',
  'U-05': 'ae-ward3',
  'U-06': 'ee-roads',
  'U-07': 'pm-coord',
  'U-08': 'sysadmin',
  'U-09': 'support',
  'U-10': 'auditor',
  'U-11': 'private',
  'U-12': 'je-ward1',
  // Staff of the owner's private businesses (ROLE-14). They sign in to the private app only.
  'U-13': 'civil-manager',
  'U-14': 'billboard-firm',
  'U-15': 'accountant',
  'U-16': 'ca',
};

/** Roles that get a private session: the owner, and the staff of the owner's private businesses. */
export const PRIVATE_ROLES: readonly RoleId[] = ['ROLE-11', 'ROLE-14'];
export const isPrivateRole = (role: RoleId | undefined): boolean => !!role && PRIVATE_ROLES.includes(role);

export const usernameOf = (u: { id: string }): string => ACCOUNT_USERNAMES[u.id] ?? u.id.toLowerCase();

/** Lower-case and trim what was typed. Anything longer than 64 characters cannot be a username. */
export const normalizeUsername = (raw: unknown): string => (typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 64) : '');
