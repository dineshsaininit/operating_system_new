/** Header, footer and shell shared by the front page and the public screens. */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useApp } from '@/store/AppContext';
import { LANG_LABEL } from '@/i18n/strings';
import { tFront } from '@/i18n/frontStrings';
import { tSignIn } from '@/i18n/signInStrings';
import { SyntheticStrip } from '@/components/layout/AppShell';
import { BrandMark } from '@/components/BrandMark';
import { cn } from '@/lib/utils';
import type { Lang } from '@/types';

export { BrandMark };

export function LanguageChoice({ className }: { className?: string }) {
  const { lang, setLang, t } = useApp();
  return (
    <div role="group" aria-label={t('language')} className={cn('flex max-w-full flex-wrap rounded-xl border border-line bg-surface-2 p-1', className)}>
      {(['en', 'mr', 'hi'] as Lang[]).map((l) => (
        <button key={l} type="button" lang={l} onClick={() => setLang(l)} aria-pressed={lang === l}
          className={cn('min-h-10 rounded-lg px-3 text-sm font-semibold transition', lang === l ? 'bg-primary text-on-primary shadow-sm' : 'text-ink hover:bg-surface')}>
          {LANG_LABEL[l]}
        </button>
      ))}
    </div>
  );
}

export function PublicHeader({ wide }: { wide?: boolean }) {
  const { lang } = useApp();
  return (
    <header className="border-b border-line bg-surface">
      <div className={cn('mx-auto flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-6', wide ? 'max-w-6xl' : 'max-w-5xl')}>
        <Link to="/" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl">
          <BrandMark />
          <span className="min-w-0">
            <span className="block font-display text-lg font-bold leading-tight text-ink">AASIOM Command OS</span>
            <span className="block text-sm leading-snug text-muted">{tFront('officeLine', lang)}</span>
          </span>
        </Link>
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
          <LanguageChoice />
          <Link to="/signin" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-primary/40 bg-surface px-4 text-base font-semibold text-primary hover:bg-primary-soft">
            <LogIn className="h-5 w-5" aria-hidden />{tSignIn('title', lang)}
          </Link>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter({ wide }: { wide?: boolean }) {
  const { t, lang } = useApp();
  const link = 'inline-flex min-h-11 items-center font-medium text-ink underline-offset-4 hover:text-primary hover:underline';
  return (
    <footer className="mt-auto border-t border-line bg-surface-2">
      <div className={cn('mx-auto px-4 py-8 sm:px-6', wide ? 'max-w-6xl' : 'max-w-5xl')}>
        <nav aria-label={tFront('publicServices', lang)} className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <Link to="/" className={link}>{tFront('backToFront', lang)}</Link>
          <Link to="/public/request" className={link}>{t('requestMeeting')}</Link>
          <Link to="/public/status" className={link}>{tFront('doorStatusTitle', lang)}</Link>
          <Link to="/public/mumbai" className={link}>{tFront('todayInMumbai', lang)}</Link>
          <Link to="/signin" className={link}>{tSignIn('title', lang)}</Link>
        </nav>
        <p className="mt-4 text-sm text-muted">{tSignIn('panelFoot', lang)}</p>
        <p className="mt-1 text-sm text-muted">Accessible to GIGW / WCAG 2.1 AA (target)</p>
      </div>
    </footer>
  );
}

export function PublicShell({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-full flex-col bg-bg">
      <SyntheticStrip />
      <PublicHeader wide={wide} />
      <main id="main" className={cn('mx-auto w-full flex-1 px-4 py-8 sm:px-6', wide ? 'max-w-6xl' : 'max-w-5xl')}>{children}</main>
      <PublicFooter wide={wide} />
    </div>
  );
}
