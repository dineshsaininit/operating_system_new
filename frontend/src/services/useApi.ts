import { useCallback, useEffect, useRef, useState } from 'react';
import { bus } from './bus';

export interface UseApiOptions {
  /** Re-fetch every N ms while the page is visible (no refresh tricks needed for live lists). */
  pollMs?: number;
}

/**
 * Minimal data-fetching hook. Refetches automatically whenever any mutation calls bus.emit().
 * `loading` is true only for the first load, so live refreshes don't flash skeletons.
 * On a failed refresh the last good data is kept and `error` is set, so screens can say how old it is.
 * `lastUpdated` is the time of the last successful load.
 */
export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = [], opts: UseApiOptions = {}) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const d = await fnRef.current();
      if (mine !== seq.current) return; // a newer request already answered
      setData(d);
      setError(null);
      setLastUpdated(new Date());
    } catch (e) {
      if (mine !== seq.current) return;
      setError(e as Error);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => bus.subscribe(load), [load]);

  const { pollMs } = opts;
  useEffect(() => {
    if (!pollMs) return;
    const tick = () => { if (document.visibilityState === 'visible') load(); };
    const i = window.setInterval(tick, pollMs);
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => { window.clearInterval(i); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', onVisible); };
  }, [pollMs, load]);

  return { data, loading, error, reload: load, setData, lastUpdated };
}
