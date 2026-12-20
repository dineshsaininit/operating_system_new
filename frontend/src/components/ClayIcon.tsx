/**
 * Small dimensional icons: one light source (top left), navy / green / cream and one brass accent.
 * Decorative only: always place a word beside them.
 */
import { useId } from 'react';
import { cn } from '@/lib/utils';

export type ClayIconName = 'letter' | 'ticket' | 'umbrella' | 'key' | 'file' | 'clock' | 'people' | 'tray';

const NAVY = ['#3C5F96', '#1B3A6B'], GREEN = ['#4E9A77', '#26684C'], CREAM = ['#FFFDF8', '#E8DCC6'], BRASS = ['#E2C27A', '#A57F33'], BUFF = ['#F2DFB6', '#D3B47C'];

export function ClayIcon({ name, className }: { name: ClayIconName; className?: string }) {
  const id = useId().replace(/:/g, '');
  const g = (k: string) => `url(#${id}${k})`;
  const grad = (k: string, [a, b]: string[]) => (
    <linearGradient id={`${id}${k}`} x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
  );
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={cn('h-10 w-10 shrink-0', className)}>
      <defs>{grad('n', NAVY)}{grad('g', GREEN)}{grad('c', CREAM)}{grad('b', BRASS)}{grad('f', BUFF)}</defs>
      <ellipse cx="25" cy="43.5" rx="15" ry="2.6" fill="#3B2A12" opacity=".14" />
      {name === 'letter' && <>
        <rect x="7" y="12" width="34" height="25" rx="5" fill={g('c')} />
        <path d="M8.5 15.5 24 27l15.5-11.5" fill="none" stroke="#1B3A6B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="24" cy="27" r="4.2" fill={g('b')} />
        <path d="M9 13.5h14" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity=".9" />
      </>}
      {name === 'ticket' && <>
        <path d="M8 14a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v4a4 4 0 0 0 0 8v4a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4v-4a4 4 0 0 0 0-8Z" fill={g('g')} />
        <path d="M30 11v22" stroke="#FFFDF8" strokeWidth="1.6" strokeDasharray="2.5 2.5" />
        <rect x="14" y="17" width="11" height="3" rx="1.5" fill="#FFFDF8" /><rect x="14" y="23" width="8" height="3" rx="1.5" fill="#FFFDF8" opacity=".7" />
        <circle cx="35" cy="22" r="2.6" fill={g('b')} />
      </>}
      {name === 'umbrella' && <>
        <path d="M24 22v13a4 4 0 0 1-8 0" fill="none" stroke={g('b')} strokeWidth="3" strokeLinecap="round" />
        <path d="M6 23C6 13 14 7 24 7s18 6 18 16c-2.5-2.2-5.5-2.2-8 0-2.5-2.2-5.5-2.2-8 0-2.5-2.2-5.5-2.2-8 0-2.5-2.2-5.5-2.2-8 0Z" fill={g('n')} />
        <path d="M11 15c2.5-3.6 6.5-5.6 11-6" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity=".45" />
      </>}
      {name === 'key' && <>
        <circle cx="16" cy="20" r="9" fill={g('b')} /><circle cx="16" cy="20" r="3.4" fill="#F3EDE1" />
        <path d="M23 24.5 38 36m-5-4 3.5-3.5M37 35.5l3-3" fill="none" stroke={g('b')} strokeWidth="4" strokeLinecap="round" />
        <path d="M11 15.5a6 6 0 0 1 5-2.5" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
      </>}
      {name === 'file' && <>
        <rect x="11" y="10" width="28" height="29" rx="3" fill="#CFE3D2" />
        <path d="M8 14a3 3 0 0 1 3-3h8l3 3h15a3 3 0 0 1 3 3v19a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3Z" fill={g('f')} />
        <path d="M8 26h32" stroke="#F8F2E4" strokeWidth="2" />
        <circle cx="16" cy="26" r="2.2" fill="#F8F2E4" />
        <path d="M10 16.5h10" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity=".7" />
      </>}
      {name === 'clock' && <>
        <circle cx="24" cy="23" r="16" fill={g('n')} /><circle cx="24" cy="23" r="12" fill={g('c')} />
        <path d="M24 15v8l5.5 3.5" fill="none" stroke="#1B3A6B" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="24" cy="23" r="1.8" fill={g('b')} />
        <path d="M13 15a13 13 0 0 1 7-5" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity=".45" />
      </>}
      {name === 'people' && <>
        <circle cx="31" cy="15" r="5.5" fill={g('g')} /><path d="M21 37c0-7 4.5-12 10-12s10 5 10 12Z" fill={g('g')} />
        <circle cx="18" cy="16" r="6.5" fill={g('n')} /><path d="M6 38c0-8 5.4-13.5 12-13.5S30 30 30 38Z" fill={g('n')} />
        <path d="M14.5 13a4.5 4.5 0 0 1 3-2" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity=".5" />
      </>}
      {name === 'tray' && <>
        <rect x="13" y="9" width="22" height="20" rx="2" fill={g('c')} transform="rotate(-6 24 19)" />
        <rect x="14" y="12" width="22" height="18" rx="2" fill="#FFFDF8" />
        <path d="M18 17h13M18 21h9" stroke="#1B3A6B" strokeWidth="1.8" strokeLinecap="round" opacity=".6" />
        <path d="M6 26h9l2.5 4h13l2.5-4h9v8a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4Z" fill={g('n')} />
        <path d="M8 28h6" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity=".45" />
      </>}
    </svg>
  );
}
