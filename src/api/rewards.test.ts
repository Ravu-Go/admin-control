import { beforeEach, expect, it, vi } from 'vitest';
import { staffRequest } from './staff-auth';
import { loadRewardRequests, requestReward, reviewReward, rewardRequestSchema, type RewardRequest } from './rewards';
vi.mock('./staff-auth', async original => ({ ...await original<typeof import('./staff-auth')>(), staffRequest: vi.fn() }));
beforeEach(() => vi.mocked(staffRequest).mockReset());

const fixtureReward: RewardRequest = { id: '4', version: 1, created_at: '2026-12-18T09:00:00Z', updated_at: '2026-12-18T09:00:00Z', created_by: '7', updated_by: '7', referral_id: '12', referral_reference: 'REF-12', referrer: { id: '30', display_name: 'Fictional R.' }, programme_version_id: '3', amount: { currency: 'TZS', amount_minor: 500000 }, status: 'pending', requested_by: '7', approved_by: null, request_hash: 'b'.repeat(64), ledger_entry_id: null, reason: 'Fictional qualification evidence reviewed', evidence_ids: ['account:30:v2', 'account:31:v1'], review_reason: null, reviewed_at: null, integrity_valid: true, source_current: true, blockers: [], can_approve: true, can_reject: true };
const meta = { server_time: '2026-12-18T09:00:00Z', request_id: 'fixture' };

it('sends the bound programme, amount and evidence with the retry key outside the body', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: fixtureReward, meta });
  const fields = { programme_version_id: '3', amount: { amount_minor: 500000, currency: 'TZS' as const }, evidence_ids: ['account:30:v2', 'account:31:v1'] };
  await requestReward('12', fields, { version: 5, confirmed: true, reason: 'Fictional qualification evidence reviewed' }, 'request-key');
  expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/referrals/12/reward-requests', { ...fields, version: 5, confirmed: true, reason: 'Fictional qualification evidence reviewed' }, undefined, false, 'request-key');
});
it('review sends the exact request hash and never an amount', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { ...fixtureReward, status: 'credited', ledger_entry_id: '9', approved_by: '8', can_approve: false, can_reject: false }, meta });
  await reviewReward(fixtureReward, 'approve', { version: 1, confirmed: true, reason: 'Fictional independent approval' }, 'review-key');
  expect(vi.mocked(staffRequest).mock.calls[0]?.[1]).toEqual({ version: 1, confirmed: true, reason: 'Fictional independent approval', decision: 'approve', request_hash: 'b'.repeat(64) });
});
it('refuses unbound legacy requests before sending anything', async () => {
  await expect(reviewReward({ ...fixtureReward, request_hash: '' }, 'approve', { version: 1, confirmed: true, reason: 'Fictional independent approval' }, 'review-key')).rejects.toMatchObject({ status: 409 });
  expect(staffRequest).not.toHaveBeenCalled();
});
it('rejects inconsistent claims: a credit without a ledger entry or an approvable stale request', () => {
  expect(rewardRequestSchema.safeParse({ ...fixtureReward, status: 'credited', can_approve: false, can_reject: false }).success).toBe(false);
  expect(rewardRequestSchema.safeParse({ ...fixtureReward, source_current: false }).success).toBe(false);
  expect(rewardRequestSchema.safeParse({ ...fixtureReward, status: 'rejected' }).success).toBe(false);
  expect(rewardRequestSchema.safeParse(fixtureReward).success).toBe(true);
});
it('lists with only the supported filters', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: [fixtureReward], meta: { ...meta, pagination: { page: 1, last_page: 1, per_page: 25, total: 1 } } });
  await loadRewardRequests('pending', 'drivers', 2);
  expect(vi.mocked(staffRequest).mock.calls[0]?.[0]).toBe('/api/v1/admin/console/reward-requests?page=2&audience=drivers&status=pending');
  await loadRewardRequests('all', 'all', 1);
  expect(vi.mocked(staffRequest).mock.calls[1]?.[0]).toBe('/api/v1/admin/console/reward-requests?page=1&audience=all');
});
