import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockStaffApi } from './support/staff-api';

test('ten minutes without activity warns first, then signs out on the server and explains why', async ({ page }) => {
  await page.clock.install();
  const api = await mockStaffApi(page, { authenticated: true });
  await page.goto('/');
  await expect(page.locator('.sidebar')).toBeVisible();
  await page.clock.runFor(8 * 60_000 + 50_000);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.clock.runFor(15_000);
  const warning = page.getByRole('alertdialog', { name: 'Are you still there?' });
  await expect(warning).toBeVisible();
  await expect(warning).toContainText(/signed out in \d+ seconds/);
  const axe = await new AxeBuilder({ page }).include('.idle-dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  // Stray movement does not dismiss the warning; the button does.
  await page.mouse.move(200, 200);
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(warning).toHaveCount(0);
  await page.clock.runFor(9 * 60_000);
  await expect(page.locator('.sidebar')).toBeVisible();
  expect(api.logoutCalls).toBe(0);
  await page.clock.runFor(70_000);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('status')).toContainText('signed out after 10 minutes without activity');
  expect(api.logoutCalls).toBe(1);
});

test('working in the console keeps the session and renews it on the server', async ({ page }) => {
  await page.clock.install();
  const api = await mockStaffApi(page, { authenticated: true });
  await page.goto('/');
  await expect(page.locator('.sidebar')).toBeVisible();
  const initial = api.bootstrapCalls;
  for (let minute = 0; minute < 15; minute += 3) {
    await page.clock.runFor(3 * 60_000);
    // Let real input finish its server keepalive before advancing virtual time again.
    const renewed = page.waitForResponse(response => response.url().endsWith('/bootstrap') && response.status() === 200);
    await page.mouse.move(100 + minute, 300);
    await renewed;
    await expect(page.locator('.sidebar')).toBeVisible();
  }
  await expect(page.locator('.sidebar')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(api.bootstrapCalls).toBeGreaterThan(initial);
  expect(api.logoutCalls).toBe(0);
});

test('sign out now from the warning ends the session immediately', async ({ page }) => {
  await page.clock.install();
  const api = await mockStaffApi(page, { authenticated: true });
  await page.goto('/');
  await expect(page.locator('.sidebar')).toBeVisible();
  await page.clock.runFor(9 * 60_000 + 5_000);
  await page.getByRole('button', { name: 'Sign out now' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect.poll(() => api.logoutCalls).toBe(1);
});
