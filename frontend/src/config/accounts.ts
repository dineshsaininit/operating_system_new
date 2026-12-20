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
};

export const usernameOf = (u: { id: string }): string => ACCOUNT_USERNAMES[u.id] ?? u.id.toLowerCase();

/** Lower-case and trim what was typed. Anything longer than 64 characters cannot be a username. */
export const normalizeUsername = (raw: unknown): string => (typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 64) : '');
