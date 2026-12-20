/**
 * Building blocks for the officer's screens: translated text, locale-aware times and the screen states
 * (loading, empty, offline, error with last-good data, pending). Sizes use rem so 200 % text scales cleanly.
 */
import type { ReactNode } from 'react';
import { AlertTriangle, Loader2, RefreshCw, WifiOff, Inbox, type LucideIcon } from 'lucide-react';
import { useApp } from '@/store/AppContext';
import { fill, type StringKey } from '@/i18n/strings';
import { USE_MOCK } from '@/services/http';
import { cn } from '@/lib/utils';
import type { Lang } from '@/types';

const LOCALE: Record<Lang, string> = { en: 'en-IN', mr: 'mr-IN', hi: 'hi-IN' };

export function useT() {
  const { t, lang } = useApp();
  return { t, lang, f: (k: StringKey, vars: Record<string, string | number>) => fill(t(k), vars) };
}

/** Dates in the reader's language with Latin digits (as used in office correspondence). */
export function fmtWhen(iso: string | undefined, lang: Lang, opts: { date?: boolean; time?: boolean; weekday?: boolean } = { date: true, time: true }): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(+d)) return '—';
  const o: Intl.DateTimeFormatOptions = { numberingSystem: 'latn' };
  if (opts.weekday) o.weekday = 'short';
  if (opts.date !== false) { o.day = 'numeric'; o.month = 'short'; }
  if (opts.time !== false) { o.hour = '2-digit'; o.minute = '2-digit'; o.hour12 = false; }
  return new Intl.DateTimeFormat(LOCALE[lang], o).format(d);
}
export const fmtClock = (iso: string | Date | null | undefined, lang: Lang) => (iso ? fmtWhen(typeof iso === 'string' ? iso : iso.toISOString(), lang, { date: false, time: true }) : '—');

/** "Updated 10:42" or, when the last refresh failed, "Could not update. Showing information from 10:42." */
export function LastUpdated({ at, error, onRetry, className }: { at: Date | null; error?: Error | null; onRetry?: () => void; className?: string }) {
  const { t, f, lang } = useT();
  const { online } = useApp();
  const stale = !!error || !online;
  return (
    <p className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-sm', stale ? 'font-semibold text-warn' : 'text-muted', className)} role="status" aria-live="polite">
      {stale && <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />}
      <span>{at ? (stale ? f('errorStale', { time: fmtClock(at, lang) }) : f('updatedAt', { time: fmtClock(at, lang) })) : t('notUpdatedYet')}</span>
      {stale && onRetry && <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-semibold text-primary underline-offset-2 hover:underline"><RefreshCw className="h-4 w-4" aria-hidden />{t('tryAgain')}</button>}
    </p>
  );
}

export function LoadingBlock({ label }: { label?: string }) {
  const { t } = useT();
  return (
    <div className="flex min-h-32 items-center justify-center gap-3 p-6 text-base text-muted" role="status" aria-live="polite">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />{label ?? t('loading')}
    </div>
  );
}

/** First load failed: no data at all. Offline is called out separately from a server error. */
export function ErrorBlock({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const { t } = useT();
  const { online } = useApp();
  const offline = !online;
  const Icon = offline ? WifiOff : AlertTriangle;
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-5" role="alert">
      <p className="flex items-center gap-2 text-base font-semibold text-ink"><Icon className="h-5 w-5 shrink-0 text-warn" aria-hidden />{offline ? t('offlineTitle') : t('errorTitle')}</p>
      <p className="text-sm text-ink/80">{offline ? t('offlineBody') : error.message}</p>
      <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-2"><RefreshCw className="h-4 w-4" aria-hidden />{t('tryAgain')}</button>
    </div>
  );
}

export function EmptyBlock({ title, hint, icon: Icon = Inbox, action }: { title: string; hint?: ReactNode; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <Icon className="h-7 w-7 text-muted" aria-hidden />
      <p className="text-base font-semibold text-ink">{title}</p>
      {hint && <p className="max-w-md text-sm text-muted">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Banner shown on the new pages while running on the in-browser demo dataset (no server configured). */
export function DemoNote() {
  const { t } = useT();
  if (!USE_MOCK) return null;
  return <p className="rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-muted">{t('demoDataNote')}</p>;
}

/** Page title block: calm, large, no decoration. */
export function PageTitle({ title, subtitle, right }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {subtitle && <div className="mt-1 text-base text-muted">{subtitle}</div>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

/** Large tap target link-button styles (>= 44 px at 100 % text). */
export const tap = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-2';
export const tapPrimary = cn(tap, 'bg-primary text-white hover:brightness-110 disabled:opacity-50');
export const tapSecondary = cn(tap, 'border border-line bg-surface text-ink hover:bg-surface-2 disabled:opacity-50');
export const tapDanger = cn(tap, 'border border-danger/40 bg-surface text-danger hover:bg-red-500/10 disabled:opacity-50');
