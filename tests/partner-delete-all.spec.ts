import { test, expect } from '@playwright/test';
import { mockPartners, partnerFixture } from './support/partners-api';
import { mockStaffApi } from './support/staff-api';
import { testOrigin } from './support/test-origin';

test('a Super Administrator permanently deletes all deleted partners and sees which were kept', async ({ page }) => {
  await mockPartners(page);
  await mockStaffApi(page, { authenticated: true, superAdmin: true, enabledFeatures: ['partners'], permissions: ['marketplace.read', 'marketplace.manage', 'marketplace.approve', 'access.manage', 'access.approve'] });
  await page.route('**/api/v1/admin/console/auth/step-up', route => route.fulfill({ headers: { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, x-xsrf-token', 'access-control-allow-methods': 'POST, OPTIONS' },
    ...(route.request().method() === 'OPTIONS' ? { status: 204 } : { json: { data: { action: route.request().postDataJSON().action, expires_at: new Date(Date.now() + 300000).toISOString() } } }) }));
  let deleted = ['Example Café', 'Example Garage', 'Example Pharmacy'].map((name, index) => ({ ...partnerFixture(String(index + 7)), name, status: 'archived' as const }));
  let command: unknown;
  await page.route(/\/console\/partners(\?|\/deleted\/permanent-deletion$)/, route => {
    const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key,accept' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (route.request().method() === 'POST') {
      command = route.request().postDataJSON();
      deleted = deleted.slice(0, 1);
      return route.fulfill({ headers, json: { data: { deleted: 2, kept: 1 } } });
    }
    return route.fulfill({ headers, json: { data: deleted, meta: { server_time: '2026-12-01T10:00:00Z', pagination: { page: 1, per_page: 25, total: deleted.length, last_page: 1 } } } });
  });
  await page.goto('/partners?view=deleted');
  await page.getByRole('button', { name: 'Delete all permanently…' }).click();
  const dialog = page.locator('dialog.confirm-dialog');
  await expect(dialog.getByRole('heading')).toHaveText('Delete all 3 deleted partners permanently · cannot be undone · partners with offers are kept');
  await dialog.locator('textarea').fill('Fictional clean-up of deleted partners');
  await dialog.locator('input[type=checkbox]').check();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  expect(command).toBeUndefined();
  await page.getByLabel('Current password', { exact: true }).fill('Fictional-Password1234!');
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Partners deleted permanently: 2.' })).toContainText('offer requests: 1.');
  await expect(page.getByText('Example Garage')).toHaveCount(0);
  expect(command).toEqual({ expected_count: 3, confirmed: true, reason: 'Fictional clean-up of deleted partners' });
});
