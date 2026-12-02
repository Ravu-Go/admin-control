import { testOrigin } from './test-origin';
import type { Page } from '@playwright/test';
import type { components } from '../../src/api/generated/admin';

type Item = components['schemas']['StaffNotification'];
const base = { context: {}, urgent_since: null, status: 'open', done_at: null, done_reason: null, done_by: null, dismissed: false, version: 1 } as const;
export const notificationFixtures = (): Item[] => [
  { ...base, id: '1', kind: 'sos.raised', urgency: 'urgent', subject: { type: 'incident', id: '42' }, context: { trip_id: '881' }, raised_at: '2026-12-02T09:50:00Z', urgent_since: '2026-12-02T09:50:00Z' },
  { ...base, id: '2', kind: 'access.request', urgency: 'urgent', subject: { type: 'access_request', id: '9' }, context: { request_kind: 'role' }, raised_at: '2026-12-02T09:40:00Z', urgent_since: '2026-12-02T09:40:00Z' },
  { ...base, id: '3', kind: 'partner.approval', urgency: 'normal', subject: { type: 'partner', id: '7' }, raised_at: '2026-12-02T08:00:00Z' },
];

/** Notification Center API with dismiss / done that update the list like the server does. */
export async function mockNotifications(page: Page, items = notificationFixtures()) {
  const state = { items, calls: [] as { path: string; body: unknown; key: string }[] };
  await page.route(/\/api\/v1\/admin\/console\/notifications/, async route => {
    const url = new URL(route.request().url());
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key,accept' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const meta = { server_time: new Date().toISOString(), request_id: 'fixture-request' };
    if (route.request().method() === 'POST') {
      state.calls.push({ path: url.pathname, body: route.request().postDataJSON(), key: route.request().headers()['idempotency-key'] ?? '' });
      const [, id, action] = /notifications\/(\d+)\/(dismiss|done)$/.exec(url.pathname) ?? [];
      const item = state.items.find(entry => entry.id === id);
      if (!item) return route.fulfill({ status: 404, headers, body: '{}' });
      const next: Item = action === 'dismiss' ? { ...item, dismissed: true }
        : { ...item, status: 'done', version: item.version + 1, done_at: new Date().toISOString(), done_reason: 'staff', done_by: { id: '1', label: 'Fictional owner' } };
      state.items = state.items.map(entry => entry.id === id ? next : entry);
      return route.fulfill({ status: 200, headers, body: JSON.stringify({ data: next, meta }) });
    }
    const open = state.items.filter(item => item.status === 'open');
    const data = url.searchParams.get('status') === 'done' ? state.items.filter(item => item.status === 'done') : open;
    return route.fulfill({ status: 200, headers, body: JSON.stringify({ data, meta: { ...meta, counts: { open: open.length,
      urgent: open.filter(item => item.urgency === 'urgent').length, alerts: open.filter(item => item.urgency === 'urgent' && !item.dismissed).length } } }) });
  });
  return state;
}
