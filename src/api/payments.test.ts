import { beforeEach, expect, it, vi } from 'vitest';
import { staffRequest } from './staff-auth';
import { downloadPaymentLedger, exportPayments, loadPayments, reviewPayment } from './payments';
vi.mock('./staff-auth', async original => ({ ...await original<typeof import('./staff-auth')>(), staffRequest: vi.fn() }));
beforeEach(() => vi.mocked(staffRequest).mockReset());
it('rejects malformed financial reads instead of showing zero receipts', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: [], meta: { captured_total_minor: null } });
  await expect(loadPayments({ view: 'all' }, 1)).rejects.toMatchObject({ status: 0 });
});
it('review sends explicit versioned confirmation without local metadata', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: null });
  const command = { version: 3, reason: 'Fictional evidence review', confirmed: true as const, idempotencyKey: 'fixture-retry' };
  await expect(reviewPayment('12', command, command.idempotencyKey)).rejects.toMatchObject({ status: 0 });
  expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/payments/12/reconciliation', { version: 3, reason: command.reason, confirmed: true }, undefined, false, 'fixture-retry');
});
it('exports only the selected filters and retains the command key', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { id: '2', version: 1, row_count: 1, sha256: 'a'.repeat(64), status: 'ready', expires_at: '2026-12-02T09:00:00Z' } });
  const selection = { view: 'unreconciled' as const, area_code: 'DAR' };
  await exportPayments(selection, { version: 1, reason: 'Fictional scoped export', confirmed: true }, 'fixture-export');
  expect(vi.mocked(staffRequest).mock.calls[0]?.[1]).toEqual({ filters: selection, reason: 'Fictional scoped export', confirmed: true });
});
it('download requires an authenticated CSV blob instead of JSON or a public URL', async () => {
  vi.mocked(staffRequest).mockResolvedValue('https://public.example.test/ledger'); await expect(downloadPaymentLedger('2')).rejects.toMatchObject({ status: 0 });
  const blob = new Blob(['payment_id\n1\n'], { type: 'text/csv' }); vi.mocked(staffRequest).mockResolvedValue(blob); expect(await downloadPaymentLedger('2')).toBe(blob);
  expect(vi.mocked(staffRequest).mock.calls.at(-1)?.at(-1)).toBe('csv');
});
