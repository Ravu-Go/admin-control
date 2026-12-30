import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockMembershipsApi } from './support/memberships-api';
/** Generated plan codes end in the two-digit EAT year. */
const yy = new Intl.DateTimeFormat('en', { timeZone: 'Africa/Dar_es_Salaam', year: '2-digit' }).format(new Date());

for (const width of [1440, 390]) test(`A10 annual plans, renewal record and accessible layout at ${width}px`, async ({ page }, info) => {
  await mockMembershipsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/memberships');
  await expect(page.getByRole('heading', { name: 'Membership plans', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'BASIC', exact: true })).toBeVisible(); await expect(page.locator('.membership-queue').getByRole('table')).toBeVisible();
  await expect(page.getByText('LATRA licence: expired', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath(`a10-${width}.png`), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('link', { name: 'Open renewal', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Confirmed annual renewals', exact: true })).toBeVisible();
  await expect(page.getByText('No renewal history has been recorded here.', { exact: false })).toBeVisible();
});

for (const width of [1440, 390]) test(`A10 accessibility at ${width}px`, async ({ page }) => {
  await mockMembershipsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/memberships'); await expect(page.locator('.membership-queue').getByRole('table')).toBeVisible();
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
  await mockMembershipsApi(page, { readOnly: true }); await page.goto('/memberships'); await expect(page.locator('.membership-queue').getByRole('table')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send reminder', exact: true })).toHaveCount(0); await expect(page.getByRole('link', { name: 'Add plan', exact: true })).toHaveCount(0); await expect(page.getByRole('link', { name: /Plan proposals/ })).toHaveCount(0); await expect(page.getByRole('link', { name: 'Edit BASIC plan and benefits', exact: true })).toHaveCount(0);
});
test('failed membership reads hide cached records and actions', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.status = 503; await page.goto('/memberships'); await expect(page.getByRole('heading', { name: 'Membership data unavailable', exact: true }).first()).toBeVisible();
  await expect(page.locator('.membership-queue').getByRole('table')).toHaveCount(0); await expect(page.getByRole('button', { name: 'Send reminder', exact: true })).toHaveCount(0);
});
test('empty membership results retain an honest empty table', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.empty = true; await page.goto('/memberships'); await expect(page.locator('.membership-queue').getByRole('table')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open renewal', exact: true })).toHaveCount(0); await expect(page.getByText('No memberships match these filters.', { exact: false })).toBeVisible();
});

test('Swahili membership tabs support keyboard and keep grace claims honest', async ({ page }) => {
  await mockMembershipsApi(page); await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/memberships'); await page.locator('.membership-queue').getByRole('table').waitFor(); await page.getByRole('button', { name: 'EN · Switch to Swahili', exact: true }).click();
  const tab = page.getByRole('tab', { name: 'Mipango', exact: true }); await tab.focus(); await tab.press('End'); await expect(page.getByRole('tab', { name: 'Makampuni', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Makampuni', exact: true }).press('ArrowLeft'); await expect(page.getByRole('tab', { name: 'Muda wa nyongeza', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Sera za nyongeza zilizoidhinishwa kwa kujitegemea pekee huonyeshwa.', { exact: false })).toBeAttached(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze(); expect(axe.violations.filter(v => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual([]);
});

test('draft save validates bilingual benefits and does not publish terms', async ({ page }) => {
  const state = await mockMembershipsApi(page); await page.goto('/memberships/drafts'); await expect(page.getByRole('button', { name: /^Draft / })).toHaveCount(0); await page.getByLabel('Change a plan', { exact: true }).selectOption('2'); await page.getByRole('button', { name: 'Edit plan', exact: true }).click(); await page.getByLabel('Benefit 1 · English', { exact: true }).fill('Fictional proposed benefit'); await page.getByRole('button', { name: 'Review draft', exact: true }).click(); await expect(page.getByRole('alert')).toBeVisible(); expect(state.commands).toHaveLength(0);
  await page.getByLabel('Benefit 1 · Swahili', { exact: true }).fill('Faida ya mfano iliyopendekezwa'); await page.getByRole('button', { name: 'Review draft', exact: true }).click(); await page.getByLabel('Reason — required', { exact: true }).fill('Fictional benefits reviewed in both languages'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Submit for review', exact: true })).toBeVisible(); expect(state.proposal.status).toBe('draft'); expect(state.plans[1]?.annual_price_minor).toBe(35000000);
  await page.getByRole('button', { name: 'Submit for review', exact: true }).click(); await page.getByLabel('Reason — required', { exact: true }).fill('Submit fictional plan for independent review'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click(); await expect(page.getByText('Waiting for a Super Administrator to review.', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
});

test('independent approval requires confirmation then password; publication remains separate', async ({ page }) => {
  const state = await mockMembershipsApi(page, { reviewer: true, owner: true }); state.proposal.status = 'pending'; state.proposals.push(state.proposal); await page.goto('/memberships/drafts'); await page.getByRole('button', { name: 'Approve', exact: true }).click(); await expect(page.getByRole('dialog').getByText('Note · optional')).toBeVisible();  await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click(); expect(state.commands).toHaveLength(0);
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password'); await page.getByRole('button', { name: 'Verify and continue', exact: true }).click(); await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeVisible(); expect(state.stepCalls).toBe(1); expect(state.proposal.status).toBe('approved'); expect(state.commands[0]?.body).toMatchObject({ decision: 'approve', request_hash: 'a'.repeat(64), confirmed: true }); expect(state.commands[0]?.body).not.toHaveProperty('idempotencyKey');
});

test('retired plans remain distinguishable from the active annual catalogue', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.plans[0]!.active = false; await page.goto('/memberships');
  await page.locator('details.plan-retired summary').click(); // retired plans are folded away below the plans on sale
  await expect(page.getByRole('heading', { name: 'BASIC', exact: true })).toBeVisible(); await expect(page.locator('.membership-plan.is-retired').getByText('Retired', { exact: true })).toBeVisible();
});

test('a new plan with listed benefits is proposed, not published, and its benefits show on the card once published', async ({ page }) => {
  test.slow();
  const state = await mockMembershipsApi(page); await page.goto('/memberships'); await page.getByRole('link', { name: 'Add plan', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'New plan', exact: true })).toBeVisible();
  // The code is not typed: it is generated from category and name and previewed as the editor fills in.
  await expect(page.getByRole('textbox', { name: 'Plan code' })).toHaveCount(0); await expect(page.locator('.membership-code')).toContainText('Name the plan and pick a category');
  await page.getByLabel('Plan name', { exact: true }).fill('Fleet'); await page.getByLabel('Annual price (TZS)', { exact: true }).fill('600000');
  await page.getByRole('checkbox', { name: /^Taxi/ }).check(); await expect(page.locator('.membership-code')).toHaveText(`TXF-${yy}`);
  state.generatedCode = `TXF-${yy}`;
  if (process.env.PLAN_SHOTS) { await page.locator('.membership-editor-pair').first().screenshot({ path: '/tmp/plan-code.png' }); await page.goto('/memberships/drafts'); await page.waitForTimeout(400); await page.screenshot({ path: '/tmp/proposals-top.png', clip: { x: 0, y: 0, width: 1440, height: 700 } }); await page.goto('/memberships/drafts?new=1'); await page.getByLabel('Plan name', { exact: true }).fill('Fleet'); await page.getByLabel('Annual price (TZS)', { exact: true }).fill('600000'); await page.getByRole('checkbox', { name: /^Taxi/ }).check(); }
  await page.getByLabel('Benefit 1 · English', { exact: true }).fill('Priority dispatch'); await page.getByRole('button', { name: 'Review draft', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible(); expect(state.commands).toHaveLength(0);
  await page.getByLabel('Benefit 1 · Swahili', { exact: true }).fill('Kipaumbele cha ugawaji');
  await page.getByRole('button', { name: 'Add benefit', exact: true }).click(); await page.getByLabel('Benefit 2 · English', { exact: true }).fill('Partner discounts'); await page.getByLabel('Benefit 2 · Swahili', { exact: true }).fill('Punguzo kwa washirika');
  await page.getByRole('button', { name: 'Add benefit', exact: true }).click(); await page.getByRole('button', { name: 'Remove benefit 3', exact: true }).click(); await expect(page.getByLabel('Benefit 3 · English', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Review draft', exact: true }).click(); await expect(page.getByRole('dialog')).toContainText(`Save new plan Fleet (TXF-${yy}) · TZS 600000 a year`);
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional fleet plan for review'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText('New plan', { exact: true }).last()).toBeVisible();
  expect(state.commands[0]?.body).not.toHaveProperty('code');
  expect(state.commands[0]?.body).toMatchObject({ name: 'Fleet', annual_price_minor: 60000000, grace_days: null, benefits: { items: [{ en: 'Priority dispatch', sw: 'Kipaumbele cha ugawaji' }, { en: 'Partner discounts', sw: 'Punguzo kwa washirika' }] } });
  expect(state.plans.map(plan => plan.code)).not.toContain(`TXF-${yy}`);
  state.plans.push({ ...state.plans[0]!, id: '9', code: `TXF-${yy}`, name: 'Fleet', annual_price_minor: 60000000, benefits_status: 'approved', benefits: { en: 'Priority dispatch\nPartner discounts', sw: 'Kipaumbele cha ugawaji\nPunguzo kwa washirika', items: [{ en: 'Priority dispatch', sw: 'Kipaumbele cha ugawaji' }, { en: 'Partner discounts', sw: 'Punguzo kwa washirika' }] } });
  await page.goto('/memberships'); const card = page.locator('.membership-plan').filter({ has: page.getByRole('heading', { name: 'Fleet', exact: true }) });
  await expect(card).toContainText(`TXF-${yy}`); await expect(card.locator('.membership-benefits').getByRole('listitem')).toHaveText(['Priority dispatch', 'Partner discounts']);
  await card.getByRole('link', { name: `Edit TXF-${yy} plan and benefits`, exact: true }).click(); await expect(page.getByLabel('Benefit 2 · English', { exact: true })).toHaveValue('Partner discounts');
});

test('with no published plans the catalogue explains why and offers Add plan', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.plans.splice(0); await page.goto('/memberships');
  await expect(page.getByRole('heading', { name: 'No membership plans published yet', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Add plan', exact: true })).toHaveCount(2);
  const tabs = await page.getByRole('tablist').evaluate(element => element.scrollHeight <= element.clientHeight); expect(tabs).toBe(true);
});

test('plans are grouped by vehicle category, filter by vehicle and show annual or monthly fees', async ({ page }) => {
  test.slow();
  const state = await mockMembershipsApi(page);
  state.plans.push(
    { ...state.plans[0]!, id: '11', code: 'BODA_ENTRY', name: 'Boda boda Entry', annual_price_minor: 6000000, vehicle_types: ['motorcycle'] },
    { ...state.plans[0]!, id: '12', code: 'BODA_PREMIUM', name: 'Boda boda Premium', annual_price_minor: 11000000, vehicle_types: ['motorcycle'] },
    { ...state.plans[0]!, id: '13', code: 'TAXI_ENTRY', name: 'Taxi Entry', annual_price_minor: 9000000, vehicle_types: ['car'] });
  state.plans[2]!.active = false; // ELITE retired
  await page.goto('/memberships');
  const boda = page.getByRole('region', { name: 'Boda boda' });
  await expect(boda.locator('.membership-plan').getByRole('heading', { level: 2 })).toHaveText(['Boda boda Entry', 'Boda boda Premium']);
  await expect(boda.locator('.membership-plan').first()).toContainText('BODA_ENTRY');
  await expect(boda.locator('.membership-plan')).toHaveCount(2);
  await expect(boda.locator('.membership-plan').first()).toContainText('TZS 60,000');
  await expect(boda.locator('.membership-plan').first()).toContainText('≈ TZS 5,000 / month');
  await expect(page.getByRole('region', { name: 'Bajaji' })).toContainText('No plan for these drivers yet.');
  await expect(page.getByRole('region', { name: 'Open to every vehicle' }).locator('.membership-plan')).toHaveCount(2); // BASIC, PRO
  await expect(page.getByText('5 plans on sale · 1 retired')).toBeVisible();
  const retired = page.locator('details.plan-retired');
  await expect(retired.locator('.membership-plan')).toBeHidden();
  await retired.locator('summary').click();
  await expect(retired.getByRole('heading', { name: 'ELITE', exact: true })).toBeVisible();

  await page.getByRole('group', { name: 'Show fees' }).getByRole('button', { name: 'Monthly' }).click();
  await expect(page).toHaveURL(/fees=monthly/);
  await expect(boda.locator('.membership-plan').nth(1)).toContainText('TZS 9,167 / month');
  await expect(boda.locator('.membership-plan').nth(1)).toContainText('TZS 110,000 paid yearly');
  const fleet = page.getByRole('region', { name: 'Fleet membership' });
  await expect(fleet.getByRole('row', { name: /Fleet Professional/ })).toContainText('6–20 vehicles');
  await expect(fleet.getByRole('row', { name: /Enterprise/ })).toContainText('Negotiated');
  if (process.env.VEHICLE_SHOTS) await page.screenshot({ path: '/tmp/catalogue.png', fullPage: true });
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(v => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual([]);

  await page.getByRole('group', { name: 'Vehicle category' }).getByRole('button', { name: 'Taxi' }).click();
  await expect(page).toHaveURL(/vehicle=car/);
  await expect(page.getByText('3 of 5 plans offered to Taxi drivers', { exact: false })).toBeVisible(); // TAXI_ENTRY + BASIC + PRO
  await page.getByRole('group', { name: 'Vehicle category' }).getByRole('button', { name: 'Private car' }).click();
  await expect(page.getByText('2 of 5 plans offered to Private car drivers', { exact: false })).toBeVisible();
});

test('a new plan is priced for the category it came from and must cover at least one vehicle', async ({ page }) => {
  const state = await mockMembershipsApi(page);
  await page.goto('/memberships/drafts?new=1&vehicle=tuktuk');
  await expect(page.getByRole('checkbox', { name: /^Bajaji/ })).toBeChecked();
  for (const name of ['Boda boda', 'Taxi', 'Private car']) await expect(page.getByRole('checkbox', { name: new RegExp(`^${name}`) })).not.toBeChecked();
  await expect(page.getByRole('group', { name: 'Selling' })).toHaveCount(0);
  await page.getByLabel('Plan name', { exact: true }).fill('Bajaji Entry'); await expect(page.locator('.membership-code')).toHaveText(`BJE-${yy}`);
  await page.getByLabel('Annual price (TZS)', { exact: true }).fill('75000');
  await page.getByRole('checkbox', { name: /^Bajaji/ }).uncheck();
  await page.getByRole('button', { name: 'Review draft', exact: true }).click();
  await expect(page.getByText('Choose at least one vehicle this plan covers.')).toBeVisible();
  await expect(page.getByText(/Check the plan name/)).toHaveCount(0);
  if (process.env.VEHICLE_SHOTS) await page.locator('.membership-editor').screenshot({ path: '/tmp/editor-vehicles.png' });
  await page.getByRole('checkbox', { name: /^Bajaji/ }).check();
  await page.getByRole('button', { name: 'Review draft', exact: true }).click();
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional bajaji entry plan for review');
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect.poll(() => state.commands.length).toBe(1);
  expect(state.commands[0]?.body).toMatchObject({ name: 'Bajaji Entry', vehicle_types: ['tuktuk'], annual_price_minor: 7500000 }); expect(state.commands[0]?.body).not.toHaveProperty('code');
  expect(state.commands[0]?.body).not.toHaveProperty('active');
});

test('an existing plan can be proposed for retirement, and the proposal says so', async ({ page }) => {
  const state = await mockMembershipsApi(page);
  await page.goto('/memberships/drafts?plan=PRO');
  for (const name of ['Boda boda', 'Bajaji', 'Taxi', 'Private car']) await expect(page.getByRole('checkbox', { name: new RegExp(`^${name}`) })).toBeChecked();
  await expect(page.getByText(/This plan is open to every vehicle today/)).toBeVisible();
  const selling = page.getByRole('group', { name: 'Selling' });
  await expect(selling.getByRole('radio', { name: /^On sale/ })).toBeChecked();
  await selling.getByRole('radio', { name: /^Retired/ }).check();
  if (process.env.VEHICLE_SHOTS) await page.locator('.membership-editor').screenshot({ path: '/tmp/editor-retire.png' });
  await page.getByRole('button', { name: 'Review draft', exact: true }).click();
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional retirement of the PRO tier');
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect.poll(() => state.commands.length).toBe(1);
  expect(state.commands[0]?.body).toMatchObject({ code: 'PRO', active: false });
  await expect(page.locator('.proposal-card')).toContainText('Retires plan');
});

test('a category with benefit lists gets a tier comparison table and compact cards', async ({ page }) => {
  test.slow();
  const state = await mockMembershipsApi(page);
  const all = ['RAVU verification', 'Digital RAVU ID', 'Standard dispatch', 'Priority dispatch', 'Peak-hour opportunities', 'Premium trips', 'Airport opportunities', 'Corporate customers', 'Maintenance discounts', 'Spare-parts discounts', 'Insurance benefits', 'Legal assistance', 'Health benefits', 'Training', 'Financial opportunities', 'Vehicle protection / GPS', 'Fuel benefits'];
  const entry = all.filter(line => !['Priority dispatch', 'Peak-hour opportunities', 'Premium trips', 'Airport opportunities', 'Corporate customers', 'Legal assistance', 'Financial opportunities', 'Vehicle protection / GPS'].includes(line));
  const pro = all.filter(line => !['Corporate customers', 'Vehicle protection / GPS'].includes(line));
  const benefits = (lines: string[]) => ({ en: lines.join('\n'), sw: lines.map(line => `SW ${line}`).join('\n'), items: lines.map(line => ({ en: line, sw: `SW ${line}` })) });
  state.plans.push(...([['BODA_ENTRY', 'Boda boda Entry', 6000000, entry], ['BODA_PRO', 'Boda boda Professional', 7500000, pro], ['BODA_PREMIUM', 'Boda boda Premium', 11000000, all]] as const)
    .map(([code, name, price, lines], index) => ({ ...state.plans[0]!, id: String(20 + index), code, name, annual_price_minor: price, vehicle_types: ['motorcycle' as const], benefits_status: 'approved' as const, benefits: benefits([...lines]) })));
  await page.goto('/memberships?vehicle=motorcycle');
  const fold = page.locator('details.benefit-comparison-fold');
  await expect(fold.locator('summary')).toContainText('Compare Boda boda benefits by tier');
  await expect(fold.locator('summary')).toContainText('17 benefits · 3 tiers');
  await expect(page.getByRole('table', { name: 'Boda boda benefits by tier' })).toBeHidden(); // folded by default
  await fold.locator('summary').click();
  const table = page.getByRole('table', { name: 'Boda boda benefits by tier' });
  await expect(table.getByRole('columnheader')).toHaveText(['#', 'Member benefit', 'Entry', 'Professional', 'Premium']);
  await expect(table.getByRole('row')).toHaveCount(18);
  const row = (name: string) => table.getByRole('row', { name: new RegExp(`^\\d+ ${name.replace('/', '\\/')}`) });
  await expect(row('Priority dispatch').getByRole('cell')).toHaveText([/^\d+$/, /Not included/, 'Included', 'Included']);
  await expect(row('Vehicle protection / GPS').getByRole('cell')).toHaveText([/^\d+$/, /Not included/, /Not included/, 'Included']);
  await expect(row('RAVU verification').getByRole('cell')).toHaveText([/^\d+$/, 'Included', 'Included', 'Included']);
  const premium = page.locator('.membership-plan').filter({ has: page.getByRole('heading', { name: 'Boda boda Premium', exact: true }) });
  await expect(premium.locator('.membership-benefits li')).toHaveCount(4);
  await expect(premium).toContainText('+13 more · see “Compare benefits by tier” below');
  if (process.env.BENEFIT_SHOTS) await page.screenshot({ path: '/tmp/benefit-matrix.png', fullPage: true });
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(v => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual([]);
  await fold.locator('summary').click();
  await expect(page.getByRole('table', { name: 'Boda boda benefits by tier' })).toBeHidden(); // folds back
  await fold.locator('summary').click();
  await page.getByRole('button', { name: 'EN · Switch to Swahili', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Manufaa ya Bodaboda kwa daraja' }).getByRole('rowheader').first()).toHaveText('SW RAVU verification');
});

test('only a Super Administrator can approve; other reviewers see the proposal waiting', async ({ page }) => {
  const state = await mockMembershipsApi(page, { reviewer: true }); state.proposal.status = 'pending'; state.proposals.push(state.proposal);
  await page.goto('/memberships/drafts');
  const card = page.locator('.proposal-card');
  await expect(card).toContainText('Awaiting Super Administrator review');
  await expect(card).toContainText('Waiting for a Super Administrator to review.');
  await expect(card.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  await expect(page.getByText(/A Super Administrator reviews it before it is published/)).toBeVisible();
});

/** Confirms the open dialog, then the password check that follows it. */
async function confirmWithPassword(page: Page) {
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password');
  await page.getByRole('button', { name: 'Verify and continue', exact: true }).click();
}

test('a Super Administrator changes a published plan in one step, without a draft', async ({ page }) => {
  const state = await mockMembershipsApi(page, { owner: true });
  await page.goto('/memberships/drafts');
  await expect(page.getByText(/your change goes live as soon as you confirm it/)).toBeVisible();
  await page.getByLabel('Change a plan', { exact: true }).selectOption('2');
  await page.getByRole('button', { name: 'Edit plan', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Review draft', exact: true })).toHaveCount(0);
  await page.getByLabel('Plan name', { exact: true }).fill('Professional Plus');
  await page.getByRole('button', { name: 'Publish changes', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('Note · optional')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('TZS 350,000 a year');
  if (process.env.PROPOSAL_SHOTS) await page.screenshot({ path: `${process.env.PROPOSAL_SHOTS}/confirm.png` });
  await confirmWithPassword(page);
  await expect(page.getByRole('status').filter({ hasText: 'Published. Drivers see these terms now.' })).toBeVisible();
  expect(state.stepCalls).toBe(1); expect(state.commands).toHaveLength(1);
  expect(state.commands[0]?.path).toMatch(/\/membership-plan-drafts\/direct$/);
  expect(state.commands[0]?.body).toMatchObject({ code: 'PRO', version: 1, name: 'Professional Plus', confirmed: true });
  expect(state.commands[0]?.body).not.toHaveProperty('draft_id');
  await expect(page.locator('.proposal-card')).toHaveCount(0); expect(state.plans[1]?.name).toBe('Professional Plus');
  if (process.env.PROPOSAL_SHOTS) await page.screenshot({ path: `${process.env.PROPOSAL_SHOTS}/done.png` });
});

test('a refused plan change keeps what was typed and says why; an unconfirmed one keeps its request key', async ({ page }) => {
  const state = await mockMembershipsApi(page, { owner: true }); await page.goto('/memberships/drafts?new=1&vehicle=tuktuk');
  await page.getByLabel('Plan name', { exact: true }).fill('Bajaji Entry'); await page.getByLabel('Annual price (TZS)', { exact: true }).fill('75000');
  const publish = page.getByRole('button', { name: 'Publish plan', exact: true });
  state.commandStatus = 503; await publish.click(); await confirmWithPassword(page);
  await expect(page.getByRole('alert')).toContainText('The server did not confirm the change');
  state.commandStatus = 409; state.commandError = 'version_conflict'; await publish.click(); await confirmWithPassword(page);
  await expect(page.getByRole('alert')).toContainText('changed after you opened it');
  await expect(page.getByLabel('Plan name', { exact: true })).toHaveValue('Bajaji Entry');
  state.commandStatus = 200; await publish.click(); await confirmWithPassword(page);
  await expect(page.getByRole('status').filter({ hasText: 'Published.' })).toBeVisible();
  expect(new Set(state.commands.map(command => command.key)).size).toBe(1); expect(state.commands[2]?.body).not.toHaveProperty('code');
});

test('an outdated proposal offers a Super Administrator a way forward instead of a publication that must fail', async ({ page }) => {
  const state = await mockMembershipsApi(page, { owner: true }); Object.assign(state.proposal, { outdated: true, vehicle_types: ['car'], annual_price_minor: 36000000 }); state.plans[1]!.version = 2; state.proposals.push(state.proposal);
  await page.goto('/memberships/drafts'); const card = page.locator('.proposal-card');
  await expect(card.getByText('Out of date', { exact: true })).toBeVisible(); await expect(card.getByRole('button', { name: 'Publish now', exact: true })).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Reject', exact: true })).toBeVisible();
  if (process.env.PROPOSAL_SHOTS) await page.screenshot({ path: `${process.env.PROPOSAL_SHOTS}/outdated.png` });
  await card.getByRole('button', { name: 'Edit and publish', exact: true }).click();
  await page.getByRole('button', { name: 'Publish changes', exact: true }).click(); await confirmWithPassword(page);
  await expect(page.getByRole('status').filter({ hasText: 'Published.' })).toBeVisible();
  expect(state.commands[0]?.body).toMatchObject({ code: 'PRO', version: 2, draft_id: '41', draft_version: 1, annual_price_minor: 36000000 });
});

test('other staff are told an outdated proposal cannot go ahead', async ({ page }) => {
  const state = await mockMembershipsApi(page); state.proposal.outdated = true; state.proposals.push(state.proposal); await page.goto('/memberships/drafts');
  const card = page.locator('.proposal-card'); await expect(card).toContainText('Make a new proposal from the current plan'); await expect(card.getByRole('button')).toHaveCount(0);
});

test('publishing a waiting proposal that the server refuses explains why and does not offer a retry that must fail', async ({ page }) => {
  const state = await mockMembershipsApi(page, { reviewer: true, owner: true }); state.proposal.status = 'pending'; state.proposals.push(state.proposal); state.commandStatus = 409; state.commandError = 'version_conflict';
  await page.goto('/memberships/drafts'); await page.getByRole('button', { name: 'Publish now', exact: true }).click(); await confirmWithPassword(page);
  await expect(page.getByRole('alert')).toContainText('changed after you opened it'); await expect(page.getByRole('button', { name: 'Try again', exact: true })).toHaveCount(0);
});

test('proposal lists can be filtered to published ones', async ({ page }) => {
  await mockMembershipsApi(page, { owner: true }); const requests: string[] = []; page.on('request', request => { if (request.url().includes('membership-plan-drafts')) requests.push(request.url()); });
  await page.goto('/memberships/drafts'); await expect.poll(() => requests.some(url => url.includes('status=open'))).toBe(true);
  await page.getByRole('group', { name: 'Proposal status' }).getByRole('button', { name: 'Published' }).click();
  await expect.poll(() => requests.some(url => url.includes('status=published'))).toBe(true);
});

test('a plan nobody has subscribed to changes its code at once after reason and password', async ({ page }) => {
  const state = await mockMembershipsApi(page); await page.goto('/memberships/drafts?plan=BASIC');
  await expect(page.locator('.membership-code')).toContainText('BASIC'); await expect(page.getByText('No subscribers yet, so the code can change now.')).toBeVisible();
  await page.getByRole('button', { name: 'Change code…', exact: true }).click();
  const box = page.getByRole('group', { name: 'Change code BASIC' }); await box.getByLabel('New code', { exact: true }).fill('b');
  await box.getByRole('button', { name: 'Change code now…', exact: true }).click(); await expect(box.getByRole('alert')).toContainText('Use 2–20 capital letters');
  await box.getByLabel('New code', { exact: true }).fill('bbb-26'); await expect(box.getByLabel('New code', { exact: true })).toHaveValue('BBB-26');
  if (process.env.PLAN_SHOTS) await page.locator('.membership-editor form').screenshot({ path: '/tmp/code-direct.png' });
  await box.getByRole('button', { name: 'Change code now…', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Change plan code BASIC → BBB-26');
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional code cleanup before launch'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  expect(state.commands).toHaveLength(0);
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password'); await page.getByRole('button', { name: 'Verify and continue', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Plan code changed to BBB-26');
  expect(state.commands[0]?.path).toMatch(/\/membership-plans\/1\/code$/); expect(state.commands[0]?.body).toMatchObject({ code: 'BBB-26', reason: 'Fictional code cleanup before launch', confirmed: true });
});

test('an administrator puts a subscribed plan’s new code in a proposal for Super Administrator review', async ({ page }) => {
  const state = await mockMembershipsApi(page); await page.goto('/memberships/drafts?plan=PRO');
  await expect(page.getByText('1 subscriber. A code change goes into this proposal for Super Administrator review.')).toBeVisible();
  await page.getByRole('button', { name: 'Change code…', exact: true }).click();
  const box = page.getByRole('group', { name: 'Change code PRO' }); await expect(box).toContainText('applies when a Super Administrator has reviewed');
  await box.getByLabel('New code', { exact: true }).fill('PRO'); await box.getByRole('button', { name: 'Add to proposal', exact: true }).click(); await expect(box.getByRole('alert')).toHaveText('That is the current code.');
  await box.getByLabel('New code', { exact: true }).fill('TXP-26'); await box.getByRole('button', { name: 'Add to proposal', exact: true }).click();
  await expect(box).toHaveCount(0); await expect(page.locator('.membership-code')).toContainText('PRO→TXP-26'); await expect(page.getByText('Changes on publication, after Super Administrator review.')).toBeVisible();
  if (process.env.PLAN_SHOTS) await page.locator('.membership-editor-pair').first().screenshot({ path: '/tmp/code-proposal.png' });
  await page.getByRole('button', { name: 'Review draft', exact: true }).click();
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional code alignment for PRO'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect.poll(() => state.commands.length).toBe(1);
  expect(state.commands[0]?.path).toMatch(/\/membership-plan-drafts$/); expect(state.commands[0]?.body).toMatchObject({ code: 'PRO', new_code: 'TXP-26' });
  await expect(page.locator('.proposal-card-code').first()).toContainText('PRO → TXP-26');
});

test('a Super Administrator changes a subscribed plan’s code directly', async ({ page }) => {
  const state = await mockMembershipsApi(page, { owner: true }); await page.goto('/memberships/drafts?plan=PRO');
  await expect(page.getByText('1 subscriber. As a Super Administrator you can change it; your approval is recorded.')).toBeVisible();
  await page.getByRole('button', { name: 'Change code…', exact: true }).click();
  await page.getByLabel('New code', { exact: true }).fill('TXP-26'); await page.getByRole('button', { name: 'Change code now…', exact: true }).click();
  await page.getByLabel('Reason — required', { exact: true }).fill('Fictional owner code change'); await page.getByRole('dialog').getByRole('checkbox').check(); await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password'); await page.getByRole('button', { name: 'Verify and continue', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Plan code changed to TXP-26'); expect(state.commands[0]?.path).toMatch(/\/membership-plans\/2\/code$/);
});

test('plan prices roll in and settle on the real digits; reduced motion shows them at rest', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await mockMembershipsApi(page); await page.goto('/memberships');
  const price = page.locator('.membership-plan').filter({ hasText: 'ELITE' }).locator('.membership-price');
  await expect(price).toHaveText('TZS 450,000');
  // Each rolling column must come to rest on its own digit (the column is drawn by ::before over the real glyph).
  await expect.poll(() => price.locator('.roll-digit').evaluateAll(els => els.map(el => { const m = new DOMMatrix(getComputedStyle(el, '::before').transform); return Math.round(-m.m42 / el.getBoundingClientRect().height); }).join('')), { timeout: 5000 }).toBe('450000');
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload();
  await expect(price.locator('.roll-digit').first()).toBeVisible();
  expect(await price.locator('.roll-digit').first().evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('none');
  await expect(page.locator('.membership-plan').first()).toHaveCSS('animation-name', 'none');
});
