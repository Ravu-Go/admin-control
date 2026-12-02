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
  await expect(page.getByRole('button', { name: 'Send reminder', exact: true })).toHaveCount(0); await expect(page.getByRole('link', { name: 'Add plan', exact: true })).toHaveCount(0); await expect(page.getByRole('link', { name: /Plan proposals/ })).toHaveCount(0); await expect(page.getByRole('link', { name: 'Edit BASIC plan and benefits', exact: true })).toHaveCount(0);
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
  const state = await mockMembershipsApi(page); await page.goto('/memberships/drafts'); await page.getByRole('button', { name: 'Draft PRO', exact: true }).click(); await page.getByLabel('Benefit 1 · English', { exact: true }).fill('Fictional proposed benefit'); await page.getByRole('button', { name: 'Review draft', exact: true }).click(); await expect(page.getByRole('alert')).toBeVisible(); expect(state.commands).toHaveLength(0);
  await page.getByLabel('Benefit 1 · Swahili', { exact: true }).fill('Faida ya mfano iliyopendekezwa'); await page.getByRole('button', { name: 'Review draft', exact: true }).click(); await page.getByLabel('Reason — required', { exact: true }).fill('Fictional benefits reviewed in both languages'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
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

test('a new plan with listed benefits is proposed, not published, and its benefits show on the card once published', async ({ page }) => {
  test.slow();
  const state = await mockMembershipsApi(page); await page.goto('/memberships'); await page.getByRole('link', { name: 'Add plan', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'New plan', exact: true })).toBeVisible();
  await page.getByLabel('Plan code', { exact: true }).fill('fleet-1'); await expect(page.getByLabel('Plan code', { exact: true })).toHaveValue('FLEET1');
  await page.getByLabel('Plan name', { exact: true }).fill('Fleet'); await page.getByLabel('Annual price (TZS)', { exact: true }).fill('600000');
  await page.getByLabel('Benefit 1 · English', { exact: true }).fill('Priority dispatch'); await page.getByRole('button', { name: 'Review draft', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible(); expect(state.commands).toHaveLength(0);
  await page.getByLabel('Benefit 1 · Swahili', { exact: true }).fill('Kipaumbele cha ugawaji');
  await page.getByRole('button', { name: 'Add benefit', exact: true }).click(); await page.getByLabel('Benefit 2 · English', { exact: true }).fill('Partner discounts'); await page.getByLabel('Benefit 2 · Swahili', { exact: true }).fill('Punguzo kwa washirika');
  await page.getByRole('button', { name: 'Add benefit', exact: true }).click(); await page.getByRole('button', { name: 'Remove benefit 3', exact: true }).click(); await expect(page.getByLabel('Benefit 3 · English', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Review draft', exact: true }).click(); await expect(page.getByRole('dialog')).toContainText('Save new plan FLEET1 · TZS 600000 a year');
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional fleet plan for review'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText('New plan', { exact: true }).last()).toBeVisible();
  expect(state.commands[0]?.body).toMatchObject({ code: 'FLEET1', name: 'Fleet', annual_price_minor: 60000000, grace_days: null, benefits: { items: [{ en: 'Priority dispatch', sw: 'Kipaumbele cha ugawaji' }, { en: 'Partner discounts', sw: 'Punguzo kwa washirika' }] } });
  expect(state.plans.map(plan => plan.code)).not.toContain('FLEET1');
  state.plans.push({ ...state.plans[0]!, id: '9', code: 'FLEET1', name: 'Fleet', annual_price_minor: 60000000, benefits_status: 'approved', benefits: { en: 'Priority dispatch\nPartner discounts', sw: 'Kipaumbele cha ugawaji\nPunguzo kwa washirika', items: [{ en: 'Priority dispatch', sw: 'Kipaumbele cha ugawaji' }, { en: 'Partner discounts', sw: 'Punguzo kwa washirika' }] } });
  await page.goto('/memberships'); const card = page.locator('.membership-plan').filter({ has: page.getByRole('heading', { name: 'FLEET1', exact: true }) });
  await expect(card.getByRole('heading', { name: 'Fleet', exact: true })).toBeVisible(); await expect(card.getByRole('listitem')).toHaveText(['Priority dispatch', 'Partner discounts']);
  await card.getByRole('link', { name: 'Edit FLEET1 plan and benefits', exact: true }).click(); await expect(page.getByLabel('Benefit 2 · English', { exact: true })).toHaveValue('Partner discounts');
});

test('with no published plans the catalogue explains why and offers Add plan', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.plans.splice(0); await page.goto('/memberships');
  await expect(page.getByRole('heading', { name: 'No membership plans published yet', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Add plan', exact: true })).toHaveCount(2);
  const tabs = await page.getByRole('tablist').evaluate(element => element.scrollHeight <= element.clientHeight); expect(tabs).toBe(true);
});

test('a plan covers chosen vehicle categories, and the catalogue filters by vehicle', async ({ page }) => {
  test.slow();
  const state = await mockMembershipsApi(page);
  state.plans[0]!.vehicle_types = ['motorcycle'];
  state.plans[1]!.vehicle_types = ['tuktuk', 'car'];
  await page.goto('/memberships');
  const basic = page.locator('.membership-plan').filter({ has: page.getByRole('heading', { name: 'BASIC', exact: true }) });
  await expect(basic.getByRole('list', { name: 'Vehicles covered' }).getByRole('listitem')).toHaveText(['Bodaboda']);
  await expect(page.locator('.membership-plan').filter({ has: page.getByRole('heading', { name: 'ELITE', exact: true }) })).toContainText('All vehicles');
  await page.getByRole('group', { name: 'Vehicle category' }).getByRole('button', { name: 'Bajaji' }).click();
  await expect(page).toHaveURL(/vehicle=tuktuk/);
  await expect(page.locator('.membership-plan')).toHaveCount(2); // PRO covers bajaji; ELITE is open to all
  await expect(page.getByText('2 of 3 plans offered to Bajaji drivers')).toBeVisible();
  if (process.env.VEHICLE_SHOTS) await page.screenshot({ path: '/tmp/plans-vehicles.png', fullPage: true });
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(v => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual([]);

  await page.goto('/memberships/drafts?new=1');
  await page.getByLabel('Plan code', { exact: true }).fill('BODA');
  await page.getByLabel('Plan name', { exact: true }).fill('Bodaboda basic');
  await page.getByLabel('Annual price (TZS)', { exact: true }).fill('150000');
  for (const name of ['Bajaji', 'Car']) await page.getByRole('checkbox', { name: new RegExp(`^${name}`) }).uncheck();
  await page.getByRole('checkbox', { name: /^Bodaboda/ }).uncheck();
  await page.getByRole('button', { name: 'Review draft', exact: true }).click();
  await expect(page.getByText('Choose at least one vehicle this plan covers.')).toBeVisible();
  await expect(page.getByText(/Check the plan code and name/)).toHaveCount(0);
  if (process.env.VEHICLE_SHOTS) await page.locator('.membership-editor').screenshot({ path: '/tmp/editor-vehicles.png' });
  await page.getByRole('checkbox', { name: /^Bodaboda/ }).check();
  await expect(page.getByText('Choose at least one vehicle this plan covers.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Review draft', exact: true }).click();
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional bodaboda-only plan for review');
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect.poll(() => state.commands.length).toBe(1);
  expect(state.commands[0]?.body).toMatchObject({ code: 'BODA', vehicle_types: ['motorcycle'] });
  await expect(page.locator('.membership-proposal').getByRole('list', { name: 'Vehicles covered' })).toHaveText('Bodaboda');
});

test('editing a plan open to every vehicle starts with all three ticked', async ({ page }) => {
  await mockMembershipsApi(page);
  await page.goto('/memberships/drafts?plan=PRO');
  for (const name of ['Bodaboda', 'Bajaji', 'Car']) await expect(page.getByRole('checkbox', { name: new RegExp(`^${name}`) })).toBeChecked();
  await expect(page.getByText(/This plan is open to every vehicle today/)).toBeVisible();
});
