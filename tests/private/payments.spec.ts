import { test, expect } from '@playwright/test';
import { mockPaymentsApi } from '../support/payments-api';

for (const width of [1440, 390]) test(`A11 private native layout review ${width}px`, async ({ page }, info) => {
  await mockPaymentsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/payments');
  await expect(page.getByRole('table')).toBeVisible(); await expect(page.locator('.payments-metrics .kpi-card')).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready); const path = info.outputPath(`A11-${width}.png`);
  await page.screenshot({ path, fullPage: true }); await info.attach(`A11-runtime-${width}`, { path, contentType: 'image/png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const first = await page.locator('.payments-metrics .kpi-card').nth(0).boundingBox(); const second = await page.locator('.payments-metrics .kpi-card').nth(1).boundingBox();
  expect(first).not.toBeNull(); expect(second).not.toBeNull();
  if (width === 1440) { expect(first!.x).toBe(256); expect(second!.y).toBe(first!.y); expect(second!.x - first!.x - first!.width).toBeCloseTo(24, 0); expect((await page.locator('.payments-ledger').boundingBox())?.x).toBe(256); }
  else { expect(second!.x).toBe(first!.x); expect(second!.y).toBeGreaterThan(first!.y + first!.height); }
  await expect(page.getByRole('heading', { name: 'Separate charges clearly', exact: true })).toBeVisible();
});
