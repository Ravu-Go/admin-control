import { test, expect } from '@playwright/test';
import { mockStaffApi } from './support/staff-api';
import { testOrigin } from './support/test-origin';

test('a deleted offer leaves the directory and shows its deleting staff member', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true, superAdmin: true, permissions: ['marketplace.read', 'marketplace.approve'] });
  const base = '**/api/v1/admin/console';
  const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key' };
  const time = '2026-12-12T16:00:00Z';
  const offer = { id: '41', version: 1, created_at: time, updated_at: time, created_by: null, updated_by: null, partner_id: '7',
    partner_name: 'Fictional Cafe', title: { en: 'Fictional lunch offer', sw: 'Ofa ya majaribio' }, status: 'published', audience: 'all',
    starts_at: time, ends_at: '2027-01-12T16:00:00Z', redemption_limit: null, discount_percent: 10, discount_code: null,
    redemptions: { confirmed: 1, pending: 0 }, confirmed_savings: { currency: 'TZS', amount_minor: 1000 } };
  let archived = false;
  await page.route(base + '/auth/step-up', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    expect(route.request().postDataJSON().action).toBe('marketplace.approve');
    await route.fulfill({ headers, json: { data: { action: 'marketplace.approve', expires_at: new Date(Date.now() + 120_000).toISOString() } } });
  });
  await page.route(base + '/offers**', async route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const url = new URL(request.url());
    if (url.pathname.endsWith('/41/archive')) {
      expect(request.postDataJSON()).toMatchObject({ version: 1, confirmed: true, reason: 'Fictional offer withdrawn by staff' });
      archived = true;
      return route.fulfill({ headers, json: { data: { id: '41', version: 2, status: 'deleted' }, meta: { server_time: time, savings_changed: false } } });
    }
    const data = url.searchParams.get('status') === 'deleted'
      ? (archived ? [{ ...offer, status: 'deleted', version: 2, deleted_at: time, deleted_by: '8', deleted_by_name: 'Fictional owner' }] : [])
      : (archived ? [] : [offer]);
    return route.fulfill({ headers, json: { data, meta: { server_time: time, pagination: { page: 1, per_page: 25, last_page: 1, total: data.length } } } });
  });

  await page.goto('/partners?view=offers');
  await page.getByRole('button', { name: 'Delete offer…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('Fictional offer withdrawn by staff');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  expect(archived).toBe(false);
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password');
  await page.getByRole('button', { name: 'Verify and continue', exact: true }).click();
  await expect(page.getByText('Fictional lunch offer', { exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Deleted', exact: true }).click();
  await page.getByRole('tab', { name: 'Deleted offers', exact: true }).click();
  const deleted = page.getByRole('row').filter({ hasText: 'Fictional lunch offer' });
  await expect(deleted).toContainText('Fictional owner');
  await expect(deleted).toContainText('12 Dec 2026');
  await expect(deleted.getByRole('button', { name: 'Delete offer…' })).toHaveCount(0);
});
