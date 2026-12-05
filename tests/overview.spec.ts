import { testOrigin } from './support/test-origin';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockStaffApi } from './support/staff-api';
import { overviewFixture } from './support/overview-fixture';

async function setup(page: import('@playwright/test').Page) {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['overview'] });
  const state = { status: 200, requests: [] as URL[] };
  await page.route('**/api/v1/admin/console/overview?*', async route => {
    state.requests.push(new URL(route.request().url()));
    return route.fulfill({ status: state.status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true' },
      body: JSON.stringify(state.status === 200 ? { data: overviewFixture(), meta: { server_time: '2026-11-26T09:00:00Z', request_id: 'fixture-overview' } } : { error: 'unavailable' }) });
  });
  return state;
}

test('A01 renders scoped figures, EN/SW and URL filters without accessibility violations', async ({ page }) => {
  const state = await setup(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'User registrations', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Registered users', exact: true })).toContainText('12,800');
  await expect(page.getByRole('region', { name: 'Registered users', exact: true })).toContainText('300 partners');
  // Greeted by first name; the old "system at a glance" subtitle is gone.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back, Fictional'); await expect(page.getByText(/at a glance/)).toHaveCount(0);
  // Recent registrations show masked names, not kind and id.
  // Cards show the change against the previous equally long period, with arrows and readable text.
  const registered = page.getByRole('region', { name: 'Registered users', exact: true });
  await expect(registered.locator('.trend-chip.up')).toHaveText('+10.3%'); await expect(registered).toContainText('+1,200 this period');
  await expect(registered.locator('.sr-only')).toHaveText('Up +10.3%, +1,200 this period'); await expect(registered.locator('.trend-spark')).toHaveCount(1);
  const registrations = page.getByRole('region', { name: 'New registrations', exact: true });
  await expect(registrations.locator('.trend-chip.up')).toHaveText('+20%'); await expect(registrations).toContainText('+200 vs previous 7 days');
  const receipts = page.getByRole('region', { name: 'Membership receipts', exact: true }).first();
  await expect(receipts.locator('.trend-chip.down')).toHaveText('-12.5%'); await expect(receipts).toContainText('vs previous 7 days');
  // A live snapshot has no comparison and no sparkline.
  const online = page.getByRole('region', { name: 'Drivers online now', exact: true });
  await expect(online.locator('.trend-chip')).toHaveCount(0); await expect(online.locator('.trend-spark')).toHaveCount(0);
  const recent = page.getByRole('region', { name: 'Recent registrations' }); await expect(recent).toContainText('Neema K.'); await expect(recent).toContainText('Partner ·'); await expect(recent).not.toContainText('12498');
  if (process.env.OVERVIEW_SHOTS) { await page.screenshot({ path: '/tmp/overview-top.png', clip: { x: 0, y: 0, width: 1440, height: 420 } }); await recent.screenshot({ path: '/tmp/overview-recent.png' }); }
  await page.getByLabel('Account type', { exact: true }).selectOption('partner');
  await expect.poll(() => state.requests.at(-1)?.searchParams.get('audience')).toBe('partner');
  await page.getByLabel('Account type', { exact: true }).selectOption('both');
  await page.getByLabel('Operating area', { exact: true }).selectOption('1');
  await expect(page).toHaveURL(/area_id=1/);
  await expect.poll(() => state.requests.at(-1)?.searchParams.get('area_id')).toBe('1');
  await page.getByLabel('Account type', { exact: true }).selectOption('rider');
  await expect.poll(() => state.requests.at(-1)?.searchParams.get('audience')).toBe('rider');
  await page.getByRole('button', { name: /Switch to Swahili/ }).click();
  await expect(page.getByRole('heading', { name: 'Usajili wa watumiaji', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Badili kwenda Kiingereza/ }).click();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(result.violations.filter(value => value.impact === 'serious' || value.impact === 'critical')).toEqual([]);
});

test('refresh failures retain a labelled snapshot and revoked access hides the figures', async ({ page }) => {
  const state = await setup(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'User registrations', exact: true })).toBeVisible();
  state.status = 503;
  await page.getByRole('button', { name: 'Refresh overview', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('last successful snapshot');
  await expect(page.getByRole('region', { name: 'Registered users', exact: true })).toContainText('12,800');
  state.status = 403;
  await page.getByRole('button', { name: 'Refresh overview', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('do not have access');
  await expect(page.getByRole('region', { name: 'Registered users', exact: true })).toHaveCount(0);
});

test('A01 fits desktop and mobile without changing shell geometry', async ({ page }, testInfo) => {
  await setup(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'User registrations', exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.sidebar')).toHaveCSS('width', '224px');
  await page.screenshot({ path: testInfo.outputPath('overview-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel('Reporting period', { exact: true })).toBeVisible();
  const overflow = await page.locator('body *').evaluateAll(elements => elements.filter(element => element.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(element).position !== 'absolute').map(element => ({ tag: element.tagName, class: element.className, width: element.getBoundingClientRect().width })));
  await page.screenshot({ path: testInfo.outputPath('overview-mobile.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), JSON.stringify(overflow)).toBe(true);
});

test('Overview is a bento grid led by the registered-users tile, and settles without motion when reduced', async ({ page }) => {
  await setup(page);
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 1100 });
    await page.goto('/');
    const hero = page.locator('.overview-kpis > .kpi-card').first();
    await expect(hero).toBeVisible();
    await page.waitForTimeout(900);
    const heroBox = (await hero.boundingBox())!;
    const second = (await page.locator('.overview-kpis > .kpi-card').nth(1).boundingBox())!;
    // Owner request (5 December 2026): the four stat cards share one line on desktop and tablet.
    if (width !== 390) { const cards = await page.locator('.overview-kpis > .kpi-card').evaluateAll(items => items.map(item => item.getBoundingClientRect()).map(box => ({ y: Math.round(box.y), width: Math.round(box.width) })));
      expect(cards).toHaveLength(4); for (const card of cards) { expect(card.y).toBe(cards[0]!.y); expect(Math.abs(card.width - cards[0]!.width)).toBeLessThanOrEqual(1); } expect(second.x).toBeGreaterThan(heroBox.x); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.BENTO_SHOTS) await page.screenshot({ path: `/tmp/bento-${width}.png`, fullPage: true });
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.overview-kpis > .kpi-card').first()).toHaveCSS('animation-name', 'none');
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(v => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual([]);
});
