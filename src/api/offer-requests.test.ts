import { beforeEach, expect, it, vi } from 'vitest';
import { declineOfferRequest, proposeOfferRequest, type OfferRequest } from './offer-governance';
import { staffRequest } from './staff-auth';
vi.mock('./staff-auth', async () => { const original = await vi.importActual<typeof import('./staff-auth')>('./staff-auth'); return { ...original, staffRequest: vi.fn() }; });
beforeEach(() => vi.mocked(staffRequest).mockReset());

const request: OfferRequest = {
  id: '12', version: 1, status: 'submitted', shop_id: '4', shop_name: 'Fictional Stationery', requested_by: '9',
  title: { en: 'Ten percent off accessories', sw: 'Punguzo la asilimia kumi' }, audience: 'all', discount_percent: 10, discount_code: 'FICTD10',
  starts_at: '2026-12-12T00:00:00+03:00', ends_at: '2026-12-16T00:00:00+03:00', partner: { id: '3', name: 'Fictional Stationery', version: 5 }, draft_id: null,
};
const command = { version: 1, confirmed: true as const, reason: 'Fictional owner publishes the partner request', idempotencyKey: 'fictional-request-key' };
const proposal = {
  id: '40', partner_id: '3', version: 4, status: 'published', requested_by: '1', reviewed_by: '1', request_hash: 'b'.repeat(64), source_current: true, missing_fields: [],
  fields: { title: request.title, terms: { en: 'Fictional terms', sw: 'Masharti ya mfano' }, audience: 'all', eligible_plans: [], redemption_limit: 5, starts_at: request.starts_at, ends_at: request.ends_at },
  language_reviews: [{ language: 'en', status: 'approved', reviewed_by: '1' }, { language: 'sw', status: 'approved', reviewed_by: '1' }],
  can_edit: false, can_review_copy: false, can_submit: false, can_review: false, can_approve: false, can_publish: false, publication: { id: '77', version: 1, status: 'published' },
};
const meta = { server_time: '2026-12-11T22:00:00Z', savings_changed: false };

it('asks the API to publish a partner request in one step only when told to', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { request: { ...request, version: 2, status: 'proposed', draft_id: '40' }, proposal, published: true }, meta });
  const result = await proposeOfferRequest(request, { id: '3', version: 5 }, true, command);
  expect(result.published).toBe(true);
  expect(result.proposal.publication?.id).toBe('77');
  expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/offer-requests/12/proposal',
    { version: 1, reason: command.reason, confirmed: true, partner_id: 3, partner_version: 5, publish: true }, undefined, false, command.idempotencyKey);

  vi.mocked(staffRequest).mockResolvedValue({ data: { request: { ...request, version: 2, status: 'proposed', draft_id: '40' }, proposal: { ...proposal, status: 'draft', publication: null } }, meta });
  const draft = await proposeOfferRequest(request, { id: '3', version: 5 }, false, command);
  expect(draft.published).toBe(false);
  expect(vi.mocked(staffRequest).mock.calls[1]![1]).not.toHaveProperty('publish');
});

it('declines a request with the reason and version it was opened at', async () => {
  vi.mocked(staffRequest).mockResolvedValue({ data: { request: { ...request, version: 2, status: 'declined' } }, meta });
  await expect(declineOfferRequest(request, command)).resolves.toMatchObject({ status: 'declined' });
  expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/offer-requests/12/decline', { version: 1, reason: command.reason, confirmed: true }, undefined, false, command.idempotencyKey);
});
