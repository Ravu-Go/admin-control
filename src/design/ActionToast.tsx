import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import './ActionToast.css';

export const ACTION_TOAST_DURATION = 5000;
type Props = { message: string; kind?: 'success' | 'error'; action?: ReactNode };

/** A transient action result, not a replacement for validation or persistent warnings. */
export function ActionToast({ message, kind = 'success', action }: Props) {
  return <TimedToast key={kind + ':' + message} message={message} kind={kind} action={action}/>;
}

function TimedToast({ message, kind = 'success', action }: Props) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), ACTION_TOAST_DURATION);
    return () => window.clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return <div className={`action-toast action-toast--${kind}`}>
    <span className="action-toast-icon" aria-hidden="true">{kind === 'success' ? '✓' : '!'}</span>
    <div className="action-toast-content">
      <p role={kind === 'success' ? 'status' : 'alert'}>{message}</p>
      {action}
    </div>
    <button className="action-toast-close" type="button" aria-label={t('close')} onClick={() => setVisible(false)}>×</button>
  </div>;
}
