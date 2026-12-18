import type { Page } from '@playwright/test';
import { mockStaffApi } from './staff-api';
import { testOrigin } from './test-origin';
import type { PaymentDetail } from '../../src/api/payments';

export async function mockPaymentsApi(page: Page, options: { readOnly?: boolean } = {}) {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['payments'], permissions: options.readOnly ? ['payments.read'] : ['payments.read', 'payments.reconcile', 'exports.create'] });
  const now = new Date().toISOString();
  const record: PaymentDetail = { id: '101', version: 1, reference: 'PAY-TEST-1042', account: { id: '14', display_name: 'Amina M.' }, purpose: 'annual_membership', plan_code: 'PRO', provider: 'azampesa', provider_reference_masked: '••••1042', status: 'settled', reconciliation: 'callback_matched', issues: [], annual_price_minor: 35000000, carrier_fee_minor: null, captured_amount_minor: 35000000, refunded_amount_minor: 0, refund_request_count: 0, pending_refund_count: 0, currency: 'TZS', simulated: true, area_code: 'DAR', created_at: now, settled_at: now, provider_lookup_available: false, paid_period_starts_at: null, paid_period_ends_at: null, internal_timeline: [], receipt_available: false, refund_review: { full_annual_only: true, execution_available: false, entitlements_changed: false, blockers: [], can_request: false, can_approve: false, can_reject: false, request: null }, latest_review: null, events: [{ id: '1', status: 'settled', created_at: now }], ledger_entries: [{ id: '1', kind: 'membership', direction: 'credit', amount_minor: 35000000, currency: 'TZS', occurred_at: now, reverses_entry_id: null }] };
  const pending = { ...record, id: '102', reference: 'PAY-TEST-1043', status: 'unknown' as const, reconciliation: 'awaiting_provider' as const, captured_amount_minor: null, settled_at: null };
  const failed = { ...record, id: '103', reference: 'PAY-TEST-1044', status: 'failed' as const, reconciliation: 'not_settled' as const, captured_amount_minor: null, settled_at: null };
  const exception = { ...record, id: '104', reference: 'PAY-TEST-1045', reconciliation: 'exception' as const, captured_amount_minor: null, issues: ['captured_amount_missing'] };
  const state = { record, rows: [record, pending, failed, exception], status: 200, commandStatus: 200, downloadStatus: 200, stepCalls: 0, commands: [] as { path: string; key: string; body: Record<string, unknown> }[], queries: [] as string[] };
  const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key', 'content-type': 'application/json' };
  await page.route('**/api/v1/admin/console/auth/step-up', async route => { if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers }); state.stepCalls++; return route.fulfill({ headers, json: { data: { action: route.request().postDataJSON().action, expires_at: new Date(Date.now() + 300000).toISOString() } } }); });
  await page.route('**/api/v1/admin/console/payment**', async route => {
    const request = route.request(); if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers }); const url = new URL(request.url()), path = url.pathname;
    const reply = (data: unknown, meta = {}, status = state.status) => route.fulfill({ status, headers, json: status < 300 ? { data, meta: { server_time: now, ...meta } } : { error: 'unavailable' } });
    if (request.method() === 'POST') {
      const body = request.postDataJSON(); state.commands.push({ path, key: request.headers()['idempotency-key'] ?? '', body });
      if (state.commandStatus >= 300) return reply(null, {}, state.commandStatus);
      if (path.endsWith('/exports')) return reply({ id: '51', version: 1, row_count: state.rows.length, sha256: 'a'.repeat(64), status: 'ready', expires_at: new Date(Date.now() + 900000).toISOString() }, {}, 201);
      record.version++; record.latest_review = { id: '81', reviewed_at: now, outcome: record.reconciliation, current: true }; return reply(record);
    }
    if (path.includes('/payment-ledger-exports/')) return route.fulfill({ status: state.downloadStatus, headers: { ...headers, 'content-type': 'text/csv; charset=UTF-8' }, body: 'payment_id,reference\n101,PAY-TEST-1042\n' });
    if (!path.endsWith('/payments')) return reply(record);
    state.queries.push(url.search); const view = url.searchParams.get('view') ?? 'all'; let rows = state.rows;
    if (view === 'failed') rows = rows.filter(row => row.status === 'failed'); else if (view === 'refund_requests') rows = rows.filter(row => row.refund_request_count); else if (view === 'unreconciled') rows = rows.filter(row => ['awaiting_provider','exception'].includes(row.reconciliation));
    const { events: _events, ledger_entries: _ledger, latest_review: _review, provider_lookup_available: _lookup, ...base } = record; void _events; void _ledger; void _review; void _lookup;
    return reply(rows.map(row => ({ ...base, ...row })), { filters: { view }, purpose_scope: 'annual_memberships', provider_lookup_available: false, captured_total_minor: 35000000, unknown_capture_count: 1, awaiting_provider_count: 1, exception_count: 1, areas: ['DAR'], providers: ['azampesa'], pagination: { page: 1, last_page: 1, per_page: 25, total: rows.length } });
  });
  const lines = [
    { id: '7', payment_id: '101', payment_reference: 'PAY-TEST-1042', account: { id: '14', display_name: 'Amina M.' }, area_code: 'DAR', trip_id: null, kind: 'refund', amount: { currency: 'TZS', amount_minor: 35000000 }, direction: 'debit', beneficiary: 'member', reverses_entry_id: '1', occurred_at: now, actor_id: '3', request_id: 'req-7' },
    { id: '2', payment_id: '104', payment_reference: 'PAY-TEST-1045', account: { id: '15', display_name: 'Juma K.' }, area_code: 'DAR', trip_id: null, kind: 'membership', amount: { currency: 'TZS', amount_minor: 35000000 }, direction: 'credit', beneficiary: 'ravu', reverses_entry_id: null, occurred_at: now, actor_id: null, request_id: 'req-2' },
    { id: '1', payment_id: '101', payment_reference: 'PAY-TEST-1042', account: { id: '14', display_name: 'Amina M.' }, area_code: 'DAR', trip_id: null, kind: 'membership', amount: { currency: 'TZS', amount_minor: 35000000 }, direction: 'credit', beneficiary: 'ravu', reverses_entry_id: null, occurred_at: now, actor_id: null, request_id: 'req-1' },
  ];
  const ledger = { queries: [] as string[], status: 200 };
  await page.route('**/api/v1/admin/console/ledger**', async route => {
    const request = route.request(); if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers }); const url = new URL(request.url()); ledger.queries.push(url.search);
    if (ledger.status >= 300) return route.fulfill({ status: ledger.status, headers, json: { error: 'unavailable' } });
    const rows = lines.filter(line => (!url.searchParams.get('kind') || line.kind === url.searchParams.get('kind')) && (!url.searchParams.get('direction') || line.direction === url.searchParams.get('direction')) && (!url.searchParams.get('q') || line.payment_reference === url.searchParams.get('q')));
    const credit = rows.filter(line => line.direction === 'credit').reduce((sum, line) => sum + line.amount.amount_minor, 0), debit = rows.filter(line => line.direction === 'debit').reduce((sum, line) => sum + line.amount.amount_minor, 0);
    return route.fulfill({ headers, json: { data: rows, meta: { server_time: now, filters: Object.fromEntries([...url.searchParams].filter(([key]) => !['page', 'per_page'].includes(key))), totals: { entry_count: rows.length, credit_minor: credit, debit_minor: debit, net_minor: credit - debit }, pagination: { page: 1, last_page: 1, per_page: 25, total: rows.length }, areas: ['DAR'] } } });
  });
  return Object.assign(state, { ledger });
}
