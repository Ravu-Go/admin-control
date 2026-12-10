import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPartners, loadShops } from './partners';
import { staffRequest } from './staff-auth';

vi.mock('./staff-auth', async (original) => ({ ...(await original<typeof import('./staff-auth')>()), staffRequest: vi.fn() }));

const meta = { pagination: { page: 1, per_page: 25, total: 1, last_page: 1 }, server_time: '2026-12-02T08:00:00.000000Z' };
const metadata = { id: '1', version: 1, created_at: '2026-11-01T08:00:00.000000Z', updated_at: '2026-11-01T08:00:00.000000Z', created_by: null, updated_by: null };
const location = { id: '1', label: 'Main location', address: 'Kariakoo', area_code: null, phone_masked: null, latitude: -6.77, longitude: 39.24, is_primary: true,
  uses_business_tin: true, tin: null, uses_business_licence: true, business_licence_number: null, business_licence_expires_on: null };
const registration = { tin: null, business_licence_number: null, business_licence_expires_on: null, business_licence_document: null, locations: [location] };

beforeEach(() => vi.mocked(staffRequest).mockReset());

// Records created before TIN and licence became mandatory have none on file; they must still list so staff can complete them.
describe('legacy business records', () => {
  it('lists a partner that has no TIN or licence yet', async () => {
    vi.mocked(staffRequest).mockResolvedValue({ meta, data: [{ ...metadata, ...registration, shop: null, name: 'Old cafe', category: 'cafes', contact_masked: '+255 *** *** 111',
      address: 'Kariakoo', contact_verified: false, address_verified: false, consent_evidence_id: null, copy: null, status: 'draft',
      reviews: [{ language: 'en', status: 'not_reviewed', copy_hash: '', reviewer_id: null, reviewed_at: null }],
      policy_approval: { status: 'not_approved', request_hash: null, requested_by: null, approved_by: null, approved_at: null },
      publish_blockers: ['Add the business TIN before approval.'] }] });
    const page = await loadPartners({ page: 1 });
    expect(page.data[0]).toMatchObject({ tin: null, business_licence_number: null, business_licence_expires_on: null });
  });

  it('lists a merchant shop that has no TIN or licence yet', async () => {
    vi.mocked(staffRequest).mockResolvedValue({ meta, data: [{ ...metadata, ...registration, owner_id: '9', name: 'Old shop', business_category: 'retail',
      contact_masked: '+255 *** *** 333', address: 'Sinza', area_code: 'DSM-01', status: 'pending', consent_confirmed: false, review_reason: null, reviewed_at: null,
      approval_blockers: ['Add the business TIN before approval.'] }] });
    expect((await loadShops({ page: 1 })).data[0]!.tin).toBeNull();
  });
});
