import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockStaffApi } from './support/staff-api';
import { testOrigin } from './support/test-origin';
import type { components } from '../src/api/generated/admin';

type Profile = components['schemas']['StaffProfile'];

/** Own profile, name change and the two-step phone change, behaving like the API (fictional data only). */
async function mockProfile(page: Page, options: { nameStatus?: number; codeStatus?: number; verifyStatus?: number } = {}) {
  const state = {
    profile: { staff_id: '1', display_name: 'Fictional Administrator', email: 'staff@example.test', phone: '+255712000001', phone_verified: true, version: 3 } as Profile,
    calls: [] as { path: string; method: string; body: Record<string, unknown>; key: string }[],
  };
  await page.route(/\/api\/v1\/admin\/console\/(profile|auth\/phone\/(code|verify))$/, async route => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key,accept' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const meta = { server_time: new Date().toISOString() };
    const reply = (status: number, data: unknown) => route.fulfill({ status, headers, body: JSON.stringify(status < 300 ? { data, meta } : { error: 'fixture_error' }) });
    if (request.method() === 'GET') return reply(200, state.profile);
    const body = request.postDataJSON() as Record<string, unknown>;
    state.calls.push({ path: url.pathname, method: request.method(), body, key: request.headers()['idempotency-key'] ?? '' });
    if (url.pathname.endsWith('/profile')) {
      if (options.nameStatus) return reply(options.nameStatus, null);
      state.profile = { ...state.profile, display_name: String(body.name), version: state.profile.version + 1 };
      return reply(200, state.profile);
    }
    if (url.pathname.endsWith('/code')) {
      if (options.codeStatus) return reply(options.codeStatus, null);
      return reply(200, { challenge_id: '6f1c2b8e-1a2b-4c3d-8e9f-0a1b2c3d4e5f', expires_at: new Date(Date.now() + 300_000).toISOString(), expires_in: 300, resend_after: 60 });
    }
    if (options.verifyStatus) return reply(options.verifyStatus, null);
    state.profile = { ...state.profile, phone: '+255713000002', phone_verified: true, version: state.profile.version + 1 };
    return reply(200, state.profile);
  });
  return state;
}

test('shows who is signed in, two-factor and the session, with contact details and password side by side', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true });
  await mockProfile(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/account/security');
  await expect(page.getByRole('heading', { level: 1, name: 'Account & security' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Signed in as' })).toContainText('Fictional Administrator');
  await expect(page.getByRole('region', { name: 'Two-factor' })).toContainText('On');
  await expect(page.getByRole('timer').first()).toHaveText(/^\d{2}:\d{2}$/);
  await expect(page.getByRole('region', { name: 'Contact details' })).toContainText('+255712000001');
  await expect(page.getByRole('region', { name: 'Contact details' })).toContainText('staff@example.test');
  await expect(page.getByRole('region', { name: 'Change password' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('renaming needs an explicit confirmation and sends the current version with an idempotency key', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true });
  const api = await mockProfile(page);
  await page.goto('/account/security');
  const name = page.getByLabel('Display name');
  await expect(name).toHaveValue('Fictional Administrator');
  await expect(page.getByRole('button', { name: 'Save name' })).toBeDisabled();
  await name.fill('  Fictional   Renamed ');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Change your display name to “Fictional Renamed”?')).toBeVisible();
  expect(api.calls).toHaveLength(0);
  await page.getByRole('button', { name: 'Confirm name change' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your name is updated.' })).toBeVisible();
  expect(api.calls).toHaveLength(1);
  expect(api.calls[0]).toMatchObject({ method: 'PATCH', body: { name: 'Fictional Renamed', version: 3, confirmed: true } });
  expect(api.calls[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
  await expect(name).toHaveValue('Fictional Renamed');
});

test('a stale version reloads the profile and says so', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true });
  await mockProfile(page, { nameStatus: 409 });
  await page.goto('/account/security');
  await page.getByLabel('Display name').fill('Fictional Other');
  await page.getByRole('button', { name: 'Save name' }).click();
  await page.getByRole('button', { name: 'Confirm name change' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Your profile changed elsewhere' })).toBeVisible();
  await expect(page.getByLabel('Display name')).toHaveValue('Fictional Administrator');
});

test('changing the phone sends a code to the new number first; the old number stays until it is proven', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true });
  const api = await mockProfile(page);
  await page.goto('/account/security');
  const contact = page.getByRole('region', { name: 'Contact details' });
  await contact.getByRole('button', { name: 'Change number' }).click();
  await contact.getByLabel('New phone number').fill('0713 000 002');
  await contact.getByLabel('Current password').fill('fictional-test-password');
  await contact.getByRole('button', { name: 'Send code' }).click();
  await expect(contact.getByText('We sent a 6-digit code to +255713000002.')).toBeVisible();
  expect(api.calls[0]).toMatchObject({ path: '/api/v1/admin/console/auth/phone/code', body: { phone: '+255713000002', current_password: 'fictional-test-password' } });
  await expect(contact.getByText('+255712000001')).toBeVisible();
  expect((await new AxeBuilder({ page }).include('.account-contact').analyze()).violations).toEqual([]);
  // Six digits submit the code on their own, like the other verification forms.
  await contact.getByLabel('Code from your phone').pressSequentially('123456');
  await expect(contact.getByRole('status').filter({ hasText: 'Your phone number is verified and saved.' })).toBeVisible();
  await expect(contact.getByText('+255713000002')).toBeVisible();
  expect(api.calls[1]).toMatchObject({ path: '/api/v1/admin/console/auth/phone/verify', body: { challenge_id: '6f1c2b8e-1a2b-4c3d-8e9f-0a1b2c3d4e5f', code: '123456' } });
});

test('an invalid number never reaches the API, and refusals are explained', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true });
  const api = await mockProfile(page, { codeStatus: 422 });
  await page.goto('/account/security');
  const contact = page.getByRole('region', { name: 'Contact details' });
  await contact.getByRole('button', { name: 'Change number' }).click();
  await contact.getByLabel('New phone number').fill('12345');
  await expect(contact.getByRole('button', { name: 'Send code' })).toBeDisabled();
  await contact.getByLabel('New phone number').fill('+255 713 000 002');
  await contact.getByLabel('Current password').fill('wrong-password');
  await contact.getByRole('button', { name: 'Send code' }).click();
  await expect(contact.getByRole('alert').filter({ hasText: 'The password is incorrect, or this number cannot be used.' })).toBeVisible();
  expect(api.calls).toHaveLength(1);
});

test('is usable on a phone in English and Swahili', async ({ page }, testInfo) => {
  await mockStaffApi(page, { authenticated: true });
  await mockProfile(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/account/security');
  await expect(page.getByRole('region', { name: 'Contact details' })).toContainText('+255712000001');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const english = testInfo.outputPath('account-security-mobile-en.png');
  await page.screenshot({ path: english, fullPage: true });
  await testInfo.attach('account-security-mobile-en', { path: english, contentType: 'image/png' });
  await page.getByRole('button', { name: 'EN · Switch to Swahili', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Akaunti na usalama' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Taarifa za mawasiliano' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
