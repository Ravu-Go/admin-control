import { describe, expect, it } from 'vitest';
import { StaffAuthError } from '../../api/staff-auth';
import { offerActionFailure } from './ProtectedOfferAction';

const text = (en: string) => en;

describe('offerActionFailure', () => {
  it('names the reason instead of one generic message', () => {
    expect(offerActionFailure(new StaffAuthError(409, 'version_conflict'), text)).toMatch(/changed since the page loaded/);
    expect(offerActionFailure(new StaffAuthError(422, 'discount_code_taken'), text)).toMatch(/already uses this discount code/);
    expect(offerActionFailure(new StaffAuthError(403, 'step_up_required'), text)).toMatch(/password check expired/);
    expect(offerActionFailure(new StaffAuthError(422, 'validation_failed'), text)).toMatch(/did not accept these details/);
    expect(offerActionFailure(new StaffAuthError(500, 'request_failed'), text)).toMatch(/nothing was saved/);
    expect(offerActionFailure(new StaffAuthError(409, 'offer_already_listed'), text)).toMatch(/already listed this offer/);
    expect(offerActionFailure(new StaffAuthError(409, 'stale'), text)).toMatch(/changed while you were confirming/);
    expect(offerActionFailure(new StaffAuthError(422, 'invalid:fields.discount_code'), text)).toMatch(/already uses this discount code/);
    expect(offerActionFailure(new StaffAuthError(422, 'invalid:reason,version'), text)).toMatch(/refused these details: reason, version/);
  });
});
