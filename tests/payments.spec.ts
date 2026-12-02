import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockPaymentsApi } from './support/payments-api';

for (const width of [1440,390]) for (const sw of [false,true]) test(`A11 ledger and details at ${width}px ${sw ? 'Swahili' : 'English'}`, async ({ page }, info) => {
  await mockPaymentsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/payments'); await expect(page.getByRole('table')).toBeVisible();
  if (sw) await page.getByRole('button', { name: 'EN · Switch to Swahili', exact: true }).click();
  await expect(page.getByRole('heading', { name: sw ? 'Malipo na upatanisho' : 'Payments & reconciliation', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath(`a11-${width}-${sw ? 'sw' : 'en'}.png`), fullPage: true });
  await page.getByRole('link', { name: sw ? 'Angalia maelezo' : 'View details', exact: true }).click();
  await expect(page.getByRole('heading', { name: sw ? 'Ushahidi wa muamala' : 'Transaction evidence', exact: true })).toBeVisible();
  await expect(page.getByText(sw ? 'Haijathibitishwa' : 'Unconfirmed', { exact: true }).first()).toBeVisible();

});

for (const width of [1440,390]) for (const sw of [false,true]) for (const path of ['/payments','/payments/101']) test(`A11 accessibility ${path} ${width}px ${sw ? 'sw' : 'en'}`, async ({ page }) => {
  await mockPaymentsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto(path); await expect(page.getByRole('heading', { name: path === '/payments' ? 'Payment ledger' : 'Transaction evidence', exact: true })).toBeVisible();
  if (sw) await page.getByRole('button', { name: 'EN · Switch to Swahili', exact: true }).click();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze(); expect(axe.violations.filter(value => ['serious','critical'].includes(value.impact ?? ''))).toEqual([]);
});

test('list filters narrow the server query and keep pending money distinct', async ({ page }) => {
  const state = await mockPaymentsApi(page); await page.goto('/payments'); await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByText('Awaiting provider', { exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Failed', exact: true }).click(); await expect(page.getByRole('row')).toHaveCount(2); expect(state.queries.at(-1)).toContain('view=failed');
  await page.getByRole('button', { name: 'Refund requests', exact: true }).click(); await expect(page.getByText('No permitted payments match these filters.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Filters', exact: true }).click(); await page.getByLabel('Exact reference', { exact: true }).fill('PAY-TEST-1042'); await page.getByRole('button', { name: 'Apply filters', exact: true }).click(); await expect.poll(() => state.queries.at(-1)).toContain('q=PAY-TEST-1042');
});

test('read-only access exposes no review or export writes', async ({ page }) => {
  await mockPaymentsApi(page, { readOnly: true }); await page.goto('/payments'); await expect(page.getByRole('table')).toBeVisible(); await expect(page.getByRole('button', { name: 'Export ledger', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'View details', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Transaction evidence', exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Review stored evidence', exact: true })).toHaveCount(0);
});

test('failed reads hide financial totals and records', async ({ page }) => {
  const state = await mockPaymentsApi(page); state.status = 503; await page.goto('/payments'); await expect(page.getByRole('heading', { name: 'Payment data unavailable', exact: true })).toBeVisible(); await expect(page.getByRole('table')).toHaveCount(0); await expect(page.getByRole('region', { name: 'Settled receipts', exact: true })).toHaveCount(0);
});

async function confirm(page: import('@playwright/test').Page) {
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional reviewed stored financial evidence'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
}
async function password(page: import('@playwright/test').Page) { await page.getByLabel('Current password', { exact: true }).fill('fictional-password'); await page.getByRole('button', { name: 'Verify and continue', exact: true }).click(); }

test('review needs confirmation and password; retry retains its idempotency key', async ({ page }) => {
  const state = await mockPaymentsApi(page); state.commandStatus = 503; await page.goto('/payments/101'); await page.getByRole('button', { name: 'Review stored evidence', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click(); expect(state.commands).toHaveLength(0); await confirm(page); expect(state.commands).toHaveLength(0); await password(page);
  await expect(page.getByRole('heading', { name: 'Action was not confirmed', exact: true })).toBeVisible(); state.commandStatus = 200; await page.getByRole('button', { name: 'Verify and retry', exact: true }).click(); await password(page);
  await expect(page.getByText('Evidence review recorded.', { exact: false })).toBeVisible(); expect(state.stepCalls).toBe(2); expect(state.commands).toHaveLength(2); expect(state.commands[0]?.key).toBe(state.commands[1]?.key); expect(state.commands[0]?.body).not.toHaveProperty('idempotencyKey'); expect(state.record.status).toBe('settled');
});

test('scoped export confirms filters and downloads CSV after password verification', async ({ page }) => {
  const state = await mockPaymentsApi(page); await page.goto('/payments?view=unreconciled&area_code=DAR'); await page.getByRole('button', { name: 'Export ledger', exact: true }).click(); await confirm(page); expect(state.commands).toHaveLength(0); await password(page);
  await expect(page.getByRole('heading', { name: 'Private ledger export ready', exact: true })).toBeVisible(); expect(state.commands[0]?.body.filters).toEqual({ view: 'unreconciled', area_code: 'DAR' });
  const downloaded = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download CSV', exact: true }).click(); expect((await downloaded).suggestedFilename()).toBe('ravu-payment-ledger-51.csv');
});

test('expired export cannot silently download', async ({ page }) => {
  const state = await mockPaymentsApi(page); state.downloadStatus = 410; await page.goto('/payments'); await page.getByRole('button', { name: 'Export ledger', exact: true }).click(); await confirm(page); await password(page); await page.getByRole('button', { name: 'Download CSV', exact: true }).click(); await expect(page.getByText('Download unavailable.', { exact: false })).toBeVisible();
});
