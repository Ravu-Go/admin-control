import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import '../../app/i18n';
import { RequestRewardPanel, RewardRequestRecord } from './RewardApprovals';
import { loadRewardRequest, requestReward, reviewReward, type RewardRequest } from '../../api/rewards';
import type { Programme } from '../../api/referrals';
vi.mock('../../api/rewards', async original => ({ ...await original<typeof import('../../api/rewards')>(), loadRewardRequest: vi.fn(), reviewReward: vi.fn(), requestReward: vi.fn() }));
const session = { staff_id: '8', permissions: ['referrals.read', 'rewards.approve', 'rewards.request'], session_expires_at: new Date(Date.now() + 1800000).toISOString(), idle_expires_at: new Date(Date.now() + 600000).toISOString() };
vi.mock('../../app/StaffSession', () => ({ useStaffSession: () => ({ session, clear: vi.fn() }) }));
const reward: RewardRequest = { id: '4', version: 1, created_at: '2026-12-18T09:00:00Z', updated_at: '2026-12-18T09:00:00Z', created_by: '7', updated_by: '7', referral_id: '12', referral_reference: 'REF-12', referrer: { id: '30', display_name: 'Fictional R.' }, programme_version_id: '3', amount: { currency: 'TZS', amount_minor: 500000 }, status: 'pending', requested_by: '7', approved_by: null, request_hash: 'b'.repeat(64), ledger_entry_id: null, reason: 'Fictional qualification evidence reviewed', evidence_ids: ['account:30:v2', 'account:31:v1'], review_reason: null, reviewed_at: null, integrity_valid: true, source_current: true, blockers: [], can_approve: true, can_reject: true };
const programme: Programme = { id: '3', version: 2, revision: 1, recorded_status: 'published', terms_status: 'approved', reward_amount_minor: 500000, eligibility: 'first_completed_ride', max_rewards_per_referrer: 5, expiry: '2027-12-18T09:00:00Z', currency: 'TZS', publication_available: false };
beforeEach(() => { vi.mocked(loadRewardRequest).mockReset(); vi.mocked(reviewReward).mockReset(); vi.mocked(requestReward).mockReset(); session.staff_id = '8'; });
function wrap(node: React.ReactNode, path = '/referrals/rewards/4') { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Routes><Route path="/referrals/rewards/:rewardId" element={node}/><Route path="*" element={node}/></Routes></MemoryRouter></QueryClientProvider>); return client; }

it('shows the bound amount and safeguards, and sends nothing before protected confirmation', async () => {
  vi.mocked(loadRewardRequest).mockResolvedValue(structuredClone(reward));
  const client = wrap(<RewardRequestRecord/>);
  expect(await screen.findByText('A credit is not a cash payout.')).toBeInTheDocument();
  expect(screen.getByText(/TSh|TZS/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Approve and credit…' }));
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
  expect(reviewReward).not.toHaveBeenCalled(); client.clear();
});
it('a requester cannot decide their own request and a stale request cannot be approved', async () => {
  session.staff_id = '7';
  vi.mocked(loadRewardRequest).mockResolvedValue({ ...structuredClone(reward), can_approve: false, can_reject: false });
  const client = wrap(<RewardRequestRecord/>);
  expect(await screen.findByText(/You requested this reward/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Approve and credit…' })).not.toBeInTheDocument(); client.clear();
});
it('blocks approval when the source changed but still allows rejection', async () => {
  vi.mocked(loadRewardRequest).mockResolvedValue({ ...structuredClone(reward), source_current: false, can_approve: false });
  const client = wrap(<RewardRequestRecord/>);
  expect(await screen.findByText(/Approval is blocked/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Approve and credit…' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Reject request…' })).toBeEnabled(); client.clear();
});
it('request panel uses the approved programme amount and opens a protected confirmation', async () => {
  const client = wrap(<RequestRewardPanel referralId="12" referralVersion={5} qualified rewardStatus="not_requested" evidence={[{ id: 'account:30:v2', account_id: '30' }, { id: 'account:31:v1', account_id: '31' }]} programmes={[programme]}/>, '/referrals/12');
  const panel = screen.getByRole('heading', { name: 'Request reward' }).closest('section') ?? document.body;
  expect(within(panel as HTMLElement).getByText(/Amount from the approved terms/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Request reward…' }));
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
  expect(requestReward).not.toHaveBeenCalled(); client.clear();
});
it('request panel explains why an unqualified referral cannot be rewarded', () => {
  const client = wrap(<RequestRewardPanel referralId="12" referralVersion={5} qualified={false} rewardStatus="not_requested" evidence={[]} programmes={[programme]}/>, '/referrals/12');
  expect(screen.getByText(/once this referral is confirmed as qualified/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Request reward…' })).not.toBeInTheDocument(); client.clear();
});
