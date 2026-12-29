import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockDeliveriesApi } from './support/deliveries-api';

const decision = (page: Page) => page.locator('dialog.confirm-dialog').filter({ has: page.locator('textarea') });
async function confirm(page: Page, reason: string) {
  const dialog = decision(page);
  await dialog.locator('textarea').fill(reason);
  await dialog.locator('input[type=checkbox]').check();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
}
async function verify(page: Page) {
  const dialog = page.locator('.identity-dialog');
  await dialog.getByLabel('Current password', { exact: true }).fill('Fictional-Password1234!');
  await dialog.getByRole('button', { name: 'Verify and continue' }).click();
}

test('staff follow a live delivery and send the goods back once', async ({ page }) => {
  const state = await mockDeliveriesApi(page);
  await page.goto('/trips');
  await page.getByRole('link', { name: 'Partner deliveries' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Partner deliveries' })).toBeVisible();
  await expect(page.getByText('Driver with client')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Cash to check' })).toContainText('1');
  await page.getByRole('link', { name: /Open delivery/ }).click();
  await expect(page).toHaveURL(/\/trips\/deliveries\/502$/);
  await expect(page.getByText('2 × Fictional pilau')).toBeVisible();
  await expect(page.getByText(/18,000/)).toBeVisible();
  await expect(page.getByText('Not confirmed')).toBeVisible();
  await expect(page.getByText('Wrong client code entered')).toBeVisible();
  await expect(page.getByText(/driver was 40 m away/)).toBeVisible();
  await page.getByRole('button', { name: 'Send goods back to shop…' }).click();
  await expect(decision(page)).toContainText('the shop owes no return fee');
  await confirm(page, 'Fictional motorcycle breakdown');
  await expect(decision(page)).toHaveCount(0);
  await expect(page.getByText('Going back to shop')).toBeVisible();
  await expect(page.getByText('The driver could not finish the delivery.')).toBeVisible();
  expect(state.commands).toEqual([{ path: 'delivery-trips/502/return', body: { version: 4, reason: 'Fictional motorcycle breakdown', confirmed: true }, key: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
});

test('recording a loss leaves the driver owing the goods and no further steps', async ({ page }) => {
  const state = await mockDeliveriesApi(page);
  await page.goto('/trips/deliveries/502');
  await page.getByRole('button', { name: 'Record goods as lost…' }).click();
  await confirm(page, 'Fictional driver stopped answering');
  await expect(page.getByRole('heading', { name: /Driver owes shop/ })).toBeVisible();
  await expect(page.getByText('This delivery has ended, so nothing can be changed here.')).toBeVisible();
  expect(state.commands.map(command => command.path)).toEqual(['delivery-trips/502/loss']);
});

test('a refused step keeps the dialog and the reason', async ({ page }) => {
  const state = await mockDeliveriesApi(page); state.commandStatus = 500;
  await page.goto('/trips/deliveries/502');
  await page.getByRole('button', { name: 'Send goods back to shop…' }).click();
  await confirm(page, 'Fictional motorcycle breakdown');
  const dialog = decision(page);
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.locator('textarea')).toHaveValue('Fictional motorcycle breakdown');
});

test('a disputed payment is settled from the cash list', async ({ page }) => {
  const state = await mockDeliveriesApi(page);
  await page.goto('/trips/cash');
  await expect(page.getByText('Driver owes shop')).toBeVisible();
  await page.getByRole('button', { name: /More actions/ }).click();
  await page.getByRole('menuitem', { name: 'Record as paid…' }).click();
  await expect(decision(page)).toContainText('RAVU sends no money');
  await confirm(page, 'Fictional signed receipt was seen');
  await expect(page.getByText('No payment needs a decision.')).toBeVisible();
  expect(state.commands).toEqual([expect.objectContaining({ path: 'delivery-cash/71/decision', body: { version: 2, reason: 'Fictional signed receipt was seen', confirmed: true, decision: 'paid' } })]);
  await page.getByRole('button', { name: 'Settled', exact: true }).click();
  await expect(page.getByText('ORD-7F2K')).toBeVisible();
});

test('a delivery price shows examples, needs verification and can be withdrawn', async ({ page }) => {
  const state = await mockDeliveriesApi(page);
  await page.goto('/administration/settings?tab=delivery');
  await expect(page.locator('.tariff-missing')).toContainText('Dar es Salaam, Arusha');
  await page.getByRole('button', { name: 'New price' }).click();
  await page.getByRole('button', { name: 'Save price…' }).click();
  await expect(page.getByRole('alert')).toHaveCount(3);
  await page.getByLabel('Starting price (TZS)').fill('1000');
  await page.getByLabel('Per kilometre (TZS)').fill('500');
  await page.getByLabel('Per minute (TZS)').fill('20');
  await page.getByLabel('Lowest fee (TZS)').fill('2500');
  await expect(page.locator('.tariff-sample li')).toHaveText([/TZS 2,500/, /TZS 3,900/, /TZS 6,700/]);
  await page.getByRole('button', { name: 'Save price…' }).click();
  await confirm(page, 'Fictional price for Dar es Salaam');
  await verify(page);
  await expect(page.getByText('Delivery price saved.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Current prices' })).toContainText('Dar es Salaam · Motorcycle');
  await expect(page.locator('.tariff-missing')).not.toContainText('Dar es Salaam');
  await page.getByRole('button', { name: 'Withdraw…' }).click();
  await confirm(page, 'Fictional price was a mistake');
  await verify(page);
  await expect(page.getByText('No delivery price is in use.')).toBeVisible();
  expect(state.commands.map(({ path, body }) => ({ path, body }))).toEqual([
    { path: 'delivery-tariffs', body: { area_code: 'DAR', vehicle_type: 'motorcycle', base_tzs: 1000, per_km_tzs: 500, per_minute_tzs: 20, minimum_tzs: 2500, effective_at: null, reason: 'Fictional price for Dar es Salaam', confirmed: true } },
    { path: 'delivery-tariffs/61/withdrawal', body: { version: 1, reason: 'Fictional price was a mistake', confirmed: true } }]);
});

test('view-only staff see records without decisions, and every page fits and passes axe', async ({ page }) => {
  await mockDeliveriesApi(page, { readOnly: true });
  for (const [path, heading] of [['/trips/deliveries', 'Partner deliveries'], ['/trips/deliveries/502', 'Delivery ORD-9M4Q'], ['/trips/cash', 'Driver cash'], ['/administration/settings?tab=delivery', 'Delivery prices']] as const) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await expect(page.getByText(/Loading|Refreshing/)).toHaveCount(0);
    if (path.endsWith('502')) await expect(page.getByRole('button', { name: 'Send goods back to shop…' })).toBeDisabled();
    await expect(page.getByRole('button', { name: /Record as|New price/ })).toHaveCount(0);
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
});
