import { cn } from '@/lib/utils';

/** Product mark: our own, not a municipal emblem. Navy clay tile, cream letter, brass dot. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', className)} aria-hidden
      style={{ background: 'linear-gradient(160deg, #2C4E86, #1B3A6B 60%, #142C52)', boxShadow: 'inset 1.5px 2px 0 rgb(255 255 255 / .22), inset 0 -2px 0 rgb(0 0 0 / .2), 0 6px 12px -6px rgb(30 20 5 / .5)' }}>
      <svg viewBox="0 0 64 64" className="h-[55%] w-[55%]"><path d="M32 10 52 52H41.5L32 31 22.5 52H12Z" fill="#FFF8EC" /><circle cx="32" cy="45" r="4.5" fill="#D9B45F" /></svg>
    </span>
  );
}
