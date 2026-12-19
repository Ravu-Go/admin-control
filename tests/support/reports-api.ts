import type { Page } from '@playwright/test';
import type { components } from '../../src/api/generated/admin';
import type { Report, ReportExport, ReportKind } from '../../src/api/reports';
import { mockStaffApi } from './staff-api';
import { testOrigin } from './test-origin';

type Cell = Report['rows']['items'][number]['cells'][number];
const metric = (key: string, numerator: number | null, denominator: number | null, amount: number | null = null, unavailable: string | null = null): Report['metrics'][number] =>
  ({ key, numerator: unavailable ? null : numerator, denominator, amount: amount === null ? null : { currency: 'TZS', amount_minor: amount }, availability: unavailable ? 'unavailable' : 'available', unavailable_reason: unavailable });
const cell = (key: string, numerator: number | null, denominator: number | null = null, amount: number | null = null, unavailable = false): Cell =>
  ({ key, numerator: unavailable ? null : numerator, denominator, amount_minor: unavailable ? null : amount, availability: unavailable ? 'unavailable' : 'available' });
const days = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07'];

/** Fictional fixtures shaped like A21's example data; automatic verification is reported not connected, as the API does. */
export function reportFixture(kind: ReportKind): Report {
  const base = { kind, period_start: '2026-09-30T21:00:00Z', period_end: '2026-10-07T21:00:00Z', timezone: 'Africa/Dar_es_Salaam' as const,
    filters: { area_id: null, audience: 'all' as const }, areas: [{ id: '3', name: { en: 'Dar es Salaam', sw: 'Dar es Salaam' } }, { id: '4', name: { en: 'Arusha', sw: 'Arusha' } }] };
  if (kind === 'verification') return { ...base, automation_available: false,
    metrics: [metric('automatic_clearance', 0, 1000, null, 'automation_not_connected'), metric('escalations', 1000, 1000), metric('reviewer_overturn', 0, 0, null, 'automation_not_connected'), metric('approvals', 820, 1000)],
    trend: { key: 'approval_rate', unit: 'percent', points: days.map((date, index) => ({ date, numerator: [76, 80, 78, 84, 82, 85, 89][index]!, denominator: 100, amount_minor: null })) },
    breakdown: { key: 'escalation_reasons', total: 180, items: [['low_confidence', 66], ['name_mismatch', 42], ['face_inconclusive', 30], ['duplicate', 20], ['possible_tampering', 12], ['driver_appeal', 10]].map(([key, count]) => ({ key: String(key), count: Number(count), amount_minor: null })) },
    rows: { key: 'document_types', items: [['nida', 300, 252, 48], ['licence', 400, 300, 100], ['police_report', 200, 178, 22], ['photo', 100, 90, 10]].map(([key, submitted, approved, rejected]) => ({ key: String(key), cells: [
      cell('automatic', 0, Number(submitted), null, true), cell('escalated', Number(submitted)), cell('approved', Number(approved), Number(submitted)), cell('rejected', Number(rejected), Number(submitted))] })) } };
  if (kind === 'trips') return { ...base, automation_available: null,
    metrics: [metric('completion', 1240, 1500), metric('cancellations', 180, 1500), metric('driver_earnings', 1240, null, 744000000), metric('commission', 0, 1240, 0)],
    trend: { key: 'completed_trips', unit: 'count', points: days.map((date, index) => ({ date, numerator: [150, 162, 171, 184, 190, 201, 182][index]!, denominator: null, amount_minor: 9000000 })) },
    breakdown: { key: 'trip_outcomes', total: 1500, items: [{ key: 'completed', count: 1240, amount_minor: null }, { key: 'cancelled', count: 180, amount_minor: null }, { key: 'expired', count: 60, amount_minor: null }, { key: 'in_progress', count: 20, amount_minor: null }] },
    rows: { key: 'vehicle_types', items: [{ key: 'motorcycle', cells: [cell('requested', 900), cell('completed', 760, 900), cell('driver_earnings', null, null, 380000000)] }, { key: 'car', cells: [cell('requested', 600), cell('completed', 480, 600), cell('driver_earnings', null, null, 364000000)] }] } };
  if (kind === 'memberships') return { ...base, automation_available: null,
    metrics: [metric('settled_payments', 8, 10), metric('membership_receipts', 8, null, 245000000), metric('refunds', 1, 8)],
    trend: { key: 'membership_receipts', unit: 'tzs', points: days.map((date, index) => ({ date, numerator: 1, denominator: null, amount_minor: [20000000, 35000000, 20000000, 35000000, 45000000, 55000000, 35000000][index]! })) },
    breakdown: { key: 'plans', total: 8, items: [{ key: 'BBE-26', count: 5, amount_minor: 100000000 }, { key: 'TXP-26', count: 3, amount_minor: 145000000 }] },
    rows: { key: 'plans', items: [{ key: 'BBE-26', cells: [cell('settled', 5), cell('receipts', null, null, 100000000), cell('refunded', 1, 5)] }, { key: 'TXP-26', cells: [cell('settled', 3), cell('receipts', null, null, 145000000), cell('refunded', 0, 3)] }] } };
  return { ...base, automation_available: null,
    metrics: [metric('confirmed_redemptions', 42, 50), metric('member_savings', 42, null, 63000000), metric('reward_credits', 12, null, 6000000), metric('service_requests', 9, null)],
    trend: { key: 'member_savings', unit: 'tzs', points: days.map((date, index) => ({ date, numerator: 6, denominator: null, amount_minor: [8000000, 9000000, 7000000, 11000000, 9000000, 10000000, 9000000][index]! })) },
    breakdown: { key: 'service_request_status', total: 9, items: [{ key: 'requested', count: 4, amount_minor: null }, { key: 'quoted', count: 3, amount_minor: null }, { key: 'closed', count: 2, amount_minor: null }] },
    rows: { key: 'rewards', items: [{ key: 'credit', cells: [cell('entries', 12), cell('amount', null, null, 6000000)] }, { key: 'reversal', cells: [cell('entries', 1), cell('amount', null, null, 500000)] }] } };
}

/** Fictional automation health: scheduler running, one worker behind, automatic verification not connected. */
export function automationHealthFixture(): components['schemas']['AutomationHealth'] {
  return { verification_available: false, provider: null, last_success_at: '2026-10-08T06:59:55Z', queue_depth: 12, failed_jobs: 5,
    metrics: [metric('scheduler_running', 1, 1), metric('workers_responding', 3, 4), metric('failed_jobs_24h', 2, null), metric('payment_callbacks_waiting', 0, null), metric('messages_failed_24h', 1, 40), metric('automatic_verification', null, null, null, 'automation_not_connected')] };
}

export async function mockReportsApi(page: Page, options: { permissions?: components['schemas']['Bootstrap']['permissions'] } = {}) {
  await mockStaffApi(page, { authenticated: true, permissions: options.permissions ?? ['reports.read', 'exports.create'] });
  const state = { healthStatus: 200, health: automationHealthFixture(), status: 200, exportStatus: 202, exportState: 'queued' as ReportExport['status'], exportKind: 'verification' as ReportKind, downloadStatus: 200, stepCalls: 0, requests: [] as URL[], exports: [] as { key: string; body: Record<string, unknown> }[] };
  const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key', 'content-type': 'application/json' };
  await page.route('**/api/v1/admin/console/auth/step-up', async route => { if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers }); state.stepCalls++;
    return route.fulfill({ headers, json: { data: { action: route.request().postDataJSON().action, expires_at: new Date(Date.now() + 300000).toISOString() }, meta: { server_time: new Date().toISOString() } } }); });
  await page.route('**/api/v1/admin/console/automation-health', async route => { if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({ status: state.healthStatus, headers, json: state.healthStatus < 300 ? { data: state.health, meta: { server_time: '2026-10-08T07:00:00Z' } } : { error: state.healthStatus === 403 ? 'forbidden' : 'unavailable' } }); });
  await page.route('**/api/v1/admin/console/report**', async route => {
    const request = route.request(); if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const url = new URL(request.url());
    if (request.method() === 'POST') {
      state.exports.push({ key: request.headers()['idempotency-key'] ?? '', body: request.postDataJSON() });
      state.exportKind = request.postDataJSON().kind;
      return route.fulfill({ status: state.exportStatus, headers, json: state.exportStatus < 300 ? { data: {
        id: '61', version: 1, kind: state.exportKind, row_count: null, sha256: null, status: 'queued', expires_at: null,
      }, meta: { server_time: new Date().toISOString() } } : { error: 'unavailable' } });
    }
    if (url.pathname.endsWith('/status')) {
      const ready = state.exportState === 'ready';
      return route.fulfill({ headers, json: { data: {
        id: '61', version: ready ? 2 : 1, kind: state.exportKind, status: state.exportState,
        row_count: ready ? 24 : null, sha256: ready ? 'b'.repeat(64) : null, expires_at: ready ? new Date(Date.now() + 900000).toISOString() : null,
      }, meta: { server_time: new Date().toISOString() } } });
    }
    if (url.pathname.includes('/report-exports/')) return route.fulfill({ status: state.downloadStatus, headers: { ...headers, 'content-type': 'text/csv; charset=UTF-8' }, body: 'section,key\nmetric,automatic_clearance\n' });
    state.requests.push(url); const kind = url.pathname.split('/').pop() as ReportKind;
    const report = reportFixture(kind); report.filters = { area_id: url.searchParams.get('area_id'), audience: (url.searchParams.get('audience') ?? 'all') as Report['filters']['audience'] };
    return route.fulfill({ status: state.status, headers, json: state.status < 300 ? { data: report, meta: { server_time: '2026-10-08T07:00:00Z', request_id: 'fixture-report' } } : { error: state.status === 403 ? 'forbidden' : 'unavailable' } });
  });
  return state;
}
