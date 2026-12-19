import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { completeNotification, dismissNotification, loadNotifications, type NotificationList, type StaffNotification } from '../../api/notifications';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { describe, useCopy } from './notification-copy';

type Permission = 'unsupported' | NotificationPermission;
type Value = {
  list: NotificationList | null; failed: boolean; busy: string | null; notice: string;
  dismiss: (item: StaffNotification) => Promise<void>; done: (item: StaffNotification) => Promise<void>;
  desktop: Permission; enableDesktop: () => Promise<void>;
};
const Context = createContext<Value | null>(null);
const ANNOUNCED = 'ravu-notify:announced';
export const notificationKeys = { open: ['notifications', 'open'] as const, done: ['notifications', 'done'] as const };

const desktopPermission = (): Permission => typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported';
function announced(): Set<string> {
  try { return new Set(JSON.parse(sessionStorage.getItem(ANNOUNCED) ?? '[]') as string[]); } catch { return new Set(); }
}

/** Polls the Notification Center, raises desktop alerts for new urgent items while the console is in the background, and runs Dismiss / Done. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { clear } = useStaffSession();
  const { text } = useCopy();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [desktop, setDesktop] = useState<Permission>(desktopPermission);
  const result = useQuery({ queryKey: notificationKeys.open, queryFn: ({ signal }) => loadNotifications('open', signal), refetchInterval: 15_000, retry: false });
  useEffect(() => { if (result.error instanceof StaffAuthError && [401, 419].includes(result.error.status)) clear(); }, [result.error, clear]);

  useEffect(() => {
    if (!result.data) return;
    const seen = announced();
    const fresh = result.data.data.filter(item => item.urgency === 'urgent' && !item.dismissed && !seen.has(item.id));
    if (fresh.length === 0) return;
    // Desktop alerts only when the console is not in front; in front, the in-console alert is enough.
    if (desktopPermission() === 'granted' && document.visibilityState === 'hidden') {
      for (const item of fresh.slice(0, 3)) {
        const { title, detail, link } = describe(item, text);
        const alert = new window.Notification(title, { body: detail, tag: `ravu-${item.id}` });
        alert.onclick = () => { window.focus(); navigate(link); alert.close(); };
      }
    }
    fresh.forEach(item => seen.add(item.id));
    try { sessionStorage.setItem(ANNOUNCED, JSON.stringify([...seen].slice(-200))); } catch { /* Storage can be unavailable. */ }
  }, [result.data, text, navigate]);

  const run = useCallback(async (item: StaffNotification, action: typeof dismissNotification, success: string) => {
    setBusy(item.id); setNotice('');
    try { await action(item); setNotice(success); }
    catch (failure) {
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      setNotice(failure instanceof StaffAuthError && failure.status === 409
        ? text('This notification changed or is already done. The list has been refreshed.', 'Arifa hii imebadilika au tayari imekamilika. Orodha imesasishwa.')
        : text('That did not go through. Try again.', 'Haikufanikiwa. Jaribu tena.'));
    } finally {
      setBusy(null);
      await client.invalidateQueries({ queryKey: ['notifications'] });
    }
  }, [client, clear, text]);
  const dismiss = useCallback((item: StaffNotification) => run(item, dismissNotification, text('Alert dismissed. It stays open in Notifications.', 'Tahadhari imeondolewa. Inabaki wazi kwenye Arifa.')), [run, text]);
  const done = useCallback((item: StaffNotification) => run(item, completeNotification, text('Marked as done for everyone.', 'Imewekwa kuwa imekamilika kwa wote.')), [run, text]);
  const enableDesktop = useCallback(async () => {
    if (desktopPermission() === 'unsupported') return;
    setDesktop(await window.Notification.requestPermission());
  }, []);

  return <Context.Provider value={{ list: result.data ?? null, failed: result.isError, busy, notice, dismiss, done, desktop, enableDesktop }}>{children}</Context.Provider>;
}

export function useNotifications() {
  const value = useContext(Context);
  if (!value) throw new Error('NotificationsProvider is required');
  return value;
}
