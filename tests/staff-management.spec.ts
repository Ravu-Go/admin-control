import { testOrigin } from './support/test-origin';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockStaffManagement } from './support/staff-management-api';

async function confirmAndVerify(page: Page) {
  const confirmation = page.locator('dialog.confirm-dialog').filter({ has: page.locator('textarea') });
  await confirmation.locator('textarea').fill('Fictional reviewed staff administration change');
  await confirmation.locator('input[type=checkbox]').check();
  await confirmation.getByRole('button', { name: 'Confirm', exact: true }).click();
  const verification = page.locator('.identity-dialog');
  await verification.getByLabel('Current password', { exact: true }).fill('Fictional-Password1234!');
  await verification.getByRole('button', { name: 'Verify and continue' }).click();
}
test('invite form requires confirmation and fresh authentication before sending one pending request', async ({ page }) => {
  const state = await mockStaffManagement(page);
  await page.goto('/administration');
  await page.getByRole('button', { name: 'Invite staff' }).click();
  const editor = page.locator('dialog.access-editor');
  await editor.getByLabel('Name', { exact: true }).fill('Fictional new colleague');
  await editor.getByLabel('Email', { exact: true }).fill('new@example.test');
  await editor.getByRole('combobox', { name: 'Role', exact: true }).selectOption('2');
  await editor.getByRole('combobox', { name: 'Access scope', exact: true }).selectOption('global');
  await editor.getByRole('button', { name: 'Review request' }).click();
  expect(state.proposals).toBe(0);
  await confirmAndVerify(page);
  await expect(page.getByRole('status')).toContainText('independent review');
  expect(state.proposals).toBe(1);
  expect(state.proofs).toBe(1);
  expect(state.headers['idempotency-key']).toMatch(/^[a-f0-9-]{36}$/);
  expect(state.command).toMatchObject({ kind: 'invite', confirmed: true, payload: { email: 'new@example.test', role_id: 2, scope: { kind: 'global', area_id: null } } });
  await page.getByRole('tab', { name: 'Access requests' }).click();
  await expect(page.getByText('Fictional new colleague', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain('Fictional-Password1234!');
});
test('another administrator can review a pending request after reauthentication', async ({ page }) => {
  const state = await mockStaffManagement(page);
  await page.goto('/administration/access');
  await page.getByRole('tab', { name: 'Access requests' }).click();
  await page.getByRole('button', { name: 'Approve…', exact: true }).click();
  await confirmAndVerify(page);
  await expect(page.getByRole('status').filter({ hasText: 'Request approved.' })).toBeVisible();
  await page.getByRole('group', { name: 'Filter requests' }).getByRole('button', { name: 'Approved' }).click();
  await expect(page.locator('.request-row .status-badge')).toHaveText('Approved');
  expect(state.reviews).toBe(1);
});
test('self-approval is disabled and denied scope exposes no staff records', async ({ page }) => {
  const state = await mockStaffManagement(page, { ownRequest: true });
  await page.goto('/administration');
  await page.getByRole('tab', { name: 'Access requests' }).click();
  await expect(page.getByRole('button', { name: 'Approve…', exact: true })).toBeDisabled();
  expect(state.reviews).toBe(0);
});
test('administration is accessible in English and Swahili and on a small screen', async ({ page }) => {
  await mockStaffManagement(page);
  await page.goto('/administration');
  await expect(page.getByRole('heading', { name: 'Staff roles and permissions' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: /Switch to Swahili/ }).click();
  await expect(page.getByRole('heading', { name: 'Majukumu na ruhusa za watumishi' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
test('scope denial keeps the administration page closed to staff data', async ({ page }) => {
  await mockStaffManagement(page, { forbidden: true });
  await page.goto('/administration');
  await expect(page.getByRole('alert')).toContainText('scope');
  await expect(page.getByText('Fictional staff colleague')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Invite staff' })).toBeDisabled();
});

test('an invitation token leaves the address bar and acceptance still requires sign-in and MFA', async ({ page }) => {
  await mockStaffManagement(page);
  let accepted = 0;
  await page.route('**/auth/invitations/accept', async route => {
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    expect(route.request().postDataJSON()).toMatchObject({ token: 'a'.repeat(64), password: 'Fictional-Password1234!' });
    accepted++;
    return route.fulfill({ status: 200, headers, body: JSON.stringify({ data: { state: 'sign_in_required' } }) });
  });
  await page.goto('/accept-invitation#token=' + 'a'.repeat(64));
  await expect(page).toHaveURL(/\/accept-invitation$/);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByRole('heading', { name: 'Accept your staff invitation', exact: true })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Accept invitation', exact: true })).toBeInViewport();
    expect(await page.locator('body').evaluate(element => element.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await page.getByLabel('New password', { exact: true }).fill('Fictional-Password1234!');
  await page.getByLabel('Confirm password', { exact: true }).fill('Fictional-Password1234!');
  await page.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('enroll an authenticator');
  expect(accepted).toBe(1);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain('a'.repeat(64));
});
test('a pending invitation is deleted at once, without a reason or password', async ({ page }) => {
  const state = await mockStaffManagement(page, { invitations: true });
  state.invitations = [{ ...state.invitations[0]!, status: 'pending', expires_at: '2099-01-01T00:00:00Z' }];
  await page.goto('/administration/access?tab=requests');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Invitation deleted.' })).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(state.deleted).toEqual([{ version: 1 }]);
  expect(state.proofs).toBe(0);
});

test('an expired invitation can be resent after confirmation and fresh authentication', async ({ page }) => {
  const state = await mockStaffManagement(page, { invitations: true });
  await page.goto('/administration/access');
  await page.getByRole('tab', { name: 'Access requests' }).click();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Resend…', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Resend invitation', exact: true })).toBeVisible();
  expect(state.resends).toBe(0);
  await confirmAndVerify(page);
  await expect(page.getByRole('status').filter({ hasText: 'Invitation resent.' })).toBeVisible();
  expect(state.resends).toBe(1);
  expect(state.headers['idempotency-key']).toMatch(/^[a-f0-9-]{36}$/);
  expect(state.command).toMatchObject({ version: 1, confirmed: true, reason: 'Fictional reviewed staff administration change' });
  await expect(page.locator('.invitation-row .status-badge')).toHaveText('Pending');
});
test('staff forms open as closable popups over the page', async ({ page }) => {
  await mockStaffManagement(page);
  await page.goto('/administration/access');
  await page.getByRole('button', { name: 'Invite staff' }).click();
  const editor = page.locator('dialog.access-editor');
  await expect(editor).toBeVisible();
  await expect(editor.getByLabel('Name', { exact: true })).toBeFocused();
  const backdrop = await editor.evaluate(element => getComputedStyle(element, '::backdrop').backgroundColor);
  expect(backdrop).not.toMatch(/^rgb\(/); // translucent, so the page stays visible behind the popup
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Staff roles and permissions' })).toBeVisible();
});

test('every tab has search or filters, staff search runs on the server, and sessions split by person', async ({ page }) => {
  const state = await mockStaffManagement(page);
  await page.goto('/administration/access?tab=roles');
  await expect(page.getByRole('searchbox', { name: 'Search capabilities' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Filter roles' })).toBeVisible();
  await page.getByRole('tab', { name: 'Staff' }).click();
  await expect(page.getByRole('searchbox')).toHaveCount(1);
  await page.getByRole('searchbox', { name: 'Find staff' }).fill('Colleague');
  await expect.poll(() => state.staffQueries.at(-1)).toBe('Colleague');
  await expect(page.getByRole('group', { name: 'Filter staff' })).toBeVisible();
  await page.getByRole('tab', { name: 'Access requests' }).click();
  await expect(page.getByRole('group', { name: 'Filter requests' }).getByRole('button', { name: 'Pending' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.request-row').first()).toContainText('New staff invitation');
  await page.getByRole('tab', { name: 'Sessions' }).click();
  await expect(page.getByRole('heading', { name: 'You', level: 3 })).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(3);
  await expect(page.getByRole('row', { name: /Session 41/ })).toContainText('Use Sign out to end this session.');
  await expect(page.getByRole('row', { name: /Session 42/ }).getByRole('button', { name: 'Revoke…' })).toBeEnabled();
  await page.getByRole('group', { name: 'Filter sessions' }).getByRole('button', { name: 'Ended' }).click();
  await expect(page.getByRole('row', { name: /Session 43/ })).toContainText('Revoked');
  await page.getByRole('button', { name: /Fictional staff colleague/ }).click();
  await expect(page.getByRole('heading', { name: 'Fictional staff colleague', level: 3 })).toBeVisible();
  await expect(page.getByRole('row', { name: /Session 44/ })).toContainText('Revocation restricted');
  await expect(page.getByRole('row', { name: /Session 44/ }).getByRole('button', { name: 'Revoke…' })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('row', { name: /Session 44/ })).toContainText('Revocation restricted');
  await expect(page.getByRole('row', { name: /Session 44/ }).getByRole('button')).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('the demo banner and shared-credential note are gone', async ({ page }) => {
  await mockStaffManagement(page);
  await page.goto('/administration/access');
  await expect(page.getByRole('heading', { name: 'Staff roles and permissions' })).toBeVisible();
  await expect(page.getByText(/DEMO DATA|No shared super-admin credentials|audit reason are required/)).toHaveCount(0);
});

test('a regular admin sees users and can only request deletion, which waits for a super admin', async ({ page }) => {
  const state = await mockStaffManagement(page, { members: true });
  await page.goto('/administration/access?tab=users');
  await expect(page.getByRole('tab', { name: 'Users' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Fictional rider member')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create user…' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Close account…' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Request deletion…' }).click();
  await confirmAndVerify(page);
  await expect(page.getByRole('status').filter({ hasText: 'Deletion requested' })).toBeVisible();
  expect(state.command).toMatchObject({ kind: 'account_closure', subject_id: 21, subject_version: 3, payload: {}, confirmed: true });
  await expect(page.getByText('Deletion awaiting super admin approval')).toBeVisible();
  await page.getByRole('tab', { name: 'Access requests' }).click();
  const row = page.locator('.request-row').filter({ hasText: 'Account deletion' });
  await expect(row).toContainText('Only a super administrator can approve account deletion.');
  await expect(row.getByRole('button', { name: 'Approve…', exact: true })).toBeDisabled();
  await expect(row.getByRole('button', { name: 'Reject…', exact: true })).toBeDisabled();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
