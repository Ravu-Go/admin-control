import { beforeEach, expect, it, vi } from 'vitest';
import { StaffAuthError } from '../api/staff-auth';
import { loadAccount } from '../api/accounts';
import { loadTrip } from '../api/trips';
import { loadSosDetail } from '../api/sos';
import { loadPayment, loadPayments } from '../api/payments';
import { loadPartners, loadShops, loadOffers } from '../api/partners';
import { searchConsole } from './GlobalSearch';

vi.mock('../api/accounts', () => ({ loadAccount: vi.fn() }));
vi.mock('../api/trips', () => ({ loadTrip: vi.fn() }));
vi.mock('../api/sos', () => ({ loadSosDetail: vi.fn() }));
vi.mock('../api/payments', () => ({ loadPayment: vi.fn(), loadPayments: vi.fn() }));
vi.mock('../api/referrals', () => ({ loadReferral: vi.fn() }));
vi.mock('../api/verification', () => ({ loadCase: vi.fn() }));
vi.mock('../api/partners', () => ({ loadPartners: vi.fn(), loadShops: vi.fn(), loadOffers: vi.fn() }));
const text = (en: string) => en;
beforeEach(() => vi.clearAllMocks());

it('looks an ID up only where the role may open records, and skips missing or out-of-scope ones', async () => {
  vi.mocked(loadTrip).mockResolvedValue({ data: { id: '402', status: 'in_progress' } } as never);
  vi.mocked(loadAccount).mockRejectedValue(new StaffAuthError(404, 'not_found'));
  vi.mocked(loadSosDetail).mockRejectedValue(new StaffAuthError(403, 'forbidden'));
  const hits = await searchConsole('402', ['trips.read', 'accounts.read', 'sos.read'], text);
  expect(hits).toEqual([{ key: '/trips/402', group: 'records', label: 'Trip #402', detail: 'in progress', to: '/trips/402' }]);
  expect(loadPayment).not.toHaveBeenCalled();
  expect(loadPartners).not.toHaveBeenCalled();
});

it('searches names and payment references, never record IDs, for text', async () => {
  vi.mocked(loadPartners).mockResolvedValue({ data: [{ id: '7', name: 'Example Café', category: 'Restaurants' }] } as never);
  vi.mocked(loadShops).mockResolvedValue({ data: [] } as never);
  vi.mocked(loadOffers).mockResolvedValue({ data: [] } as never);
  vi.mocked(loadPayments).mockResolvedValue({ data: [{ id: '9', reference: 'RAVU-PAY-1', status: 'captured' }] } as never);
  const hits = await searchConsole('RAVU-PAY', ['marketplace.read', 'payments.read'], text);
  expect(hits.map(hit => hit.to)).toEqual(['/partners/7', '/payments/9']);
  expect(loadPayments).toHaveBeenCalledWith({ view: 'all', q: 'RAVU-PAY' }, 1, undefined);
  expect(loadTrip).not.toHaveBeenCalled();
  expect(await searchConsole('é', ['marketplace.read'], text)).toEqual([]);
});

it('ends the session on expiry and reports other failures only when nothing was found', async () => {
  vi.mocked(loadTrip).mockRejectedValue(new StaffAuthError(401, 'expired'));
  await expect(searchConsole('5', ['trips.read'], text)).rejects.toMatchObject({ status: 401 });
  vi.mocked(loadTrip).mockRejectedValue(new StaffAuthError(0, 'unavailable'));
  await expect(searchConsole('5', ['trips.read'], text)).rejects.toMatchObject({ status: 0 });
});
