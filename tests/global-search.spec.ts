import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockTripsApi } from './support/trips-api';
import { mockPartners } from './support/partners-api';

const search = (page: import('@playwright/test').Page) => page.getByRole('combobox', { name: 'Search accounts, trips, payments and cases' });

test('a record ID finds the trip and Enter opens it; pages match by name', async ({ page }) => {
  await mockTripsApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('/');
  await expect(search(page)).toBeFocused();
  await search(page).fill('402');
  const trip = page.getByRole('option', { name: /Trip #402/ });
  await expect(trip).toBeVisible();
  await expect(trip).toHaveAttribute('aria-selected', 'true');
  await search(page).press('Enter');
  await expect(page).toHaveURL(/\/trips\/402$/);
  await expect(search(page)).toHaveValue('');
  await search(page).fill('trips');
  await expect(page.getByRole('option', { name: 'Trips and dispatch' })).toBeVisible();
  await expect(page.getByRole('option', { name: /Payments/ })).toHaveCount(0); // not permitted for this role
  await search(page).fill('zzzz');
  await expect(page.getByText('Nothing found for “zzzz”.')).toBeVisible();
});

test('names find partners and offers, arrow keys move, Escape clears, and the list is accessible', async ({ page }) => {
  test.slow();
  await mockPartners(page);
  await page.goto('/');
  await search(page).fill('Example');
  await expect(page.getByRole('option', { name: /Example Café.*Partner/ })).toBeVisible();
  if (process.env.SEARCH_SHOTS) { await page.waitForTimeout(200); await page.screenshot({ path: '/tmp/global-search.png', clip: { x: 220, y: 0, width: 900, height: 420 } }); }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await search(page).fill('coffee');
  const offer = page.getByRole('option', { name: /Free coffee with breakfast/ });
  await expect(offer).toBeVisible();
  const options = page.getByRole('option');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await search(page).press('ArrowDown');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(search(page)).toHaveAttribute('aria-activedescendant', (await options.nth(1).getAttribute('id'))!);
  await search(page).press('ArrowUp');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await offer.click();
  await expect(page).toHaveURL(/\/partners\/7$/);
  await search(page).fill('z');
  await expect(page.getByText('Keep typing to search.')).toBeVisible();
  await search(page).press('Escape');
  await expect(search(page)).toHaveValue('');
  await expect(search(page)).toHaveAttribute('aria-expanded', 'false');
});
