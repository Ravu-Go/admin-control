import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockRefundsApi } from './support/refunds-api';

for (const width of [1440,390]) for (const sw of [false,true]) test(`A12 proposal layout ${width}px ${sw ? 'sw' : 'en'}`, async ({ page }, info) => {
  await mockRefundsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/payments/101');
  await expect(page.getByRole('heading', { name: 'Transaction evidence', exact: true })).toBeVisible();
  if (sw) await page.getByRole('button', { name: 'EN · Switch to Swahili', exact: true }).click();
  await expect(page.getByRole('heading', { name: sw ? 'Ombi la marejesho · idhini inahitajika' : 'Refund request · approval required', exact: true })).toBeVisible();
  await expect(page.getByLabel(sw ? 'Kiasi kilichoombwa' : 'Requested amount', { exact: true })).toHaveAttribute('readonly', '');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath(`A12-${width}-${sw ? 'sw' : 'en'}.png`), fullPage: true });
});

for (const width of [1440,390]) for (const sw of [false,true]) test(`A12 accessibility ${width}px ${sw ? 'sw' : 'en'}`, async ({ page }) => {
  await mockRefundsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/payments/101'); await expect(page.getByRole('heading', { name: 'Transaction evidence', exact: true })).toBeVisible();
  if (sw) await page.getByRole('button', { name: 'EN · Switch to Swahili', exact: true }).click();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze(); expect(axe.violations.filter(item => ['serious','critical'].includes(item.impact ?? ''))).toEqual([]);
});

async function draft(page: import('@playwright/test').Page) { await page.getByLabel('Reason · required', { exact: true }).fill('Fictional duplicate annual charge verified'); await page.getByLabel('Internal note', { exact: true }).fill('Fictional latest annual period and ledger evidence reviewed'); await page.getByRole('checkbox', { name: /Verified settlement callback/ }).check(); }
async function confirm(page: import('@playwright/test').Page) { const dialog = page.getByRole('dialog'); await dialog.getByLabel('Reason — required', { exact: true }).fill('Fictional independently reviewed refund evidence'); await dialog.getByRole('checkbox').check(); await dialog.getByRole('button', { name: 'Confirm', exact: true }).click(); }
async function password(page: import('@playwright/test').Page) { await page.getByLabel('Current password', { exact: true }).fill('fictional-password'); await page.getByRole('button', { name: 'Verify and continue', exact: true }).click(); }

test('proposer submits evidence only after confirmation and password; self approval stays hidden', async ({ page }) => {
  const state = await mockRefundsApi(page); await page.goto('/payments/101'); await draft(page); await page.getByRole('button', { name: 'Submit for approval…', exact: true }).click();
  await expect(page.getByLabel('Reason — required', { exact: true })).toHaveValue('Fictional duplicate annual charge verified'); expect(state.commands).toHaveLength(0);
  await confirm(page); expect(state.commands).toHaveLength(0); await password(page);
  await expect(page.getByText('A different authorized reviewer must decide your proposal.', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Approve proposal', exact: true })).toHaveCount(0);
  expect(state.commands[0]?.body).toMatchObject({ amount: { amount_minor: 35000000, currency: 'TZS' }, evidence_ids: ['callback:1'], version: 1, confirmed: true }); expect(state.commands[0]?.body).not.toHaveProperty('idempotencyKey'); expect(state.record.status).toBe('settled');
});

for (const decision of ['Approve','Reject'] as const) test(`independent ${decision.toLowerCase()} records a decision without execution`, async ({ page }) => {
  const state = await mockRefundsApi(page, { checker: true }); await page.goto('/payments/101'); await page.getByRole('button', { name: `${decision} proposal`, exact: true }).click(); await confirm(page); expect(state.commands).toHaveLength(0); await password(page);
  await expect(page.getByText('Independent decision recorded.', { exact: false })).toBeVisible(); expect(state.commands[0]?.body).toMatchObject({ decision: decision.toLowerCase(), request_hash: 'a'.repeat(64), version: 1 }); expect(state.record.status).toBe('settled'); expect(state.record.refunded_amount_minor).toBe(0);
});

test('changed source blocks approval while allowing independent rejection', async ({ page }) => {
  await mockRefundsApi(page, { checker: true, stale: true }); await page.goto('/payments/101'); await expect(page.getByText('Evidence or membership changed.', { exact: false })).toBeVisible(); await expect(page.getByRole('button', { name: 'Approve proposal', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Reject proposal', exact: true })).toBeVisible();
});

test('failed proposal retry preserves the request key and asks for a new password proof', async ({ page }) => {
  const state = await mockRefundsApi(page); state.commandStatus = 503; await page.goto('/payments/101'); await draft(page); await page.getByRole('button', { name: 'Submit for approval…', exact: true }).click(); await confirm(page); await password(page);
  await expect(page.getByRole('heading', { name: 'Action was not confirmed', exact: true })).toBeInViewport(); state.commandStatus = 200; await page.getByRole('button', { name: 'Verify and retry', exact: true }).click(); await password(page);
  await expect(page.getByText('Refund proposal recorded for independent review.', { exact: false })).toBeVisible(); expect(state.commands).toHaveLength(2); expect(state.commands[0]?.key).toBe(state.commands[1]?.key); expect(state.payment.stepCalls).toBe(2);
});

test('new versions retain draft notes but require refreshed evidence selection', async ({ page }) => {
  await page.clock.install(); const state = await mockRefundsApi(page); await page.goto('/payments/101'); await draft(page); const refreshed = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/payments/101') && response.request().method() === 'GET'); state.record.version++;
  await page.clock.fastForward(30_001); await refreshed; await expect(page.getByRole('button', { name: 'Refresh draft', exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Submit for approval…', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Refresh draft', exact: true })).toBeEnabled(); await expect(page.getByRole('textbox', { name: 'Internal note', exact: true })).toHaveValue('Fictional latest annual period and ledger evidence reviewed'); await page.getByRole('button', { name: 'Refresh draft', exact: true }).click(); await expect(page.getByRole('checkbox', { name: /Verified settlement callback/ })).not.toBeChecked(); expect(state.commands).toHaveLength(0);
});

test('private receipt requires purpose and password before guarded download', async ({ page }) => {
  const state = await mockRefundsApi(page); await page.goto('/payments/101'); await page.getByRole('button', { name: 'Download receipt', exact: true }).click(); await confirm(page); expect(state.commands).toHaveLength(0);
  const downloaded = page.waitForEvent('download'); await password(page); expect((await downloaded).suggestedFilename()).toBe('ravu-payment-receipt-101.txt'); expect(state.downloads).toBe(1); expect(state.commands[0]?.path).toContain('receipt-exports');
});

test('read-only access shows no refund form or review controls', async ({ page }) => {
  await mockRefundsApi(page, { readOnly: true }); await page.goto('/payments/101'); await expect(page.getByRole('heading', { name: 'Transaction evidence', exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Submit for approval…', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Download receipt', exact: true })).toBeDisabled();
});
