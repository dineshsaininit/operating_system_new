/**
 * State shared by the private business pages: who is signed in (from /me), the company chosen on each page
 * (kept in memory only), whether amounts and names are hidden, and the data loader that drops late answers.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/store/AppContext';
import { bus } from '@/services/bus';
import { businessApi, errorCode, type MeData } from '@/services/businessApi';
import { ui, errText, label, pick, ACTION_TEXT, FIELD_TEXT, type UiKey, type LabelGroup, type ActionName, type FieldKey } from '@/i18n/businessStrings';
import type { Area, Duty } from '@/shared/business/types';
import type { Lang } from '@/types';

export type Page = 'business' | 'property' | 'books';

interface BizState {
  me: MeData | null;
  meError: string | null;
  reloadMe: () => void;
  duty: Duty | null;
  selected: Record<Page, string | null>;
  select: (page: Page, entity: string | null) => void;
  hidden: boolean;
  hide: () => void;
  unhide: () => void;
}
const Ctx = createContext<BizState | null>(null);

export function BizProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeData | null>(null);
  const [meError, setMeError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<Page, string | null>>({ business: null, property: null, books: null });
  const [hidden, setHidden] = useState(false);
  const seq = useRef(0);

  const reloadMe = useCallback(() => {
    const mine = ++seq.current;
    businessApi.me().then((m) => { if (mine === seq.current) { setMe(m); setMeError(null); } })
      .catch((e) => { if (mine === seq.current) { setMe(null); setMeError(errorCode(e)); } });
  }, []);
  useEffect(() => { reloadMe(); }, [reloadMe]);
  // Access can change after an owner action; /me is read again with every change.
  useEffect(() => bus.subscribe(reloadMe), [reloadMe]);

  // A screen sent to the background comes back hidden.
  useEffect(() => {
    const away = () => { if (document.visibilityState === 'hidden') setHidden(true); };
    document.addEventListener('visibilitychange', away);
    window.addEventListener('pagehide', away);
    return () => { document.removeEventListener('visibilitychange', away); window.removeEventListener('pagehide', away); };
  }, []);

  const value = useMemo<BizState>(() => ({
    me, meError, reloadMe, duty: me?.person.duty ?? null, selected,
    select: (page, entity) => setSelected((s) => ({ ...s, [page]: entity })),
    hidden, hide: () => setHidden(true), unhide: () => setHidden(false),
  }), [me, meError, reloadMe, selected, hidden]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBiz() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useBiz outside BizProvider');
  return c;
}

/** Companies the signed-in person can open on a page. */
export function companiesFor(me: MeData | null, page: Page) {
  const want: Area[] = page === 'business' ? ['civil', 'billboard'] : page === 'property' ? ['property'] : ['books'];
  return (me?.companies ?? []).filter((c) => c.areas.some((a) => want.includes(a)));
}

const LOCALE: Record<Lang, string> = { en: 'en-IN', mr: 'mr-IN', hi: 'hi-IN' };
/** A YYYY-MM-DD date in the reader's language, Latin digits. */
export function fmtDay(d: string | undefined | null, lang: Lang): string {
  if (!d) return '—';
  const x = new Date(`${d.slice(0, 10)}T00:00:00Z`);
  if (isNaN(+x)) return d;
  return new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC', numberingSystem: 'latn' }).format(x);
}
export function fmtMonth(p: string, lang: Lang): string {
  const x = new Date(`${p}-01T00:00:00Z`);
  return isNaN(+x) ? p : new Intl.DateTimeFormat(LOCALE[lang], { month: 'long', year: 'numeric', timeZone: 'UTC', numberingSystem: 'latn' }).format(x);
}
export function fmtClockTime(iso: string | Date | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const x = typeof iso === 'string' ? new Date(iso) : iso;
  return isNaN(+x) ? '—' : new Intl.DateTimeFormat(LOCALE[lang], { hour: '2-digit', minute: '2-digit', hour12: false, numberingSystem: 'latn' }).format(x);
}
export function fmtStamp(iso: string | undefined | null, lang: Lang): string {
  if (!iso) return '—';
  const x = new Date(iso);
  return isNaN(+x) ? '—' : new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, numberingSystem: 'latn' }).format(x);
}
/** Basis points as a percent: 500 → "5%". */
export const pct = (bps: number) => `${(bps / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
/** Thousandths of a unit: 12500 → "12.5". */
export const qty = (n: number | undefined) => (n === undefined ? '—' : (n / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 }));

/** All the words a business page needs, in the reader's language. */
export function useBT() {
  const { lang } = useApp();
  return useMemo(() => ({
    lang,
    t: (k: UiKey, vars?: Record<string, string | number>) => ui(k, lang, vars),
    err: (code: string) => errText(code, lang),
    lbl: (g: LabelGroup, v: string) => label(g, v, lang),
    act: (name: ActionName) => pick(ACTION_TEXT[name], lang),
    field: (k: FieldKey) => pick(FIELD_TEXT[k], lang),
    day: (d: string | undefined | null) => fmtDay(d, lang),
    month: (p: string) => fmtMonth(p, lang),
    stamp: (iso: string | undefined | null) => fmtStamp(iso, lang),
  }), [lang]);
}

const STALE_MS = 5 * 60_000;
/**
 * Loads one company's figures. Changing `key` clears the old figures at once, and an answer that arrives
 * for an earlier key is dropped. Any error, including removed access, clears the figures too.
 */
export function useBizData<T extends { at: string }>(key: string | null, fetch: () => Promise<T>, check?: (d: T) => string | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [, setTick] = useState(0);
  const fetchRef = useRef(fetch); fetchRef.current = fetch;
  const checkRef = useRef(check); checkRef.current = check;
  const keyRef = useRef(key); keyRef.current = key;
  const seq = useRef(0);

  const load = useCallback(() => {
    const want = keyRef.current;
    if (!want) return;
    const mine = ++seq.current;
    setLoading(true);
    fetchRef.current().then((d) => {
      if (mine !== seq.current || want !== keyRef.current) return;
      const bad = checkRef.current?.(d) ?? null;
      if (bad) { setData(null); setError(bad); } else { setData(d); setError(null); setLoadedAt(new Date()); }
    }).catch((e) => {
      if (mine !== seq.current || want !== keyRef.current) return;
      setData(null); setError(errorCode(e));
    }).finally(() => { if (mine === seq.current) setLoading(false); });
  }, []);

  useEffect(() => {
    seq.current += 1;
    setData(null); setError(null); setLoadedAt(null);
    if (key) load(); else setLoading(false);
  }, [key, load]);

  useEffect(() => bus.subscribe(load), [load]);
  useEffect(() => {
    const i = window.setInterval(() => { setTick((n) => n + 1); if (document.visibilityState === 'visible') load(); }, 120_000);
    const s = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => { window.clearInterval(i); window.clearInterval(s); };
  }, [load]);

  const stale = !!loadedAt && Date.now() - +loadedAt > STALE_MS;
  return { data, loading, error, loadedAt, stale, reload: load };
}
