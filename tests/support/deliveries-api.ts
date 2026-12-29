import type { Page } from '@playwright/test';
import type { DeliveryCash, DeliveryDetail, DeliveryTariff } from '../../src/api/deliveries';
import { mockStaffApi } from './staff-api';
import { testOrigin } from './test-origin';

/** Fictional partner deliveries, driver cash and delivery prices. */
export async function mockDeliveriesApi(page: Page, options: { readOnly?: boolean } = {}) {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['trips'], permissions: options.readOnly ? ['trips.read', 'settings.read'] : ['trips.read', 'dispatch.manage', 'disputes.manage', 'settings.read', 'settings.manage'] });
  const now = '2026-12-29T09:00:00Z';
  const driver = { id: '15', display_name: 'Juma A.' }, shop = { id: '31', name: 'Fictional Kitchen', branch: 'Mlimani' };
  const debt: DeliveryCash = { id: '71', version: 2, delivery_id: '501', reference: 'ORD-7F2K', area_code: 'DAR', kind: 'goods', status: 'disputed', amount: 1500000, currency: 'TZS', driver, shop, due_at: '2026-12-30T09:00:00Z', overdue: false, reported_at: now, settled_at: null };
  const delivery: DeliveryDetail = { id: '502', version: 4, status: 'at_client', reference: 'ORD-9M4Q', area_code: 'DAR', vehicle_type: 'motorcycle', shop, client: { id: '14', display_name: 'Alex M.' }, driver, goods_amount: 1500000, fee_amount: 300000, currency: 'TZS', return_reason: null,
    created_at: now, searching_since: now, accepted_at: now, picked_up_at: now, arrived_at_client_at: now, closed_at: null, order: { id: '88', status: 'out_for_delivery', total_amount: 1500000 }, items: [{ name: 'Fictional pilau', quantity: 2 }],
    distance_meters: 4200, duration_seconds: 840, client_code: { sent: 1, wrong_attempts: 2, confirmed: false }, actions: ['return', 'loss'], cash: [],
    events: [{ id: '2', event: 'client_code_refused', created_at: now, driver_distance_meters: 40 }, { id: '1', event: 'picked_up', created_at: now, driver_distance_meters: null }] };
  const tariffs: DeliveryTariff[] = [];
  const state = { delivery, debt, tariffs, proof: '', status: 200, commandStatus: 200, commands: [] as { path: string; body: Record<string, unknown>; key: string }[] };
  const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key' };
  await page.route(/\/api\/v1\/admin\/console\/(delivery-|auth\/step-up)/, async route => {
    const request = route.request(); if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const path = new URL(request.url()).pathname.replace('/api/v1/admin/console/', ''); const filter = new URL(request.url()).searchParams.get('filter');
    const reply = (data: unknown, meta = {}, status = state.status) => route.fulfill({ status, headers, json: status < 300 ? { data, meta: { server_time: now, ...meta } } : { error: 'unavailable' } });
    const list = (rows: unknown[]) => ({ areas: ['DAR'], pagination: { page: 1, last_page: 1, per_page: 25, total: rows.length } });
    const prices = () => ({ tariffs: state.tariffs, areas: [{ code: 'DAR', name: { en: 'Dar es Salaam', sw: 'Dar es Salaam' } }, { code: 'ARU', name: { en: 'Arusha', sw: 'Arusha' } }] });
    if (path === 'auth/step-up') { state.proof = (request.postDataJSON() as { action: string }).action; return reply({ action: state.proof, expires_at: new Date(Date.now() + 300_000).toISOString() }); }
    const live = !['delivered', 'returned', 'cancelled', 'expired'].includes(state.delivery.status);
    if (request.method() === 'GET') {
      if (path === 'delivery-trips') { const rows = (filter === 'live') === live ? [state.delivery] : []; return reply(rows, { active_count: live ? 1 : 0, searching_count: 0, cash_attention_count: state.debt.status === 'disputed' ? 1 : 0, ...list(rows) }); }
      if (path === 'delivery-cash') { const rows = filter === 'settled' ? (state.debt.status === 'settled' ? [state.debt] : []) : filter === 'attention' ? (state.debt.status === 'disputed' ? [state.debt] : []) : (state.debt.status === 'settled' ? [] : [state.debt]);
        return reply(rows, { disputed_count: state.debt.status === 'disputed' ? 1 : 0, overdue_count: 0, owed_to_shops_amount: state.debt.status === 'settled' ? 0 : state.debt.amount, ...list(rows) }); }
      return path === 'delivery-tariffs' ? reply(prices()) : reply(state.delivery);
    }
    const body = request.postDataJSON() as Record<string, unknown>;
    state.commands.push({ path, body, key: (await request.allHeaders())['idempotency-key'] ?? '' });
    if (state.commandStatus !== 200) return reply(null, {}, state.commandStatus);
    if (path.startsWith('delivery-tariffs')) {
      if (state.proof !== 'settings.manage') return reply(null, {}, 403);
      state.proof = '';
      if (path === 'delivery-tariffs') { const values = Object.fromEntries(Object.entries(body).filter(([name]) => !['confirmed', 'reason'].includes(name))); state.tariffs.unshift({ id: '61', version: 1, ...values, effective_at: body.effective_at ?? now, status: body.effective_at ? 'scheduled' : 'in_force' } as DeliveryTariff); return reply(prices(), {}, 201); }
      state.tariffs[0] = { ...state.tariffs[0]!, status: 'withdrawn', version: 2 }; return reply(prices());
    }
    if (path.startsWith('delivery-cash')) { state.debt = { ...state.debt, version: state.debt.version + 1, ...(body.decision === 'paid' ? { status: 'settled', settled_at: now } : { status: 'open' }) }; return reply(state.debt); }
    state.delivery = { ...state.delivery, version: state.delivery.version + 1, ...(path.endsWith('/loss') ? { status: 'returned', return_reason: 'goods_lost', actions: [], closed_at: now, cash: [{ ...state.debt, id: '72', delivery_id: '502', reference: 'ORD-9M4Q', status: 'open' }] } : { status: 'returning', return_reason: 'driver_problem', actions: ['loss'] }) };
    return reply(state.delivery);
  });
  return state;
}
