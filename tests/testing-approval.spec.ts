import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockPartners } from './support/partners-api';

test('a shop with incomplete documents is approved for testing where the server offers it', async ({ page }) => {
  const state = await mockPartners(page, ['marketplace.read', 'marketplace.approve']);
  state.shop = { ...state.shop, testing_approval: 'available' };
  await page.goto('/partners/shops/31');
  const form = page.getByRole('form', { name: 'Approve for testing' });
  await form.getByRole('button', { name: 'Approve for testing' }).click();
  await expect(form.getByRole('alert')).toContainText('Confirm before continuing.');
  expect(state.calls).toHaveLength(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await form.getByRole('checkbox', { name: 'I confirm this is a test approval.' }).check();
  await form.getByRole('button', { name: 'Approve for testing' }).click();
  await expect(page.getByText('Approved for testing', { exact: true })).toBeVisible();
  await expect(form).toHaveCount(0);
  expect(state.calls[0]?.path).toMatch(/\/shops\/31\/review$/);
  expect(state.calls[0]?.body).toEqual({ version: 1, confirmed: true, reason: 'testing', decision: 'approve', evidence: null, testing: true });
});

test('a partner with incomplete documents is published for testing where the server offers it', async ({ page }) => {
  const state = await mockPartners(page, ['marketplace.read', 'marketplace.approve']);
  state.partner = { ...state.partner, testing_approval: 'available' };
  await page.goto('/partners/7');
  const form = page.getByRole('form', { name: 'Approve and publish for testing' });
  await form.getByRole('checkbox').check();
  await form.getByRole('button').click();
  await expect(page.getByText('Approved for testing', { exact: true })).toBeVisible();
  expect(state.calls[0]?.body).toEqual({ version: 3, confirmed: true, reason: 'testing', testing: true });
});

test('nothing about testing is shown when the server reports it unavailable, as in production', async ({ page }) => {
  await mockPartners(page, ['marketplace.read', 'marketplace.approve']);
  for (const path of ['/partners/shops/31', '/partners/7']) {
    await page.goto(path);
    await expect(page.getByText('Checked by the server on every action.')).toBeVisible();
    await expect(page.getByText(/for testing/)).toHaveCount(0);
  }
});
