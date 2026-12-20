/** The sky on every page: the header band with a piece of the bay, and the button that clears the rain. */
import type { ReactNode } from 'react';
import { CloudRain, Moon, Sun } from 'lucide-react';
import { useApp } from '@/store/AppContext';
import { tFront } from '@/i18n/frontStrings';
import { useSky, type Sky } from '@/services/sky';
import { CityScene, sceneIsDark, sceneSkyStops } from '@/components/CityScene';
import { cn } from '@/lib/utils';
import type { Lang } from '@/types';

/** One tap clears the rain and brightens the sky; the next tap brings the real sky back. Absent when there is nothing to clear. */
export function SkyToggle({ sky, className, big, lang: own }: { sky: Sky; className?: string; big?: boolean; lang?: Lang }) {
  const app = useApp();
  const lang = own ?? app.lang;
  if (!sky.canClear) return null;
  const Icon = !sky.cleared ? Sun : sky.raining ? CloudRain : Moon;
  const key = !sky.cleared ? (sky.raining ? 'skyClear' : 'skyBrighten') : sky.raining ? 'skyRainBack' : 'skyDarkBack';
  return (
    <button type="button" onClick={sky.toggle} className={cn('clay-btn clay-btn-paper no-print', !big && 'sky-toggle', className)}>
      <Icon className={cn('shrink-0', big ? 'h-6 w-6' : 'h-5 w-5', !sky.cleared && 'text-[#B4690E]')} aria-hidden />
      {tFront(key, lang)}
    </button>
  );
}

/** Page header on the same sky as the front page. Words sit on plain sky; the bay is beside them (below them on a phone). */
export function SkyBand({ children, className }: { children: ReactNode; className?: string }) {
  const { theme } = useApp();
  const sky = useSky();
  const darkTheme = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  // In the dark theme a bright band would glare, so it stays an evening sky; the rain still stops.
  const period = darkTheme && !sceneIsDark(sky.period) ? 'evening' : sky.period;
  const [a, b] = sceneSkyStops(period, sky.rain);
  return (
    <div className={cn('sky-band relative mb-6 rounded-[1.5rem] text-ink', sceneIsDark(period) ? 'dark sky-dark' : 'sky-light', className)}
      style={{ '--sky-a': a, '--sky-b': b } as React.CSSProperties}>
      <div className="sky-scene" aria-hidden><CityScene band period={period} rain={sky.rain} className="h-full w-full" /></div>
      <div className="sky-words relative">{children}</div>
      <SkyToggle sky={sky} className="absolute bottom-3 right-3" />
    </div>
  );
}
