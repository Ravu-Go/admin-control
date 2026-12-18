import type { Page } from '@playwright/test';
import { mockPaymentsApi } from './payments-api';
import { bootstrapFixture } from './staff-api';
import { testOrigin } from './test-origin';
import type { RefundRecord } from '../../src/api/refunds';

export async function mockRefundsApi(page: Page, options: { readOnly?: boolean; checker?: boolean; ownPending?: boolean; stale?: boolean; finance?: boolean } = {}) {
  const payment = await mockPaymentsApi(page, { readOnly: options.readOnly ?? false });
  const permissions = options.readOnly ? ['payments.read'] : options.finance ? ['payments.read','refunds.execute'] : options.checker ? ['payments.read','refunds.approve','exports.create'] : ['payments.read','refunds.request','refunds.approve','payments.reconcile','exports.create'];
  const headers = { 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key', 'content-type': 'application/json' };
  await page.route('**/api/v1/admin/console/bootstrap', async route => { if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers }); return route.fulfill({ headers, json: { data: { ...bootstrapFixture(), staff_id: options.finance ? '9' : options.checker ? '8' : '7', permissions, enabled_features: ['payments'] } } }); });
  const record = payment.record, now = new Date().toISOString();
  record.paid_period_starts_at = now; record.paid_period_ends_at = new Date(Date.now()+365*86400000).toISOString(); record.receipt_available = true;
  record.created_at = new Date(Date.now()-60000).toISOString();
  record.internal_timeline = [{ id: '41', action: 'payment.requested', created_at: record.created_at }, { id: '42', action: 'payment.settled', created_at: new Date(Date.now()+1000).toISOString() }];
  record.refund_review.can_request = !options.readOnly && !options.checker;
  const pending: RefundRecord = { id: '51', version: 1, status: 'pending', requested_by: '7', reviewed_by: null, amount_minor: 35000000, currency: 'TZS', request_hash: 'a'.repeat(64), evidence_ids: ['callback:1'], reason: 'Fictional duplicate payment evidence review', internal_note: 'Fictional latest paid period and amount reviewed', review_reason: null, integrity_valid: true, source_current: !options.stale, created_at: now, updated_at: now, reviewed_at: null, payout: null };
  if (options.checker || options.ownPending) { record.refund_review.request = pending; record.refund_request_count = 1; record.pending_refund_count = 1; }
  if (options.finance) { record.refund_review.request = { ...pending, version: 2, status: 'approved', reviewed_by: '8', review_reason: 'Fictional independent approval', reviewed_at: new Date(Date.now()-3600000).toISOString() }; record.refund_review.execution_available = true; record.refund_review.can_request = false; }
  record.refund_review.can_approve = !!options.checker && !options.stale; record.refund_review.can_reject = !!options.checker;
  const state = { payment, record, commandStatus: 200, downloadStatus: 200, commands: [] as { path: string; key: string; body: Record<string,unknown> }[], downloads: 0 };
  const post = async (route: import('@playwright/test').Route, kind: 'request' | 'review' | 'receipt' | 'payout') => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const body = route.request().postDataJSON() as Record<string,unknown>; state.commands.push({ path: new URL(route.request().url()).pathname, key: route.request().headers()['idempotency-key'] ?? '', body });
    if (state.commandStatus >= 300) return route.fulfill({ status: state.commandStatus, headers, json: { error: 'request_failed' } });
    if (kind === 'receipt') return route.fulfill({ status: 201, headers, json: { data: { id: '71', version: 1, row_count: 1, sha256: 'a'.repeat(64), status: 'ready', expires_at: new Date(Date.now()+900000).toISOString() }, meta: { server_time: now } } });
    record.version++;
    if (kind === 'request') { record.refund_review.request = { ...pending, version: record.refund_review.request ? record.refund_review.request.version + 1 : 1, reason: String(body.reason), internal_note: String(body.internal_note), evidence_ids: body.evidence_ids as string[] }; record.refund_request_count = 1; record.pending_refund_count = 1; }
    else if (kind === 'payout') { const request = record.refund_review.request!; request.version++; request.status = 'completed'; request.payout = { method: body.payout_method as 'mobile_money' | 'bank_transfer', reference: String(body.payout_reference), paid_at: String(body.paid_at), recorded_by: '9', recorded_at: now }; record.status = 'refunded'; record.refunded_amount_minor = request.amount_minor; record.refund_review.execution_available = false; record.refund_review.blockers = ['settled_payment_required', 'unrefunded_payment_required']; }
    else { const request = record.refund_review.request!; request.version++; request.status = body.decision === 'approve' ? 'approved' : 'rejected'; request.reviewed_by = '8'; request.review_reason = String(body.reason); request.reviewed_at = now; record.refund_review.can_approve = false; record.refund_review.can_reject = false; }
    const response = structuredClone(record.refund_review); if (response.request) response.request.internal_note = null;
    return route.fulfill({ status: kind === 'request' ? 201 : 200, headers, json: { data: { payment_version: record.version, refund: response }, meta: { server_time: now } } });
  };
  await page.route('**/api/v1/admin/console/payments/*/refund-requests', route => post(route, 'request'));
  await page.route('**/api/v1/admin/console/refunds/*/review', route => post(route, 'review'));
  await page.route('**/api/v1/admin/console/refunds/*/execution', route => post(route, 'payout'));
  await page.route('**/api/v1/admin/console/payments/*/receipt-exports', route => post(route, 'receipt'));
  await page.route('**/api/v1/admin/console/payment-receipt-exports/*', async route => { if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers }); state.downloads++; return route.fulfill({ status: state.downloadStatus, headers: { ...headers, 'content-type': 'text/plain; charset=UTF-8' }, body: 'RAVU annual membership receipt\nSIMULATED — not a live provider receipt\nReference: PAY-TEST-1042\n' }); });
  return state;
}
