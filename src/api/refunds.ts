import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';
import type { ExportReceipt } from './payments';

export type RefundReview = components['schemas']['ConsoleRefundReview'];
export type RefundRecord = components['schemas']['ConsoleRefund'];
export type RefundPayout = components['schemas']['ConsoleRefundPayout'];
export type PayoutFields = Pick<components['schemas']['ConsoleRefundExecution'], 'payout_method' | 'payout_reference' | 'paid_at'>;
export type RefundFields = Pick<components['schemas']['ConsoleRefundRequest'], 'amount' | 'evidence_ids' | 'internal_note'>;
const id = z.string().regex(/^[0-9]{1,18}$/), integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), date = z.iso.datetime({ offset: true }), hash = z.string().regex(/^[a-f0-9]{64}$/);
const payoutReference = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{3,99}$/);
const payout: z.ZodType<RefundPayout> = z.object({ method: z.enum(['mobile_money','bank_transfer']), reference: payoutReference.nullable(), paid_at: date, recorded_by: id, recorded_at: date });
const record: z.ZodType<RefundRecord> = z.object({ id, version: integer.positive(), status: z.enum(['pending','approved','rejected','executing','awaiting_provider','completed','failed']), requested_by: id, reviewed_by: id.nullable(), amount_minor: integer.min(100), currency: z.literal('TZS'), request_hash: hash.nullable(), evidence_ids: z.array(z.string().regex(/^(callback|ledger):[1-9][0-9]{0,17}$/)).max(20), reason: z.string().nullable(), internal_note: z.string().nullable(), review_reason: z.string().nullable(), integrity_valid: z.boolean(), source_current: z.boolean(), created_at: date, updated_at: date, reviewed_at: date.nullable(), payout: payout.nullable() });
export const refundReviewSchema: z.ZodType<RefundReview> = z.object({ full_annual_only: z.literal(true), execution_available: z.boolean(), entitlements_changed: z.literal(false), blockers: z.array(z.string()), can_request: z.boolean(), can_approve: z.boolean(), can_reject: z.boolean(), request: record.nullable() });
function parse<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success) throw new StaffAuthError(0, 'unavailable'); return result.data; }
const mutation = z.object({ data: z.object({ payment_version: integer.positive(), refund: refundReviewSchema }) });
const base = '/api/v1/admin/console';
const commandBody = (command: components['schemas']['ConfirmedVersion']) => ({ version: command.version, reason: command.reason, confirmed: command.confirmed });
export async function proposeRefund(paymentId: string, fields: RefundFields, command: components['schemas']['ConfirmedVersion'], key: string, refundVersion: number | null) {
  return parse(mutation, await staffRequest(`${base}/payments/${encodeURIComponent(paymentId)}/refund-requests`, { ...commandBody(command), amount: fields.amount, evidence_ids: fields.evidence_ids, internal_note: fields.internal_note, ...(refundVersion === null ? {} : { refund_version: refundVersion }) }, undefined, false, key)).data;
}
export async function decideRefund(refund: RefundRecord, decision: 'approve' | 'reject', command: components['schemas']['ConfirmedVersion'], key: string) {
  if (!refund.request_hash) throw new StaffAuthError(409, 'request_evidence_changed');
  return parse(mutation, await staffRequest(`${base}/refunds/${encodeURIComponent(refund.id)}/review`, { ...commandBody(command), decision, request_hash: refund.request_hash }, undefined, false, key)).data;
}
export const isPayoutReference = (value: string) => payoutReference.safeParse(value).success;
export async function recordRefundPayout(refund: RefundRecord, fields: PayoutFields, command: components['schemas']['ConfirmedVersion'], key: string) {
  return parse(mutation, await staffRequest(`${base}/refunds/${encodeURIComponent(refund.id)}/execution`, { ...commandBody(command), payout_method: fields.payout_method, payout_reference: fields.payout_reference, paid_at: fields.paid_at }, undefined, false, key)).data;
}
export async function exportPaymentReceipt(paymentId: string, command: components['schemas']['ConfirmedVersion'], key: string): Promise<ExportReceipt> {
  return parse(z.object({ data: z.object({ id, version: integer.positive(), row_count: z.literal(1), sha256: hash, status: z.literal('ready'), expires_at: date }) }), await staffRequest(`${base}/payments/${encodeURIComponent(paymentId)}/receipt-exports`, commandBody(command), undefined, false, key)).data;
}
export async function downloadPaymentReceipt(exportId: string, signal?: AbortSignal): Promise<Blob> {
  const result = await staffRequest(`${base}/payment-receipt-exports/${encodeURIComponent(exportId)}`, undefined, signal, false, undefined, 'POST', 'receipt');
  if (!(result instanceof Blob)) throw new StaffAuthError(0, 'unavailable');
  return result;
}
