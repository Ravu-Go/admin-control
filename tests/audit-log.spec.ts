import { testOrigin } from './support/test-origin';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockStaffApi } from './support/staff-api';

const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true' };
const entry = (id: number, action: string, extra: Record<string, unknown> = {}) => ({
  id: String(id), occurred_at: `2026-11-30T09:${String(10 + id).padStart(2, '0')}:00Z`, action, actor: { id: '21', kind: 'rider', label: 'Rider 21' },
  subject: { type: 'User', id: '21', label: 'Rider 21' }, subject_version: null, reason: null, request_id: 'req-' + id, changes: null, old_values: null, new_values: null, ...extra,
});

async function setup(page: import('@playwright/test').Page) {
  await mockStaffApi(page, { authenticated: true, permissions: ['overview.read', 'audit.read'] });
  const state = { queries: [] as URL[], entries: [
    entry(2, 'member.activity', { changes: { method: 'POST', route: 'api/v1/saved-places', status: 201 } }),
    entry(1, 'member.signed_in', { changes: { refreshable: true } }),
  ] };
  await page.route('**/api/v1/admin/console/audit?*', route => {
    state.queries.push(new URL(route.request().url()));
    return route.fulfill({ status: 200, headers, body: JSON.stringify({ data: state.entries, meta: { pagination: { page: 1, per_page: 50, total: state.entries.length, last_page: 1 }, request_id: 'x', server_time: '2026-11-30T09:30:00Z' } }) });
  });
  return state;
}

test('the audit log lists member sign-ins and app activity, filters on the server and stays live', async ({ page }) => {
  test.setTimeout(60_000);
  const state = await setup(page);
  await page.clock.install();
  await page.goto('/administration/audit');
  const signIn = page.getByRole('row').filter({ hasText: 'Signed in to the app' });
  await expect(signIn).toContainText('Rider 21');
  await expect(page.getByRole('row').filter({ hasText: 'App action · POST saved-places' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Live' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Member activity', exact: true }).click();
  await expect(page).toHaveURL(/filter=members/);
  await expect.poll(() => state.queries.at(-1)?.searchParams.get('category')).toBe('members');
  // Live: a new entry appears without reloading.
  state.entries = [entry(3, 'member.signed_out'), ...state.entries];
  await page.clock.runFor(11_000);
  await expect(page.getByRole('row').filter({ hasText: 'Signed out of the app' })).toBeVisible();
  await page.getByRole('button', { name: 'Live' }).click();
  await expect(page.getByRole('button', { name: 'Paused' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('searchbox', { name: 'Search actions' }).fill('member.signed');
  await expect.poll(() => state.queries.at(-1)?.searchParams.get('q')).toBe('member.signed');
  const audit = await new AxeBuilder({ page }).include('.audit-log').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(audit.violations.filter(item => ['serious', 'critical'].includes(item.impact ?? ''))).toEqual([]);
});

test('a denied audit read says so and shows no entries', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true, permissions: ['overview.read', 'audit.read'] });
  await page.route('**/api/v1/admin/console/audit?*', route => route.fulfill({ status: 403, headers, body: JSON.stringify({ error: 'forbidden' }) }));
  await page.goto('/administration/audit');
  await expect(page.getByRole('alert')).toContainText('You do not have access to the audit log.');
  await expect(page.getByRole('row')).toHaveCount(0);
});
