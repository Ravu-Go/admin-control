import { testOrigin } from './test-origin';
import type { Page } from '@playwright/test';
import { mockStaffApi } from './staff-api';
import type { Membership, MembershipPlan, Proposal } from '../../src/api/memberships';

export async function mockMembershipsApi(page: Page, options: { readOnly?: boolean; reviewer?: boolean } = {}) {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['memberships'], permissions: options.readOnly ? ['memberships.read'] : ['memberships.read', 'memberships.manage', 'plans.manage', 'plans.approve', 'accounts.read'] });
  const now = new Date().toISOString();
  const plans: MembershipPlan[] = (['BASIC', 'PRO', 'ELITE'] as const).map((code, index) => ({ id: String(index + 1), code, name: code[0] + code.slice(1).toLowerCase(), vehicle_types: null, version: 1, active: true, annual_price_minor: [20000000, 35000000, 45000000][index]!, currency: 'TZS', benefits: null, benefits_status: 'not_approved', grace_days: null, grace_status: 'not_approved' }));
  const record: Membership = { id: '101', version: 1, account_id: '14', display_name: 'Amina M.', account_status: 'active', plan_id: '2', plan_code: 'PRO', status: 'active', period_status: 'due_soon', starts_at: now, ends_at: new Date(Date.now() + 86400000 * 5).toISOString(), auto_debit: false, area_code: 'DAR', dispatch_blockers: ['document_latra_licence_expired'] };
  const proposal: Proposal = { id: '41', version: 1, code: 'PRO', name: null, is_new: false, vehicle_types: null, active: null, status: 'draft', requested_by: options.reviewer ? 'OTHER-STAFF' : 'STAFF-TEST-001', reviewed_by: null, annual_price_minor: 35000000, currency: 'TZS', benefits: null, grace_days: null, request_hash: 'a'.repeat(64), created_at: now, updated_at: now };
  const state = { plans, record, proposal, proposals: [] as Proposal[], commands: [] as { path: string; key: string; body: Record<string, unknown> }[], status: 200, commandStatus: 200, empty: false, delivery: 'in_app', stepCalls: 0 };
  const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key', 'content-type': 'application/json' };
  await page.route('**/api/v1/admin/console/auth/step-up', async route => { if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers }); state.stepCalls++; return route.fulfill({ headers, json: { data: { action: route.request().postDataJSON().action, expires_at: new Date(Date.now() + 300000).toISOString() } } }); });
  await page.route('**/api/v1/admin/console/membership**', async route => {
    const request = route.request(); if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const url = new URL(request.url()), path = url.pathname;
    const reply = (data: unknown, meta = {}, status = state.status) => route.fulfill({ status, headers, json: status < 300 ? { data, meta: { server_time: now, billing_period: 'annual', auto_debit: false, ...meta } } : { error: 'unavailable' } });
    if (request.method() !== 'GET') {
      const body = request.postDataJSON() as Record<string, unknown>; state.commands.push({ path, key: request.headers()['idempotency-key'] ?? '', body });
      if (state.commandStatus >= 300) return reply(null, {}, state.commandStatus);
      if (path.endsWith('/reminders')) { record.version++; return reply({ id: record.id, version: record.version, notification_id: state.delivery === 'in_app' ? '501' : null, delivery: state.delivery }); }
      if (path.endsWith('/submit')) { proposal.status = 'pending'; proposal.version++; }
      else if (path.endsWith('/review')) { proposal.status = body.decision === 'approve' ? 'approved' : 'rejected'; proposal.reviewed_by = 'STAFF-TEST-001'; proposal.version++; }
      else if (path.endsWith('/publish')) { proposal.status = 'published'; proposal.version++; }
      else { const items = (body.benefits as { items?: { en: string; sw: string }[] } | null)?.items; Object.assign(proposal, { annual_price_minor: body.annual_price_minor, benefits: items ? { en: items.map(item => item.en).join('\n'), sw: items.map(item => item.sw).join('\n'), items } : null, grace_days: body.grace_days, vehicle_types: body.vehicle_types as Proposal['vehicle_types'], active: (body.active as boolean | undefined) ?? null }); if (request.method() === 'POST') Object.assign(proposal, { code: body.code, name: body.name ?? null, is_new: !plans.some(item => item.code === body.code) }); if (request.method() === 'PATCH') proposal.version++; else state.proposals.push(proposal); }
      return reply(proposal, {}, request.method() === 'POST' && path.endsWith('/membership-plan-drafts') ? 201 : 200);
    }
    if (path.endsWith('/membership-plans')) return reply(plans, { fleet_billing_available: false, fleet_discounts: [{ min_vehicles: 2, max_vehicles: 5, discount_percent: 10 }, { min_vehicles: 6, max_vehicles: 20, discount_percent: 15 }, { min_vehicles: 21, max_vehicles: 50, discount_percent: 20 }, { min_vehicles: 51, max_vehicles: 100, discount_percent: 25 }, { min_vehicles: 101, max_vehicles: null, discount_percent: null }] });
    if (path.endsWith('/membership-plan-drafts')) return reply(state.proposals, { pagination: { page: 1, last_page: 1, total: state.proposals.length, per_page: 25 } });
    if (path.endsWith('/memberships')) { const show = !state.empty && url.searchParams.get('status') !== 'grace'; return reply(show ? [record] : [], { areas: ['DAR'], pagination: { page: 1, last_page: 1, total: show ? 1 : 0, per_page: 25 } }); }
    return reply({ ...record, renewals: [] });
  });
  return state;
}
