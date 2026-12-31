import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockStaffManagement } from './support/staff-management-api';
import { mockStaffApi } from './support/staff-api';
import { testOrigin } from './support/test-origin';

const action = 'Send password reset link…';
async function choose(page: Page, person: string) {
  await page.getByRole('button', { name: `More actions ${person}`, exact: true }).click();
  await page.getByRole('menuitem', { name: action, exact: true }).click();
}
async function confirm(page: Page) {
  const dialog = page.locator('dialog.confirm-dialog').filter({ has: page.locator('textarea') });
  await dialog.locator('textarea').fill('Fictional user lost their password');
  await dialog.locator('input[type=checkbox]').check();
  await dialog.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByLabel('Current password', { exact: true }).fill('Fictional-Password1234!');
  await page.getByRole('button', { name: 'Verify and continue' }).click();
}

test('super admin sends a reset link to a member after confirmation and fresh proof', async ({ page }) => {
  const state = await mockStaffManagement(page, { superAdmin: true, members: true });
  await page.goto('/administration/access?tab=users');
  await choose(page, 'Fictional rider member');
  const dialog = page.getByRole('dialog', { name: 'Send password reset', exact: true });
  await expect(dialog.getByRole('heading')).toHaveText('Send password reset');
  await expect(dialog).toContainText(/Fictional rider member · .+ · ID 21/);
  await expect(dialog.getByRole('textbox', { name: 'Reason', exact: true })).toHaveAttribute('aria-required', 'true');
  await expect(dialog.locator('input[type=password]')).toHaveCount(0);
  expect((await new AxeBuilder({ page }).include('dialog.confirm-dialog[open]').analyze()).violations).toEqual([]);
  await confirm(page);
  await expect(page.getByRole('status').filter({ hasText: 'Password reset link sent to Fictional rider member. It expires in 60 minutes.' })).toBeVisible();
  expect(state.passwordResets).toEqual([{ id: '21', version: 3 }]);
  expect(state.command).toEqual({ version: 3, reason: 'Fictional user lost their password', confirmed: true });
  expect(state.headers['idempotency-key']).toMatch(/^[a-f0-9-]{36}$/);
});

test('super admin sends a reset link to staff', async ({ page }) => {
  const state = await mockStaffManagement(page, { superAdmin: true });
  await page.goto('/administration/access?tab=staff');
  await choose(page, 'Fictional staff colleague');
  await confirm(page);
  await expect(page.getByRole('status').filter({ hasText: 'Password reset link sent to Fictional staff colleague.' })).toBeVisible();
  expect(state.passwordResets).toEqual([{ id: '3', version: 1 }]);
});

test('a member without a verified email cannot be sent a link', async ({ page }) => {
  const state = await mockStaffManagement(page, { superAdmin: true, members: true });
  state.users[0]!.email_verified = false;
  await page.goto('/administration/access?tab=users');
  await page.getByRole('button', { name: 'More actions Fictional rider member', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Password reset needs a verified email' })).toBeDisabled();
});

test('a refused link is explained and never reported as sent', async ({ page }) => {
  const state = await mockStaffManagement(page, { superAdmin: true, members: true });
  state.passwordResetError = 'email_unverified';
  await page.goto('/administration/access?tab=users');
  await choose(page, 'Fictional rider member');
  await confirm(page);
  await expect(page.getByRole('alert').filter({ hasText: 'no verified email, so no link was sent' })).toBeVisible();
  await expect(page.getByText('Password reset link sent', { exact: false })).toHaveCount(0);
});

test('a server failure is explained in the open dialog and cancelling the password step is not a failure', async ({ page }) => {
  await mockStaffManagement(page, { superAdmin: true, members: true });
  await page.route('**/users/*/password-reset', route => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ status: 503, headers: { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true' }, body: JSON.stringify({ message: 'private server detail' }) }));
  await page.goto('/administration/access?tab=users');
  await choose(page, 'Fictional rider member');
  const dialog = page.locator('dialog.confirm-dialog').filter({ has: page.locator('textarea') });
  await dialog.locator('textarea').fill('Fictional user lost their password');
  await dialog.locator('input[type=checkbox]').check();
  await dialog.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByLabel('Current password', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).last().click();
  await expect(dialog.getByRole('button', { name: 'Send', exact: true })).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByLabel('Current password', { exact: true }).fill('Fictional-Password1234!');
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await expect(dialog.getByRole('alert')).toContainText('server had a problem');
  await expect(dialog.getByRole('alert')).toContainText('(Error 503)');
  await expect(page.locator('body')).not.toContainText('private server detail');
});

test('ordinary administrators are not offered password resets', async ({ page }) => {
  await mockStaffManagement(page, { members: true });
  await page.goto('/administration/access?tab=staff');
  await expect(page.getByRole('row').filter({ hasText: 'Fictional staff colleague' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'More actions Fictional staff colleague' })).toHaveCount(0);
});

async function mockReset(page: Page, status: number, kind = 'staff') {
  await mockStaffApi(page);
  const sent: unknown[] = [];
  await page.route('**/auth/password/reset', async route => {
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status, headers, body: JSON.stringify(status === 200 ? { data: { state: 'sign_in_required', account_kind: kind } } : { errors: { token: ['private server detail'] } }) });
  });
  return sent;
}
const token = 'c'.repeat(64);
async function fill(page: Page, password: string, confirmation = password) {
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password', { exact: true }).fill(confirmation);
  await page.getByRole('button', { name: 'Set new password', exact: true }).click();
}

test('staff set a new password from the link and return to sign in', async ({ page }) => {
  const sent = await mockReset(page, 200);
  await page.goto(`/reset-password#token=${token}&email=staff%2Bone%40example.test`);
  await expect(page).toHaveURL(/\/reset-password$/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await fill(page, 'short');
  await expect(page.getByRole('alert')).toContainText('12+ characters');
  await fill(page, 'Fictional-Password1234!', 'Fictional-Password1235!');
  await expect(page.getByRole('alert')).toContainText('do not match');
  expect(sent).toEqual([]);
  await fill(page, 'Fictional-Password1234!');
  await expect(page.getByRole('status')).toContainText('Sign in with your new password');
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
  expect(sent).toEqual([{ token, email: 'staff+one@example.test', password: 'Fictional-Password1234!', password_confirmation: 'Fictional-Password1234!' }]);
});

test('members are sent back to the app', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockReset(page, 200, 'driver');
  await page.goto(`/reset-password#token=${token}&email=driver%40example.test&kind=member`);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await fill(page, 'Fictional-Password1234!');
  await expect(page.getByRole('status')).toContainText('Sign in to the Ravu app');
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);
});

test('used and incomplete links are explained without server details', async ({ page }) => {
  await mockReset(page, 422);
  await page.goto(`/reset-password#token=${token}&email=driver%40example.test&kind=member`);
  await fill(page, 'Fictional-Password1234!');
  await expect(page.getByRole('alert')).toContainText('expired or was already used');
  await expect(page.getByRole('main')).not.toContainText('private server detail');
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Open the full link');
});
