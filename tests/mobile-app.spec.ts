import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { testOrigin } from './support/test-origin';
import { mockStaffApi } from './support/staff-api';

type State = { app: Record<string, unknown> & { version: number; revision: number; announcements: Record<string, unknown>[]; features: Record<string, unknown>[] }; proof: string; writes: { path: string; method: string; body: Record<string, unknown> }[] };

/** Fictional mobile-app settings API with step-up proofs and per-row versions. */
async function mockMobileApp(page: Page, options: { manage?: boolean } = {}) {
  await mockStaffApi(page, { authenticated: true, permissions: ['overview.read', 'access.read', 'settings.read', ...(options.manage === false ? [] : ['settings.manage' as const])] });
  const state: State = { proof: '', writes: [], app: {
    settings: { versions: { ios: { min: null, latest: null }, android: { min: null, latest: null } }, update_message: 'A new version of RAVU is available with improvements and fixes.',
      maintenance: { enabled: false, message: "RAVU is undergoing scheduled maintenance. We'll be back shortly.", until: null },
      support: { phone: '', whatsapp: '', email: '', hours: 'Mon–Sat, 8:00–20:00 EAT' }, links: { terms: '', privacy: '', help: '' } },
    version: 0, revision: 0, updated_at: null, updated_by: null, maintenance_active: false, announcements: [],
    features: [{ id: '7', version: 1, key: 'fleet_dashboard', name: 'Fleet dashboard', description: 'Fictional switch for tests', enabled: false, platforms: 'all', min_app_version: '1.3', updated_at: '2026-12-18T10:00:00Z' }],
    can_manage: options.manage !== false,
  } };
  const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key' };
  await page.route('https://staging-api.ravultd.com/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const send = (data: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify({ data, meta: { request_id: 'fixture-mobile', server_time: '2026-12-18T10:00:00Z' } }) });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path === '/api/v1/admin/console/auth/step-up') { state.proof = request.postDataJSON().action; return send({ action: state.proof, expires_at: new Date(Date.now() + 300_000).toISOString() }); }
    if (!path.startsWith('/api/v1/admin/console/mobile-app')) return route.fallback();
    if (request.method() === 'GET') return send(state.app);
    if (options.manage === false || state.proof !== 'settings.manage') return send(null, 403);
    state.proof = '';
    const body = request.postDataJSON() as Record<string, unknown>;
    state.writes.push({ path, method: request.method(), body });
    const app = state.app;
    const settings = app.settings as Record<string, unknown>;
    const section = path.split('/').pop();
    if (['versions', 'maintenance', 'support'].includes(section ?? '')) {
      if (body.version !== app.version) return send(null, 409);
      if (section === 'versions') Object.assign(settings, { versions: body.versions, update_message: body.update_message });
      if (section === 'maintenance') { settings.maintenance = { enabled: body.enabled, message: body.message, until: body.until }; app.maintenance_active = !!body.enabled; }
      if (section === 'support') Object.assign(settings, { support: body.support, links: body.links });
      app.version++; app.revision++; app.updated_at = '2026-12-18T10:00:00Z';
      return send(app);
    }
    const fields = (b: Record<string, unknown>) => Object.fromEntries(Object.entries(b).filter(([k]) => !['version', 'reason', 'confirmed'].includes(k)));
    if (path.endsWith('/announcements')) { app.announcements = [{ id: '11', version: 1, ...fields(body), state: body.is_active ? 'live' : 'paused', updated_at: null }, ...app.announcements]; return send(app, 201); }
    if (path.endsWith('/features')) { app.features = [...app.features, { id: '12', version: 1, ...fields(body), updated_at: null }]; return send(app, 201); }
    const match = path.match(/\/(announcements|features)\/(\d+)(\/removal)?$/);
    if (match) {
      const list = match[1] === 'announcements' ? 'announcements' : 'features';
      const row = app[list].find(r => r.id === match[2]);
      if (!row || row.version !== body.version) return send(null, 409);
      app[list] = match[3] ? app[list].filter(r => r !== row) : app[list].map(r => r === row ? { ...row, ...fields(body), version: (row.version as number) + 1, ...(list === 'announcements' ? { state: body.is_active ? 'live' : 'paused' } : {}) } : r);
      return send(app);
    }
    return send(null, 404);
  });
  return state;
}

async function confirmAndVerify(page: Page, reason = 'Fictional mobile app change for tests') {
  const confirmation = page.locator('dialog.confirm-dialog').filter({ has: page.locator('textarea') });
  await confirmation.locator('textarea').fill(reason);
  await confirmation.locator('input[type=checkbox]').check();
  await confirmation.getByRole('button', { name: 'Confirm', exact: true }).click();
  const verification = page.locator('.identity-dialog');
  await verification.getByLabel('Current password', { exact: true }).fill('Fictional-Password1234!');
  await verification.getByRole('button', { name: 'Verify and continue' }).click();
}

test('version rules are validated locally and saved once with the current version', async ({ page }) => {
  const state = await mockMobileApp(page);
  await page.goto('/administration/settings?tab=mobile');
  await expect(page.getByRole('tab', { name: 'Mobile app' })).toHaveAttribute('aria-selected', 'true');
  const versions = page.locator('.mobile-panel').filter({ has: page.getByRole('heading', { name: 'App versions' }) });
  await versions.getByLabel('Minimum (force update)').first().fill('2.0');
  await versions.getByLabel('Latest (suggest update)').first().fill('1.4');
  await versions.getByRole('button', { name: 'Save…' }).click();
  await expect(versions.getByText('The minimum cannot be newer than the latest version.')).toBeVisible();
  expect(state.writes).toHaveLength(0);
  await versions.getByLabel('Minimum (force update)').first().fill('1.2');
  await versions.getByRole('button', { name: 'Save…' }).click();
  await confirmAndVerify(page);
  await expect(page.getByRole('status').filter({ hasText: 'Version rules saved.' })).toBeVisible();
  expect(state.writes).toEqual([{ path: '/api/v1/admin/console/mobile-app/versions', method: 'PATCH', body: expect.objectContaining({
    version: 0, confirmed: true, versions: { ios: { min: '1.2', latest: '1.4' }, android: { min: null, latest: null } } }) }]);
  await expect(page.getByText(/^Revision 1/)).toBeVisible();
});

test('maintenance mode, announcements and feature switches go through confirmation and step-up', async ({ page }) => {
  const state = await mockMobileApp(page);
  await page.goto('/administration/settings?tab=mobile');
  const maintenance = page.locator('.mobile-panel').filter({ has: page.getByRole('heading', { name: 'Maintenance mode' }) });
  await maintenance.getByRole('switch', { name: 'Show the maintenance screen' }).check();
  await maintenance.getByRole('button', { name: 'Save…' }).click();
  await expect(page.getByRole('heading', { name: 'Turn on maintenance mode' })).toBeVisible();
  await confirmAndVerify(page);
  await expect(maintenance.getByText('On: app blocked')).toBeVisible();

  const announcements = page.locator('.mobile-panel').filter({ has: page.getByRole('heading', { name: 'Announcements' }) });
  await announcements.getByRole('button', { name: 'New announcement' }).click();
  await announcements.getByLabel(/^Title/).fill('TEST service notice');
  await announcements.getByLabel(/^Message/).fill('Fictional notice for local testing only.');
  await announcements.getByLabel('Button label (optional)').fill('Read more');
  await announcements.getByRole('button', { name: 'Save announcement…' }).click();
  await expect(announcements.getByText('Add the button link.')).toBeVisible();
  await announcements.getByLabel('Button link').fill('ravu://help');
  await announcements.getByRole('button', { name: 'Save announcement…' }).click();
  await confirmAndVerify(page);
  await expect(announcements.getByRole('listitem').filter({ hasText: 'TEST service notice' })).toContainText('Live');
  await announcements.getByRole('button', { name: 'Pause…' }).click();
  await confirmAndVerify(page);
  await expect(announcements.getByRole('listitem').filter({ hasText: 'TEST service notice' })).toContainText('Paused');

  const features = page.locator('.mobile-panel').filter({ has: page.getByRole('heading', { name: 'Feature switches' }) });
  await features.getByRole('button', { name: 'Turn on…' }).click();
  await confirmAndVerify(page);
  await expect(page.getByRole('status').filter({ hasText: 'Fleet dashboard is now on in the app.' })).toBeVisible();
  await features.getByRole('button', { name: 'New switch' }).click();
  await features.getByLabel('Name').fill('Wallet');
  await features.getByLabel('Key (used by the app)').fill('fleet_dashboard');
  await features.getByRole('button', { name: 'Save switch…' }).click();
  await expect(features.getByText('Another feature switch already uses this key.')).toBeVisible();
  const before = state.writes.length;
  await features.getByLabel('Key (used by the app)').fill('wallet');
  await features.getByRole('button', { name: 'Save switch…' }).click();
  await confirmAndVerify(page);
  await expect(features.getByRole('listitem').filter({ hasText: 'Wallet' })).toContainText('Off');
  expect(state.writes.length).toBe(before + 1);
  expect(state.writes.map(w => `${w.method} ${w.path.replace('/api/v1/admin/console/', '')}`)).toEqual([
    'PATCH mobile-app/maintenance', 'POST mobile-app/announcements', 'PATCH mobile-app/announcements/11', 'PATCH mobile-app/features/7', 'POST mobile-app/features']);
});

test('view-only staff cannot change the mobile app settings and the tab passes axe', async ({ page }) => {
  await mockMobileApp(page, { manage: false });
  await page.goto('/administration/settings?tab=mobile');
  await expect(page.getByText('View only. Changing these settings needs the settings.manage permission.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Show the maintenance screen' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'New announcement' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Turn on…' })).toHaveCount(0);
  const results = await new AxeBuilder({ page }).include('.mobile-app-settings').analyze();
  expect(results.violations.filter(violation => ['serious', 'critical'].includes(violation.impact ?? ''))).toEqual([]);
});
