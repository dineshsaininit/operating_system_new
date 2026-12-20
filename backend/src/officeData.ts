/**
 * Safe defaults for the collections added for the officer's screens, so an official.json written before they
 * existed loads without a migration. Missing collections start empty (no demo data is injected into an existing
 * store); `npm run seed` loads the synthetic demo notices.
 */
import type { Request } from 'express';
import { officerScope } from './domain.js';
import { db, type StoredNotification } from './store.js';

export function officeData() {
  const d = db();
  d.cityNotices ??= [];
  d.noticeSources ??= [];
  d.caseActions ??= [];
  return d;
}

/** A notification that officers only see when the case is inside their ward / department. */
export type ScopedNotification = StoredNotification & { taskRef?: string };

export function scopedNotification<T extends object>(n: T, taskRef: string): T {
  return { ...n, taskRef };
}

/** Officers: hide notifications about cases outside their scope. Other roles: unchanged. */
export function notificationInScope(req: Request) {
  const scope = officerScope(req);
  if (!scope) return () => true;
  return (n: ScopedNotification) => {
    if (!n.taskRef) return true;
    const t = db().tasks.find((x) => x.id === n.taskRef);
    return !!t && scope(t);
  };
}
