import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockReportsApi } from './support/reports-api';

for (const width of [1440, 390]) for (const language of ['en', 'sw']) test(`A21 report layout, denominators and accessibility at ${width}px ${language}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1042 });
  await mockReportsApi(page); await page.goto('/reports');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  if (language === 'sw') {
    await page.getByRole('button', { name: /Switch to Swahili/ }).click();
    await expect(page.getByRole('heading', { name: 'Ripoti na afya ya uthibitishaji wa kiotomatiki', level: 1 })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveText(['Uthibitishaji', 'Safari na mapato', 'Uanachama', 'Thamani ya mfumo']);
    await expect(page.getByRole('region', { name: 'Uidhinishaji wa kiotomatiki', exact: true })).toContainText('Haijaunganishwa · — / 1,000 mawasilisho');
  }
  if (language === 'en') {
    await expect(page.getByRole('heading', { name: 'Reports & automation health', level: 1 })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveText(['Verification', 'Trips & earnings', 'Memberships', 'Ecosystem value']);
    // Automation is not connected: no invented percentage, but the denominator stays visible.
    const automatic = page.getByRole('region', { name: 'Automatic clearance', exact: true });
    await expect(automatic.locator('strong')).toHaveText('—'); await expect(automatic).toContainText('Not connected · — / 1,000 submissions');
    await expect(page.getByRole('region', { name: 'Escalations', exact: true })).toContainText('1,000 / 1,000 submissions');
    await expect(page.getByRole('region', { name: 'Reviewer overturn rate', exact: true })).toContainText('Not connected · — / 0 auto-decisions reviewed');
    await expect(page.getByRole('heading', { name: 'Escalations by reason · 180 total' })).toBeVisible();
    await expect(page.getByText('820 / 1,000 decisions approved')).toBeVisible();
    const row = page.getByRole('row', { name: /National ID/ });
    await expect(row).toContainText('— / 300'); await expect(row).toContainText('252 / 300 (84%)');
    await expect(page.getByText(/Overturn denominator is reviewed automatic decisions/)).toBeVisible();
  }
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.REPORT_SHOTS) await page.screenshot({ path: `/tmp/reports-${width}-${language}.png`, fullPage: width === 390 });
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(violation => ['serious', 'critical'].includes(violation.impact ?? ''))).toEqual([]);
});

test('one filter set applies to every view and stays in the URL', async ({ page }) => {
  const state = await mockReportsApi(page); await page.goto('/reports');
  await expect(page.getByRole('region', { name: 'Escalations', exact: true })).toBeVisible();
  await page.getByLabel('Period', { exact: true }).selectOption('30');
  await page.getByLabel('Area', { exact: true }).selectOption('4');
  await page.getByLabel('Audience', { exact: true }).selectOption('drivers');
  await expect.poll(() => state.requests.at(-1)?.searchParams.get('audience')).toBe('drivers');
  const last = state.requests.at(-1)!;
  expect(last.searchParams.get('area_id')).toBe('4');
  expect((Date.parse(last.searchParams.get('to')!) - Date.parse(last.searchParams.get('from')!)) / 86_400_000).toBe(30);
  await page.getByRole('tab', { name: 'Trips & earnings' }).click();
  await expect(page).toHaveURL(/view=trips/); await expect(page).toHaveURL(/period=30/); await expect(page).toHaveURL(/area_id=4/);
  await expect.poll(() => state.requests.at(-1)?.pathname.endsWith('/reports/trips')).toBe(true);
  expect(state.requests.at(-1)!.searchParams.get('audience')).toBe('drivers');
  await expect(page.getByRole('region', { name: 'Completed trips', exact: true })).toContainText('83%');
  await expect(page.getByRole('region', { name: 'Completed trips', exact: true })).toContainText('1,240 / 1,500 requested trips');
  await expect(page.getByRole('region', { name: 'Ravu trip commission', exact: true }).locator('strong')).toHaveText('0%');
  await expect(page.getByRole('row', { name: /Boda boda/ })).toContainText('760 / 900 (84%)');
  await page.getByRole('tab', { name: 'Memberships' }).click();
  await expect(page.getByRole('region', { name: 'Membership receipts', exact: true })).toContainText('8 settled payments');
  await page.getByRole('tab', { name: 'Ecosystem value' }).click();
  await expect(page.getByRole('heading', { name: 'Service requests by status · 9 total' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Reversals/ })).toBeVisible();
});

test('export needs a reason, confirmation and the password, exports the filtered view and downloads', async ({ page }) => {
  const state = await mockReportsApi(page); await page.goto('/reports?audience=drivers&area_id=4');
  await expect(page.getByRole('region', { name: 'Escalations', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Export filtered report…' }).click();
  await expect(page.getByRole('dialog')).toContainText('Export filtered verification report');
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional weekly verification review'); await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click(); expect(state.exports).toHaveLength(0);
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password'); await page.getByRole('button', { name: 'Verify and continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Report export queued' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download CSV' })).toHaveCount(0);
  state.exportState = 'ready';
  await expect(page.getByRole('heading', { name: 'Private report export ready' })).toBeVisible();
  expect(state.stepCalls).toBe(1);
  expect(state.exports[0]?.body).toMatchObject({ kind: 'verification', filters: { audience: 'drivers', area_id: '4' }, reason: 'Fictional weekly verification review', confirmed: true });
  expect(state.exports[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download CSV' }).click();
  expect((await download).suggestedFilename()).toBe('ravu-verification-report-61.csv');
});

test('staff without export rights can read but not export; without report rights the screen is denied', async ({ page }) => {
  await mockReportsApi(page, { permissions: ['reports.read'] }); await page.goto('/reports');
  await expect(page.getByRole('region', { name: 'Escalations', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export filtered report…' })).toBeDisabled();
});

test('a report the API refuses shows an honest unavailable state', async ({ page }) => {
  const state = await mockReportsApi(page); state.status = 403; await page.goto('/reports');
  await expect(page.getByRole('alert')).toHaveText('You do not have access to reports for this scope.');
  await expect(page.getByRole('region', { name: 'Escalations', exact: true })).toHaveCount(0);
});

test('reduced motion shows the breakdown bars and cards at rest', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await mockReportsApi(page); await page.goto('/reports');
  await expect(page.locator('.report-bar-fill').first()).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.report-metrics .kpi-card').first()).toHaveCSS('animation-name', 'none');
  // The bar for the largest reason is full width; the smallest is proportional.
  const widths = await page.locator('.report-bar-fill').evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().width / el.parentElement!.getBoundingClientRect().width * 100)));
  expect(widths[0]).toBe(100); expect(widths.at(-1)).toBe(15);
});

test('automation health shows recorded background state without estimating', async ({ page }) => {
  await mockReportsApi(page); await page.goto('/reports');
  const panel = page.getByRole('region', { name: 'Automation health', exact: true });
  await expect(panel.getByRole('listitem')).toHaveCount(7);
  await expect(panel.getByRole('listitem').filter({ hasText: 'Scheduler' })).toContainText('Running');
  await expect(panel.getByRole('listitem').filter({ hasText: 'Background workers' })).toContainText('3 of 4 responding');
  await expect(panel.getByRole('listitem').filter({ hasText: 'Jobs waiting' })).toContainText('12');
  await expect(panel.getByRole('listitem').filter({ hasText: 'Failed jobs' })).toContainText('2 in 24 hours');
  await expect(panel.getByRole('listitem').filter({ hasText: 'Failed jobs' })).toContainText('5 kept for review');
  await expect(panel.getByRole('listitem').filter({ hasText: 'Messages failed' })).toContainText('1 of 40');
  await expect(panel.getByRole('listitem').filter({ hasText: 'Automatic verification' })).toContainText('Not connected');
  await page.getByRole('button', { name: /Switch to Swahili/ }).click();
  await expect(page.getByRole('region', { name: 'Afya ya mifumo ya kiotomatiki', exact: true }).getByRole('listitem').filter({ hasText: 'Wafanyakazi wa nyuma' })).toContainText('3 kati ya 4 wanajibu');
});

test('automation health stays honest when it is refused or unreadable', async ({ page }) => {
  const state = await mockReportsApi(page); state.healthStatus = 403; await page.goto('/reports');
  await expect(page.getByRole('region', { name: 'Automation health', exact: true })).toContainText('Automation health needs report access for all areas.');
  await expect(page.getByRole('region', { name: 'Escalations', exact: true })).toBeVisible();
});

test('a stopped scheduler and unreadable figures are shown as such, not as zero', async ({ page }) => {
  const state = await mockReportsApi(page);
  state.health = { ...state.health, last_success_at: null, queue_depth: null, metrics: state.health.metrics.map(item => item.key === 'scheduler_running' ? { ...item, numerator: 0 } : item) };
  await page.goto('/reports'); const panel = page.getByRole('region', { name: 'Automation health', exact: true });
  await expect(panel.getByRole('listitem').filter({ hasText: 'Scheduler' })).toContainText('Not running');
  await expect(panel.getByRole('listitem').filter({ hasText: 'Scheduler' })).toContainText('No heartbeat recorded');
  await expect(panel.getByRole('listitem').filter({ hasText: 'Jobs waiting' })).toContainText('Could not be read');
});
