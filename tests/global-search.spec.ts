import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockTripsApi } from './support/trips-api';
import { mockPartners } from './support/partners-api';

const search = (page: import('@playwright/test').Page) => page.getByRole('combobox', { name: 'Search accounts, trips, payments and cases' });

test('a record ID finds the trip and Enter opens it; pages match by name', async ({ page }) => {
  await mockTripsApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Under parallel load the shortcut listener can attach just after the heading paints, so press again until it takes.
  await expect(async () => { await page.keyboard.press('/'); await expect(search(page)).toBeFocused({ timeout: 500 }); }).toPass();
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

test('a member name or full phone number finds the masked member and their records without putting the query in a URL', async ({ page }) => {
  await mockTripsApi(page);
  const bodies: unknown[] = [];
  await page.route('**/api/v1/admin/console/search', async route => {
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': new URL(page.url()).origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, x-xsrf-token', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    expect(route.request().method()).toBe('POST');
    expect(route.request().url()).not.toContain('Neema');
    const body = route.request().postDataJSON() as { q: string };
    bodies.push(body);
    const found = /neema|712/i.test(body.q) ? [
      { type: 'account', id: '14', masked_label: 'Neema M. · driver · +255 *** *** 678', route: '/accounts/14' },
      { type: 'case', id: '7', masked_label: 'Verification case #7 · Neema M. · pending', route: '/verification/7' },
      { type: 'trip', id: '402', masked_label: 'Trip #402 · Neema M. · completed · 18 Dec 2026', route: '/trips/402' },
    ] : [];
    return route.fulfill({ status: 200, headers, json: { data: found, meta: { server_time: '2026-12-18T08:00:00Z', request_id: 'fictional' } } });
  });
  await page.goto('/');
  await search(page).fill('Neema');
  const member = page.getByRole('option', { name: /Neema M\..*Driver · \+255 \*\*\* \*\*\* 678/ });
  await expect(member).toBeVisible();
  await expect(page.getByRole('group', { name: 'Members' })).toBeVisible();
  await expect(page.getByRole('option', { name: /Verification case #7/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /Trip #402.*completed/ })).toBeVisible();
  expect(bodies).toEqual([{ q: 'Neema' }]);
  await search(page).fill('0712 345 678');
  await expect(member).toBeVisible();
  await search(page).fill('Ne');
  await expect(page.getByText('Nothing found for “Ne”.')).toBeVisible();
  expect(bodies).toHaveLength(2);
  await search(page).fill('Neema');
  await expect(member).toHaveAttribute('aria-selected', 'true');
  await search(page).press('Enter');
  await expect(page).toHaveURL(/\/accounts\/14$/);
});
