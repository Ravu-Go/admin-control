import { testOrigin } from './test-origin';
import type { Page } from '@playwright/test';
import { mockStaffApi } from './staff-api';
import { accountFixture } from './accounts-fixture';

export async function mockAccounts(page: Page, options: { readOnly?: boolean; existingSession?: boolean } = {}) {
  if (!options.existingSession) await mockStaffApi(page, { authenticated: true, enabledFeatures: ['accounts'], permissions: options.readOnly ? ['accounts.read'] : ['accounts.read', 'accounts.manage'] });
  const state = { account: accountFixture(), status: 200, listStatus: 200, delay: 0, readDelay: 0, empty: false, calls: [] as { body: Record<string, unknown>; key: string }[], queries: [] as URL[],
    edits: [] as { method: string; path: string; body: Record<string, unknown>; key: string }[], editError: null as null | { status: number; error: string }, stepUps: [] as string[] };
  await page.route('**/api/v1/admin/console/auth/step-up', async route => {
    const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, x-xsrf-token', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    state.stepUps.push(route.request().postDataJSON().action);
    return route.fulfill({ headers, json: { data: { action: route.request().postDataJSON().action, expires_at: new Date(Date.now() + 300000).toISOString() } } });
  });
  await page.route('**/api/v1/admin/console/accounts**', async route => {
    const url = new URL(route.request().url());
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const json = (status: number, data: unknown) => route.fulfill({ status, headers, body: JSON.stringify(status === 200 ? { data, meta: { server_time: '2026-11-27T08:00:00Z', pagination: { page: 1, per_page: 25, total: state.empty ? 0 : 6, last_page: 1 } } } : { error: status === 409 ? 'version_conflict' : 'unavailable' }) });
    const method = route.request().method();
    if (method === 'PATCH' || url.pathname.endsWith('/contact')) {
      const body = route.request().postDataJSON();
      state.edits.push({ method, path: url.pathname, body, key: route.request().headers()['idempotency-key'] ?? '' });
      if (state.editError) return route.fulfill({ status: state.editError.status, headers, body: JSON.stringify({ message: 'Refused', error: state.editError.error }) });
      const contact = method !== 'PATCH';
      state.account = { ...state.account, version: state.account.version + 1,
        ...(contact ? { ...(body.phone ? { phone_masked: '+255 *** *** ' + String(body.phone).slice(-3) } : {}), ...(body.email ? { email_masked: String(body.email)[0] + '***@' + String(body.email).split('@')[1] } : {}) } : { display_name: String(body.display_name).split(' ')[0] + ' ' + String(body.display_name).split(' ').at(-1)?.[0] + '.' }),
        history: [...state.account.history, { id: String(state.account.history.length + 2), action: contact ? 'account.contact_changed' : 'account.updated', created_at: '2026-11-27T08:00:00Z' }] };
      return json(200, state.account);
    }
    if (method === 'POST') {
      const body = route.request().postDataJSON();
      state.calls.push({ body, key: route.request().headers()['idempotency-key'] ?? '' });
      if (state.delay) await new Promise(resolve => setTimeout(resolve, state.delay));
      if (state.status !== 200) return json(state.status, null);
      state.account = { ...state.account, account_status: body.status, version: state.account.version + 1, history: [...state.account.history, { id: '2', action: 'account.status_changed', created_at: '2026-11-27T08:00:00Z' }] };
      return json(200, state.account);
    }
    if (state.readDelay) await new Promise(resolve => setTimeout(resolve, state.readDelay));
    if (url.pathname.endsWith('/accounts')) {
      state.queries.push(url);
      const names = ['Amina M.', 'Alex M.', 'Juma K.', 'Neema S.', 'Client B.', 'Driver C.'];
      const rows = names.map((name, index) => ({ ...accountFixture(String(14 + index)), display_name: name, kind: [1, 4].includes(index) ? 'client' : 'driver', account_status: index === 5 ? 'suspended' : 'active' }));
      const audience = url.searchParams.get('audience');
      return json(state.listStatus, (state.empty ? [] : rows).filter(row => audience === 'drivers' ? row.kind === 'driver' : audience === 'clients' ? row.kind === 'client' : true));
    }
    return json(state.listStatus, state.account);
  });
  return state;
}
