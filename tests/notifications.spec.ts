import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockStaffApi } from './support/staff-api';
import { mockNotifications } from './support/notifications-api';

test('urgent items pop up on every page; Dismiss hides the alert only for me, Mark as done closes it for everyone', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['staff_security'], permissions: ['access.read'] });
  const api = await mockNotifications(page);
  await page.goto('/administration/access');
  const alerts = page.getByRole('region', { name: 'Urgent alerts' });
  await expect(alerts.getByRole('article')).toHaveCount(2);
  await expect(alerts.getByRole('article', { name: 'SOS raised on trip #881' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Notifications, 3 open, 2 urgent' })).toBeVisible();
  expect((await new AxeBuilder({ page }).include('.urgent-alerts').analyze()).violations).toEqual([]);

  await alerts.getByRole('button', { name: 'Dismiss alert · Access request awaiting approval' }).click();
  await expect(alerts.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('status')).toContainText('It stays open in Notifications');
  expect(api.calls[0]).toMatchObject({ path: '/api/v1/admin/console/notifications/2/dismiss', body: { version: 1 } });
  expect(api.calls[0]!.key).toMatch(/^[0-9a-f-]{36}$/);

  await alerts.getByRole('button', { name: 'Mark as done · SOS raised on trip #881' }).click();
  await expect(alerts.getByRole('article')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Notifications, 2 open, 1 urgent' })).toBeVisible();
  expect(api.calls[1]).toMatchObject({ path: '/api/v1/admin/console/notifications/1/done', body: { version: 1 } });
});

test('the bell and the sidebar open the Notification Center with open and done items', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['staff_security'], permissions: ['access.read'] });
  await mockNotifications(page);
  await page.goto('/administration/access');
  await page.getByRole('button', { name: /^Notifications, 3 open/ }).click();
  const panel = page.getByRole('region', { name: 'Latest notifications' });
  await expect(panel.getByText('Partner awaiting approval')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  // Every signed-in staff member can open it from the sidebar, without communications permissions.
  await page.getByRole('navigation').getByRole('link', { name: /Notifications/ }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Open (3)' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('link', { name: 'Open · Partner awaiting approval' })).toHaveAttribute('href', '/partners/7');
  await expect(page.getByRole('button', { name: 'Turn on desktop alerts' })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  await page.getByRole('main').getByRole('button', { name: 'Mark as done · Partner awaiting approval' }).click();
  await page.getByRole('tab', { name: 'Done' }).click();
  await expect(page.getByText('Done by Fictional owner')).toBeVisible();
  await page.getByRole('button', { name: /Switch to Swahili/ }).click();
  await page.getByRole('tab', { name: /Wazi/ }).click();
  await expect(page.getByRole('main').getByText('SOS imeibuliwa kwenye safari #881')).toBeVisible();
});

test('urgent items raise a desktop alert while the console is in the background', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  await page.addInitScript(() => {
    const shown: string[] = [];
    (window as unknown as { __shown: string[] }).__shown = shown;
    class FakeNotification { static permission = 'granted'; static requestPermission = async () => 'granted'; onclick: (() => void) | null = null; constructor(title: string) { shown.push(title); } close() {} }
    Object.defineProperty(window, 'Notification', { value: FakeNotification, configurable: true });
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true });
  });
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['staff_security'], permissions: ['access.read'] });
  await mockNotifications(page);
  await page.goto('/notifications');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shown: string[] }).__shown)).toEqual(['SOS raised on trip #881', 'Access request awaiting approval']);
  await page.reload();
  // Already announced in this browser session: no repeat.
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __shown: string[] }).__shown)).toEqual([]);
});
