import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';
import type { ConfirmedCommand } from '../design/components';

export type RedemptionReview = components['schemas']['ConsoleRedemptionReviewDetail'];
export type RedemptionDecision = components['schemas']['RedemptionReviewRequest']['decision'];
const id = z.string().regex(/^[0-9]{1,18}$/), integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const date = z.iso.datetime({ offset: true }), copy = z.object({ en: z.string(), sw: z.string() });
const detail: z.ZodType<RedemptionReview> = z.object({
  id, version: integer.positive(), status: z.enum(['pending', 'disputed', 'confirmed', 'rejected']), request_hash: z.string().regex(/^[a-f0-9]{64}$/),
  partner_id: id, partner_name: z.string(), offer_id: id, offer_title: copy, offer_terms: copy, member_id: id, created_at: date.nullable(),
  quoted_amount_minor: integer.nullable(), paid_amount_minor: integer.nullable(), claimed_saving_minor: integer, confirmed_saving_minor: integer.nullable(),
  evidence: z.object({ available: z.boolean(), mime: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']).nullable() }),
  can_view_evidence: z.boolean(), can_review: z.boolean(), can_confirm: z.boolean(),
  confirm_blockers: z.array(z.enum(['verified_receipt_required', 'inconsistent_claim_amounts', 'approved_partner_proof_changed'])),
  history: z.array(z.object({ id, decision: z.enum(['confirmed', 'rejected', 'disputed']), reviewed_by: id, created_at: date, reason_recorded: z.literal(true) })).max(50),
});
const result = z.object({ data: detail, meta: z.object({ server_time: date, money_moved: z.literal(false) }) });
function parse(value: unknown) { const parsed = result.safeParse(value); if (!parsed.success) throw new StaffAuthError(0, 'unavailable'); return parsed.data; }
const base = '/api/v1/admin/console/redemptions';
export const redemptionKey = (id: string) => ['redemptions', 'review', id] as const;
export async function loadRedemption(id: string, signal?: AbortSignal) { return parse(await staffRequest(`${base}/${encodeURIComponent(id)}`, undefined, signal)); }
export async function decideRedemption(row: RedemptionReview, decision: RedemptionDecision, evidenceViewId: string | null, command: ConfirmedCommand) {
  return parse(await staffRequest(`${base}/${encodeURIComponent(row.id)}/review`, { version: command.version, confirmed: command.confirmed, reason: command.reason, request_hash: row.request_hash, decision, evidence_view_id: evidenceViewId }, undefined, false, command.idempotencyKey));
}
export async function readRedemptionReceipt(row: RedemptionReview, command: ConfirmedCommand, signal?: AbortSignal) {
  const viewId = crypto.randomUUID();
  const blob = await staffRequest(`${base}/${encodeURIComponent(row.id)}/evidence`, { version: command.version, request_hash: row.request_hash, confirmed: command.confirmed, reason: command.reason, purpose: command.reason, view_id: viewId }, signal, false, crypto.randomUUID(), 'POST', 'blob');
  if (!(blob instanceof Blob) || !blob.size || blob.size > 5 * 1024 * 1024 || blob.type !== row.evidence.mime) throw new StaffAuthError(0, 'unavailable');
  return { blob, viewId };
}
