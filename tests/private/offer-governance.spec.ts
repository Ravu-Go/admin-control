import { test, expect } from '@playwright/test';
import { mockOfferGovernance } from '../support/offer-governance-api';
for (const width of [1440, 390]) test(`A17 private native offer governance ${width}px`, async ({ page }, info) => {
  await mockOfferGovernance(page, { copyApproved: true }); await page.setViewportSize({ width, height: 1042 }); await page.goto('/partners/7/offers?draft=51');
  await expect(page.getByRole('heading', { name: 'Offer draft', exact: true })).toBeVisible(); await page.evaluate(() => document.fonts.ready);
  const left = await page.locator('.offer-governance-grid > .panel').nth(0).boundingBox(); const right = await page.locator('.offer-governance-grid > .panel').nth(1).boundingBox();
  if (width === 1440) { expect(left!.x).toBe(256); expect(left!.y).toBe(right!.y); expect(right!.x - left!.x - left!.width).toBeCloseTo(24, 0); expect(left!.width / right!.width).toBeCloseTo(1.35, 1); }
  else { expect(left!.x).toBe(right!.x); expect(right!.y).toBeGreaterThan(left!.y + left!.height); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const path = info.outputPath(`A17-${width}.png`); await page.screenshot({ path, fullPage: true }); await info.attach(`A17-runtime-${width}`, { path, contentType: 'image/png' });
});
