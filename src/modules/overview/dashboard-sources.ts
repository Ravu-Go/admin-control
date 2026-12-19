import { useQuery } from '@tanstack/react-query';
import { loadSos } from '../../api/sos';
import { loadTrips } from '../../api/trips';
import { loadSupport } from '../../api/support';
import { loadCases } from '../../api/verification';
import { loadPayments } from '../../api/payments';
import { loadRewardRequests } from '../../api/rewards';
import { loadReferrals } from '../../api/referrals';
import { loadPartners, loadShops, loadRedemptions } from '../../api/partners';
import type { SourceKey } from './dashboards';

/** One record a dashboard list shows, linking to its own review screen. */
export type DashboardRow = { id: string; title: string; detail: string; at: string; href: string };
export type SourceResult = { counts: Record<string, number>; rows: DashboardRow[] };

const path = (base: string, id: string) => `${base}/${encodeURIComponent(id)}`;
const humanise = (value: string) => value.replace(/_/g, ' ');

/** Page one of each queue; counts come from the list's own totals, never from the five rows shown. */
const loaders: Record<SourceKey, (signal: AbortSignal) => Promise<SourceResult>> = {
  sos: async signal => { const r = await loadSos('open', 1, signal);
    return { counts: { open: r.meta.open_count, unassigned: r.meta.unassigned_count }, rows: r.data.map(item => ({ id: item.id, title: item.person.display_name, detail: humanise(item.status), at: item.received_at, href: path('/sos', item.id) })) }; },
  trips: async signal => { const r = await loadTrips('live', 1, '', signal);
    return { counts: { active: r.meta.active_count, awaiting: r.meta.awaiting_assignment_count }, rows: [] }; },
  support: async signal => { const r = await loadSupport({ page: 1, view: 'all' }, signal);
    return { counts: { total: r.meta.total, ...r.meta.counts }, rows: r.data.map(item => ({ id: item.id, title: item.reference, detail: `${humanise(item.category)} · ${item.member_label}`, at: item.created_at, href: path('/support', item.id) })) }; },
  supportUnassigned: async signal => { const r = await loadSupport({ page: 1, view: 'unassigned' }, signal);
    return { counts: { total: r.meta.total }, rows: r.data.map(item => ({ id: item.id, title: item.reference, detail: `${humanise(item.category)} · ${item.member_label}`, at: item.created_at, href: path('/support', item.id) })) }; },
  verification: async signal => { const r = await loadCases({ page: 1, filter: 'all', reason: '' }, signal);
    return { counts: { total: r.meta.pagination.total }, rows: r.data.map(item => ({ id: item.id, title: item.display_name, detail: item.documents.map(doc => humanise(doc.kind)).join(', '), at: item.created_at, href: path('/verification', item.id) })) }; },
  verificationOverdue: async signal => { const r = await loadCases({ page: 1, filter: 'overdue', reason: '' }, signal); return { counts: { total: r.meta.pagination.total }, rows: [] }; },
  verificationMine: async signal => { const r = await loadCases({ page: 1, filter: 'mine', reason: '' }, signal); return { counts: { total: r.meta.pagination.total }, rows: [] }; },
  payments: async signal => { const r = await loadPayments({ view: 'unreconciled' }, 1, signal);
    return { counts: { total: r.meta.pagination.total, awaiting: r.meta.awaiting_provider_count, exceptions: r.meta.exception_count, unknown: r.meta.unknown_capture_count },
      rows: r.data.map(item => ({ id: item.id, title: item.reference, detail: `${item.account.display_name} · ${humanise(item.reconciliation)}`, at: item.created_at, href: path('/payments', item.id) })) }; },
  refundRequests: async signal => { const r = await loadPayments({ view: 'refund_requests' }, 1, signal); return { counts: { total: r.meta.pagination.total }, rows: [] }; },
  rewardsPending: async signal => { const r = await loadRewardRequests('pending', 'all', 1, signal);
    return { counts: { total: r.meta.pagination.total }, rows: r.data.map(item => ({ id: item.id, title: item.referrer.display_name, detail: item.referral_reference, at: item.created_at, href: path('/referrals/rewards', item.id) })) }; },
  referrals: async signal => { const r = await loadReferrals('all', 'all', 1, signal);
    return { counts: { review: r.meta.summary.review_required, awaiting: r.meta.summary.awaiting_qualification, confirmed: r.meta.summary.confirmed_rewards, invitations: r.meta.summary.invitations }, rows: [] }; },
  partnersPending: async signal => { const r = await loadPartners({ page: 1, status: 'pending' }, signal);
    return { counts: { total: r.meta.pagination.total }, rows: r.data.map(item => ({ id: item.id, title: item.name, detail: item.category, at: item.created_at, href: path('/partners', item.id) })) }; },
  shopsPending: async signal => { const r = await loadShops({ page: 1, status: 'pending' }, signal);
    return { counts: { total: r.meta.pagination.total }, rows: r.data.map(item => ({ id: item.id, title: item.name, detail: `${item.business_category} · ${item.area_code}`, at: item.created_at, href: path('/partners/shops', item.id) })) }; },
  redemptionsPending: async signal => { const r = await loadRedemptions({ page: 1, status: 'pending' }, signal);
    return { counts: { total: r.meta.pagination.total }, rows: r.data.map(item => ({ id: item.id, title: item.partner_name, detail: item.member.label, at: item.created_at, href: path('/partners/redemptions', item.id) })) }; },
  redemptionsDisputed: async signal => { const r = await loadRedemptions({ page: 1, status: 'disputed' }, signal); return { counts: { total: r.meta.pagination.total }, rows: [] }; },
};

export function useDashboardSource(source: SourceKey, enabled: boolean) {
  return useQuery({ queryKey: ['dashboard', source], queryFn: ({ signal }) => loaders[source](signal), enabled, retry: false,
    refetchInterval: source === 'sos' || source === 'trips' ? 15_000 : 60_000, refetchOnWindowFocus: true });
}
