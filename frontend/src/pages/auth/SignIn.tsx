import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, Globe, Ticket, Eye, EyeOff, Loader2, LogIn, MonitorSmartphone, Info } from 'lucide-react';
import { useApp } from '@/store/AppContext';
import { ROLE_META } from '@/config/navigation';
import { ACCOUNT_USERNAMES } from '@/config/accounts';
import { cn } from '@/lib/utils';
import { useSky } from '@/services/sky';
import { SkyToggle } from '@/components/Sky';
import { CityScene, sceneIsDark, sceneSky } from '@/components/CityScene';
import { BrandMark } from '@/components/layout/PublicChrome';
import { tFront } from '@/i18n/frontStrings';
import { BackendStatusPill } from '@/components/BackendStatus';
import { ApiError, USE_MOCK, http } from '@/services/http';
import { db } from '@/data/mockDb';
import { LANG_LABEL, translate } from '@/i18n/strings';
import { tSignIn, type SignInKey } from '@/i18n/signInStrings';
import type { Lang, RoleId } from '@/types';

interface DemoAccount { username: string; post: string; role: RoleId }
interface Health { demoMode?: boolean; demoAccounts?: DemoAccount[] }

/** Screen preview without a server: the seeded accounts from the in-browser synthetic data. */
const previewAccounts = (): DemoAccount[] =>
  db.users.filter((u) => u.status === 'active' && ACCOUNT_USERNAMES[u.id]).map((u) => ({ username: ACCOUNT_USERNAMES[u.id], post: u.post, role: u.role }));

export default function SignIn() {
  const { signIn, session, lang, setLang } = useApp();
  const nav = useNavigate();
  const t = (k: SignInKey, vars?: Record<string, string | number>) => tSignIn(k, lang, vars);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [demo, setDemo] = useState<{ known: boolean; on: boolean; accounts: DemoAccount[] }>(
    USE_MOCK ? { known: true, on: true, accounts: previewAccounts() } : { known: false, on: false, accounts: [] },
  );
  const passwordRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const sky = useSky();
  const { period, rain } = sky;
  const darkSky = sceneIsDark(period);

  useEffect(() => { if (session) nav(ROLE_META[session.user.role].home, { replace: true }); }, [session, nav]);

  useEffect(() => {
    if (USE_MOCK) return;
    let live = true;
    http<Health>('GET', '/health')
      .then((h) => { if (live) setDemo({ known: true, on: !!h.demoMode, accounts: h.demoMode ? h.demoAccounts ?? [] : [] }); })
      .catch(() => { /* the status pill already says the server is offline */ });
    return () => { live = false; };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) { setError(t('errRequired')); (username.trim() ? passwordRef : usernameRef).current?.focus(); return; }
    setBusy(true);
    try {
      const s = await signIn(username, password);
      nav(ROLE_META[s.user.role].home, { replace: true });
    } catch (err) {
      setPassword('');
      if (err instanceof ApiError) {
        if (err.status === 429) {
          const seconds = Number((err.details as Record<string, string> | undefined)?.retryAfterSeconds) || 900;
          setError(t('errLocked', { n: Math.max(1, Math.ceil(seconds / 60)) }));
        } else if (err.status === 401) setError(t('errWrong'));
        else if (err.status === 422) setError(t('errRequired'));
        else setError(t('errGeneric'));
      } else setError(USE_MOCK ? t('errGeneric') : t('errOffline'));
      setBusy(false);
      passwordRef.current?.focus();
    }
  };

  const pick = (a: DemoAccount) => { setUsername(a.username); setError(''); passwordRef.current?.focus(); };

  return (
    <div className={cn('signin grid min-h-full lg:grid-cols-[1.1fr_1fr]', sky.cleared && 'signin-swapped')}>
      {/* Clearing the sky swaps the sides on wide screens: form to the left, bright bay to the right. */}
      {/* City panel (wide screens only) */}
      <div className="signin-scene sky-fade relative hidden overflow-hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col" style={{ backgroundColor: sceneSky(period, rain) }}>
        <div className={cn('relative z-10 flex-none p-10 xl:p-12', darkSky ? 'text-[#FFF8EC]' : 'text-[#14223D]')}>
          <Link to="/" className="inline-flex items-center gap-3 rounded-xl">
            <BrandMark />
            <span>
              <span className="block font-display text-lg font-bold leading-tight">AASIOM Command OS</span>
              <span className="block text-sm opacity-85">{t('panelOffice')}</span>
            </span>
          </Link>
          <p className="mt-10 max-w-xl font-display text-4xl font-bold leading-[1.1] 2xl:text-5xl">{t('panelTitle')}</p>
          <p className="mt-4 max-w-lg text-base leading-relaxed opacity-90">{t('panelBody')}</p>
        </div>
        <CityScene period={period} rain={rain} className="-mt-24 min-h-0 w-full flex-1" />
        <SkyToggle sky={sky} big className="absolute bottom-6 right-6 z-10" />
      </div>

      {/* Form panel */}
      <div className="signin-form flex min-w-0 flex-col bg-surface">
        {/* Phones and tablets: a strip of the same bay above the form */}
        <div className="sky-fade relative h-40 flex-none overflow-hidden sm:h-52 lg:hidden" style={{ backgroundColor: sceneSky(period, rain) }}>
          <CityScene band period={period} rain={rain} className="h-full w-full" />
          <SkyToggle sky={sky} className="absolute bottom-3 right-3" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 text-xs sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="whitespace-nowrap rounded-full bg-amber-400/15 px-2.5 py-1 font-bold text-amber-700 dark:text-amber-300">{t('synthetic')}</span>
            <BackendStatusPill />
          </div>
          <div className="hidden items-center gap-4 font-medium text-muted sm:flex">
            <Link to="/public/request" className="flex items-center gap-1.5 hover:text-primary"><Globe className="h-3.5 w-3.5" aria-hidden />{translate('requestMeeting', lang)}</Link>
            <Link to="/public/status" className="flex items-center gap-1.5 hover:text-primary"><Ticket className="h-3.5 w-3.5" aria-hidden />{translate('checkStatus', lang)}</Link>
          </div>
        </div>

        <div className="flex flex-1 justify-center px-4 py-8 sm:items-center sm:p-10">
          <div className="w-full min-w-0 max-w-md">
            <Link to="/" className="mb-5 inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-primary underline-offset-4 hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden />{tFront('backToFront', lang)}
            </Link>
            <Link to="/" className="mb-6 flex items-center gap-3 lg:hidden">
              <BrandMark />
              <span className="min-w-0">
                <span className="block font-display text-lg font-bold leading-tight text-ink">AASIOM Command OS</span>
                <span className="block text-sm text-muted">{t('panelOffice')}</span>
              </span>
            </Link>
            {/* Language choice, always visible */}
            <div className="mb-6 flex flex-wrap items-center gap-2" role="group" aria-label={t('language')}>
              <span className="mr-1 text-sm font-semibold text-muted">{t('language')}</span>
              {(['en', 'mr', 'hi'] as Lang[]).map((l) => (
                <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} lang={l}
                  className={cn('min-h-[44px] rounded-lg border px-4 text-base font-semibold transition', lang === l ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink hover:border-primary/50')}>
                  {LANG_LABEL[l]}
                </button>
              ))}
            </div>

            <h1 className="text-4xl font-bold text-ink">{t('title')}</h1>
            <p className="mt-2 text-base text-muted">{t('lead')}</p>

            {USE_MOCK && (
              <div className="mt-5 flex gap-3 rounded-xl border border-amber-500/40 bg-amber-500/[0.08] p-4 text-amber-900 dark:text-amber-100" role="note">
                <MonitorSmartphone className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                <div>
                  <p className="text-base font-bold">{t('previewTitle')}</p>
                  <p className="mt-1 text-sm">{t('previewBody')}</p>
                </div>
              </div>
            )}

            <form className="mt-6 space-y-5" onSubmit={submit} noValidate autoComplete="off">
              <div>
                <label htmlFor="signin-username" className="mb-2 block text-base font-semibold">{t('username')}</label>
                <input id="signin-username" ref={usernameRef} value={username} onChange={(e) => setUsername(e.target.value)}
                  className="input h-12 text-base" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={64}
                  aria-invalid={!!error} aria-describedby={error ? 'signin-error' : undefined} autoFocus />
              </div>
              <div>
                <label htmlFor="signin-password" className="mb-2 block text-base font-semibold">{t('password')}</label>
                <div className="flex gap-2">
                  <input id="signin-password" ref={passwordRef} value={password} onChange={(e) => setPassword(e.target.value)}
                    type={showPassword ? 'text' : 'password'} className="input h-12 min-w-0 flex-1 text-base" autoComplete="off"
                    autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={256}
                    aria-invalid={!!error} aria-describedby={error ? 'signin-error' : undefined} />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword} aria-controls="signin-password"
                    aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                    className="flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink hover:border-primary/50">
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                    {showPassword ? t('hide') : t('show')}
                  </button>
                </div>
              </div>

              {error && <p id="signin-error" role="alert" className="rounded-lg bg-red-500/10 px-3 py-2.5 text-base font-medium text-danger">{error}</p>}

              <button type="submit" className="clay-btn w-full" disabled={busy}>
                {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <LogIn className="h-5 w-5" aria-hidden />}{busy ? t('signingIn') : t('submit')}
              </button>
            </form>

            {demo.known && !demo.on && !USE_MOCK && (
              <p className="mt-4 flex gap-2 text-sm text-muted"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t('noPassword')}</p>
            )}

            {demo.on && demo.accounts.length > 0 && (
              <section className="mt-8 border-t border-line pt-6" aria-labelledby="demo-accounts">
                <h2 id="demo-accounts" className="font-sans text-base font-bold">{t('demoTitle')}</h2>
                <p className="mt-1 text-sm text-muted">{USE_MOCK ? t('previewBody') : t('demoHint')}</p>
                <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {demo.accounts.map((a) => (
                    <li key={a.username}>
                      <button type="button" onClick={() => pick(a)}
                        className={cn('flex min-h-[52px] w-full flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition', username === a.username ? 'border-primary bg-primary/[0.06]' : 'border-line hover:border-primary/50')}>
                        <span className="flex items-center gap-2 text-sm font-semibold leading-snug">
                          <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full bg-gradient-to-br', ROLE_META[a.role]?.color)} aria-hidden />
                          {a.post}
                        </span>
                        <span className="mt-0.5 font-mono text-xs text-muted">{a.username}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {demo.accounts.some((a) => a.role === 'ROLE-11') && <p className="mt-3 text-sm text-priv">{t('privateNote')}</p>}
              </section>
            )}

            <p className="mt-8 flex gap-2 text-sm text-muted"><Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t('sharedDevice')}</p>

            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-5 text-sm font-medium sm:hidden">
              <Link to="/public/request" className="flex min-h-[44px] items-center gap-1.5 text-muted hover:text-primary"><Globe className="h-4 w-4" aria-hidden />{translate('requestMeeting', lang)}</Link>
              <Link to="/public/status" className="flex min-h-[44px] items-center gap-1.5 text-muted hover:text-primary"><Ticket className="h-4 w-4" aria-hidden />{translate('checkStatus', lang)}</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
