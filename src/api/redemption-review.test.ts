import { beforeEach, expect, it, vi } from 'vitest';
import { loadRedemption, decideRedemption, readRedemptionReceipt, type RedemptionReview } from './redemption-review';
import { staffRequest } from './staff-auth';
vi.mock('./staff-auth', async () => { const original = await vi.importActual<typeof import('./staff-auth')>('./staff-auth'); return { ...original, staffRequest: vi.fn() }; });
beforeEach(() => vi.mocked(staffRequest).mockReset());
const row = { id: '81', request_hash: 'a'.repeat(64), evidence: { mime: 'image/png' } } as RedemptionReview;
const command = { version: 3, confirmed: true as const, reason: 'Fictional receipt independently reviewed', idempotencyKey: 'fictional-decision-key' };
it('refuses incomplete or money-moving review responses', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { id: '81', can_confirm: true }, meta: { server_time: new Date().toISOString(), money_moved: true } });
  await expect(loadRedemption('81')).rejects.toThrow();
});
it('binds a decision to the opened hash and receipt view, sending no caller secrets or approval flags', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: {} });
  await expect(decideRedemption(row, 'confirmed', 'fictional-view', { ...command, password: 'not-a-wire-field', owner_approval: true } as typeof command)).rejects.toThrow();
  expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/redemptions/81/review', { version: 3, confirmed: true, reason: command.reason, request_hash: row.request_hash, decision: 'confirmed', evidence_view_id: 'fictional-view' }, undefined, false, command.idempotencyKey);
});
it('refuses an unexpected receipt MIME type and oversized receipt', async () => {
  vi.mocked(staffRequest).mockResolvedValueOnce(new Blob(['unsafe'], { type: 'text/html' }));
  await expect(readRedemptionReceipt(row, command)).rejects.toThrow();
  vi.mocked(staffRequest).mockResolvedValueOnce(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }));
  await expect(readRedemptionReceipt(row, command)).rejects.toThrow();
});
it('uses fresh private-access keys and view identifiers rather than replaying a receipt body', async () => {
  vi.mocked(staffRequest).mockResolvedValue(new Blob(['fixture'], { type: 'image/png' }));
  const first = await readRedemptionReceipt(row, command), second = await readRedemptionReceipt(row, command);
  expect(first.viewId).not.toBe(second.viewId);
  expect(vi.mocked(staffRequest).mock.calls[0]![4]).not.toBe(vi.mocked(staffRequest).mock.calls[1]![4]);
});

it('passes the page-lifetime cancellation signal to private receipt requests', async () => {
  vi.mocked(staffRequest).mockResolvedValue(new Blob(['fixture'], { type: 'image/png' }));
  const controller = new AbortController(); await readRedemptionReceipt(row, command, controller.signal);
  expect(vi.mocked(staffRequest).mock.calls[0]![2]).toBe(controller.signal);
});
