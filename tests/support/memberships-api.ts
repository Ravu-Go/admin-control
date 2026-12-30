import { testOrigin } from './test-origin';
import type { Page } from '@playwright/test';
import { mockStaffApi } from './staff-api';
import type { Membership, MembershipPlan, Proposal } from '../../src/api/memberships';
import type { FleetDetail } from '../../src/api/fleets';

const FLEET_TIERS: import('../../src/api/memberships').FleetTier[] = [{ code: 'ENTRY', min_vehicles: 2, max_vehicles: 5, account_fee_minor: 10000000, vehicle_fee_minor: 20000000, benefits: [{ en: 'Fleet owner account', sw: 'Akaunti ya mmiliki wa magari' }, { en: 'Fleet dashboard', sw: 'Dashibodi ya magari' }] }, { code: 'PROFESSIONAL', min_vehicles: 6, max_vehicles: 20, account_fee_minor: 25000000, vehicle_fee_minor: 35000000, benefits: [{ en: 'Fleet owner account', sw: 'Akaunti ya mmiliki wa magari' }, { en: 'Priority fleet support', sw: 'Huduma ya kipaumbele kwa magari' }] }, { code: 'PREMIUM', min_vehicles: 21, max_vehicles: 50, account_fee_minor: 50000000, vehicle_fee_minor: 45000000, benefits: [{ en: 'Advanced analytics', sw: 'Uchambuzi wa kina' }] }, { code: 'ENTERPRISE', min_vehicles: 51, max_vehicles: null, account_fee_minor: null, vehicle_fee_minor: null, benefits: [{ en: 'Custom commercial agreement', sw: 'Makubaliano maalum ya kibiashara' }] }];

export async function mockMembershipsApi(page: Page, options: { readOnly?: boolean; reviewer?: boolean; owner?: boolean } = {}) {
  await mockStaffApi(page, { superAdmin: options.owner === true, authenticated: true, enabledFeatures: ['memberships'], permissions: options.readOnly ? ['memberships.read'] : ['memberships.read', 'memberships.manage', 'plans.manage', 'plans.approve', 'accounts.read', 'payments.reconcile'] });
  const now = new Date().toISOString();
  const plans: MembershipPlan[] = (['BASIC', 'PRO', 'ELITE'] as const).map((code, index) => ({ id: String(index + 1), code, name: code[0] + code.slice(1).toLowerCase(), vehicle_types: null, version: 1, active: true, annual_price_minor: [20000000, 35000000, 45000000][index]!, currency: 'TZS', benefits: null, benefits_status: 'not_approved', grace_days: null, grace_status: 'not_approved', subscriber_count: index === 1 ? 1 : 0 }));
  const record: Membership = { id: '101', version: 1, account_id: '14', display_name: 'Amina M.', account_status: 'active', plan_id: '2', plan_code: 'PRO', status: 'active', period_status: 'due_soon', starts_at: now, ends_at: new Date(Date.now() + 86400000 * 5).toISOString(), auto_debit: false, area_code: 'DAR', dispatch_blockers: ['document_latra_licence_expired'] };
  const proposal: Proposal = { id: '41', version: 1, code: 'PRO', name: null, new_code: null, is_new: false, vehicle_types: null, active: null, status: 'draft', requested_by: options.reviewer ? 'OTHER-STAFF' : 'STAFF-TEST-001', reviewed_by: null, annual_price_minor: 35000000, currency: 'TZS', benefits: null, grace_days: null, request_hash: 'a'.repeat(64), outdated: false, created_at: now, updated_at: now };
  const state = { plans, record, proposal, proposals: [] as Proposal[], commands: [] as { path: string; key: string; body: Record<string, unknown> }[], status: 200, commandStatus: 200, commandError: 'unavailable', generatedCode: 'NEW-26', empty: false, delivery: 'in_app', stepCalls: 0 };
  const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key', 'content-type': 'application/json' };
  await page.route('**/api/v1/admin/console/auth/step-up', async route => { if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers }); state.stepCalls++; return route.fulfill({ headers, json: { data: { action: route.request().postDataJSON().action, expires_at: new Date(Date.now() + 300000).toISOString() } } }); });
  await page.route('**/api/v1/admin/console/membership**', async route => {
    const request = route.request(); if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const url = new URL(request.url()), path = url.pathname;
    const reply = (data: unknown, meta = {}, status = state.status) => route.fulfill({ status, headers, json: status < 300 ? { data, meta: { server_time: now, billing_period: 'annual', auto_debit: false, ...meta } } : { error: request.method() === 'GET' ? 'unavailable' : state.commandError } });
    if (request.method() !== 'GET') {
      const body = request.postDataJSON() as Record<string, unknown>; state.commands.push({ path, key: request.headers()['idempotency-key'] ?? '', body });
      if (state.commandStatus >= 300) return reply(null, {}, state.commandStatus);
      if (path.endsWith('/reminders')) { record.version++; return reply({ id: record.id, version: record.version, notification_id: state.delivery === 'in_app' ? '501' : null, delivery: state.delivery }); }
      if (path.endsWith('/code')) { const target = plans.find(item => path.endsWith(`/membership-plans/${item.id}/code`))!; target.code = String(body.code); target.version++; return reply(target); }
      if (path.endsWith('/membership-plan-drafts/direct')) {
        const target = plans.find(item => item.code === body.code);
        const terms = { annual_price_minor: Number(body.annual_price_minor), vehicle_types: body.vehicle_types as MembershipPlan['vehicle_types'], ...(body.name ? { name: String(body.name) } : {}), ...(body.active === undefined ? {} : { active: body.active === true }) };
        if (target) Object.assign(target, terms, { version: target.version + 1 }); else plans.push({ ...plans[0]!, ...terms, id: '9', code: state.generatedCode, version: 1 });
        Object.assign(proposal, { status: 'published', outdated: false, version: proposal.version + 1 }); state.proposals = state.proposals.filter(item => item.id !== body.draft_id);
        return reply(proposal);
      }
      if (path.endsWith('/submit')) { proposal.status = 'pending'; proposal.version++; }
      else if (path.endsWith('/review')) { proposal.status = body.decision === 'approve' ? 'approved' : 'rejected'; proposal.reviewed_by = 'STAFF-TEST-001'; proposal.version++; }
      else if (path.endsWith('/publish')) { proposal.status = 'published'; proposal.version++; }
      else { const items = (body.benefits as { items?: { en: string; sw: string }[] } | null)?.items; Object.assign(proposal, { annual_price_minor: body.annual_price_minor, benefits: items ? { en: items.map(item => item.en).join('\n'), sw: items.map(item => item.sw).join('\n'), items } : null, grace_days: body.grace_days, vehicle_types: body.vehicle_types as Proposal['vehicle_types'], active: (body.active as boolean | undefined) ?? null }); if (request.method() === 'POST') Object.assign(proposal, { new_code: (body.new_code as string | undefined) ?? null, code: (body.code as string | undefined) ?? state.generatedCode, name: body.name ?? null, is_new: body.code === undefined || !plans.some(item => item.code === body.code) }); if (request.method() === 'PATCH') proposal.version++; else state.proposals.push(proposal); }
      return reply(proposal, {}, request.method() === 'POST' && path.endsWith('/membership-plan-drafts') ? 201 : 200);
    }
    if (path.endsWith('/membership-plans')) return reply(plans, { fleet_tiers: FLEET_TIERS });
    if (path.endsWith('/membership-plan-drafts')) return reply(state.proposals, { pagination: { page: 1, last_page: 1, total: state.proposals.length, per_page: 25 } });
    if (path.endsWith('/memberships')) { const show = !state.empty && url.searchParams.get('status') !== 'grace'; return reply(show ? [record] : [], { areas: ['DAR'], pagination: { page: 1, last_page: 1, total: show ? 1 : 0, per_page: 25 } }); }
    return reply({ ...record, renewals: [] });
  });

  // Fleets: priced like the API (account fee + active vehicles x vehicle fee), with tiers from the active count.
  const fleets: FleetDetail[] = [];
  const fleetState = { fleets, commands: [] as { path: string; method: string; body: Record<string, unknown> }[] };
  const quote = (fleet: FleetDetail): FleetDetail['quote'] => {
    const active = fleet.vehicles.filter(vehicle => vehicle.status === 'active').length;
    const tier = FLEET_TIERS.find(item => active >= item.min_vehicles && (item.max_vehicles === null || active <= item.max_vehicles));
    const negotiated = tier?.code === 'ENTERPRISE';
    const account = negotiated ? fleet.negotiated_account_fee_minor : tier?.account_fee_minor ?? null, perVehicle = negotiated ? fleet.negotiated_vehicle_fee_minor : tier?.vehicle_fee_minor ?? null;
    const reason = !tier ? 'below_fleet_minimum' as const : account === null || perVehicle === null ? 'negotiation_required' as const : null;
    return { active_vehicles: active, tier: tier?.code ?? null, account_fee_minor: reason ? null : account, vehicle_fee_minor: reason ? null : perVehicle, total_minor: reason ? null : account! + active * perVehicle!, negotiated, unavailable_reason: reason };
  };
  const refresh = (fleet: FleetDetail) => { fleet.quote = quote(fleet); fleet.tier = fleet.quote.tier; fleet.active_vehicles = fleet.quote.active_vehicles; fleet.annual_total_minor = fleet.quote.total_minor;
    fleet.benefits = FLEET_TIERS.find(item => item.code === fleet.tier)?.benefits ?? []; fleet.version++; return fleet; };
  const summary = (fleet: FleetDetail) => ({ id: fleet.id, version: fleet.version, name: fleet.name, owner_name: fleet.owner_name, area_code: fleet.area_code, status: fleet.status, active_vehicles: fleet.active_vehicles, tier: fleet.tier, annual_total_minor: fleet.annual_total_minor, paid_through: fleet.paid_through, created_at: fleet.created_at });
  await page.route('**/api/v1/admin/console/fleets**', async route => {
    const request = route.request(); if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const url = new URL(request.url()); const parts = url.pathname.split('/fleets')[1]!.split('/').filter(Boolean);
    const reply = (data: unknown, status = 200, meta = {}) => route.fulfill({ status, headers, json: { data, meta: { server_time: now, ...meta } } });
    const fleet = parts[0] ? fleets.find(item => item.id === parts[0]) : undefined;
    if (request.method() === 'GET') {
      if (!parts.length) { const q = (url.searchParams.get('q') ?? '').toLowerCase(); const rows = fleets.filter(item => !q || item.name.toLowerCase().includes(q)).map(summary); return reply(rows, 200, { pagination: { page: 1, last_page: 1, per_page: 25, total: rows.length } }); }
      return fleet ? reply(fleet) : route.fulfill({ status: 404, headers, json: { error: 'not_found' } });
    }
    const body = request.postDataJSON() as Record<string, unknown>; fleetState.commands.push({ path: url.pathname, method: request.method(), body });
    if (!parts.length) {
      const created: FleetDetail = { id: String(70 + fleets.length), version: 0, name: String(body.name), owner_name: String(body.owner_name), area_code: (body.area_code as string | null) ?? null, status: 'active', active_vehicles: 0, tier: null, annual_total_minor: null, paid_through: null, created_at: now,
        owner_phone_masked: body.owner_phone ? `+255 *** *** ${String(body.owner_phone).slice(-3)}` : null, owner_account_id: null, negotiated_account_fee_minor: null, negotiated_vehicle_fee_minor: null,
        quote: { active_vehicles: 0, tier: null, account_fee_minor: null, vehicle_fee_minor: null, total_minor: null, negotiated: false, unavailable_reason: 'below_fleet_minimum' }, benefits: [], vehicles: [], periods: [] };
      fleets.push(refresh(created)); return reply(created, 201);
    }
    if (!fleet) return route.fulfill({ status: 404, headers, json: { error: 'not_found' } });
    if (parts[1] === 'vehicles' && parts[2]) { const vehicle = fleet.vehicles.find(item => item.id === parts[2])!; vehicle.status = body.status as 'active' | 'inactive'; vehicle.version++; return reply(refresh(fleet)); }
    if (parts[1] === 'vehicles') { fleet.vehicles.push({ id: String(500 + fleet.vehicles.length), version: 1, ravu_id: `RV-${String(1000000000 + fleet.vehicles.length)}`, vehicle_type: body.vehicle_type as 'motorcycle', plate: String(body.plate), make: (body.make as string | null) ?? null, model: (body.model as string | null) ?? null,
      driver: body.driver_account_id ? { id: String(body.driver_account_id), display_name: 'Fictional D.' } : null, status: 'active', covered: false }); return reply(refresh(fleet), 201); }
    if (parts[1] === 'payments') {
      const ends = new Date(Date.now() + 365 * 86400000).toISOString();
      fleet.periods.unshift({ id: String(900 + fleet.periods.length), tier: fleet.tier!, vehicle_count: fleet.active_vehicles, account_fee_minor: fleet.quote.account_fee_minor!, vehicle_fee_minor: fleet.quote.vehicle_fee_minor!, total_minor: fleet.quote.total_minor!, payment_reference: String(body.payment_reference), starts_at: now, ends_at: ends, recorded_by: 'STAFF-TEST-001' });
      fleet.vehicles.forEach(vehicle => { vehicle.covered = vehicle.status === 'active'; }); fleet.paid_through = ends; return reply(refresh(fleet), 201);
    }
    Object.assign(fleet, { name: body.name, owner_name: body.owner_name, status: body.status, negotiated_account_fee_minor: body.negotiated_account_fee_minor ?? null, negotiated_vehicle_fee_minor: body.negotiated_vehicle_fee_minor ?? null }); return reply(refresh(fleet));
  });
  return Object.assign(state, { fleets: fleetState });
}
