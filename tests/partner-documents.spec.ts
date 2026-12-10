import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockPartners } from './support/partners-api';
import { fictionalPdf } from './support/verification-api';
import { testOrigin } from './support/test-origin';

const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6ioAAAAASUVORK5CYII=', 'base64');
for (const width of [1440, 390]) for (const sw of [false, true]) for (const pdf of [false, true]) {
  test(`manual upload preview ${width}px ${sw ? 'SW' : 'EN'} ${pdf ? 'PDF' : 'image'} preserves shop review and stays private`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 1000 });
    await mockPartners(page, ['marketplace.read', 'pii.disclose', 'marketplace.approve']);
    const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key,accept' };
    const bytes = pdf ? fictionalPdf() : image, mime = pdf ? 'application/pdf' : 'image/png';
    let reads = 0;
    await page.route(/\/api\/v1\/admin\/console\/auth\/step-up$/, route => route.fulfill({ status: 200, headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ data: { action: 'pii.disclose', expires_at: '2030-01-01T00:00:00Z' } }) }));
    await page.route(/\/api\/v1\/admin\/console\/shops\/31\/registration-documents/, async route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (route.request().method() === 'POST') {
        reads++; expect(route.request().postDataJSON()).toMatchObject({ version: 1, business_version: 1, document_version: 2, confirmed: true, purpose: 'TEST manual verification' });
        return route.fulfill({ status: 200, headers: { ...headers, 'content-type': mime, 'cache-control': 'private, no-store' }, body: bytes });
      }
      return route.fulfill({ status: 200, headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ data: [{ id: '91', version: 2, type: 'tin_certificate', location_id: null, location_label: null, mime, size: bytes.length, uploaded_at: '2026-12-01T08:00:00Z', available: true }], meta: { record_version: 1, business_version: 1, server_time: '2026-12-01T08:00:00Z', request_id: 'fixture' } }) });
    });
    await page.goto('/partners/shops/31');
    if (sw) await page.getByRole('button', { name: /Switch to Swahili/ }).click();
    await page.getByLabel(sw ? 'Sababu ya kufungua hati · inarekodiwa' : 'Purpose for opening documents · audited').fill('TEST manual verification');
    await page.getByLabel(sw ? 'Nenosiri la sasa' : 'Current password').fill('Test-Password1234!');
    await page.getByRole('button', { name: sw ? 'Fungua Cheti cha TIN' : 'Open TIN certificate', exact: true }).click();
    const preview = page.getByRole('region', { name: sw ? 'Mwonekano wa hati ya faragha' : 'Private document preview' });
    await expect(preview.getByRole('img')).toBeVisible({ timeout: pdf ? 30_000 : 5_000 });
    expect(reads).toBe(1); expect(page.context().pages()).toHaveLength(1);
    await expect(page.getByRole('radio', { name: sw ? 'Idhinisha' : 'Approve', exact: true })).toBeDisabled();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: sw ? 'Funga hati' : 'Close document', exact: true }).click();
    await expect(preview).toHaveCount(0);
  });
}
