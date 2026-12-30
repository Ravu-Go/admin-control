import { beforeEach, expect, it, vi } from 'vitest';
import { staffRequest } from './staff-auth';
import { loadPlans, remindMembership, saveProposal } from './memberships';
vi.mock('./staff-auth', async original => ({ ...await original<typeof import('./staff-auth')>(), staffRequest: vi.fn() }));
beforeEach(() => vi.mocked(staffRequest).mockReset());
it('rejects auto-debit and malformed commercial data instead of displaying a valid plan', async () => {
  const response = { data: [], meta: { server_time: '2026-12-02T09:00:00Z', auto_debit: true, billing_period: 'annual' } };
  vi.mocked(staffRequest).mockResolvedValue(response); await expect(loadPlans()).rejects.toMatchObject({ status: 0 });
});
it('sends the reminder key as a header argument and strips local confirmation metadata', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { id: '12', version: 2, notification_id: null, delivery: 'suppressed_by_preference' } });
  const command = { version: 1, reason: 'Fictional reviewed reminder', confirmed: true as const, idempotencyKey: 'fixture-safe-retry' };
  await remindMembership('12', command, command.idempotencyKey);
  expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/memberships/12/reminders', { version: 1, reason: command.reason, confirmed: true }, undefined, false, 'fixture-safe-retry');
});
it('creates a proposal without pretending a published plan version is a draft version', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { id: '4', version: 1, code: 'PRO', name: null, new_code: null, is_new: false, vehicle_types: ['motorcycle'], active: null, status: 'draft', requested_by: '7', reviewed_by: null, annual_price_minor: 35000000, currency: 'TZS', benefits: null, grace_days: null, request_hash: 'a'.repeat(64), outdated: false, created_at: '2026-12-02T09:00:00Z', updated_at: '2026-12-02T09:00:00Z' } });
  await saveProposal(null, { code: 'PRO', annual_price_minor: 35000000, benefits: null, grace_days: null, vehicle_types: ['motorcycle'] }, { version: 3, confirmed: true, reason: 'Fictional proposal reviewed' }, 'fictional-request-key');
  expect(vi.mocked(staffRequest).mock.calls[0]?.[1]).not.toHaveProperty('version');
});
