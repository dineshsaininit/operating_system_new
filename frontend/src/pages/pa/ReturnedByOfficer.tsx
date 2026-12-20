/**
 * PA console card: cases the executive returned, with the reason and time. Polls every 20 seconds while the
 * tab is visible. The PA can resubmit once the work is fixed; the case then reappears in the executive's Cases.
 * Resubmitting uses the same "never claim unconfirmed success" rule as the executive's decision screen.
 */
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CornerUpLeft, Loader2, RefreshCw } from 'lucide-react';
import { useApi } from '@/services/useApi';
import { officeApi, isNetworkFailure, newRequestId } from '@/services/officeApi';
import { useApp } from '@/store/AppContext';
import { useToast } from '@/store/ToastContext';
import { Modal, Textarea } from '@/components/ui';
import type { ReturnedCase } from '@/shared/officeTypes';
import { EmptyBlock, ErrorBlock, LastUpdated, LoadingBlock, fmtWhen, tapPrimary, tapSecondary, useT } from '@/components/officer';
import { cn } from '@/lib/utils';

export function ReturnedByOfficer() {
  const { t, f, lang } = useT();
  const { data, loading, error, reload, lastUpdated } = useApi(() => officeApi.cases.returned(), [], { pollMs: 20_000 });
  const [open, setOpen] = useState<ReturnedCase | null>(null);

  return (
    <section aria-labelledby="pa-returned" className="mt-5 rounded-2xl border border-amber-600/40 bg-surface p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 id="pa-returned" className="flex items-center gap-2 text-lg font-bold text-ink"><CornerUpLeft className="h-5 w-5 text-warn" aria-hidden />{t('returnedByOfficer')}{data && <span className="tabular-nums text-muted">({data.length})</span>}</h2>
          <p className="text-sm text-muted">{t('returnedSubtitle')}</p>
        </div>
        <LastUpdated at={lastUpdated} error={error} onRetry={reload} />
      </div>
      {loading && !data ? <LoadingBlock /> : !data ? <ErrorBlock error={error ?? new Error(t('errorTitle'))} onRetry={reload} /> :
        data.length === 0 ? <EmptyBlock title={t('noReturned')} /> : (
          <ul className="space-y-2">
            {data.map((r) => (
              <li key={r.id} className="rounded-xl border border-line p-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <Link to={`/exec/cases/${encodeURIComponent(r.id)}`} className="inline-flex min-h-11 items-center break-words text-base font-semibold text-ink underline-offset-2 hover:text-primary hover:underline">{r.title}</Link>
                    <p className="break-words text-base text-ink"><span className="font-semibold">{t('reasonLabel')}:</span> {r.reason}</p>
                    <p className="text-sm text-muted">{f('returnedAt', { time: fmtWhen(r.returnedAt, lang) })} · {f('byWhom', { who: r.returnedBy })} · {r.responsibleOfficer}{r.ward ? ` · ${f('wardN', { w: r.ward })}` : ''}</p>
                  </div>
                  <button type="button" className={cn(tapPrimary, 'w-full shrink-0 sm:w-auto')} onClick={() => setOpen(r)}><RefreshCw className="h-4 w-4" aria-hidden />{t('resubmit')}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      {open && <ResubmitDialog item={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); reload(); }} />}
    </section>
  );
}

type State = 'idle' | 'sending' | 'checking' | 'unknown' | 'not-received';

function ResubmitDialog({ item, onClose, onDone }: { item: ReturnedCase; onClose: () => void; onDone: () => void }) {
  const { t } = useT();
  const { online } = useApp();
  const { toast } = useToast();
  const [note, setNote] = useState('');
  const [state, setState] = useState<State>('idle');
  const req = useRef<string | null>(null);

  async function check() {
    if (!req.current) return;
    setState('checking');
    try {
      const r = await officeApi.cases.checkRequest(item.id, req.current);
      if (r.applied) { toast('success', t('confirmedByServer')); onDone(); } else setState('not-received');
    } catch (e) {
      if (isNetworkFailure(e)) setState('unknown');
      else { toast('error', t('actionFailed'), (e as Error).message); setState('idle'); req.current = null; }
    }
  }

  async function send() {
    req.current ??= newRequestId();
    setState('sending');
    try {
      await officeApi.cases.resubmit(item.id, { requestId: req.current, expectedStage: item.stage, note: note.trim() || undefined });
      toast('success', t('resubmitted'), t('auditedNote'));
      onDone();
    } catch (e) {
      if (isNetworkFailure(e)) { void check(); return; }
      toast('error', t('actionFailed'), (e as Error).message);
      req.current = null;
      setState('idle');
    }
  }

  const waiting = state === 'sending' || state === 'checking';
  const uncertain = state === 'unknown' || state === 'checking';
  return (
    <Modal open onClose={waiting ? () => undefined : onClose} size="sm" title={t('resubmit')} subtitle={item.title}
      footer={<>
        <button type="button" className={tapSecondary} disabled={waiting} onClick={onClose}>{t('cancel')}</button>
        {state === 'unknown'
          ? <button type="button" className={tapSecondary} onClick={() => void check()}><RefreshCw className="h-4 w-4" aria-hidden />{t('checkAgain')}</button>
          : <button type="button" className={tapPrimary} disabled={waiting || !online} onClick={() => void send()}>{state === 'not-received' ? t('sendAgain') : t('resubmit')}</button>}
      </>}>
      <p className="mb-3 break-words text-base text-ink"><span className="font-semibold">{t('reasonLabel')}:</span> {item.reason}</p>
      <label className="block">
        <span className="mb-1 block text-base font-semibold text-ink">{t('resubmitNote')}</span>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} className="text-base" disabled={state !== 'idle'} />
      </label>
      {state === 'sending' && <p className="mt-3 flex items-center gap-2 text-base" role="status"><Loader2 className="h-5 w-5 animate-spin" aria-hidden />{t('sending')}</p>}
      {(uncertain || state === 'not-received') && (
        <div className={cn('mt-3 rounded-xl border-2 border-amber-600 bg-amber-50 p-3 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100')} role="alert">
          <p className="flex items-center gap-2 font-bold"><AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />{t('statusUnknown')}</p>
          {state === 'checking' && <p className="mt-1 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t('checkingServer')}</p>}
          {state === 'unknown' && <p className="mt-1">{t('stillUnknown')}</p>}
          {state === 'not-received' && <p className="mt-1">{t('notReceived')}</p>}
        </div>
      )}
    </Modal>
  );
}
