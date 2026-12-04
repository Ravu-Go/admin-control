import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockStaffApi } from './support/staff-api';
import { mockAccounts } from './support/accounts-api';
test.beforeEach(async ({ page }) => { await mockStaffApi(page, { authenticated: true }); await mockAccounts(page, { existingSession: true }); });
test('shell navigation, language, keyboard and confirmation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back');
  await page.keyboard.press('/');
  await expect(page.getByRole('combobox', { name: 'Search accounts, trips, payments and cases' })).toBeFocused();
  await page.getByRole('button', { name: 'Switch to Swahili' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'sw');
  await page.getByRole('button', { name: 'Badili kwenda Kiingereza' }).click();
  await page.getByRole('button', { name: 'Preview confirmation', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByLabel('Reason').fill('Fictional component verification only');
  await page.getByRole('checkbox').check();
  await page.keyboard.press('Control+Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('No live action');
  await page.getByRole('link', { name: 'Accounts', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Accounts', exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
});
test('shared playground and A28 have no serious accessibility violations', async ({ page }) => {
  for (const route of ['/', '/playground/states']) {
    await page.goto(route);
    const result = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect(result.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  }
});
test('A01 shell chrome preserves reference geometry', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.sidebar')).toHaveCSS('width', '224px');
  await expect(page.locator('.topbar')).toHaveCSS('height', '80px');
  expect(await page.locator('.global-search').boundingBox()).toMatchObject({ x: 256, y: 18, width: 500, height: 44 });
  await expect(page.locator('.nav-item')).toHaveCount(14);
  expect(await page.locator('.sidebar-profile').boundingBox()).toMatchObject({ x: 16, y: 848, width: 192, height: 66 });
});
test('mobile navigation is reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Accounts', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Accounts', exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
});
test('top bar controls stay on one row inside the bar at desktop, tablet and phone widths', async ({ page }) => {
  for (const width of [1440, 1280, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const bar = await page.locator('.topbar').boundingBox();
    const controls = page.locator('.topbar-actions > *');
    await expect(page.getByRole('button', { name: /Switch to Swahili/ })).toBeVisible();
    const tops = new Set<number>();
    for (const control of await controls.all()) {
      if (!(await control.isVisible())) continue;
      const box = await control.boundingBox();
      expect(box && bar && box.y >= bar.y && box.y + box.height <= bar.y + bar.height, `${width}px control inside bar`).toBe(true);
      expect(box && bar && box.x + box.width <= bar.x + bar.width, `${width}px control not past right edge`).toBe(true);
      tops.add(Math.round(box!.y + box!.height / 2));
    }
    expect([...tops].every(y => Math.abs(y - [...tops][0]!) <= 2), `${width}px one row`).toBe(true);
    if (process.env.TOPBAR_SHOTS) await page.screenshot({ path: `/tmp/topbar-${width}.png`, clip: { x: 0, y: 0, width, height: 120 } });
  }
});

test('detail pages show a breadcrumb trail that shortens to the parent on phones', async ({ page }) => {
  await page.goto('/accounts/14');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); // wait for the record before checking its trail
  const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(trail.getByRole('link', { name: 'Accounts', exact: true })).toBeVisible();
  await expect(trail.locator('[aria-current=page]')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(trail.getByRole('link', { name: 'Accounts', exact: true })).toBeVisible();
  await expect(trail.locator('[aria-current=page]')).toBeHidden();
  await trail.getByRole('link', { name: 'Accounts', exact: true }).click();
  await expect(page).toHaveURL(/\/accounts$/);
});
