import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockMembershipsApi } from './support/memberships-api';

for (const width of [1440, 390]) test(`A10 annual plans, renewal record and accessible layout at ${width}px`, async ({ page }, info) => {
  await mockMembershipsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/memberships');
  await expect(page.getByRole('heading', { name: 'Membership plans', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'BASIC', exact: true })).toBeVisible(); await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByText('LATRA licence: expired', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath(`a10-${width}.png`), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('link', { name: 'Open renewal', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Confirmed annual renewals', exact: true })).toBeVisible();
  await expect(page.getByText('No renewal history has been recorded here.', { exact: false })).toBeVisible();
});

for (const width of [1440, 390]) test(`A10 accessibility at ${width}px`, async ({ page }) => {
  await mockMembershipsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/memberships'); await expect(page.getByRole('table')).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze(); expect(axe.violations.filter(v => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual([]);
});

test('reminder needs reason and confirmation; a failed retry retains the request key', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.commandStatus = 503; await page.goto('/memberships'); await page.getByRole('button', { name: 'Send reminder', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click(); expect(state.commands).toHaveLength(0);
  await page.getByLabel('Reason — required', { exact: true }).fill('Reviewed fictional annual renewal and notification preference'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect.poll(() => state.commands.length).toBe(1); await expect(page.getByRole('button', { name: 'Confirm', exact: true })).toBeEnabled(); state.commandStatus = 200; await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0); expect(state.commands).toHaveLength(2); expect(state.commands[0]?.key).toBe(state.commands[1]?.key); expect(state.commands[1]?.body).not.toHaveProperty('idempotencyKey');
  await expect(page.getByText('In-app reminder recorded. This does not confirm that it was read.', { exact: true })).toBeVisible();
});

test('read-only membership views expose no write controls', async ({ page }) => {
  await mockMembershipsApi(page, { readOnly: true }); await page.goto('/memberships'); await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send reminder', exact: true })).toHaveCount(0); await expect(page.getByRole('link', { name: 'Edit plan draft…', exact: true })).toHaveCount(0);
});
test('failed membership reads hide cached records and actions', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.status = 503; await page.goto('/memberships'); await expect(page.getByRole('heading', { name: 'Membership data unavailable', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0); await expect(page.getByRole('button', { name: 'Send reminder', exact: true })).toHaveCount(0);
});
test('empty membership results retain an honest empty table', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.empty = true; await page.goto('/memberships'); await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open renewal', exact: true })).toHaveCount(0); await expect(page.getByText('No memberships match these filters.', { exact: false })).toBeVisible();
});

test('Swahili membership tabs support keyboard and keep grace claims honest', async ({ page }) => {
  await mockMembershipsApi(page); await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/memberships'); await page.getByRole('table').waitFor(); await page.getByRole('button', { name: 'EN · Switch to Swahili', exact: true }).click();
  const tab = page.getByRole('tab', { name: 'Mipango', exact: true }); await tab.focus(); await tab.press('End'); await expect(page.getByRole('tab', { name: 'Muda wa nyongeza', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Sera za nyongeza zilizoidhinishwa kwa kujitegemea pekee huonyeshwa.', { exact: false })).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze(); expect(axe.violations.filter(v => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual([]);
});

test('draft save validates bilingual benefits and does not publish terms', async ({ page }) => {
  const state = await mockMembershipsApi(page); await page.goto('/memberships/drafts'); await page.getByRole('button', { name: 'Draft PRO', exact: true }).click(); await page.getByLabel('Tier benefits · English', { exact: true }).fill('Fictional proposed benefit'); await page.getByRole('button', { name: 'Review draft', exact: true }).click(); await expect(page.getByRole('alert')).toBeVisible(); expect(state.commands).toHaveLength(0);
  await page.getByLabel('Tier benefits · Swahili', { exact: true }).fill('Faida ya mfano iliyopendekezwa'); await page.getByRole('button', { name: 'Review draft', exact: true }).click(); await page.getByLabel('Reason — required', { exact: true }).fill('Fictional benefits reviewed in both languages'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Submit for review', exact: true })).toBeVisible(); expect(state.proposal.status).toBe('draft'); expect(state.plans[1]?.annual_price_minor).toBe(35000000);
  await page.getByRole('button', { name: 'Submit for review', exact: true }).click(); await page.getByLabel('Reason — required', { exact: true }).fill('Submit fictional plan for independent review'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click(); await expect(page.getByText('A different administrator must review your proposal.', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Approve proposal', exact: true })).toHaveCount(0);
});

test('independent approval requires confirmation then password; publication remains separate', async ({ page }) => {
  const state = await mockMembershipsApi(page, { reviewer: true }); state.proposal.status = 'pending'; state.proposals.push(state.proposal); await page.goto('/memberships/drafts'); await page.getByRole('button', { name: 'Approve proposal', exact: true }).click(); await page.getByLabel('Reason — required', { exact: true }).fill('Independent fictional financial proposal review'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click(); expect(state.commands).toHaveLength(0);
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password'); await page.getByRole('button', { name: 'Verify and continue', exact: true }).click(); await expect(page.getByRole('button', { name: 'Publish approved terms', exact: true })).toBeVisible(); expect(state.stepCalls).toBe(1); expect(state.proposal.status).toBe('approved'); expect(state.commands[0]?.body).toMatchObject({ decision: 'approve', request_hash: 'a'.repeat(64) }); expect(state.commands[0]?.body).not.toHaveProperty('idempotencyKey');
});

test('retired plans remain distinguishable from the active annual catalogue', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.plans[0]!.active = false; await page.goto('/memberships');
  await expect(page.getByRole('heading', { name: 'BASIC', exact: true })).toBeVisible(); await expect(page.getByText('Retired', { exact: true })).toBeVisible();
});
