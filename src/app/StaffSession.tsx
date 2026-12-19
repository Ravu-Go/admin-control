import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { loadStaffSession, signOutStaff, StaffAuthError, type StaffBootstrap } from '../api/staff-auth';
import { StaffAuthority } from './StaffAuthority';
import { IdleSignOut } from './IdleSignOut';
import { IDLE_LIMIT_MS, idleFor, markActivity } from './idle';

type SessionValue = { session: StaffBootstrap | null; checking: boolean; unavailable: boolean; idleSignedOut: boolean; refresh: () => Promise<boolean>; clear: () => void };
const Context = createContext<SessionValue | null>(null);
export function StaffSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StaffBootstrap | null>(null);
  const [checking, setChecking] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [idleSignedOut, setIdleSignedOut] = useState(false);
  const queryClient = useQueryClient();
  const generation = useRef(0);
  const clear = useCallback(() => { generation.current++; setSession(null); queryClient.clear();
    try { Object.keys(sessionStorage).filter(key => key.startsWith('ravu-review:')).forEach(key => sessionStorage.removeItem(key)); } catch { /* Storage can be unavailable. */ }
  }, [queryClient]);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    try { const result = await loadStaffSession(); if (request !== generation.current) return false; setSession(result); setIdleSignedOut(false); setUnavailable(false); setChecking(false); return true; }
    catch (error) {
      if (request !== generation.current) return false;
      // Only an ended session signs out. A rate limit, timeout or dropped connection during a keepalive keeps the
      // signed-in console; the server still refuses any request once the session has really expired.
      if (error instanceof StaffAuthError && [401, 419].includes(error.status)) { clear(); setUnavailable(false); setChecking(false); }
      return false;
    }
  }, [clear]);
  useEffect(() => {
    markActivity();
    const request = ++generation.current;
    let cancelled = false;
    void loadStaffSession().then(result => {
      if (!cancelled && request === generation.current) { setSession(result); setUnavailable(false); setChecking(false); }
    }).catch(error => {
      if (!cancelled && request === generation.current) { clear(); setUnavailable(!(error instanceof StaffAuthError && error.status === 401)); setChecking(false); }
    });
    return () => { cancelled = true; };
  }, [clear]);
  // Ends the session after 10 minutes without input: signs out on the server (best effort), clears cached data, explains on sign-in.
  const signOutIdle = useCallback(() => { void signOutStaff().catch(() => undefined); clear(); setIdleSignedOut(true); }, [clear]);
  useEffect(() => {
    if (!session) return;
    // Idle time is governed by input (IdleSignOut); this timer enforces the absolute deadline.
    const delay = Date.parse(session.session_expires_at) - Date.now();
    const timer = window.setTimeout(clear, Math.max(0, Math.min(delay, 2_147_483_647)));
    const checkOnFocus = () => { if (idleFor() >= IDLE_LIMIT_MS) signOutIdle(); else void refresh(); };
    window.addEventListener('focus', checkOnFocus);
    return () => { window.clearTimeout(timer); window.removeEventListener('focus', checkOnFocus); };
  }, [session, clear, refresh, signOutIdle]);
  return <Context.Provider value={{ session, checking, unavailable, idleSignedOut, refresh, clear }}><StaffAuthority.Provider value={!checking && !unavailable && session?.is_super_admin === true}>{children}</StaffAuthority.Provider>{session && <IdleSignOut onIdle={signOutIdle} onKeepAlive={() => { void refresh(); }}/>}</Context.Provider>;
}
export function useStaffSession() { const value = useContext(Context); if (!value) throw new Error('StaffSessionProvider is required'); return value; }
