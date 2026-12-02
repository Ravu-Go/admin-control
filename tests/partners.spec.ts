import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockPartners } from './support/partners-api';

test('A16 directory opens a partner record with branches that share or carry their own licence', async ({ page }) => {
  await mockPartners(page);
  await page.goto('/partners');
  await expect(page.getByRole('heading', { name: 'Partners & offers' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add partner…' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('link', { name: 'Edit draft Example Café' }).click();
  await expect(page.getByRole('heading', { name: 'Example Café · Partner record' })).toBeVisible();
  await expect(page.getByText('123-456-789')).toBeVisible();
  await expect(page.getByText('Licence: same as business')).toBeVisible();
  await expect(page.getByText(/BL-KAHAWA-2 · expires/)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: /Switch to Swahili/ }).click();
  await expect(page.getByText('Wasilisha na upate idhini huru.')).toBeVisible();
});

test('A17 submit needs a reason and confirmation and sends one versioned command', async ({ page }) => {
  const state = await mockPartners(page);
  await page.goto('/partners/7');
  await page.getByRole('button', { name: 'Submit for approval…' }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('at least 10 characters');
  expect(state.calls).toHaveLength(0);
  await page.getByLabel('Reason · audited').fill('Fictional partner ready for review.');
  await page.getByRole('checkbox', { name: 'I confirm this decision.' }).check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Recorded');
  expect(state.calls).toHaveLength(1);
  expect(state.calls[0]?.path).toMatch(/\/partners\/7\/submit$/);
  expect(state.calls[0]?.body).toEqual({ version: 3, confirmed: true, reason: 'Fictional partner ready for review.' });
  expect(state.calls[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
});

test('merchant shops cannot be approved while TIN and licence are missing', async ({ page }) => {
  await mockPartners(page, ['marketplace.read', 'marketplace.approve']);
  await page.goto('/partners?view=shops');
  await expect(page.getByRole('button', { name: 'Add partner…' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Review shop Example Spares' }).click();
  await expect(page.getByText('Add the business TIN before approval.')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Approve' })).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'Reject' })).toBeChecked();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
