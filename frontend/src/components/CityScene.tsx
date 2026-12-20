/**
 * A small clay model of Mumbai's bay: sea link, skyline, bay water, promenade lamps, trees, one red bus, one boat.
 * Light from the top left. The caller gives the hour and the rain (services/sky.ts).
 * Drawn in stacked layers so that what moves (sun and moon, water, boat, bus, rain) never redraws what stands still. `band` draws only the bridge, skyline and water, for page headers. All motion stops under prefers-reduced-motion (see index.css).
 */
import { useId, useMemo, useRef, type CSSProperties } from 'react';
import { useApp } from '@/store/AppContext';
import { tFront } from '@/i18n/frontStrings';
import type { Period } from '@/lib/kolkata';
import { cn } from '@/lib/utils';

interface Palette {
  sky: [string, string, string]; far: string; mid: [string, string]; near: [string, string];
  win: string; lit: number; water: [string, string, string, string]; foam: string;
  deck: [string, string]; pylon: [string, string]; cable: string; prom: [string, string]; wall: string;
  lamp: string; lampsOn: boolean; tree: [string, string]; trunk: string; shadow: string; dark: boolean;
}

const PAL: Record<Period, Palette> = {
  dawn: {
    sky: ['#C9D4E2', '#E9DCCD', '#F5DEC3'], far: '#CEC6C6', mid: ['#EFE4D4', '#CDBDA9'], near: ['#F6ECDD', '#D6C2A6'],
    win: '#BBA88F', lit: 0.18, water: ['#8EAFAE', '#5F8B8B', '#3A6772', '#22445E'], foam: '#E9EFE9',
    deck: ['#FFF9EE', '#D8CBB6'], pylon: ['#FFF8EC', '#CBBBA2'], cable: '#FFF6E6', prom: ['#F1E5D1', '#CDB99B'], wall: '#B9A587',
    lamp: '#F4DCA8', lampsOn: false, tree: ['#6FA585', '#2F6A50'], trunk: '#7A6146', shadow: '#4A3518', dark: false,
  },
  day: {
    sky: ['#9BAFBC', '#B3BDBE', '#CBC2B1'], far: '#A5ACB0', mid: ['#CAC2B5', '#AEA18F'], near: ['#CFC7B8', '#B7A58C'],
    win: '#9D9383', lit: 0, water: ['#6F9892', '#487D78', '#2E5F69', '#1E3D59'], foam: '#C6CDC8',
    deck: ['#D5D0C5', '#BAAF9D'], pylon: ['#D5CFC3', '#B0A38F'], cable: '#D6D2C9', prom: ['#CBC1AF', '#B19E81'], wall: '#A08E72',
    lamp: '#C7BBA6', lampsOn: false, tree: ['#5D9274', '#2A6148'], trunk: '#6D5740', shadow: '#4A3518', dark: false,
  },
  evening: {
    sky: ['#24365C', '#465378', '#E2AE88'], far: '#6E6A84', mid: ['#8F86A0', '#544F6E'], near: ['#A89BA2', '#675C74'],
    win: '#544E68', lit: 0.5, water: ['#7D7F9C', '#4A5778', '#2E3D62', '#18264A'], foam: '#D9CBC6',
    deck: ['#F4E4D2', '#A89A9E'], pylon: ['#F7E8D6', '#9E8F98'], cable: '#FBEBD8', prom: ['#B7A7A4', '#7B6E7E'], wall: '#615670',
    lamp: '#FFD98A', lampsOn: true, tree: ['#4E7F6A', '#274C40'], trunk: '#4F4250', shadow: '#120C1E', dark: true,
  },
  night: {
    sky: ['#0A1430', '#14254A', '#2A3C66'], far: '#22335A', mid: ['#33446E', '#1D2B4E'], near: ['#3D4E78', '#212F55'],
    win: '#1A2746', lit: 0.58, water: ['#2D4370', '#1D3158', '#132447', '#0A1834'], foam: '#6F84A8',
    deck: ['#A8B8D2', '#5B6C8E'], pylon: ['#BCC9DE', '#66779A'], cable: '#C6D2E6', prom: ['#435276', '#28375B'], wall: '#1F2C4C',
    lamp: '#FFD98A', lampsOn: true, tree: ['#2F5C4D', '#183A31'], trunk: '#2A2E44', shadow: '#000000', dark: true,
  },
};

/** Mix two #rrggbb colours: rain greys the sky a little. */
const mix = (a: string, b: string, t: number) => {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(n(a, i) * (1 - t) + n(b, i) * t).toString(16).padStart(2, '0')).join('')}`;
};
const skyOf = (p: Period, rain: boolean) => (rain ? PAL[p].sky.map((c) => mix(c, p === 'night' ? '#0A1226' : '#6A778C', p === 'night' ? 0.25 : 0.3)) : PAL[p].sky);
/** Top sky colour, so the page area above the scene continues the same sky. */
export const sceneSky = (p: Period, rain = false) => skyOf(p, rain)[0];
/** Two sky colours for a page header, calm enough to read words on. */
export const sceneSkyStops = (p: Period, rain = false) => { const [a, b, c] = skyOf(p, rain); return PAL[p].dark ? [a, b] : [a, c]; };
export const sceneIsDark = (p: Period) => PAL[p].dark;

// Skyline: [x, width, height]. Bases sit behind the water line.
const FAR: [number, number, number][] = [
  [0, 70, 120], [64, 52, 92], [112, 80, 140], [186, 46, 104], [226, 64, 150], [286, 90, 118], [372, 54, 96], [420, 72, 130], [486, 60, 86],
  [930, 60, 110], [984, 84, 170], [1062, 50, 140], [1106, 70, 206], [1170, 56, 176], [1220, 90, 214], [1304, 60, 160], [1356, 84, 192], [1430, 40, 120],
];
const MID: [number, number, number][] = [
  [20, 60, 70], [90, 44, 96], [140, 70, 62], [226, 52, 84], [300, 66, 56],
  [1150, 54, 120], [1210, 70, 96], [1290, 48, 136], [1346, 76, 104],
];
const NEAR: [number, number, number][] = [[0, 64, 50], [58, 50, 68], [104, 60, 42], [1330, 56, 62], [1380, 72, 48]];
const BASE = 446;
const PYLONS = [820, 1080];

const tower = (x: number, w: number, h: number, r = 10) => {
  const top = BASE - h;
  return `M${x} ${BASE}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + w - r}Q${x + w} ${top} ${x + w} ${top + r}V${BASE}Z`;
};
// Deterministic "random" so windows do not flicker between renders.
const hash = (a: number, b: number, c: number) => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };

/** Soft rolls along a line: rounded humps, not sharp waves. */
const rolls = (y: number, amp: number, period: number, phase = 0) => {
  let d = `M${-80 + phase} ${y}`;
  for (let x = -80 + phase; x < 1520; x += period) d += `Q${x + period / 2} ${y - amp} ${x + period} ${y}`;
  return `${d}L1520 640L-80 640Z`;
};

// Promenade top edge: a quadratic curve like a necklace along the bay.
const P0 = [-20, 606], P1 = [720, 524], P2 = [1460, 600];
const onCurve = (t: number) => [
  (1 - t) ** 2 * P0[0] + 2 * (1 - t) * t * P1[0] + t ** 2 * P2[0],
  (1 - t) ** 2 * P0[1] + 2 * (1 - t) * t * P1[1] + t ** 2 * P2[1],
];

// Wheel angle that puts the sun (0) or the moon (180) at the top. In rain the sun waits at the horizon.
const wheelAngle = (p: Period, rain: boolean) => (PAL[p].dark ? 180 : rain ? -70 : p === 'dawn' ? -38 : 0);
const HUB = [950, 520], ARC = 220;

export function CityScene({ period, rain, band, className, style }: { period: Period; rain: boolean; band?: boolean; className?: string; style?: CSSProperties }) {
  const { lang } = useApp();
  const id = useId().replace(/:/g, '');
  const p = PAL[period];
  const sky = skyOf(period, rain);
  const u = (n: string) => `${id}-${n}`;
  const moonUp = p.dark;
  // Day and night always turn the wheel onward, like the real sky; rain only lowers or lifts the sun.
  const wheel = useRef({ moonUp, angle: wheelAngle(period, rain) });
  const want = wheelAngle(period, rain);
  if ((wheel.current.angle - want) % 360 !== 0) {
    const step = (((want - wheel.current.angle) % 360) + 360) % 360;
    wheel.current.angle += wheel.current.moonUp === moonUp && step > 180 ? step - 360 : step;
  }
  wheel.current.moonUp = moonUp;
  const turn = wheel.current.angle;
  const label = `${tFront('sceneLabel', lang, { period: tFront(`period.${period}`, lang) })}${rain ? ` ${tFront('sceneRain', lang)}` : ''}`;

  const windows = useMemo(() => {
    const out: { x: number; y: number; on: boolean }[] = [];
    [...MID, ...NEAR].forEach(([x, w, h], b) => {
      const cols = Math.floor((w - 12) / 10), rows = Math.floor((h - 18) / 13);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: x + 8 + c * 10, y: BASE - h + 12 + r * 13, on: hash(b, r, c) < p.lit });
    });
    return out;
  }, [p.lit]);

  const lamps = useMemo(() => Array.from({ length: 25 }, (_, i) => onCurve(0.02 + i * 0.04)), []);
  const trees = [0.07, 0.115, 0.885, 0.93].map(onCurve);

  const layer = {
    viewBox: band ? '760 226 680 252' : '0 0 1440 640', preserveAspectRatio: band ? 'xMaxYMax meet' : 'xMidYMax slice',
    'aria-hidden': true, focusable: false,
  } as const;

  return (
    <div role={band ? undefined : 'img'} aria-label={band ? undefined : label} aria-hidden={band} className={cn('city-scene', band && 'city-band', className)} style={style}>
      <svg {...layer}>
      <defs>
        <linearGradient id={u('sky')} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="640">
          <stop offset="0" stopColor={sky[0]} /><stop offset=".45" stopColor={sky[1]} /><stop offset=".69" stopColor={sky[2]} />
        </linearGradient>
        <linearGradient id={u('mid')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={p.mid[0]} /><stop offset="1" stopColor={p.mid[1]} /></linearGradient>
        <linearGradient id={u('near')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={p.near[0]} /><stop offset="1" stopColor={p.near[1]} /></linearGradient>
        <linearGradient id={u('deck')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={p.deck[0]} /><stop offset="1" stopColor={p.deck[1]} /></linearGradient>
        <linearGradient id={u('pylon')} x1="0" y1="0" x2="1" y2="0"><stop offset=".15" stopColor={p.pylon[0]} /><stop offset="1" stopColor={p.pylon[1]} /></linearGradient>
        <linearGradient id={u('prom')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={p.prom[0]} /><stop offset="1" stopColor={p.prom[1]} /></linearGradient>
        <radialGradient id={u('tree')} cx=".32" cy=".28" r=".8"><stop offset="0" stopColor={p.tree[0]} /><stop offset="1" stopColor={p.tree[1]} /></radialGradient>
        <linearGradient id={u('bus')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#D8493C" /><stop offset="1" stopColor="#A8291F" /></linearGradient>
        {p.water.map((c, i) => (
          <linearGradient key={i} id={u(`w${i}`)} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c} /><stop offset="1" stopColor={p.water[Math.min(3, i + 1)]} />
          </linearGradient>
        ))}
        <radialGradient id={u('glow')}><stop offset="0" stopColor={p.lamp} stopOpacity=".75" /><stop offset="1" stopColor={p.lamp} stopOpacity="0" /></radialGradient>
        <radialGradient id={u('sunglow')}><stop offset="0" stopColor="#FFE3A8" stopOpacity=".7" /><stop offset=".35" stopColor="#FFE6B8" stopOpacity=".3" /><stop offset="1" stopColor="#FFF1D2" stopOpacity="0" /></radialGradient>
        <radialGradient id={u('sun')} cx=".36" cy=".3" r=".8"><stop offset="0" stopColor="#F3DFAE" /><stop offset=".55" stopColor="#E6BC68" /><stop offset="1" stopColor="#CF9747" /></radialGradient>
        <radialGradient id={u('moonglow')}><stop offset="0" stopColor="#FFF3DC" stopOpacity=".5" /><stop offset=".4" stopColor="#F3E6D2" stopOpacity=".16" /><stop offset="1" stopColor="#F3E6D2" stopOpacity="0" /></radialGradient>
        <radialGradient id={u('moon')} cx=".36" cy=".3" r=".85"><stop offset="0" stopColor="#FFFBF0" /><stop offset=".6" stopColor="#EFE6D6" /><stop offset="1" stopColor="#C4BCB6" /></radialGradient>
        <filter id={u('soft')} x="-10%" y="-20%" width="130%" height="160%">
          <feDropShadow dx="3" dy="5" stdDeviation="4" floodColor={p.shadow} floodOpacity={p.dark ? 0.35 : 0.16} />
        </filter>
      </defs>

      {/* Sky and light */}
      {!band && <rect x="-100" y="-100" width="1640" height="760" fill={`url(#${u('sky')})`} />}
      </svg>
      <svg {...layer}>
      <g transform={`translate(${HUB[0]} ${HUB[1]})`}>
        <g className="city-wheel" style={{ transform: `rotate(${turn}deg)` }}>
          <g transform={`translate(0 ${-ARC})`}>
            <circle r="190" fill={`url(#${u('sunglow')})`} opacity={moonUp || rain ? 0 : 1} />
            <circle r="34" fill={`url(#${u('sun')})`} />
          </g>
          <g transform={`translate(0 ${ARC})`}>
            <circle r="120" fill={`url(#${u('moonglow')})`} opacity={moonUp ? (rain ? 0.55 : 1) : 0} />
            {/* Turned back against the wheel, so its light always comes from the top left. */}
            <g className="city-upright" style={{ transform: `rotate(${-turn}deg)` }}>
              <circle r="27" fill={`url(#${u('moon')})`} />
              <g fill="#B9B4B0" opacity=".38"><circle cx="8" cy="-7" r="5.5" /><circle cx="-7" cy="7" r="4" /><circle cx="9" cy="11" r="3" /></g>
            </g>
          </g>
        </g>
      </g>
      </svg>
      <svg {...layer}>
      {!band && (
        <g fill="#F7EEDC" opacity={period === 'night' ? 1 : 0}>
          {[[1010, 70], [1120, 120], [1210, 58], [1330, 150], [1390, 80], [940, 160], [1260, 210], [880, 96], [600, 60], [690, 140]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 ? 1.2 : 1.8} opacity={0.5 + (i % 3) * 0.15} />
          ))}
        </g>
      )}

      {/* Skyline in three depths */}
      <g fill={p.far} opacity={p.dark ? 0.9 : 0.75}>{FAR.map(([x, w, h], i) => <path key={i} d={tower(x, w, h, 12)} />)}</g>
      <g filter={`url(#${u('soft')})`}>
        {MID.map(([x, w, h], i) => <path key={i} d={tower(x, w, h)} fill={`url(#${u('mid')})`} />)}
        {NEAR.map(([x, w, h], i) => <path key={`n${i}`} d={tower(x, w, h, 12)} fill={`url(#${u('near')})`} />)}
      </g>
      <g>{windows.map((w, i) => <rect key={i} x={w.x} y={w.y} width="4" height="6" rx="1" fill={w.on ? '#FFD27A' : p.win} opacity={w.on ? 0.95 : 0.45} />)}</g>

      {/* Bay water: soft layered rolls */}
      <rect x="-100" y="440" width="1640" height="220" fill={`url(#${u('w0')})`} />
      <path d={rolls(468, 7, 120)} fill={`url(#${u('w1')})`} />
      </svg>
      <svg {...layer} className="city-roll"><g><path d={rolls(512, 9, 150, 30)} fill={`url(#${u('w2')})`} /><path d={rolls(512, 9, 150, 30)} fill="none" stroke={p.foam} strokeOpacity=".22" strokeWidth="1.5" /></g></svg>

      {/* Boat */}
      <svg {...layer} className="city-boat">
      <g transform="translate(640 494)">
        <g filter={`url(#${u('soft')})`}>
          <path d="M-30 0H30L22 10Q0 14 -22 10Z" fill={p.deck[0]} />
          <path d="M-27 4H27L24 7H-24Z" fill="#1B3A6B" opacity=".8" />
          <rect x="-10" y="-11" width="18" height="11" rx="3" fill={p.pylon[0]} />
          <path d="M2 -11V-30" stroke="#1B3A6B" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      </g>
      </svg>
      <svg {...layer}>
      <path d={rolls(560, 10, 170, 60)} fill={`url(#${u('w3')})`} />

      {/* Sea link: piers, deck, two pylons, fine cables */}
      <g filter={`url(#${u('soft')})`}>
        {Array.from({ length: 13 }, (_, i) => i * 120 + 10).filter((x) => PYLONS.every((px) => Math.abs(px - x) > 40)).map((x) => (
          <rect key={x} x={x} y="440" width="7" height="30" rx="3" fill={p.pylon[1]} />
        ))}
        {PYLONS.map((x) => <path key={x} d={`M${x - 13} 478L${x - 6} 252Q${x} 236 ${x + 6} 252L${x + 13} 478Z`} fill={`url(#${u('pylon')})`} />)}
        <rect x="-40" y="431" width="1520" height="11" rx="5.5" fill={`url(#${u('deck')})`} />
      </g>
      <g stroke={p.cable} strokeWidth="1" strokeOpacity=".9">
        {PYLONS.flatMap((x) => Array.from({ length: 7 }, (_, i) => [-1, 1].map((s) => (
          <line key={`${x}-${i}-${s}`} x1={x + s * 2} y1={258 + i * 7} x2={x + s * (34 + i * 17)} y2={432} />
        ))))}
      </g>

      {/* Promenade with trees and a string of lamps */}
      {!band && <>
      <g filter={`url(#${u('soft')})`}>
        <path d={`M${P0[0]} ${P0[1]}Q${P1[0]} ${P1[1]} ${P2[0]} ${P2[1]}L1460 660L-20 660Z`} fill={p.wall} />
        <path d={`M${P0[0]} ${P0[1] + 10}Q${P1[0]} ${P1[1] + 10} ${P2[0]} ${P2[1] + 10}L1460 660L-20 660Z`} fill={`url(#${u('prom')})`} />
      </g>
      <path d={`M${P0[0]} ${P0[1]}Q${P1[0]} ${P1[1]} ${P2[0]} ${P2[1]}`} fill="none" stroke="#FFFFFF" strokeOpacity={p.dark ? 0.12 : 0.55} strokeWidth="2" />
      {trees.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y + 8})`} filter={`url(#${u('soft')})`}>
          <rect x="-2.5" y="-20" width="5" height="20" rx="2.5" fill={p.trunk} />
          <circle cx="-9" cy="-26" r="12" fill={`url(#${u('tree')})`} />
          <circle cx="9" cy="-28" r="13" fill={`url(#${u('tree')})`} />
          <circle cx="0" cy="-40" r="15" fill={`url(#${u('tree')})`} />
        </g>
      ))}
      {lamps.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y - 22} r="11" fill={`url(#${u('glow')})`} opacity={p.lampsOn ? 1 : 0} />
          <line x1={x} y1={y + 2} x2={x} y2={y - 20} stroke={p.dark ? '#C9D1E0' : '#55607A'} strokeOpacity=".8" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx={x} cy={y - 22} r="2.8" fill={p.lampsOn ? '#FFE4A6' : p.lamp} stroke={p.lampsOn ? 'none' : '#8C7F69'} strokeWidth=".6" />
        </g>
      ))}

      </>}

      </svg>

      {/* One red bus crossing the bridge */}
      <svg {...layer}>
      <g transform="translate(560 0)">
        <g className="city-bus">
          <rect x="0" y="414" width="44" height="17" rx="5" fill={`url(#${u('bus')})`} />
          <rect x="4" y="417" width="36" height="5" rx="2" fill="#FCEBD7" opacity=".9" />
          <rect x="1.5" y="415.5" width="20" height="1.5" rx=".75" fill="#FFFFFF" opacity=".35" />
          <circle cx="10" cy="431" r="2.6" fill="#1B2440" /><circle cx="34" cy="431" r="2.6" fill="#1B2440" />
        </g>
      </g>
      </svg>

      {/* Below the headline area only (CSS mask), so the words stay clear */}
      {rain && <div className="city-rain"><i /></div>}
    </div>
  );
}
