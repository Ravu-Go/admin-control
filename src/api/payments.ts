import { z } from 'zod';
import { refundReviewSchema } from './refunds';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';

export type Payment = components['schemas']['ConsolePayment'];
export type PaymentDetail = components['schemas']['ConsolePaymentDetail'];
export type PaymentFilters = components['schemas']['ConsolePaymentFilters'];
export type ExportReceipt = components['schemas']['ConsolePaymentExport'];
const id = z.string().regex(/^[0-9]{1,18}$/), integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), date = z.iso.datetime({ offset: true });
const outcome = z.enum(['awaiting_provider', 'exception', 'not_settled', 'callback_matched']);
const fields = { id, version: integer.positive(), reference: z.string(), account: z.object({ id, display_name: z.string() }), purpose: z.literal('annual_membership'), plan_code: z.string().nullable(), provider: z.string(), provider_reference_masked: z.string().nullable(), status: z.enum(['queued','initiating','pending','unknown','settled','failed','refunded']), reconciliation: outcome, issues: z.array(z.string()), annual_price_minor: integer, carrier_fee_minor: integer.nullable(), captured_amount_minor: integer.nullable(), refunded_amount_minor: integer, refund_request_count: integer, pending_refund_count: integer, currency: z.literal('TZS'), simulated: z.boolean(), area_code: z.string().nullable(), created_at: date, settled_at: date.nullable() };
const payment: z.ZodType<Payment> = z.object(fields);
const detail: z.ZodType<PaymentDetail> = z.object({ ...fields, paid_period_starts_at: date.nullable(), paid_period_ends_at: date.nullable(), receipt_available: z.boolean(), internal_timeline: z.array(z.object({ id, action: z.string(), created_at: date })).max(50), refund_review: refundReviewSchema, provider_lookup_available: z.literal(false), latest_review: z.object({ id, reviewed_at: date, outcome, current: z.boolean() }).nullable(), events: z.array(z.object({ id, status: z.string(), created_at: date })).max(50), ledger_entries: z.array(z.object({ id, kind: z.string(), direction: z.enum(['debit','credit']), amount_minor: integer, currency: z.literal('TZS'), occurred_at: date, reverses_entry_id: id.nullable() })).max(100) });
const filters = z.object({ view: z.enum(['all','unreconciled','failed','refund_requests']), q: z.string().optional(), provider: z.string().optional(), area_code: z.string().optional(), account_id: z.string().optional(), from: z.string().optional(), to: z.string().optional() });
const receipt: z.ZodType<ExportReceipt> = z.object({ id, version: integer.positive(), row_count: integer.min(1).max(1000), sha256: z.string().regex(/^[a-f0-9]{64}$/), status: z.literal('ready'), expires_at: date });
function parse<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success) throw new StaffAuthError(0, 'unavailable'); return result.data; }
const base = '/api/v1/admin/console';
export const paymentKeys = { all: ['payments'] as const, list: (filters: PaymentFilters, page: number) => ['payments', 'list', filters, page] as const, detail: (id: string) => ['payments', 'detail', id] as const };
export async function loadPayments(selection: PaymentFilters, page: number, signal?: AbortSignal) {
  const query = new URLSearchParams({ ...selection, page: String(page) });
  return parse(z.object({ data: z.array(payment), meta: z.object({ server_time: date, filters, purpose_scope: z.literal('annual_memberships'), provider_lookup_available: z.literal(false), captured_total_minor: integer, unknown_capture_count: integer, awaiting_provider_count: integer, exception_count: integer, areas: z.array(z.string()), providers: z.array(z.string()), pagination: z.object({ page: integer.positive(), last_page: integer.positive(), per_page: integer.positive().max(100), total: integer }) }) }), await staffRequest(`${base}/payments?${query}`, undefined, signal));
}
export async function loadPayment(id: string, signal?: AbortSignal) { return parse(z.object({ data: detail }), await staffRequest(`${base}/payments/${encodeURIComponent(id)}`, undefined, signal)).data; }
export async function reviewPayment(id: string, command: components['schemas']['ConfirmedVersion'], key: string) { return parse(z.object({ data: detail }), await staffRequest(`${base}/payments/${encodeURIComponent(id)}/reconciliation`, { version: command.version, reason: command.reason, confirmed: command.confirmed }, undefined, false, key)).data; }
export async function exportPayments(selection: PaymentFilters, command: components['schemas']['ConfirmedVersion'], key: string) { return parse(z.object({ data: receipt }), await staffRequest(`${base}/payments/exports`, { filters: selection, reason: command.reason, confirmed: command.confirmed }, undefined, false, key)).data; }
export async function downloadPaymentLedger(exportId: string) { const value = await staffRequest(`${base}/payment-ledger-exports/${encodeURIComponent(exportId)}`, undefined, undefined, false, undefined, 'POST', 'csv'); if (!(value instanceof Blob)) throw new StaffAuthError(0, 'unavailable'); return value; }

export type LedgerEntry = components['schemas']['LedgerEntry'];
export type LedgerFilters = { kind?: LedgerEntry['kind']; direction?: LedgerEntry['direction']; q?: string; area_code?: string; account_id?: string; from?: string; to?: string };
export const ledgerKinds = ['membership', 'fare', 'driver_payout', 'latra_levy', 'carrier_fee', 'refund', 'reward', 'reversal'] as const;
const ledgerEntry: z.ZodType<LedgerEntry> = z.object({ id, payment_id: id, payment_reference: z.string().min(1), account: z.object({ id, display_name: z.string() }), area_code: z.string().nullable(), trip_id: id.nullable(), kind: z.enum(ledgerKinds), amount: z.object({ currency: z.literal('TZS'), amount_minor: integer }), direction: z.enum(['debit', 'credit']), beneficiary: z.string(), reverses_entry_id: id.nullable(), occurred_at: date, actor_id: id.nullable(), request_id: z.string() });
const signedMinor = z.number().int().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
export const ledgerKeys = { list: (filters: LedgerFilters, page: number) => ['payments', 'ledger', filters, page] as const };
/** A11 ledger lines across every permitted payment; totals cover the whole filtered set. */
export async function loadLedger(selection: LedgerFilters, page: number, signal?: AbortSignal) {
  const query = new URLSearchParams({ ...selection, page: String(page) });
  return parse(z.object({ data: z.array(ledgerEntry), meta: z.object({ server_time: date, filters: z.object({}).passthrough(), totals: z.object({ entry_count: integer, credit_minor: integer, debit_minor: integer, net_minor: signedMinor }), pagination: z.object({ page: integer.positive(), last_page: integer.positive(), per_page: integer.positive().max(100), total: integer }), areas: z.array(z.string()) }) }), await staffRequest(`${base}/ledger?${query}`, undefined, signal));
}
