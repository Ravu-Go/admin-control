import { expect, test } from '@playwright/test';
import { mockStaffApi } from './support/staff-api';
import { testOrigin } from './support/test-origin';

const headers = {
  'access-control-allow-origin': testOrigin,
  'access-control-allow-credentials': 'true',
  'access-control-allow-methods': 'GET, PATCH, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, idempotency-key, x-xsrf-token',
};

test('A24 uses the current integration evidence and protects changes before publishing', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true, permissions: ['settings.read', 'settings.manage', 'integrations.read'] });
  const state = {
    key: 'dispatch_radius', version: 0, revision: 0, effective_number: 5, published: false,
    status: null as string | null, proposed_number: null as number | null, requested_by: null as string | null,
  };
  const writes: unknown[] = [];
  await page.route('**/api/v1/admin/console/integrations', route => route.fulfill({ headers, json: { data: [
    { key: 'maps', status: 'connected', last_evidence_at: '2026-12-12T08:00:00Z' },
    { key: 'mobile_money', status: 'degraded', last_evidence_at: null },
    { key: 'card_payments', status: 'not_connected', last_evidence_at: null },
  ] } }));
  await page.route('**/api/v1/admin/console/auth/step-up', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({ headers, json: { data: { action: 'settings.manage', expires_at: new Date(Date.now() + 300000).toISOString() }, meta: { server_time: new Date().toISOString() } } });
  });
  await page.route('**/api/v1/admin/console/configuration/dispatch_radius**', route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (request.method() === 'PATCH') {
      writes.push(request.postDataJSON());
      Object.assign(state, { version: 1, revision: 1, status: 'draft', proposed_number: 8, requested_by: '1' });
    }
    return route.fulfill({ headers, json: { data: state } });
  });
  await page.goto('/administration/settings?tab=integrations');
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await expect(page.getByText('Degraded', { exact: true })).toBeVisible();
  await expect(page.getByText('Not connected', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Dispatch and areas' }).click();
  await page.getByRole('spinbutton', { name: 'Dispatch radius (km)' }).fill('8');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional dispatch review');
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  expect(writes).toHaveLength(0);
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password');
  await page.getByRole('button', { name: 'Verify and continue', exact: true }).click();
  await expect(page.getByText('8 · Draft')).toBeVisible();
  await expect(page.getByText('5 · Default')).toBeVisible();
  expect(writes).toEqual([{ version: 0, confirmed: true, reason: 'Fictional dispatch review', number: 8 }]);
  await page.getByRole('button', { name: 'Review changes…' }).click();
  await expect(page.getByRole('region', { name: 'Change review' })).toContainText('5 → 8');
  await expect(page.getByRole('button', { name: 'Publish changes' })).toHaveCount(0);
});
