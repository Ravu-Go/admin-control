import { testOrigin } from './test-origin';
import type { Page } from '@playwright/test';
import type { components } from '../../src/api/generated/admin';
import { mockStaffApi } from './staff-api';

type Partner = components['schemas']['Partner'];
type Shop = components['schemas']['ConsoleShop'];
type Offer = components['schemas']['ConsoleOffer'];
type Redemption = components['schemas']['ConsoleRedemption'];
const stamp = { version: 1, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: '1', updated_by: '1' };

export const offerFixtures = (): Offer[] => [
  { ...stamp, id: '51', partner_id: '7', partner_name: 'Example Café', title: { en: 'Free coffee with breakfast', sw: 'Kahawa bure na kifungua kinywa' }, audience: 'clients',
    status: 'published', deleted_at: null, deleted_by: null, deleted_by_name: null, starts_at: '2026-11-20T00:00:00Z', ends_at: '2026-12-31T21:00:00Z', redemption_limit: 100, discount_percent: 10, discount_code: 'CAFE10', redemptions: { confirmed: 12, pending: 3 },
    confirmed_savings: { currency: 'TZS', amount_minor: 3600000 } },
  { ...stamp, id: '52', partner_id: '8', partner_name: 'Mafundi Garage', title: { en: 'Oil change discount', sw: 'Punguzo la kubadilisha oili' }, audience: 'drivers',
    status: 'expired', deleted_at: null, deleted_by: null, deleted_by_name: null, starts_at: '2026-10-01T00:00:00Z', ends_at: '2026-11-01T00:00:00Z', redemption_limit: null, discount_percent: null, discount_code: null, redemptions: { confirmed: 4, pending: 0 },
    confirmed_savings: { currency: 'TZS', amount_minor: 6000000 } },
];
export const redemptionFixtures = (): Redemption[] => [
  { ...stamp, id: '81', offer_id: '51', offer_title: offerFixtures()[0]!.title, partner_id: '7', partner_name: 'Example Café',
    member: { account_id: '21', kind: 'client', label: 'Client 21' }, status: 'confirmed', claimed_savings: { currency: 'TZS', amount_minor: 300000 },
    confirmed_savings: { currency: 'TZS', amount_minor: 300000 }, has_evidence: true },
  { ...stamp, id: '82', offer_id: '52', offer_title: offerFixtures()[1]!.title, partner_id: '8', partner_name: 'Mafundi Garage',
    member: { account_id: '7', kind: 'driver', label: 'Driver 7' }, status: 'pending', claimed_savings: { currency: 'TZS', amount_minor: 1500000 },
    confirmed_savings: null, has_evidence: false },
];

export const partnerFixture = (id = '7'): Partner => ({
  id, version: 3, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: '1', updated_by: '1',
  name: 'Example Café', category: 'Restaurants', contact_masked: '+255 *** *** 678', address: 'Samora Avenue', contact_verified: true, address_verified: true,
  consent_evidence_id: 'consent-1', copy: { en: 'Ten percent off coffee.', sw: 'Punguzo la asilimia kumi kwa kahawa.' }, status: 'draft',
  shop: null, owner: null, shops: [],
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
  testing_approval: 'unavailable', publish_blockers: ['Submit and get independent approval.'],
});

export const shopFixture = (id = '31'): Shop => ({
  id, version: 1, created_at: '2026-11-30T08:00:00Z', updated_at: '2026-11-30T08:00:00Z', created_by: null, updated_by: null, owner_id: '90',
  name: 'Example Spares', business_category: 'Spare parts', contact_masked: '+255 *** *** 678', address: 'Kariakoo', area_code: 'DAR', status: 'pending',
  consent_confirmed: true, review_reason: null, reviewed_at: null, tin: null, business_licence_number: null, business_licence_expires_on: null, business_licence_document: null,
  locations: [{ id: '41', label: 'Main location', address: 'Kariakoo', area_code: 'DAR', phone_masked: '+255 *** *** 678', latitude: null, longitude: null, is_primary: true,
    uses_business_tin: true, tin: null, uses_business_licence: true, business_licence_number: null, business_licence_expires_on: null }],
  testing_approval: 'unavailable', approval_blockers: ['Add the business TIN before approval.'],
});

export async function mockPartners(page: Page, permissions: components['schemas']['Bootstrap']['permissions'] = ['marketplace.read', 'marketplace.manage']) {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['partners'], permissions });
  await page.route('**/api/v1/admin/console/auth/step-up', async route => {
    const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, x-xsrf-token', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({ headers, json: { data: { action: route.request().postDataJSON().action, expires_at: new Date(Date.now() + 300000).toISOString() } } });
  });
  const state = { partner: partnerFixture(), shop: shopFixture(), calls: [] as { path: string; body: Record<string, unknown>; key: string }[], queries: [] as string[],
    categories: [
      { id: '1', version: 1, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: null, updated_by: null, name: 'Restaurants', name_sw: 'Migahawa', business_type_id: null },
      { id: '2', version: 1, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: null, updated_by: null, name: 'Fuel stations', name_sw: 'Vituo vya mafuta', business_type_id: '1' },
      { id: '3', version: 1, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: null, updated_by: null, name: 'Spare parts', name_sw: 'Vipuri', business_type_id: '2' },
      { id: '4', version: 1, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: null, updated_by: null, name: 'Car wash', name_sw: null, business_type_id: '1' }] as { id: string; version: number; created_at: string; updated_at: string; created_by: string | null; updated_by: string | null; name: string; name_sw: string | null; business_type_id: string | null }[],
    businessTypes: [['Maintenance & repairs', 'Matengenezo na marekebisho'], ['Spare parts', 'Vipuri'], ['Insurance', 'Bima'], ['Legal assistance', 'Msaada wa kisheria'], ['Health & welfare', 'Afya na ustawi'], ['Training & business', 'Mafunzo na biashara']]
      .map(([name, name_sw], index) => ({ ...stamp, id: String(index + 1), name: name!, name_sw: name_sw!, benefits: name === 'Maintenance & repairs' ? 'Maintenance & spare parts.' : null as string | null, benefits_sw: null as string | null })).sort((a, b) => a.name.localeCompare(b.name)) };
  await page.route(/\/api\/v1\/admin\/console\/(partners|shops|merchant-accounts|partner-categories|business-types|offers|redemptions)/, async route => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'GET') state.queries.push(url.pathname.replace('/api/v1/admin/console', '') + url.search);
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key,accept' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const meta = { server_time: '2026-12-01T10:00:00Z', request_id: 'fixture-request', pagination: { page: 1, per_page: 25, total: 1, last_page: 1 } };
    const json = (data: unknown) => route.fulfill({ status: 200, headers, body: JSON.stringify({ data, meta }) });
    if (route.request().method() === 'POST' && /\/(partner-categories|business-types)\/\d+\/deletion$/.test(url.pathname)) {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      state.calls.push({ path: url.pathname, body, key: route.request().headers()['idempotency-key'] ?? '' });
      const id = url.pathname.split('/').at(-2);
      if (url.pathname.includes('/business-types/')) {
        if (state.categories.some(row => row.business_type_id === id)) return route.fulfill({ status: 409, headers, body: JSON.stringify({ error: 'business_type_in_use', message: 'In use.' }) });
        state.businessTypes = state.businessTypes.filter(row => row.id !== id);
      } else {
        if (state.categories.find(row => row.id === id)?.name === state.partner.category) return route.fulfill({ status: 409, headers, body: JSON.stringify({ error: 'category_in_use', message: 'In use.' }) });
        state.categories = state.categories.filter(row => row.id !== id);
      }
      return json({ deleted: true });
    }
    if (route.request().method() === 'PATCH' && /\/business-types\/\d+$/.test(url.pathname)) {
      const body = route.request().postDataJSON() as { name: string; name_sw: string; benefits: string | null; benefits_sw: string | null };
      state.calls.push({ path: url.pathname, body, key: route.request().headers()['idempotency-key'] ?? '' });
      const id = url.pathname.split('/').at(-1);
      state.businessTypes = state.businessTypes.map(row => row.id === id ? { ...row, name: body.name, name_sw: body.name_sw, benefits: body.benefits, benefits_sw: body.benefits_sw, version: row.version + 1 } : row);
      return json(state.businessTypes.find(row => row.id === id));
    }
    if (route.request().method() === 'PATCH' && /\/partner-categories\/\d+$/.test(url.pathname)) {
      const body = route.request().postDataJSON() as { business_type_id: string };
      state.calls.push({ path: url.pathname, body, key: route.request().headers()['idempotency-key'] ?? '' });
      const id = url.pathname.split('/').at(-1);
      state.categories = state.categories.map(row => row.id === id ? { ...row, business_type_id: body.business_type_id, version: row.version + 1 } : row);
      return json(state.categories.find(row => row.id === id));
    }
    if (route.request().method() === 'POST') {
      state.calls.push({ path: url.pathname, body: route.request().postDataJSON(), key: route.request().headers()['idempotency-key'] ?? '' });
      if (url.pathname.endsWith('/partner-categories')) {
        const body = route.request().postDataJSON() as { name: string; name_sw: string; business_type_id: string };
        const created = { id: String(state.categories.length + 1), version: 1, created_at: '2026-12-03T08:00:00Z', updated_at: '2026-12-03T08:00:00Z', created_by: '1', updated_by: '1', name: body.name, name_sw: body.name_sw, business_type_id: body.business_type_id };
        state.categories = [...state.categories, created].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
        return route.fulfill({ status: 201, headers, body: JSON.stringify({ data: created, meta }) });
      }
      if (url.pathname.endsWith('/business-types')) {
        const body = route.request().postDataJSON() as { name: string; name_sw: string; benefits?: string | null; benefits_sw?: string | null };
        const created = { ...stamp, id: String(state.businessTypes.length + 1), name: body.name, name_sw: body.name_sw, benefits: body.benefits ?? null, benefits_sw: body.benefits_sw ?? null };
        state.businessTypes = [...state.businessTypes, created].sort((a, b) => a.name.localeCompare(b.name));
        return route.fulfill({ status: 201, headers, body: JSON.stringify({ data: created, meta }) });
      }
      if (/\/shops\/\d+\/review$/.test(url.pathname)) {
        state.shop = { ...state.shop, status: 'approved', version: state.shop.version + 1, review_reason: 'testing', testing_approval: 'active', approval_blockers: [] };
        return json(state.shop);
      }
      if (url.pathname.endsWith('/publish') && route.request().postDataJSON().testing) {
        state.partner = { ...state.partner, status: 'published', version: state.partner.version + 1, testing_approval: 'active', publish_blockers: [] };
        return json(state.partner);
      }
      const lifecycle = /\/(suspend|reinstate|archive)$/.exec(url.pathname)?.[1];
      if (lifecycle) {
        state.partner = { ...state.partner, status: ({ suspend: 'suspended', reinstate: 'draft', archive: 'archived' } as const)[lifecycle as 'suspend' | 'reinstate' | 'archive'], version: state.partner.version + 1 };
        return json(state.partner);
      }
      state.partner = { ...state.partner, status: 'pending', version: state.partner.version + 1, publish_blockers: ['Submit and get independent approval.'],
        policy_approval: { status: 'pending', request_hash: 'c'.repeat(64), requested_by: '1', approved_by: null, approved_at: null } };
      return json(state.partner);
    }
    if (url.pathname.endsWith('/registration-documents')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ data: [], meta: { record_version: url.pathname.includes('/shops/') ? shopFixture().version : state.partner.version, business_version: null, server_time: meta.server_time, request_id: meta.request_id } }) });
    if (url.pathname.endsWith('/partner-categories')) return json(state.categories);
    if (url.pathname.endsWith('/business-types')) return json(state.businessTypes);
    if (url.pathname.endsWith('/offers')) {
      const audience = url.searchParams.get('audience');
      return json(offerFixtures().filter(offer => !audience || offer.audience === audience || offer.audience === 'all'));
    }
    if (url.pathname.endsWith('/redemptions')) return json(redemptionFixtures());
    if (url.pathname.endsWith('/merchant-accounts')) return json([{ id: '61', display_name: 'Example Signup', status: 'active', email_masked: 'e***@example.test',
      phone_masked: '+255 *** *** 601', phone_verified: true, created_at: '2026-12-09T08:00:00Z' }]);
    if (url.pathname.endsWith('/shops')) return json([shopFixture()]);
    if (/\/shops\/\d+$/.test(url.pathname)) return json(state.shop);
    if (url.pathname.endsWith('/partners')) return json([state.partner]);
    return json(state.partner);
  });
  return state;
}
