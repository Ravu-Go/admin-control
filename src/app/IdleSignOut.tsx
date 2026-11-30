import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../design/components';
import { IDLE_LIMIT_MS, IDLE_WARNING_MS, KEEPALIVE_MS, idleFor, markActivity } from './idle';

const INPUT = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

/** Tracks input while signed in, warns a minute before the idle limit and signs out when it is reached. */
export function IdleSignOut({ onIdle, onKeepAlive }: { onIdle: () => void; onKeepAlive: () => void }) {
  const { t } = useTranslation();
  const [remaining, setRemaining] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const handlers = useRef({ onIdle, onKeepAlive });
  useEffect(() => { handlers.current = { onIdle, onKeepAlive }; });
  const stayRef = useRef(() => {});

  useEffect(() => {
    let warning = false;
    let lastMark = 0;
    let lastKeepAlive = Date.now();
    const check = () => {
      const idle = idleFor();
      if (idle >= IDLE_LIMIT_MS) { handlers.current.onIdle(); return; }
      warning = idle >= IDLE_LIMIT_MS - IDLE_WARNING_MS;
      setRemaining(warning ? Math.ceil((IDLE_LIMIT_MS - idle) / 1_000) : null);
    };
    const stay = () => {
      const now = Date.now();
      markActivity(now); lastMark = now;
      if (now - lastKeepAlive >= KEEPALIVE_MS) { lastKeepAlive = now; handlers.current.onKeepAlive(); }
    };
    // While the warning is open only its buttons (or Escape) keep the session; stray movement does not.
    const input = () => { if (!warning && Date.now() - lastMark >= 1_000) stay(); };
    stayRef.current = () => { stay(); check(); };
    markActivity();
    INPUT.forEach(name => window.addEventListener(name, input, { capture: true, passive: true }));
    const timer = window.setInterval(check, 1_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('storage', check);
    return () => {
      INPUT.forEach(name => window.removeEventListener(name, input, { capture: true }));
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('storage', check);
    };
  }, []);

  const open = remaining !== null;
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    if (!open && element?.open) element.close();
  }, [open]);

  return <dialog ref={dialog} className="confirm-dialog idle-dialog" role="alertdialog" aria-labelledby="idle-title" aria-describedby="idle-body" onCancel={event => { event.preventDefault(); stayRef.current(); }}>
    {open && <>
      <h2 id="idle-title">{t('idleWarningTitle')}</h2>
      <p id="idle-body">{t('idleWarningBody', { count: remaining })}</p>
      <div className="dialog-actions">
        <Button kind="secondary" onClick={() => handlers.current.onIdle()}>{t('signOutNow')}</Button>
        <Button kind="primary" autoFocus onClick={() => stayRef.current()}>{t('staySignedIn')}</Button>
      </div>
    </>}
  </dialog>;
}
