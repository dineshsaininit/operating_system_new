/**
 * The one thing that needs the officer most, drawn as a physical office file on top of a short pile:
 * buff cover, index tab with the kind of decision, a tied lace and the green edge of the noting sheet.
 * The pile shows how many more wait (at most three edges). Colours are fixed: it is paper in both themes.
 */
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const EDGES = ['#D9BF88', '#CBAE74', '#BC9F66'];
const STEP = 10;

export function OfficeFile({ to, kind, title, subtitle, overdueLabel, action, moreLabel, more }: {
  to: string; kind: string; title: string; subtitle?: string; overdueLabel?: string; action: string; moreLabel?: string; more: number;
}) {
  const edges = Math.min(3, Math.max(0, more));
  return (
    <div className="relative isolate pt-12" style={{ paddingBottom: edges * STEP }}>
      {/* Pile underneath */}
      {Array.from({ length: edges }, (_, i) => (
        <div key={i} aria-hidden className="absolute inset-x-0 rounded-[1.1rem]"
          style={{ top: 'calc(3rem + 10px)', bottom: `${(edges - i - 1) * STEP}px`, marginInline: `${(i + 1) * 6}px`, background: EDGES[i], transform: `rotate(${i % 2 ? 0.5 : -0.6}deg)`, zIndex: -i - 1, borderBottom: '2px solid #A88A52', boxShadow: 'inset 0 1px 0 rgb(255 255 255 / .5), 0 6px 12px -8px rgb(60 40 10 / .55)' }} />
      ))}

      {/* Green noting sheet peeking out at the opening edge */}
      <span aria-hidden className="absolute -right-1.5 w-5 rounded-r-md"
        style={{ top: 'calc(3rem + 22px)', bottom: `${edges * STEP + 22}px`, background: 'repeating-linear-gradient(180deg, #D3E6D2 0 9px, #BCD6BF 9px 10px)', boxShadow: '2px 3px 6px -2px rgb(30 60 40 / .35)' }} />

      <article className="relative isolate rounded-[1.1rem] rounded-tl-md text-[#1D2A44]"
        style={{
          background: 'linear-gradient(165deg, #F4E4C2 0%, #EAD3A4 55%, #E2C792 100%)',
          boxShadow: 'inset 2px 2px 0 rgb(255 255 255 / .55), inset -2px -3px 8px rgb(120 86 30 / .16), 0 18px 32px -18px rgb(60 40 10 / .65), 0 2px 4px rgb(60 40 10 / .15)',
        }}>
        {/* Index tab */}
        <p className="absolute bottom-full left-0 flex min-h-8 max-w-[85%] items-center rounded-t-xl px-4 py-1 text-sm font-semibold leading-snug text-[#3A2D10]"
          style={{ background: 'linear-gradient(180deg, #F6E8CA, #F4E4C2)', boxShadow: 'inset 2px 2px 0 rgb(255 255 255 / .6)' }}>
          {kind}
        </p>
        {/* Cotton lace: comes round the opening edge and ties in a bow */}
        <svg aria-hidden viewBox="0 0 48 56" className="absolute -right-1.5 top-1/2 h-14 w-12 -translate-y-1/2" style={{ filter: 'drop-shadow(0 1.5px 1px rgb(90 60 20 / .4))' }}>
          {[['#A07C40', 5.4], ['#FFFAF0', 3.6]].map(([c, w]) => (
            <g key={c} fill="none" stroke={c as string} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
              <path d="M48 28H25" strokeLinecap="butt" />
              <path d="M24 28C20 8 4 6 6 15c1 6 10 11 18 13ZM24 28C20 48 4 50 6 41c1-6 10-11 18-13Z" />
              <path d="M25 28c5-5 7-11 7-18M25 28c5 5 7 11 7 18" />
            </g>
          ))}
          <rect x="19.5" y="23" width="9" height="10" rx="3.5" fill="#FFFAF0" stroke="#A07C40" strokeWidth="1" />
        </svg>

        <div className="py-5 pl-5 pr-12 sm:p-7 sm:pr-20">
          <h3 className="hyphens-auto break-words font-display text-[1.55rem] font-semibold leading-[1.15] sm:text-[2rem]"><Link to={to}>{title}</Link></h3>
          {subtitle && <p className="mt-2 break-words text-base text-[#4A4230]">{subtitle}</p>}
          {overdueLabel && <p className="mt-2 inline-flex items-center gap-2 text-base font-semibold text-[#9B1C1C]"><span className="h-2.5 w-2.5 rounded-full bg-[#B91C1C]" aria-hidden />{overdueLabel}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link to={to} className={cn('clay-btn w-full sm:w-auto')} style={{ ['--clay-face' as string]: '27 58 107', color: '#FFFCF6' }}>
              {action}<ChevronRight className="h-5 w-5" aria-hidden />
            </Link>
            {moreLabel && <span className="text-sm font-medium text-[#4A4230]">{moreLabel}</span>}
          </div>
        </div>
      </article>
    </div>
  );
}
