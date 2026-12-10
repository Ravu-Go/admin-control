import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../design/components';
import { IDLE_LIMIT_MS, IDLE_WARNING_MS, KEEPALIVE_MS, idleFor, markActivity } from './idle';

const INPUT = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
/** Deliberate input: it also answers the warning, so someone who keeps working is not signed out. Movement and scrolling are not. */
const DELIBERATE = new Set<string>(['pointerdown', 'keydown', 'touchstart']);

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
    stayRef.current = () => { stay(); check(); };
    // While the warning is open, stray movement or scrolling does not keep the session, but a click, tap or key press does
    // (on the page behind it or in the dialog). Clicking, Enter or Space on "Sign out now" is left to that button.
    const input = (event: Event) => {
      if (warning) {
        const target = event.target instanceof Element ? event.target : null;
        const signOutButton = !!target?.closest('[data-idle-sign-out]');
        const pressesSignOut = signOutButton && (event.type !== 'keydown' || ['Enter', ' '].includes((event as KeyboardEvent).key));
        if (DELIBERATE.has(event.type) && !pressesSignOut) stayRef.current();
        return;
      }
      if (Date.now() - lastMark >= 1_000) stay();
    };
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
    if (open && element && !element.open) {
      element.showModal();
      // showModal focuses the first button; staying signed in is the safe default for someone who is typing.
      element.querySelector<HTMLButtonElement>('[data-idle-stay]')?.focus();
    }
    if (!open && element?.open) element.close();
  }, [open]);

  return <dialog ref={dialog} className="confirm-dialog idle-dialog" role="alertdialog" aria-labelledby="idle-title" aria-describedby="idle-body" onCancel={event => { event.preventDefault(); stayRef.current(); }}>
    {open && <>
      <h2 id="idle-title">{t('idleWarningTitle')}</h2>
      <p id="idle-body">{t('idleWarningBody', { count: remaining })}</p>
      <div className="dialog-actions">
        <Button kind="secondary" data-idle-sign-out onClick={() => handlers.current.onIdle()}>{t('signOutNow')}</Button>
        <Button kind="primary" data-idle-stay onClick={() => stayRef.current()}>{t('staySignedIn')}</Button>
      </div>
    </>}
  </dialog>;
}
