import { test, expect } from '@playwright/test';
import { mockMembershipsApi } from '../support/memberships-api';

for (const width of [1440, 390]) test(`A10 private native layout review ${width}px`, async ({ page }, info) => {
  await mockMembershipsApi(page); await page.setViewportSize({ width, height: 1042 }); await page.goto('/memberships');
  await expect(page.locator('.membership-queue').getByRole('table')).toBeVisible(); await expect(page.locator('.membership-plan')).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready); const path = info.outputPath(`A10-${width}.png`);
  await page.screenshot({ path, fullPage: true }); await info.attach(`A10-runtime-${width}`, { path, contentType: 'image/png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const first = await page.locator('.membership-plan').nth(0).boundingBox(); const second = await page.locator('.membership-plan').nth(1).boundingBox();
  expect(first).not.toBeNull(); expect(second).not.toBeNull();
  if (width === 1440) { expect(first!.x).toBe(256); expect(second!.y).toBe(first!.y); expect(second!.x - first!.x - first!.width).toBe(24); expect((await page.locator('.membership-queue').boundingBox())?.x).toBe(256); }
  else { expect(second!.x).toBe(first!.x); expect(second!.y).toBeGreaterThan(first!.y + first!.height); }
});
