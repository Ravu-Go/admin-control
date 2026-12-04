import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockMembershipsApi } from './support/memberships-api';

const confirm = async (page: Page, reason: string) => {
  await page.getByLabel('Reason — required', { exact: true }).fill(reason);
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
};

test('the Plans tab prices fleets as account fee plus each active vehicle', async ({ page }) => {
  await mockMembershipsApi(page);
  await page.goto('/memberships');
  const panel = page.getByRole('region', { name: 'Fleet membership' });
  await expect(panel.getByRole('row', { name: /Fleet Professional/ })).toContainText('6–20 vehicles');
  await expect(panel.getByRole('row', { name: /Fleet Professional/ })).toContainText('TZS 350,000');
  await expect(panel.getByRole('row', { name: /Enterprise/ })).toContainText('Negotiated');
  const calculator = panel.getByLabel('Active vehicles', { exact: true });
  await expect(panel.locator('output')).toContainText('Fleet Professional · TZS 3,750,000 a year');
  await expect(panel.locator('output')).toContainText('TZS 250,000 + 10 × TZS 350,000');
  await calculator.fill('1');
  await expect(panel.locator('output')).toContainText('A fleet needs at least 2 vehicles');
  await calculator.fill('60');
  await expect(panel.locator('output')).toContainText('Enterprise: fees are negotiated');
  await panel.getByText('What Fleet Professional includes').click();
  await expect(panel.getByText('Priority fleet support')).toBeVisible();
});

test('staff create a fleet, add vehicles, and record its payment with a password', async ({ page }) => {
  test.slow();
  const state = await mockMembershipsApi(page);
  await page.goto('/memberships?view=fleets');
  await expect(page.getByText('No fleet accounts yet.')).toBeVisible();
  await page.getByRole('link', { name: 'New fleet', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')).toHaveText(['Memberships', 'Fleets', 'New fleet']);
  await expect(page.getByText('Enterprise terms (51+ vehicles) · optional')).toBeVisible();
  await expect(page.getByLabel(/Negotiated account fee/)).toBeHidden();
  if (process.env.FLEET_SHOTS) await page.screenshot({ path: '/tmp/new-fleet.png', clip: { x: 0, y: 0, width: 1440, height: 760 } });
  await page.getByLabel('Fleet or company name', { exact: true }).fill('Fictional Boda Co');
  await page.getByLabel('Owner name', { exact: true }).fill('Fictional Owner');
  await page.getByLabel('Owner phone · optional', { exact: true }).fill('+255712000111');
  await page.getByRole('button', { name: 'Review new fleet', exact: true }).click();
  await confirm(page, 'Fictional fleet onboarding');
  await expect(page.getByRole('heading', { name: 'Fictional Boda Co', level: 1 })).toBeVisible();
  await expect(page.getByText('Add at least 2 active vehicles to price this fleet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record annual payment…' })).toHaveCount(0);

  for (const plate of ['MC 101 AAA', 'MC 102 AAA', 'MC 103 AAA']) {
    await page.getByRole('button', { name: 'Add vehicle', exact: true }).click();
    await page.getByLabel('Plate number', { exact: true }).fill(plate);
    await page.getByRole('button', { name: 'Review vehicle', exact: true }).click();
    await confirm(page, 'Fictional vehicle registration');
    await expect(page.getByRole('status').filter({ hasText: `${plate} added with its own RAVU ID.` })).toBeVisible();
  }
  const billing = page.getByRole('region', { name: 'Annual fleet membership' });
  await expect(billing).toContainText('Fleet Entry');
  await expect(billing.locator('.fleet-formula')).toContainText('TZS 100,000');
  await expect(billing.locator('.fleet-formula')).toContainText('3 × TZS 200,000');
  await expect(billing.locator('.fleet-formula')).toContainText('TZS 700,000 a year');
  await expect(page.getByRole('row', { name: /MC 101 AAA/ })).toContainText('Not covered until next payment');
  await expect(page.getByRole('row', { name: /MC 101 AAA/ }).locator('.fleet-ravu-id')).toHaveText(/^RV-\d{10}$/);

  await page.getByRole('button', { name: 'Record annual payment…' }).click();
  await page.getByRole('button', { name: 'Review payment', exact: true }).click();
  await expect(page.getByText(/Enter the payment reference/)).toBeVisible();
  await page.getByLabel('Payment reference (bank or mobile money)', { exact: true }).fill('BANK-2026-001');
  await page.getByRole('button', { name: 'Review payment', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Record TZS 700,000 for Fictional Boda Co · BANK-2026-001');
  await confirm(page, 'Fictional bank transfer checked against statement');
  await page.getByLabel('Current password', { exact: true }).fill('fictional-password');
  await page.getByRole('button', { name: 'Verify and continue', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Payment recorded.' })).toBeVisible();
  expect(state.stepCalls).toBe(1);
  expect(state.fleets.commands.at(-1)?.body).toMatchObject({ payment_reference: 'BANK-2026-001', amount_minor: 70000000, confirmed: true });
  await expect(page.getByRole('row', { name: /MC 101 AAA/ })).toContainText('Covered');
  await expect(page.getByRole('region', { name: 'Paid periods', exact: true })).toContainText('BANK-2026-001');
  if (process.env.FLEET_SHOTS) await page.screenshot({ path: '/tmp/fleet-page.png', fullPage: true });
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(v => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual([]);

  await page.getByRole('row', { name: /MC 103 AAA/ }).getByRole('button', { name: 'Deactivate' }).click();
  await confirm(page, 'Fictional vehicle sold');
  await expect(page.getByRole('row', { name: /MC 103 AAA/ })).toContainText('Inactive');
  await expect(billing.locator('.fleet-formula')).toContainText('2 × TZS 200,000');

  const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(trail.getByRole('listitem')).toHaveText(['Memberships', 'Fleets', 'Fictional Boda Co']);
  await expect(trail.getByText('Fictional Boda Co')).toHaveAttribute('aria-current', 'page');
  await trail.getByRole('link', { name: 'Fleets' }).click();
  const row = page.getByRole('row', { name: /Fictional Boda Co/ });
  await expect(row).toContainText('Fleet Entry');
  await expect(row).toContainText('TZS 500,000');
  if (process.env.FLEET_SHOTS) await page.screenshot({ path: '/tmp/fleet-list.png', fullPage: true });
});

test('read-only staff see fleets without any change controls', async ({ page }) => {
  const state = await mockMembershipsApi(page, { readOnly: true });
  state.fleets.fleets.push({ id: '70', version: 3, name: 'Fictional Taxi Fleet', owner_name: 'Owner', area_code: null, status: 'active', active_vehicles: 2, tier: 'ENTRY', annual_total_minor: 50000000, paid_through: null, created_at: new Date().toISOString(),
    owner_phone_masked: null, owner_account_id: null, negotiated_account_fee_minor: null, negotiated_vehicle_fee_minor: null,
    quote: { active_vehicles: 2, tier: 'ENTRY', account_fee_minor: 10000000, vehicle_fee_minor: 20000000, total_minor: 50000000, negotiated: false, unavailable_reason: null }, benefits: [{ en: 'Fleet owner account', sw: 'Akaunti' }],
    vehicles: [], periods: [] });
  await page.goto('/memberships?view=fleets');
  await expect(page.getByRole('link', { name: 'New fleet' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Fictional Taxi Fleet' }).click();
  await expect(page.getByRole('heading', { name: 'Fictional Taxi Fleet', level: 1 })).toBeVisible();
  for (const name of ['Record annual payment…', 'Add vehicle', 'Edit fleet details']) await expect(page.getByRole('button', { name })).toHaveCount(0);
});
