import type { Page } from '@playwright/test';
import type { OfferContext, OfferFields, OfferProposal } from '../../src/api/offer-governance';
import type { components } from '../../src/api/generated/admin';
import { mockPartners, redemptionFixtures } from './partners-api';
import { bootstrapFixture } from './staff-api';
import { testOrigin } from './test-origin';

export async function mockOfferGovernance(page: Page, options: { owner?: boolean; reviewer?: boolean; pending?: boolean; approved?: boolean; published?: boolean; readOnly?: boolean; copyApproved?: boolean; empty?: boolean; partnerMade?: boolean; partnerListed?: boolean } = {}) {
  const permissions: components['schemas']['Bootstrap']['permissions'] = options.readOnly ? ['marketplace.read'] : options.owner ? ['marketplace.read', 'marketplace.manage', 'marketplace.approve'] : options.reviewer || options.pending || options.approved || options.published ? ['marketplace.read', 'marketplace.approve'] : ['marketplace.read', 'marketplace.manage'];
  const directory = await mockPartners(page, permissions);
  const actor = options.reviewer || options.pending || options.approved || options.published ? '2' : '1';
  const fields: OfferFields = { title: { en: 'Fictional workshop benefit', sw: 'Faida ya karakana ya majaribio' }, terms: { en: 'Fictional test terms only. No actual saving is promised.', sw: 'Masharti ya majaribio tu. Hakuna akiba halisi inayoahidiwa.' }, audience: 'drivers', eligible_plans: [], redemption_limit: 20, starts_at: '2027-01-01T00:00:00Z', ends_at: '2027-12-01T00:00:00Z' };
  const base: OfferProposal = {
    id: '51', partner_id: '7', version: 1, status: options.published ? 'published' : options.approved ? 'approved' : options.pending ? 'pending' : 'draft', fields,
    requested_by: '1', reviewed_by: options.approved || options.published ? '2' : null, request_hash: 'a'.repeat(64), source_current: true, missing_fields: [],
    language_reviews: ['en', 'sw'].map(language => ({ language: language as 'en' | 'sw', status: options.copyApproved || options.pending || options.approved || options.published ? 'approved' as const : 'not_reviewed' as const, reviewed_by: options.copyApproved || options.pending || options.approved || options.published ? '2' : null })),
    can_edit: false, can_review_copy: false, can_submit: false, can_review: false, can_approve: false, can_publish: false,
    publication: options.published ? { id: '91', version: 1, status: 'published' } : null,
  };
  const originalClaim = redemptionFixtures()[0]!;
  const state = {
    rows: options.empty ? [] : [base], status: 200, commandStatus: 200, owner: options.owner ?? false, permissions, stepCalls: 0,
    partner: { id: '7', version: 3, name: 'TEST Example workshop', category: 'Fictional maintenance partner', source_hash: 'b'.repeat(64), blockers: [] as string[] },
    commands: [] as { path: string; method: string; body: Record<string, unknown>; key: string }[], queries: [] as string[],
    redemptions: [{ ...originalClaim, partner_name: 'TEST Example workshop', quoted_amount_minor: 5000000, paid_amount_minor: 4700000 },
      { ...originalClaim, id: '82', partner_name: 'TEST Example workshop', quoted_amount_minor: 5000000, paid_amount_minor: 4500000, status: 'pending' as const, claimed_savings: { currency: 'TZS' as const, amount_minor: 500000 }, confirmed_savings: null, has_evidence: false },
      { ...originalClaim, id: '83', partner_name: 'TEST Example workshop', quoted_amount_minor: null, paid_amount_minor: null, status: 'disputed' as const, confirmed_savings: null, has_evidence: false },
      { ...originalClaim, id: '84', partner_id: '8', partner_name: 'TEST Other partner', quoted_amount_minor: 1000000, paid_amount_minor: 800000 }],
  };
  directory.partner = { ...directory.partner, name: state.partner.name, category: state.partner.category, status: 'published', publish_blockers: [] };
  const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key' };
  const missing = (value: OfferFields) => {
    const result: string[] = [];
    for (const field of ['title', 'terms'] as const) for (const language of ['en', 'sw'] as const) if (!value[field][language]) result.push(`${field}.${language}`);
    if (!value.audience) result.push('audience'); if (value.eligible_plans === null) result.push('eligible_plans'); if (!value.redemption_limit) result.push('redemption_limit'); if (!value.starts_at) result.push('starts_at'); if (!value.ends_at) result.push('ends_at');
    return result;
  };
  const flags = (row: OfferProposal) => {
    row.missing_fields = missing(row.fields);
    const ready = row.source_current && !state.partner.blockers.length && !row.missing_fields.length;
    const manage = state.permissions.includes('marketplace.manage'); const approve = state.permissions.includes('marketplace.approve');
    const copyApproved = row.language_reviews.every(item => item.status === 'approved');
    row.can_edit = row.status === 'draft' && row.requested_by === actor && manage;
    row.can_review_copy = row.status === 'draft' && ready && approve && (row.requested_by !== actor || state.owner);
    row.can_submit = row.status === 'draft' && row.requested_by === actor && manage && ready && (copyApproved || state.owner);
    row.can_review = row.status === 'pending' && approve && (row.requested_by !== actor || state.owner);
    row.can_approve = row.can_review && ready && (copyApproved || state.owner);
    row.can_publish = approve && ready && (state.owner && ['draft', 'pending', 'approved'].includes(row.status) || row.status === 'approved' && copyApproved);
    return row;
  };
  state.rows.forEach(flags);
  await page.route('**/api/v1/admin/console/bootstrap', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const data = { ...bootstrapFixture(), staff_id: actor, is_super_admin: state.owner, role: state.owner ? 'Super Administrator' : 'Administrator', permissions: state.permissions, enabled_features: ['partners'] };
    return route.fulfill({ headers, json: { data } });
  });
  await page.route('**/api/v1/admin/console/auth/step-up', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    state.stepCalls++; return route.fulfill({ headers, json: { data: { action: route.request().postDataJSON().action, expires_at: new Date(Date.now() + 300000).toISOString() } } });
  });
  await page.route('**/api/v1/admin/console/redemptions**', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const url = new URL(route.request().url()); state.queries.push(url.pathname + url.search);
    const rows = state.redemptions.filter(item => !url.searchParams.get('partner_id') || item.partner_id === url.searchParams.get('partner_id'));
    return route.fulfill({ headers, json: { data: rows, meta: { server_time: new Date().toISOString(), pagination: { page: 1, per_page: 25, total: rows.length, last_page: 1 } } } });
  });
  const request = (id: string, status: 'submitted' | 'proposed', draft: string | null, en: string) => ({ id, version: 1, status, shop_id: '31', shop_name: 'TEST Example workshop shop', requested_by: '501',
    title: { en, sw: en }, terms: { en: 'Fictional terms', sw: 'Masharti ya majaribio' }, audience: 'all' as const, eligible_plans: null, discount_percent: 10, discount_code: `TESTD${id}`,
    starts_at: '2027-02-01T00:00:00Z', ends_at: '2027-03-01T00:00:00Z', redemption_limit: null, partner: { id: '7', name: 'TEST Example workshop', version: 3 }, draft_id: draft, decline_reason: null, created_at: '2026-12-01T00:00:00Z' });
  const offerRequests = [request('61', 'submitted', null, 'Fictional partner request awaiting staff'), ...(options.partnerMade ? [request('60', 'proposed', '51', 'Fictional partner request')] : []),
    ...(options.partnerListed ? [{ ...request('62', 'proposed', null, 'Fictional partner listed offer'), listed_offer: { id: '92', partner_id: '7', status: 'published', version: 1 } }] : [])];
  await page.route('**/api/v1/admin/console/offer-requests**', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({ headers, json: { data: { requests: offerRequests, pagination: { page: 1, per_page: 100, last_page: 1, total: offerRequests.length } }, meta: { server_time: new Date().toISOString(), savings_changed: false } } });
  });
  await page.route(/\/api\/v1\/admin\/console\/(partners\/7\/(offer-governance|offer-drafts)|offers\/\d+\/pause)/, async route => {
    const request = route.request(); const path = new URL(request.url()).pathname;
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const meta = { server_time: new Date().toISOString(), savings_changed: false };
    if (request.method() === 'GET') {
      state.queries.push(request.url()); state.rows.forEach(flags);
      const data: OfferContext['data'] = { partner: state.partner, drafts: state.rows, plans: [{ code: 'PRO', name: 'TEST Professional tier' }, { code: 'ENTRY', name: 'TEST Entry tier' }], pagination: { page: 1, per_page: 25, total: state.rows.length, last_page: 1 } };
      return route.fulfill({ status: state.status, headers, json: state.status === 200 ? { data, meta } : { error: 'unavailable' } });
    }
    const body = request.postDataJSON(); state.commands.push({ path, method: request.method(), body, key: request.headers()['idempotency-key'] ?? '' });
    if (state.commandStatus !== 200) return route.fulfill({ status: state.commandStatus, headers, json: { error: 'unavailable' } });
    const create = path.endsWith('/offer-drafts');
    const row = create ? structuredClone(base) : path.endsWith('/pause') ? state.rows.find(item => path.endsWith('/' + item.publication?.id + '/pause')) : state.rows.find(item => path.includes('/offer-drafts/' + item.id));
    if (!row) return route.fulfill({status:404,headers,json:{error:'unavailable'}});
    if (path.endsWith('/pause')) { row.publication = { id: '91', version: (row.publication?.version ?? 1) + 1, status: 'paused' }; return route.fulfill({ headers, json: { data: row.publication, meta } }); }
    if (create || request.method() === 'PATCH') {
      row.fields = body.fields; row.source_current = true; row.version++; row.language_reviews = row.language_reviews.map(item => ({ ...item, status: 'not_reviewed', reviewed_by: null }));
      if (create) { row.id = '52'; row.version = 1; row.status = 'draft'; row.requested_by = actor; row.reviewed_by = null; row.publication = null; state.rows.unshift(row); }
    } else {
      row.version++;
      if (path.endsWith('/language-reviews')) row.language_reviews = row.language_reviews.map(item => item.language === body.language ? { ...item, status: body.decision === 'approve' ? 'approved' : 'rejected', reviewed_by: actor } : item);
      if (path.endsWith('/submit')) { row.status = state.owner ? 'approved' : 'pending'; if (state.owner) { row.reviewed_by = actor; row.language_reviews = row.language_reviews.map(item => ({ ...item, status: 'approved', reviewed_by: actor })); } }
      if (path.endsWith('/review')) { row.status = body.decision === 'approve' ? 'approved' : 'rejected'; row.reviewed_by = actor; }
      if (path.endsWith('/publish')) { row.status = 'published'; if (state.owner) { row.reviewed_by = actor; row.language_reviews = row.language_reviews.map(item => ({ ...item, status: 'approved', reviewed_by: actor })); } row.publication = { id: '91', version: 1, status: 'published' }; }
    }
    flags(row); return route.fulfill({ status: create ? 201 : 200, headers, json: { data: row, meta } });
  });
  return state;
}
