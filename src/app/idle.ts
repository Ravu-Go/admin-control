/** Console sessions sign out after 10 minutes without keyboard, pointer, scroll or touch input (matches the API idle limit). */
export const IDLE_LIMIT_MS = 10 * 60_000;
/** The warning appears this long before the limit. */
export const IDLE_WARNING_MS = 60_000;
/** While someone is working, renew the server session at most this often. */
export const KEEPALIVE_MS = 60_000;
const KEY = 'ravu-console:last-activity';
let local = Date.now();

/** Latest input time across every open console tab. */
export function lastActivity(): number {
  try { const shared = Number(localStorage.getItem(KEY)); if (Number.isFinite(shared) && shared > local) local = shared; } catch { /* Storage can be unavailable. */ }
  return local;
}
export function markActivity(at = Date.now()): void {
  local = Math.max(local, at);
  try { localStorage.setItem(KEY, String(local)); } catch { /* Storage can be unavailable. */ }
}
export function idleFor(now = Date.now()): number { return now - lastActivity(); }
