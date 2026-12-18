import { beforeEach, expect, it, vi } from 'vitest';
import { staffRequest } from './staff-auth';
import { decideRefund, downloadPaymentReceipt, isPayoutReference, proposeRefund, recordRefundPayout, refundReviewSchema, type RefundRecord } from './refunds';
vi.mock('./staff-auth', async original => ({ ...await original<typeof import('./staff-auth')>(), staffRequest: vi.fn() }));
beforeEach(() => vi.mocked(staffRequest).mockReset());
const review = { full_annual_only: true as const, execution_available: false, entitlements_changed: false as const, blockers: [], can_request: false, can_approve: false, can_reject: false, request: null };
const refund: RefundRecord = { id: '2', version: 3, status: 'pending', requested_by: '7', reviewed_by: null, amount_minor: 35000000, currency: 'TZS', request_hash: 'a'.repeat(64), evidence_ids: ['callback:1'], reason: 'Fictional duplicate annual payment', internal_note: 'Fictional source evidence reviewed', review_reason: null, integrity_valid: true, source_current: true, created_at: '2026-12-02T09:00:00Z', updated_at: '2026-12-02T09:00:00Z', reviewed_at: null, payout: null };
it('sends bound proposal fields and revision explicitly, with the retry key outside the body', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { payment_version: 4, refund: review } });
  const fields = { amount: { amount_minor: 35000000, currency: 'TZS' as const }, evidence_ids: ['callback:1'], internal_note: 'Fictional paid period reviewed' };
  await proposeRefund('1', fields, { version: 3, confirmed: true, reason: 'Fictional duplicate annual payment' }, 'fixture-key', 2);
  expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/payments/1/refund-requests', { ...fields, version: 3, refund_version: 2, confirmed: true, reason: 'Fictional duplicate annual payment' }, undefined, false, 'fixture-key');
});
it('review includes the exact requested hash and never chooses an amount or execution flag', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { payment_version: 4, refund: review } });
  await decideRefund(refund, 'approve', { version: 3, confirmed: true, reason: 'Fictional independent approval' }, 'review-key');
  expect(vi.mocked(staffRequest).mock.calls[0]?.[1]).toEqual({ version: 3, confirmed: true, reason: 'Fictional independent approval', decision: 'approve', request_hash: 'a'.repeat(64) });
});
it('refuses legacy unbound approvals and payouts with an unrecognised method', async () => {
  await expect(decideRefund({ ...refund, request_hash: null }, 'approve', { version: 3, confirmed: true, reason: 'Fictional independent approval' }, 'review-key')).rejects.toMatchObject({ status: 409 });
  expect(staffRequest).not.toHaveBeenCalled(); expect(refundReviewSchema.safeParse({ ...review, execution_available: true }).success).toBe(true);
  const payout = { method: 'cash', reference: 'MPESA-1234', paid_at: '2026-12-03T09:00:00Z', recorded_by: '8', recorded_at: '2026-12-03T09:05:00Z' };
  expect(refundReviewSchema.safeParse({ ...review, request: { ...refund, status: 'completed', payout } }).success).toBe(false);
  expect(refundReviewSchema.safeParse({ ...review, request: { ...refund, status: 'completed', payout: { ...payout, method: 'mobile_money' } } }).success).toBe(true);
});
it('records a manual payout with the payout fields and refund version only', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { payment_version: 5, refund: review } });
  await recordRefundPayout({ ...refund, status: 'approved', version: 4 }, { payout_method: 'mobile_money', payout_reference: 'MPESA-1234', paid_at: '2026-12-03T09:00:00.000Z' }, { version: 4, confirmed: true, reason: 'Fictional payout made by finance' }, 'payout-key');
  expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/refunds/2/execution', { version: 4, confirmed: true, reason: 'Fictional payout made by finance', payout_method: 'mobile_money', payout_reference: 'MPESA-1234', paid_at: '2026-12-03T09:00:00.000Z' }, undefined, false, 'payout-key');
  expect(isPayoutReference('MPESA-1234')).toBe(true); expect(isPayoutReference('bad ref')).toBe(false); expect(isPayoutReference('ab')).toBe(false);
});
it('receipt download rejects public URLs and accepts only an authenticated blob', async () => {
  vi.mocked(staffRequest).mockResolvedValue('https://public.example.test/receipt'); await expect(downloadPaymentReceipt('2')).rejects.toMatchObject({ status: 0 });
  const value = new Blob(['SIMULATED receipt'], { type: 'text/plain' }); vi.mocked(staffRequest).mockResolvedValue(value); expect(await downloadPaymentReceipt('2')).toBe(value); expect(vi.mocked(staffRequest).mock.calls.at(-1)?.at(-1)).toBe('receipt');
});
