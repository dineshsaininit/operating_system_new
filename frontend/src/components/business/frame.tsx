/**
 * Pieces every private business page uses: hidden money and names, the company picker, tabs, page states
 * and lists that turn into cards on phones. Built from the same tokens and clay classes as the rest of the app.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Building2, Eye, EyeOff, Loader2, RefreshCw, X, Inbox, Clock, type LucideIcon } from 'lucide-react';
import { money } from '@/shared/business/rules';
import { businessApi, errorCode } from '@/services/businessApi';
import { tapPrimary, tapSecondary } from '@/components/officer';
import { InfoNote } from '@/components/ui';
import { SkyBand } from '@/components/Sky';
import { cn } from '@/lib/utils';
import { fmtClockTime, useBiz, useBT } from './context';

// ───────────── Hidden amounts and names ─────────────
const MASK = '••••';
export function Money({ value, currency = 'INR', className, strong }: { value: number | null | undefined; currency?: string; className?: string; strong?: boolean }) {
  const { hidden } = useBiz();
  const { t } = useBT();
  if (value === null || value === undefined) return <span className={className}>—</span>;
  if (hidden) return <span className={cn('tabular-nums', className)} aria-label={t('hidden')}>{MASK}</span>;
  return <span className={cn('whitespace-normal break-words tabular-nums', strong && 'font-semibold', className)}>{money(value, currency)}</span>;
}
/** A private name: a customer, vendor, tenant, landlord, person or asset. */
export function Secret({ children, className }: { children: ReactNode; className?: string }) {
  const { hidden } = useBiz();
  const { t } = useBT();
  if (hidden) return <span className={className} aria-label={t('hidden')}>{MASK}</span>;
  return <span className={cn('break-words', className)}>{children}</span>;
}

export function ConcealButton({ className }: { className?: string }) {
  const { hidden, hide } = useBiz();
  const { t } = useBT();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" onClick={() => (hidden ? setAsking(true) : hide())} aria-pressed={hidden}
        className={cn(tapPrimary, 'w-full sm:w-auto', className)}>
        {hidden ? <Eye className="h-5 w-5" aria-hidden /> : <EyeOff className="h-5 w-5" aria-hidden />}
        {hidden ? t('showAll') : t('hideAll')}
      </button>
      <RevealDialog open={asking} onClose={() => setAsking(false)} />
    </>
  );
}

function RevealDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { unhide } = useBiz();
  const { t, err } = useBT();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!open) { setPassword(''); setError(''); } }, [open]);
  const submit = async () => {
    setBusy(true); setError('');
    try { await businessApi.reveal(password); setPassword(''); unhide(); onClose(); } catch (e) { setPassword(''); setError(err(errorCode(e))); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('showAll')}
      footer={<>
        <button type="button" className={tapSecondary} onClick={onClose}><X className="h-4 w-4" aria-hidden />{t('cancel')}</button>
        <button type="button" className={tapPrimary} disabled={busy || !password} onClick={submit}>{busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}{t('show')}</button>
      </>}>
      <form onSubmit={(e) => { e.preventDefault(); if (password) submit(); }}>
        <p className="mb-3 text-base text-ink/90">{t('revealBody')}</p>
        <label htmlFor="biz-reveal" className="mb-1.5 block text-sm font-semibold">{t('password')}</label>
        <input id="biz-reveal" type="password" className="input h-12 text-base" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus maxLength={256} />
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-base font-medium text-danger">{error}</p>}
      </form>
    </Sheet>
  );
}

// ───────────── Dialog with a 44 px close button ─────────────
export function Sheet({ open, onClose, title, subtitle, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const { t } = useBT();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => { window.removeEventListener('keydown', h); before?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
        className={cn('flex max-h-[94vh] w-full flex-col rounded-t-2xl border border-line bg-surface shadow-lift sm:rounded-2xl', wide ? 'max-w-2xl' : 'max-w-lg')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3">
          <div className="min-w-0 pt-2">
            <h2 className="break-words text-lg font-semibold text-ink">{title}</h2>
            {subtitle && <div className="mt-0.5 break-words text-sm text-muted">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-ink"><X className="h-5 w-5" aria-hidden />{t('close')}</button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface-2/50 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ───────────── Page frame ─────────────
export function BizTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <SkyBand className="mb-5">
      <h1 className="break-words text-3xl font-bold leading-tight text-ink">{title}</h1>
      <p className="mt-1 text-base text-muted">{subtitle}</p>
      <div className="mt-4"><ConcealButton /></div>
    </SkyBand>
  );
}

export function CompanyPicker({ companies, value, onChange, extra }: { companies: { id: string; name: string }[]; value: string | null; onChange: (id: string) => void; extra?: ReactNode }) {
  const { t } = useBT();
  return (
    <fieldset className="mb-4">
      <legend className="mb-2 text-sm font-semibold text-muted">{t('chooseCompany')}</legend>
      <div className="flex flex-wrap gap-2">
        {companies.map((c) => (
          <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(c.id)}
            className={cn('inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border px-4 py-2 text-left text-base font-semibold transition', value === c.id ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink hover:border-primary/50')}>
            <Building2 className="h-4 w-4 shrink-0" aria-hidden /><span className="break-words">{c.name}</span>
          </button>
        ))}
        {extra}
      </div>
    </fieldset>
  );
}

/** Stays in view while scrolling, so the company being looked at is never in doubt. */
export function CompanyBar({ name, right }: { name: string; right?: ReactNode }) {
  const { t } = useBT();
  return (
    <div className="sticky z-10 -mx-1 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2 shadow-card" style={{ top: 'calc(var(--priv-header, 0px) + 0.5rem)' }} role="status">
      <p className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 text-base"><Building2 className="h-4 w-4 shrink-0 text-priv" aria-hidden /><span className="text-muted">{t('selectedCompany')}:</span> <strong className="min-w-0 max-w-full break-words">{name}</strong></p>
      {right}
    </div>
  );
}

export function TabBar<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; icon: LucideIcon }[] }) {
  return (
    <div className="mb-5 flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1 ring-1 ring-inset ring-line" role="tablist">
      {items.map((it) => (
        <button key={it.value} type="button" role="tab" aria-selected={value === it.value} onClick={() => onChange(it.value)}
          className={cn('inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition', value === it.value ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink')}>
          <it.icon className="h-4 w-4" aria-hidden />{it.label}
        </button>
      ))}
    </div>
  );
}

/** Last update time, stale warning, loading and error, in one line above the figures. */
export function DataStatus({ loading, error, loadedAt, stale, onRetry, hasData }: { loading: boolean; error: string | null; loadedAt: Date | null; stale: boolean; onRetry: () => void; hasData: boolean }) {
  const { t, err, lang } = useBT();
  if (error) return (
    <div className="mb-4 flex flex-col items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-4" role="alert">
      <p className="flex items-center gap-2 text-base font-semibold text-ink"><AlertTriangle className="h-5 w-5 shrink-0 text-warn" aria-hidden />{t('errorTitle')}</p>
      <p className="text-sm text-ink/85">{err(error)} {t('figuresCleared')}</p>
      <button type="button" onClick={onRetry} className={tapSecondary}><RefreshCw className="h-4 w-4" aria-hidden />{t('tryAgain')}</button>
    </div>
  );
  if (loading && !hasData) return <p className="mb-4 flex min-h-11 items-center gap-2 text-base text-muted" role="status"><Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />{t('loading')}</p>;
  if (!loadedAt) return null;
  return (
    <p className={cn('mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm', stale ? 'font-semibold text-warn' : 'text-muted')} role="status" aria-live="polite">
      {stale ? <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> : <Clock className="h-4 w-4 shrink-0" aria-hidden />}
      <span>{stale ? t('staleNote', { time: fmtClockTime(loadedAt, lang) }) : t('updatedAt', { time: fmtClockTime(loadedAt, lang) })}</span>
      {loading && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-label={t('loading')} />}
      <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-semibold text-primary hover:underline"><RefreshCw className="h-4 w-4" aria-hidden />{t('refresh')}</button>
    </p>
  );
}

export function Empty({ text, icon: Icon = Inbox, action }: { text?: string; icon?: LucideIcon; action?: ReactNode }) {
  const { t } = useBT();
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <Icon className="h-7 w-7 text-muted" aria-hidden />
      <p className="text-base text-muted">{text ?? t('empty')}</p>
      {action}
    </div>
  );
}

/** Fills a translated sentence such as "Due = invoice {a} − paid {p}" with pieces like <Money/>, so hidden amounts stay hidden. */
export function Fill({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return <>{text.split(/(\{\w+\})/).map((bit, i) => { const m = /^\{(\w+)\}$/.exec(bit); return <span key={i}>{m ? parts[m[1]] ?? '' : bit}</span>; })}</>;
}

// ───────────── Figures and lists ─────────────
export function Figure({ label, value, currency, note, tone }: { label: string; value: number | null | undefined; currency?: string; note?: ReactNode; tone?: 'red' | 'amber' | 'green' }) {
  return (
    <div className={cn('card p-4', tone === 'red' && 'border-red-500/40', tone === 'amber' && 'border-amber-500/40')}>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className={cn('mt-1 text-xl font-bold text-ink', tone === 'red' && 'text-danger', tone === 'green' && 'text-ok')}><Money value={value} currency={currency} /></p>
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
    </div>
  );
}
export function Figures({ children }: { children: ReactNode }) {
  return <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.5rem),1fr))] gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

type PillTone = 'gray' | 'green' | 'amber' | 'red' | 'blue';
const PILL: Record<PillTone, string> = {
  gray: 'bg-slate-500/10 text-ink ring-slate-500/25', green: 'bg-green-500/10 text-ok ring-green-500/30', amber: 'bg-amber-500/10 text-warn ring-amber-500/30',
  red: 'bg-red-500/10 text-danger ring-red-500/30', blue: 'bg-primary/10 text-primary ring-primary/25',
};
/** A status always carries its word; colour only repeats it. */
export function Pill({ tone = 'gray', children, icon: Icon }: { tone?: PillTone; children: ReactNode; icon?: LucideIcon }) {
  return <span className={cn('badge inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold ring-1 ring-inset', PILL[tone])}>{Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />}<span className="break-words">{children}</span></span>;
}

export function Note({ children, tone = 'gray', icon }: { children: ReactNode; tone?: 'blue' | 'amber' | 'red' | 'purple' | 'gray'; icon?: LucideIcon }) {
  return <div className="mb-4 text-sm [&_div]:text-sm"><InfoNote tone={tone} icon={icon ?? (tone === 'red' || tone === 'amber' ? AlertTriangle : undefined)}>{children}</InfoNote></div>;
}

/** One record as a card: title, small facts, figures and the buttons that this person may use. */
export function Item({ title, badges, meta, children, actions }: { title: ReactNode; badges?: ReactNode; meta?: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="border-b border-line px-4 py-4 last:border-b-0 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-base font-semibold text-ink">{title}</h3>
        {badges && <div className="flex flex-wrap gap-1.5">{badges}</div>}
      </div>
      {meta && <div className="mt-1 break-words text-sm text-muted">{meta}</div>}
      {children && <div className="mt-3">{children}</div>}
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 min-[420px]:grid-cols-2 lg:grid-cols-4">
      {items.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-sm text-muted">{k}</dt><dd className="break-words text-base font-semibold text-ink">{v}</dd></div>)}
    </dl>
  );
}
export function Section({ title, icon: Icon, action, children }: { title: string; icon?: LucideIcon; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card mb-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="flex min-w-0 items-center gap-2 font-sans text-base font-semibold text-ink">{Icon && <Icon className="h-5 w-5 shrink-0 text-priv" aria-hidden />}<span className="break-words">{title}</span></h2>
        {action && <div className="flex flex-wrap gap-2">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export interface Col<R> { h: string; cell: (r: R) => ReactNode; num?: boolean }
/** A table on wide screens; each row becomes a small card on phones and at large text. */
export function RespTable<R>({ rows, cols, rowKey, caption }: { rows: R[]; cols: Col<R>[]; rowKey: (r: R) => string; caption?: string }) {
  return (
    <>
      <table className="table-base hidden xl:table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead><tr>{cols.map((c) => <th key={c.h} scope="col" className={c.num ? 'text-right' : undefined}>{c.h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={rowKey(r)}>{cols.map((c) => <td key={c.h} className={c.num ? 'text-right tabular-nums' : undefined}>{c.cell(r)}</td>)}</tr>)}</tbody>
      </table>
      <ul className="divide-y divide-line xl:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} className="px-4 py-3">
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1 min-[420px]:grid-cols-2">
              {cols.map((c) => <div key={c.h} className="min-w-0"><dt className="text-sm text-muted">{c.h}</dt><dd className="break-words text-base text-ink">{c.cell(r)}</dd></div>)}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
