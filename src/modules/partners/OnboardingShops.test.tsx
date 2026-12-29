import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../app/i18n';
import { deleteShopPermanently, loadMerchantAccounts, loadPartners, loadShop, loadShops, type ConsoleShop } from '../../api/partners';
import { Onboarding } from './OffersPanels';
import { PartnersScreen } from './PartnersScreen';
import { ShopReviewScreen } from './ShopReview';

const session = vi.hoisted(() => ({ value: { is_super_admin: false, permissions: ['marketplace.read'] as string[] } }));
vi.mock('../../app/StaffSession', () => ({ useStaffSession: () => ({ clear: vi.fn(), session: session.value }) }));
// Step-up has its own tests; here it verifies straight away so the delete flow can be followed.
vi.mock('../../app/CriticalActionDialog', () => ({ CriticalActionDialog: ({ onVerified }: { onVerified: () => void }) => <button type="button" onClick={onVerified}>Verify step-up</button> }));
vi.mock('../../api/partners', () => ({ loadPartners: vi.fn(), loadShops: vi.fn(), loadMerchantAccounts: vi.fn(), deleteShopPermanently: vi.fn(), loadShop: vi.fn(), loadPartnerCategories: vi.fn(async () => []) }));

const shop = (overrides: Partial<ConsoleShop> = {}) => ({
  id: '41', version: 2, created_at: '2026-12-03T08:00:00Z', updated_at: '2026-12-03T08:00:00Z', created_by: null, updated_by: null,
  owner_id: '9', name: 'Chaijaba', business_category: 'Garage and repairs', contact_masked: '+255 *** *** 678', address: 'Fictional road', area_code: 'DAR',
  status: 'pending', consent_confirmed: true, review_reason: null, reviewed_at: null, tin: '123456789', business_licence_number: null,
  business_licence_expires_on: null, business_licence_document: null, locations: [], testing_approval: 'unavailable', approval_blockers: ['TIN already in use. Another business is already using this TIN number.'],
  ...overrides,
}) as ConsoleShop;
const page = <T,>(rows: T[]) => ({ data: rows, meta: { pagination: { page: 1, per_page: 25, total: rows.length, last_page: 1 }, server_time: '2026-12-11T08:00:00Z' } });

function wrap() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><Onboarding/></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadPartners).mockResolvedValue(page([]) as never);
  vi.mocked(loadShops).mockResolvedValue(page([shop()]) as never);
  vi.mocked(loadMerchantAccounts).mockResolvedValue(page([]) as never);
});

describe('Merchant shops awaiting review', () => {
  it('shows only Review shop to staff who are not super administrators', async () => {
    session.value = { is_super_admin: false, permissions: ['marketplace.read', 'marketplace.approve', 'access.manage', 'access.approve'] };
    wrap();
    expect(await screen.findByRole('link', { name: 'Review shop Chaijaba' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete permanently Chaijaba' })).not.toBeInTheDocument();
  });

  it('lets a super administrator delete a shop permanently after a named, reasoned confirmation', async () => {
    const user = userEvent.setup();
    session.value = { is_super_admin: true, permissions: ['marketplace.read', 'access.manage', 'access.approve'] };
    vi.mocked(deleteShopPermanently).mockResolvedValue({ deleted: true, records_kept: false });
    wrap();
    await user.click(await screen.findByRole('button', { name: 'Delete permanently Chaijaba' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Delete shop permanently · cannot be undone: Chaijaba');
    expect(dialog).toHaveTextContent('Orders, payments, refunds, reviews and offer history are kept under “Deleted shop”.');
    await user.type(within(dialog).getByRole('textbox'), 'Fictional duplicate registration.');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: /confirm/i }));
    await user.click(await screen.findByRole('button', { name: 'Verify step-up' }));
    await vi.waitFor(() => expect(deleteShopPermanently).toHaveBeenCalled());
    const [id, command, key] = vi.mocked(deleteShopPermanently).mock.calls[0]!;
    expect(id).toBe('41');
    expect(command).toEqual({ version: 2, reason: 'Fictional duplicate registration.', confirmed: true });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByRole('status')).toHaveTextContent('Chaijaba was deleted permanently.');
  });
});

describe('Partners in onboarding', () => {
  it('lists partners who signed up but have not registered a business, next to shops pending review', async () => {
    session.value = { is_super_admin: false, permissions: ['marketplace.read'] };
    vi.mocked(loadMerchantAccounts).mockResolvedValue(page([{ id: '77', display_name: 'Mama Ntilie', status: 'active', email_masked: 'm***@example.test',
      phone_masked: '+255 *** *** 601', phone_verified: true, created_at: '2026-12-10T08:00:00Z' }]) as never);
    wrap();
    const table = await screen.findByRole('region', { name: 'Partners with no business registered' });
    expect(table).toHaveTextContent('Mama Ntilie');
    expect(table).toHaveTextContent('+255 *** *** 601 · m***@example.test');
    expect(table).toHaveTextContent('Business not registered');
    expect(screen.getByRole('region', { name: 'Partners pending document review' })).toHaveTextContent('Chaijaba');
    expect(screen.getByText('2 partners')).toBeInTheDocument();
  });
});

describe('Any merchant shop', () => {
  function open(path: string) {
    return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[path]}><Routes>
      <Route path="/partners" element={<PartnersScreen/>}/><Route path="/partners/shops/:shopId" element={<ShopReviewScreen/>}/>
    </Routes></MemoryRouter></QueryClientProvider>);
  }
  const approved = () => shop({ status: 'approved', approval_blockers: [] });

  it('hides deletion from staff who are not super administrators', async () => {
    session.value = { is_super_admin: false, permissions: ['marketplace.read', 'marketplace.approve', 'access.manage', 'access.approve'] };
    vi.mocked(loadShops).mockResolvedValue(page([approved()]) as never);
    vi.mocked(loadShop).mockResolvedValue(approved());
    const list = open('/partners?view=shops');
    expect(await screen.findByRole('link', { name: 'Review shop Chaijaba' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete permanently Chaijaba' })).not.toBeInTheDocument();
    list.unmount();
    open('/partners/shops/41');
    expect(await screen.findByRole('heading', { name: /Chaijaba/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete permanently Chaijaba' })).not.toBeInTheDocument();
  });

  it('deletes an approved shop from its page and returns to the list with the outcome', async () => {
    const user = userEvent.setup();
    session.value = { is_super_admin: true, permissions: ['marketplace.read', 'access.manage', 'access.approve'] };
    vi.mocked(loadShops).mockResolvedValue(page([]) as never);
    vi.mocked(loadShop).mockResolvedValue(approved());
    vi.mocked(deleteShopPermanently).mockResolvedValue({ deleted: true, records_kept: true });
    open('/partners/shops/41');
    await user.click(await screen.findByRole('button', { name: 'Delete permanently Chaijaba' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Fictional business closed down.');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: /confirm/i }));
    await user.click(await screen.findByRole('button', { name: 'Verify step-up' }));
    expect(await screen.findByText(/Its orders, payments and offer history stay under “Deleted shop”/)).toBeInTheDocument();
  });
});
