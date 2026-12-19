import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';

/** A27 reward approval: a maker requests a credit for a qualified referral, a different checker approves or rejects it. */
export type RewardRequest = components['schemas']['RewardRequest'];
export type RewardStatus = RewardRequest['status'];
export type RewardAudience = 'all' | 'clients' | 'drivers';
export type RewardCommand = components['schemas']['ConfirmedVersion'];
export type RewardFields = Pick<components['schemas']['RewardCreate'], 'programme_version_id' | 'amount' | 'evidence_ids'>;

const id = z.string().regex(/^[0-9]{1,18}$/), integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), version = integer.positive(), date = z.iso.datetime({ offset: true });
const evidenceId = z.string().regex(/^account:[1-9][0-9]{0,17}:v[1-9][0-9]{0,9}$/);
export const rewardStatuses = ['pending', 'approved', 'rejected', 'credited', 'reversed'] as const;
export const rewardRequestSchema: z.ZodType<RewardRequest> = z.object({
  id, version, created_at: date, updated_at: date, created_by: id.nullable(), updated_by: id.nullable(),
  referral_id: id, referral_reference: z.string().min(1).max(100), referrer: z.object({ id: z.string().max(100), display_name: z.string().max(200) }),
  programme_version_id: id, amount: z.object({ currency: z.literal('TZS'), amount_minor: integer }), status: z.enum(rewardStatuses),
  requested_by: id, approved_by: id.nullable(), request_hash: z.union([z.string().regex(/^[a-f0-9]{64}$/), z.literal('')]), ledger_entry_id: id.nullable(),
  reason: z.string().max(2000).nullable(), evidence_ids: z.array(evidenceId).max(2), review_reason: z.string().max(2000).nullable(), reviewed_at: date.nullable(),
  integrity_valid: z.boolean(), source_current: z.boolean(), blockers: z.array(z.string().max(100)), can_approve: z.boolean(), can_reject: z.boolean(),
}).superRefine((value, ctx) => {
  // A credit is only ever shown with its ledger entry, and only a pending request can be decided.
  if (['credited', 'reversed'].includes(value.status) && value.ledger_entry_id === null) ctx.addIssue({ code: 'custom', message: 'A credited reward needs its ledger entry.' });
  if (value.status !== 'pending' && (value.can_approve || value.can_reject)) ctx.addIssue({ code: 'custom', message: 'Only a pending request can be decided.' });
  if (value.can_approve && (!value.integrity_valid || !value.source_current || value.blockers.length > 0)) ctx.addIssue({ code: 'custom', message: 'Approval needs current, intact evidence.' });
});
const pagination = z.object({ page: version, last_page: version, per_page: version.max(100), total: integer });
const meta = z.object({ server_time: date, request_id: z.string() });
const single = z.object({ data: rewardRequestSchema, meta });

function parse<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success) throw new StaffAuthError(0, 'unavailable'); return result.data; }
const base = '/api/v1/admin/console';
export const rewardKeys = { all: ['referrals', 'rewards'] as const, list: (status: string, audience: string, page: number) => ['referrals', 'rewards', 'list', status, audience, page] as const, detail: (rewardId: string) => ['referrals', 'rewards', 'detail', rewardId] as const };

export async function loadRewardRequests(status: RewardStatus | 'all', audience: RewardAudience, page: number, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(page), audience });
  if (status !== 'all') query.set('status', status);
  return parse(z.object({ data: z.array(rewardRequestSchema), meta: meta.extend({ pagination }) }), await staffRequest(`${base}/reward-requests?${query.toString()}`, undefined, signal));
}
export async function loadRewardRequest(rewardId: string, signal?: AbortSignal) {
  return parse(single, await staffRequest(`${base}/reward-requests/${encodeURIComponent(rewardId)}`, undefined, signal)).data;
}
export async function requestReward(referralId: string, fields: RewardFields, command: RewardCommand, key: string) {
  return parse(single, await staffRequest(`${base}/referrals/${encodeURIComponent(referralId)}/reward-requests`, { version: command.version, confirmed: command.confirmed, reason: command.reason, programme_version_id: fields.programme_version_id, amount: fields.amount, evidence_ids: fields.evidence_ids }, undefined, false, key)).data;
}
export async function reviewReward(reward: RewardRequest, decision: 'approve' | 'reject', command: RewardCommand, key: string) {
  if (!reward.request_hash) throw new StaffAuthError(409, 'request_evidence_changed');
  return parse(single, await staffRequest(`${base}/reward-requests/${encodeURIComponent(reward.id)}/review`, { version: command.version, confirmed: command.confirmed, reason: command.reason, decision, request_hash: reward.request_hash }, undefined, false, key)).data;
}
