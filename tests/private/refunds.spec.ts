import { test, expect } from '@playwright/test';
import { mockRefundsApi } from '../support/refunds-api';
for (const width of [1440,390]) test(`A12 private native evidence layout ${width}px`, async ({ page }, info) => {
  await mockRefundsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/payments/101'); await expect(page.getByRole('heading', { name: 'Transaction evidence', exact: true })).toBeVisible(); await page.evaluate(() => document.fonts.ready);
  const left = await page.locator('.payment-evidence-left').boundingBox(); const right = await page.locator('.payment-evidence-grid > .panel').boundingBox(); expect(left).not.toBeNull(); expect(right).not.toBeNull();
  if (width === 1440) { expect(left!.x).toBe(256); expect(left!.y).toBe(right!.y); expect(right!.x - left!.x - left!.width).toBeCloseTo(24,0); expect(left!.width / right!.width).toBeCloseTo(1.35,1); }
  else { expect(left!.x).toBe(right!.x); expect(right!.y).toBeGreaterThan(left!.y + left!.height); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); const path = info.outputPath(`A12-${width}.png`); await page.screenshot({ path, fullPage: true }); await info.attach(`A12-runtime-${width}`, { path, contentType: 'image/png' });
});
