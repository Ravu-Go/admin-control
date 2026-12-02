import { testOrigin } from './test-origin';
import type { Page } from '@playwright/test';
import type { components } from '../../src/api/generated/admin';
import { mockStaffApi } from './staff-api';

type Partner = components['schemas']['Partner'];
type Shop = components['schemas']['ConsoleShop'];

export const partnerFixture = (id = '7'): Partner => ({
  id, version: 3, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: '1', updated_by: '1',
  name: 'Example Café', category: 'Restaurants', contact_masked: '+255 *** *** 678', address: 'Samora Avenue', contact_verified: true, address_verified: true,
  consent_evidence_id: 'consent-1', copy: { en: 'Ten percent off coffee.', sw: 'Punguzo la asilimia kumi kwa kahawa.' }, status: 'draft',
  reviews: [{ language: 'en', status: 'approved', copy_hash: 'a'.repeat(64), reviewer_id: '2', reviewed_at: '2026-12-01T09:00:00Z' },
    { language: 'sw', status: 'approved', copy_hash: 'b'.repeat(64), reviewer_id: '2', reviewed_at: '2026-12-01T09:00:00Z' }],
  policy_approval: { status: 'not_approved', request_hash: null, requested_by: null, approved_by: null, approved_at: null },
  tin: '123456789', business_licence_number: 'BL-KAHAWA-1', business_licence_expires_on: '2027-06-30',
  business_licence_document: { mime: 'application/pdf', size: 1024, uploaded_at: '2026-12-01T08:30:00Z' },
  locations: [
    { id: '11', label: 'Samora branch', address: 'Samora Avenue', area_code: null, phone_masked: null, latitude: null, longitude: null, is_primary: true,
      uses_business_tin: true, tin: null, uses_business_licence: true, business_licence_number: null, business_licence_expires_on: null },
    { id: '12', label: 'Mlimani branch', address: 'Mlimani City', area_code: null, phone_masked: '+255 *** *** 111', latitude: null, longitude: null, is_primary: false,
      uses_business_tin: true, tin: null, uses_business_licence: false, business_licence_number: 'BL-KAHAWA-2', business_licence_expires_on: '2027-01-31' },
  ],
  publish_blockers: ['Submit and get independent approval.'],
});

export const shopFixture = (id = '31'): Shop => ({
  id, version: 1, created_at: '2026-11-30T08:00:00Z', updated_at: '2026-11-30T08:00:00Z', created_by: null, updated_by: null, owner_id: '90',
  name: 'Example Spares', business_category: 'Spare parts', contact_masked: '+255 *** *** 678', address: 'Kariakoo', area_code: 'DAR', status: 'pending',
  consent_confirmed: true, review_reason: null, reviewed_at: null, tin: null, business_licence_number: null, business_licence_expires_on: null, business_licence_document: null,
  locations: [{ id: '41', label: 'Main location', address: 'Kariakoo', area_code: 'DAR', phone_masked: '+255 *** *** 678', latitude: null, longitude: null, is_primary: true,
    uses_business_tin: true, tin: null, uses_business_licence: true, business_licence_number: null, business_licence_expires_on: null }],
  approval_blockers: ['Add the business TIN before approval.'],
});

export async function mockPartners(page: Page, permissions: components['schemas']['Bootstrap']['permissions'] = ['marketplace.read', 'marketplace.manage']) {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['partners'], permissions });
  const state = { partner: partnerFixture(), calls: [] as { path: string; body: Record<string, unknown>; key: string }[] };
  await page.route(/\/api\/v1\/admin\/console\/(partners|shops|partner-categories)/, async route => {
    const url = new URL(route.request().url());
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key,accept' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const meta = { server_time: '2026-12-01T10:00:00Z', request_id: 'fixture-request', pagination: { page: 1, per_page: 25, total: 1, last_page: 1 } };
    const json = (data: unknown) => route.fulfill({ status: 200, headers, body: JSON.stringify({ data, meta }) });
    if (route.request().method() === 'POST') {
      state.calls.push({ path: url.pathname, body: route.request().postDataJSON(), key: route.request().headers()['idempotency-key'] ?? '' });
      const lifecycle = /\/(suspend|reinstate|archive)$/.exec(url.pathname)?.[1];
      if (lifecycle) {
        state.partner = { ...state.partner, status: ({ suspend: 'suspended', reinstate: 'draft', archive: 'archived' } as const)[lifecycle as 'suspend' | 'reinstate' | 'archive'], version: state.partner.version + 1 };
        return json(state.partner);
      }
      state.partner = { ...state.partner, status: 'pending', version: state.partner.version + 1, publish_blockers: ['Submit and get independent approval.'],
        policy_approval: { status: 'pending', request_hash: 'c'.repeat(64), requested_by: '1', approved_by: null, approved_at: null } };
      return json(state.partner);
    }
    if (url.pathname.endsWith('/partner-categories')) return json([
      { id: '1', version: 1, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: null, updated_by: null, name: 'Restaurants', name_sw: 'Migahawa' }]);
    if (url.pathname.endsWith('/shops')) return json([shopFixture()]);
    if (/\/shops\/\d+$/.test(url.pathname)) return json(shopFixture());
    if (url.pathname.endsWith('/partners')) return json([state.partner]);
    return json(state.partner);
  });
  return state;
}
