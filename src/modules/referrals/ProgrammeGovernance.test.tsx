import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import '../../app/i18n';
import { ProgrammeGovernance } from './ProgrammeGovernance';
import { loadProgrammeDrafts, type ProgrammeDraft } from '../../api/programmes';
vi.mock('../../api/programmes', async original => ({ ...await original<typeof import('../../api/programmes')>(), loadProgrammeDrafts: vi.fn() }));
const session = { staff_id: '8', is_super_admin: false, permissions: ['referrals.read', 'programmes.manage', 'programmes.approve'], session_expires_at: new Date(Date.now() + 1800000).toISOString(), idle_expires_at: new Date(Date.now() + 600000).toISOString() };
vi.mock('../../app/StaffSession', () => ({ useStaffSession: () => ({ session, clear: vi.fn() }) }));
const pending: ProgrammeDraft = { id: '5', version: 2, revision: 3, status: 'pending', terms: { en: 'Fictional terms', sw: 'Masharti ya mfano' }, audience: 'all', qualification_rule: 'first_completed_ride', reward_type: 'credit', reward_amount_minor: 500000, benefit: { en: '', sw: '' }, max_rewards_per_referrer: 2, effective_at: '2027-01-01T09:00:00Z', ends_at: '2027-06-01T09:00:00Z', currency: 'TZS', requested_by: '7', reviewed_by: null, request_hash: 'a'.repeat(64), missing_terms: [], baseline_current: true, terms_status: 'not_approved', can_edit: false, can_submit: false, can_review: false, can_approve: false, can_publish: false, published_at: null };
const list = (rows: ProgrammeDraft[]) => ({ data: rows, meta: { server_time: new Date().toISOString(), reward_issuance_available: false as const, pagination: { page: 1, last_page: 1, per_page: 25, total: rows.length } } });
beforeEach(() => { vi.mocked(loadProgrammeDrafts).mockReset(); session.is_super_admin = false; });
function wrap(path: string) { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><ProgrammeGovernance/></MemoryRouter></QueryClientProvider>); return client; }

it('other staff save a draft and submit it for super admin approval, never publish it', async () => {
  vi.mocked(loadProgrammeDrafts).mockResolvedValue(list([]));
  const client = wrap('/referrals/programme');
  expect(await screen.findByRole('button', { name: 'Save draft' })).toBeInTheDocument();
  expect(screen.getByText('Publishing needs super admin approval')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Save and publish' })).not.toBeInTheDocument(); client.clear();
});
it('other staff see their submitted draft waiting, with no approve button', async () => {
  vi.mocked(loadProgrammeDrafts).mockResolvedValue(list([pending]));
  const client = wrap('/referrals/programme?draft=5');
  expect(await screen.findByText('Waiting for super admin approval')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Approve and publish' })).not.toBeInTheDocument();
  expect(screen.queryByText('Waiting for your approval')).not.toBeInTheDocument(); client.clear();
});
it('the super admin can save and publish a new draft in one step', async () => {
  session.is_super_admin = true;
  vi.mocked(loadProgrammeDrafts).mockResolvedValue(list([]));
  const client = wrap('/referrals/programme');
  expect(await screen.findByRole('button', { name: 'Save and publish' })).toBeInTheDocument();
  expect(screen.getByText('You publish directly')).toBeInTheDocument(); client.clear();
});
it('the super admin sees submitted drafts waiting and can approve and publish or reject them', async () => {
  session.is_super_admin = true;
  vi.mocked(loadProgrammeDrafts).mockResolvedValue(list([{ ...pending, can_review: true, can_approve: true, can_publish: true }]));
  const client = wrap('/referrals/programme?draft=5');
  expect(await screen.findByText('Waiting for your approval')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Approve and publish' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Reject draft' })).toBeEnabled(); client.clear();
});
