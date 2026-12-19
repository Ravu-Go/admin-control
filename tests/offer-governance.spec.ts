import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockOfferGovernance } from './support/offer-governance-api';

async function confirm(page: import('@playwright/test').Page, optional = false) {
  const dialog = page.getByRole('dialog');
  if (!optional) await dialog.getByRole('textbox').fill('Fictional source and bilingual terms checked');
  await dialog.getByRole('checkbox').check(); await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
}
async function password(page: import('@playwright/test').Page) {
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password');
  await page.getByRole('button', { name: 'Verify and continue', exact: true }).click();
}
for (const width of [1440, 390]) for (const sw of [false, true]) test(`A17 offer editor layout and accessibility ${width} ${sw ? 'sw' : 'en'}`, async ({ page }, info) => {
  const state = await mockOfferGovernance(page, { copyApproved: true }); await page.setViewportSize({ width, height: 1042 }); await page.goto('/partners/7/offers?draft=51');
  await expect(page.getByRole('heading', { name: 'Offer draft', exact: true })).toBeVisible();
  if (sw) await page.getByRole('button', { name: 'EN · Switch to Swahili', exact: true }).click();
  await expect(page.getByRole('heading', { name: sw ? 'Masharti ya uorodheshaji' : 'Listing controls', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: sw ? 'Ushahidi wa matumizi na akiba' : 'Redemption evidence and savings', exact: true })).toBeVisible();
  expect(state.queries.some(value => value.includes('/redemptions?') && value.includes('partner_id=7'))).toBe(true);
  await expect(page.getByText('TEST Other partner', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath(`A17-${width}-${sw ? 'sw' : 'en'}.png`), fullPage: true });
});

test('new drafts stay unconfigured and saving needs confirmation plus a fresh password', async ({ page }) => {
  const state = await mockOfferGovernance(page, { empty: true }); await page.goto('/partners/7/offers?draft=new');
  await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Redemption limit', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click(); expect(state.commands).toHaveLength(0);
  await confirm(page); expect(state.commands).toHaveLength(0); await password(page);
  await expect(page.getByText('Offer change recorded. No redemption was confirmed and no saving was credited.', { exact: true })).toBeVisible();
  expect(state.commands).toHaveLength(1); expect(state.commands[0]!.body.partner_version).toBe(3);
  expect(state.commands[0]!.body.fields).toMatchObject({ audience: null, eligible_plans: null, redemption_limit: null, starts_at: null, ends_at: null });
  await expect(page.getByRole('button', { name: 'Publish offer…', exact: true })).toHaveCount(0);
});

test('ordinary submission remains independent and versioned', async ({ page }) => {
  const state = await mockOfferGovernance(page, { copyApproved: true }); await page.goto('/partners/7/offers?draft=51');
  await page.getByRole('button', { name: 'Submit offer for review…', exact: true }).click();
  await confirm(page); await password(page);
  await expect(page.getByText('Awaiting review', { exact: true })).toBeVisible();
  expect(state.commands[0]!.path).toContain('/51/submit'); expect(state.commands[0]!.body).toMatchObject({ version: 1, confirmed: true });
  await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Publish offer…', exact: true })).toHaveCount(0);
});

test('owner publishes a complete own draft with no note but still confirms and verifies password', async ({ page }) => {
  const state = await mockOfferGovernance(page, { owner: true }); await page.goto('/partners/7/offers?draft=51');
  await page.getByRole('button', { name: 'Publish offer…', exact: true }).click();
  const dialog = page.getByRole('dialog'); await expect(dialog.getByLabel('Note · optional', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click(); expect(state.commands).toHaveLength(0);
  await confirm(page, true); expect(state.commands).toHaveLength(0); await password(page);
  await expect(page.getByText('Offer change recorded. No redemption was confirmed and no saving was credited.', { exact: true })).toBeVisible();
  expect(state.commands[0]!.body).toMatchObject({ reason: '', confirmed: true, version: 1 });
  expect(state.commands[0]!.path).toContain('/51/publish'); expect(state.stepCalls).toBe(1);
});

test('dirty owner terms must be saved before publication', async ({ page }) => {
  await mockOfferGovernance(page, { owner: true }); await page.goto('/partners/7/offers?draft=51');
  await page.getByLabel('Benefit and exact saving · EN', { exact: true }).fill('Changed fictional benefit');
  await expect(page.getByRole('button', { name: 'Publish offer…', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Save draft', exact: true }).click(); await confirm(page, true); await password(page);
  await expect(page.getByRole('button', { name: 'Publish offer…', exact: true })).toBeEnabled();
});

test('independent reviewer can approve each bound language', async ({ page }) => {
  const state = await mockOfferGovernance(page, { reviewer: true }); await page.goto('/partners/7/offers?draft=51');
  await page.getByRole('button', { name: 'Approve EN', exact: true }).click(); await confirm(page); await password(page);
  await expect.poll(() => state.commands.length).toBe(1); expect(state.commands[0]!.body).toMatchObject({ language: 'en', decision: 'approve', request_hash: 'a'.repeat(64), version: 1 });
  await page.getByRole('button', { name: 'Approve SW', exact: true }).click(); await confirm(page); await password(page);
  await expect.poll(() => state.commands.length).toBe(2); expect(state.commands[1]!.body.language).toBe('sw'); expect(state.commands[1]!.body.version).toBe(2);
});

test('policy review is separate from publication and preserves the bound hash', async ({ page }) => {
  const state = await mockOfferGovernance(page, { pending: true }); await page.goto('/partners/7/offers?draft=51');
  await page.getByRole('button', { name: 'Approve offer…', exact: true }).click(); await confirm(page); await password(page);
  await expect(page.getByText('Approved · not published', { exact: true })).toBeVisible();
  expect(state.commands[0]!.body.request_hash).toBe('a'.repeat(64)); expect(state.commands[0]!.body.decision).toBe('approve');
  await page.getByRole('button', { name: 'Publish offer…', exact: true }).click(); expect(state.commands).toHaveLength(1);
  await confirm(page); await password(page); await expect.poll(() => state.commands.length).toBe(2);
  expect(state.commands[1]!.path).toContain('/51/publish');
});

test('stale records retain local copy and block writes until explicit discard and reload', async ({ page }) => {
  const state = await mockOfferGovernance(page, { owner: true }); await page.goto('/partners/7/offers?draft=51');
  await page.getByLabel('Benefit and exact saving · EN', { exact: true }).fill('Unsaved fictional copy'); state.rows[0]!.version++;
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Offer or partner changed', exact: true })).toBeVisible();
  await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toHaveValue('Unsaved fictional copy');
  await expect(page.getByRole('button', { name: 'Save draft', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Reload and discard local edits', exact: true }).click();
  await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toHaveValue('Fictional workshop benefit'); expect(state.commands).toHaveLength(0);
});

test('temporary read failure retains edits but disables decisions until records reload', async ({ page }) => {
  const state = await mockOfferGovernance(page, { owner: true }); await page.goto('/partners/7/offers?draft=51');
  await page.getByLabel('Benefit and exact saving · EN', { exact: true }).fill('Retained fictional copy'); state.status = 503;
  await page.getByRole('button', { name: 'Reload', exact: true }).click(); await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toHaveValue('Retained fictional copy');
  await expect(page.getByRole('button', { name: 'Save draft', exact: true })).toBeDisabled();
  state.status = 200; await page.getByRole('region', { name: 'Partners unavailable', exact: true }).getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save draft', exact: true })).toBeEnabled(); expect(state.commands).toHaveLength(0);
});

test('lost read permission clears cached terms and mutation controls', async ({ page }) => {
  const state = await mockOfferGovernance(page, { owner: true }); await page.goto('/partners/7/offers?draft=51');
  await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toHaveValue('Fictional workshop benefit');
  state.status = 403; await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Publish offer…', exact: true })).toHaveCount(0);
  expect(state.commands).toHaveLength(0);
});

test('forbidden mutation clears private copy and controls', async ({ page }) => {
  const state = await mockOfferGovernance(page, { owner: true }); state.commandStatus = 403; await page.goto('/partners/7/offers?draft=51');
  await page.getByRole('button', { name: 'Publish offer…', exact: true }).click(); await confirm(page, true); await password(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Publish offer…', exact: true })).toHaveCount(0);
});

test('uncertain write retries retain the key and need a fresh password proof', async ({ page }) => {
  const state = await mockOfferGovernance(page, { owner: true }); state.commandStatus = 503; await page.goto('/partners/7/offers?draft=51');
  await page.getByRole('button', { name: 'Publish offer…', exact: true }).click(); await confirm(page, true); await password(page);
  await expect(page.getByRole('alert')).toBeVisible(); state.commandStatus = 200;
  await page.getByRole('button', { name: 'Verify and retry', exact: true }).click(); await password(page);
  await expect(page.getByText('Offer change recorded. No redemption was confirmed and no saving was credited.', { exact: true })).toBeVisible();
  expect(state.commands).toHaveLength(2); expect(state.commands[0]!.key).toBe(state.commands[1]!.key); expect(state.stepCalls).toBe(2);
});

test('owner pause keeps a mandatory reason and never changes confirmed savings', async ({ page }) => {
  const state = await mockOfferGovernance(page, { owner: true, published: true }); await page.goto('/partners/7/offers?draft=51');
  await page.getByRole('button', { name: 'Pause offer… #91', exact: true }).click();
  const dialog = page.getByRole('dialog'); await dialog.getByRole('checkbox').check(); await dialog.getByRole('button', { name: 'Confirm', exact: true }).click(); expect(state.commands).toHaveLength(0);
  await dialog.getByRole('textbox').fill('Fictional pause requested by partner'); await dialog.getByRole('button', { name: 'Confirm', exact: true }).click(); await password(page);
  await expect(page.getByText('Offer paused. Issued terms and confirmed savings are unchanged.', { exact: true })).toBeVisible();
  expect(state.commands[0]!.path).toContain('/offers/91/pause'); expect(state.commands[0]!.body.version).toBe(1);
  await expect(page.getByRole('button', { name: 'Pause offer… #91', exact: true })).toHaveCount(0);
});

test('clearing the last selected tier stays unconfigured rather than including everyone', async ({ page }) => {
  const state = await mockOfferGovernance(page); await page.goto('/partners/7/offers?draft=51');
  await page.getByText('Eligibility, capacity and start date', { exact: true }).click();
  await expect(page.locator('.offer-settings')).toHaveAttribute('open', ''); await page.locator('.offer-settings select').selectOption('selected');
  await page.getByLabel('TEST Professional tier · PRO', { exact: true }).check();
  await page.getByLabel('TEST Professional tier · PRO', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Save draft', exact: true }).click(); await confirm(page); await password(page);
  await expect.poll(() => state.commands.length).toBe(1); expect((state.commands[0]!.body.fields as { eligible_plans: unknown }).eligible_plans).toBeNull();
});

test('read-only staff can inspect records and history without mutation controls', async ({ page }) => {
  const state = await mockOfferGovernance(page, { readOnly: true }); await page.goto('/partners/7/offers?draft=51');
  await expect(page.getByRole('button', { name: 'Save draft', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Submit offer for review…', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'History', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Offer proposal history', exact: true })).toBeVisible(); expect(state.commands).toHaveLength(0);
});

test('offers tab opens on the partner offer list and keeps the draft form closed until Add offer', async ({ page }) => {
  const state = await mockOfferGovernance(page); await page.goto('/partners/7/offers');
  await expect(page.getByRole('heading', { name: 'Offers', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Offer draft', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Listing controls', exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Offer draft' })).toHaveCount(0);
  const table = page.getByRole('region', { name: 'Partner offers table' });
  await expect(table.getByRole('cell', { name: 'Ravu staff · #1', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: 'Draft · inactive', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: '1 Jan 2027', exact: true })).toBeVisible();
  await expect(page.getByText('Fictional partner request awaiting staff', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Add offer', exact: true }).click();
  await expect(page).toHaveURL(/draft=new/);
  await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toHaveValue('');
  await expect(page.getByRole('heading', { name: 'Listing controls', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '← All offers', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Offer draft', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page).toHaveURL(/draft=51/); await expect(page.getByLabel('Benefit and exact saving · EN', { exact: true })).toHaveValue('Fictional workshop benefit');
  expect(state.commands).toHaveLength(0);
});

test('offers sent from the merchant app show the partner as the source', async ({ page }) => {
  await mockOfferGovernance(page, { partnerMade: true }); await page.goto('/partners/7/offers');
  await expect(page.getByRole('region', { name: 'Partner offers table' }).getByRole('cell', { name: 'Partner · merchant app · TESTD60', exact: true })).toBeVisible();
});

test('partner-listed and waiting offers sit in the one offers table, told apart by Added by', async ({ page }) => {
  const state = await mockOfferGovernance(page, { partnerListed: true }); await page.goto('/partners/7/offers');
  const table = page.getByRole('region', { name: 'Partner offers table' });
  const listed = table.getByRole('row').filter({ hasText: 'Fictional partner listed offer' });
  await expect(listed.getByRole('cell', { name: 'Partner · merchant app · TESTD62', exact: true })).toBeVisible();
  await expect(listed.getByText('Listed', { exact: true })).toBeVisible();
  await expect(listed.getByRole('button')).toHaveCount(0);
  const waiting = table.getByRole('row').filter({ hasText: 'Fictional partner request awaiting staff' });
  await expect(waiting.getByRole('button', { name: 'Turn into proposal…', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: 'Ravu staff · #1', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Listed by the partner|Sent by the partner/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  expect(state.commands).toHaveLength(0);
});

test('read-only staff see the offer list without Add offer', async ({ page }) => {
  await mockOfferGovernance(page, { readOnly: true }); await page.goto('/partners/7/offers');
  await expect(page.getByRole('heading', { name: 'Offers', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add offer', exact: true })).toHaveCount(0);
});
