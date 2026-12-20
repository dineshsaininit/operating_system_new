/**
 * The sky shared by every page: the hour in Mumbai, rain while a live severe rain warning is out, and the viewer's
 * choice to clear it. Clearing only changes the picture. The warning text itself is never hidden, and a new warning
 * brings the rain back.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { CityNotice } from '@/shared/officeTypes';
import { isLive } from '@/shared/cityNotices';
import { officeApi } from './officeApi';
import { bus } from './bus';
import { periodOf, kolkataHour, type Period } from '@/lib/kolkata';

const KEY = 'aasiom.sky.cleared';
const FRESH_MS = 60_000;

/** Live, unexpired severe warnings whose English text mentions rain. */
export const rainWarnings = (notices: CityNotice[], now = new Date()) => notices.filter((n) => {
  if (n.kind !== 'warning' || n.severity !== 'severe' || !isLive(n, now)) return false;
  const en = n.sourceLanguage === 'en' ? n : n.translations.find((x) => x.lang === 'en');
  return !!en && /\brain/i.test(`${en.title} ${en.summary}`);
});

const readChoice = () => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } };

let notices: CityNotice[] = [];
let choice = readChoice();
let fetchedAt = 0;
let loading = false;
let version = 0;
const subs = new Set<() => void>();
const changed = () => { version++; subs.forEach((f) => f()); };

async function load() {
  if (loading || Date.now() - fetchedAt < FRESH_MS) return;
  loading = true;
  fetchedAt = Date.now();
  try { notices = (await officeApi.notices.list()).notices; } catch { /* keep the last known sky */ }
  loading = false;
  changed(); // also re-reads the clock, so evening falls on an open page
}
bus.subscribe(() => { fetchedAt = 0; if (subs.size) void load(); });

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export interface Sky { period: Period; rain: boolean; cleared: boolean; canClear: boolean; raining: boolean; toggle: () => void }

export function useSky(): Sky {
  useSyncExternalStore(subscribe, () => version);
  useEffect(() => {
    void load();
    const i = window.setInterval(() => void load(), FRESH_MS + 1000);
    return () => window.clearInterval(i);
  }, []);

  const real = periodOf(kolkataHour());
  const raining = rainWarnings(notices);
  const dark = real === 'evening' || real === 'night';
  // What there is to clear: these warnings, or just a dark sky.
  const what = raining.length ? `rain:${raining.map((n) => n.id).sort().join(',')}` : dark ? 'dark' : '';
  const cleared = !!what && choice === what;
  const toggle = () => {
    choice = cleared ? '' : what;
    try { sessionStorage.setItem(KEY, choice); } catch { /* private window: lasts until reload */ }
    changed();
  };
  return { period: cleared ? 'day' : real, rain: raining.length > 0 && !cleared, cleared, canClear: !!what, raining: raining.length > 0, toggle };
}
