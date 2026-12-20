/**
 * The sky has two states, and the whole page follows it: rain over a moonlit bay (dark page), or clear daylight
 * (light page). It is a picture, not a weather report: live warnings are always written out in the notices.
 */
import type { Period } from '@/lib/kolkata';

export interface Sky { cleared: boolean; period: Period; rain: boolean; toggle: () => void }

const KEY = 'aasiom.sky';

/** The viewer's last tap in this tab, or null when they have not tapped. */
export const readSkyChoice = (): boolean | null => {
  try { const v = sessionStorage.getItem(KEY); return v === 'clear' ? true : v === 'rain' ? false : null; } catch { return null; }
};
export const writeSkyChoice = (cleared: boolean | null) => {
  try { cleared === null ? sessionStorage.removeItem(KEY) : sessionStorage.setItem(KEY, cleared ? 'clear' : 'rain'); } catch { /* private window: lasts until reload */ }
};
