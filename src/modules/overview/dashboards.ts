import type { StaffBootstrap } from '../../api/staff-auth';

type Permission = StaffBootstrap['permissions'][number];
type Copy = { en: string; sw: string };

/** Queue counts the role dashboards read. Each source is one list request the staff member can already make. */
export type SourceKey = 'sos' | 'trips' | 'support' | 'supportUnassigned' | 'verification' | 'verificationOverdue' | 'verificationMine'
  | 'payments' | 'refundRequests' | 'rewardsPending' | 'referrals' | 'partnersPending' | 'shopsPending' | 'redemptionsPending' | 'redemptionsDisputed';

/** The permission each source's list endpoint requires. */
export const sourcePermission: Record<SourceKey, Permission> = {
  sos: 'sos.read', trips: 'trips.read', support: 'support.read', supportUnassigned: 'support.read',
  verification: 'verification.read', verificationOverdue: 'verification.read', verificationMine: 'verification.read',
  payments: 'payments.read', refundRequests: 'payments.read', rewardsPending: 'referrals.read', referrals: 'referrals.read',
  partnersPending: 'marketplace.read', shopsPending: 'marketplace.read', redemptionsPending: 'marketplace.read', redemptionsDisputed: 'marketplace.read',
};

export type Tile = { source: SourceKey; count: string; label: Copy; detail: Copy; href: string; icon: string; tone?: 'urgent' | 'watch' };
export type Dashboard = {
  key: DashboardKey; title: Copy; description: Copy;
  /** Holding this grant marks a staff member as working this role (see the approved role defaults in Ravu-API). */
  signature: Permission;
  tiles: Tile[];
  list: { source: SourceKey; title: Copy; description: Copy; href: string; empty: Copy };
  /** Screens this role works in; each shows only when the viewer can open it. */
  shortcuts: { label: Copy; href: string; icon: string; permission: Permission }[];
};
export type DashboardKey = 'sos' | 'support' | 'verification' | 'finance' | 'marketplace' | 'rewards';

const t = (en: string, sw: string): Copy => ({ en, sw });

export const dashboards: Dashboard[] = [
  {
    key: 'sos', signature: 'sos.respond', title: t('SOS & trips', 'SOS na safari'),
    description: t('Live safety incidents, trips in progress and escalated support.', 'Matukio ya usalama, safari zinazoendelea na mashauri yaliyopandishwa.'),
    tiles: [
      { source: 'sos', count: 'open', label: t('Open SOS incidents', 'Matukio ya SOS yaliyo wazi'), detail: t('Received, acknowledged or escalated', 'Yaliyopokelewa, kukubaliwa au kupandishwa'), href: '/sos', icon: 'alert', tone: 'urgent' },
      { source: 'sos', count: 'unassigned', label: t('Unassigned SOS', 'SOS bila mhudumu'), detail: t('Waiting for a responder', 'Yanasubiri mhudumu'), href: '/sos?filter=unassigned', icon: 'alert', tone: 'urgent' },
      { source: 'trips', count: 'active', label: t('Live trips', 'Safari za sasa'), detail: t('Trips in progress now', 'Safari zinazoendelea sasa'), href: '/trips', icon: 'trips' },
      { source: 'trips', count: 'awaiting', label: t('Awaiting a driver', 'Zinasubiri dereva'), detail: t('Requested, no driver assigned yet', 'Zimeombwa, bado hazina dereva'), href: '/trips', icon: 'trips', tone: 'watch' },
      { source: 'support', count: 'escalated', label: t('Escalated support cases', 'Mashauri yaliyopandishwa'), detail: t('Need a senior response', 'Yanahitaji mwitikio wa juu'), href: '/support?view=escalated', icon: 'support', tone: 'watch' },
    ],
    list: { source: 'sos', title: t('Open incidents', 'Matukio yaliyo wazi'), description: t('Newest first · refreshes every 15 seconds', 'Mapya kwanza · yanasasishwa kila sekunde 15'), href: '/sos', empty: t('No open SOS incidents', 'Hakuna matukio ya SOS yaliyo wazi') },
    shortcuts: [{ label: t('SOS incidents', 'Matukio ya SOS'), href: '/sos', icon: 'alert', permission: 'sos.read' }, { label: t('Trips and dispatch', 'Safari na ugawaji'), href: '/trips', icon: 'trips', permission: 'trips.read' }, { label: t('Trip exceptions', 'Safari zenye hitilafu'), href: '/trips?filter=exceptions', icon: 'trips', permission: 'trips.read' }, { label: t('Support inbox', 'Kikasha cha msaada'), href: '/support', icon: 'support', permission: 'support.read' }, { label: t('Accounts', 'Akaunti'), href: '/accounts', icon: 'account', permission: 'accounts.read' }],
  },
  {
    key: 'support', signature: 'support.manage', title: t('Support', 'Usaidizi'),
    description: t('Your inbox, cases waiting for an owner and member requests to follow up.', 'Kikasha chako, mashauri yasiyo na mhudumu na maombi ya wanachama ya kufuatilia.'),
    tiles: [
      { source: 'support', count: 'open', label: t('Open cases', 'Mashauri yaliyo wazi'), detail: t('Not yet assigned or answered', 'Bado hayajakabidhiwa wala kujibiwa'), href: '/support', icon: 'support', tone: 'watch' },
      { source: 'supportUnassigned', count: 'total', label: t('Unassigned', 'Bila mhudumu'), detail: t('No agent owns these yet', 'Hakuna afisa anayeyamiliki'), href: '/support?view=unassigned', icon: 'support', tone: 'urgent' },
      { source: 'support', count: 'assigned', label: t('Assigned', 'Yaliyokabidhiwa'), detail: t('Being worked by an agent', 'Yanashughulikiwa na afisa'), href: '/support?view=mine', icon: 'account' },
      { source: 'support', count: 'escalated', label: t('Escalated', 'Yaliyopandishwa'), detail: t('Waiting on a senior response', 'Yanasubiri mwitikio wa juu'), href: '/support?view=escalated', icon: 'alert' },
      { source: 'refundRequests', count: 'total', label: t('Refund requests', 'Maombi ya kurejesha fedha'), detail: t('Payments with a refund request', 'Malipo yenye ombi la kurejesha'), href: '/payments?view=refund_requests', icon: 'wallet' },
    ],
    list: { source: 'supportUnassigned', title: t('Waiting for an agent', 'Yanasubiri afisa'), description: t('Unassigned cases · newest first', 'Mashauri bila mhudumu · mapya kwanza'), href: '/support?view=unassigned', empty: t('Every case has an owner', 'Kila shauri lina mhudumu') },
    shortcuts: [{ label: t('Support inbox', 'Kikasha cha msaada'), href: '/support', icon: 'support', permission: 'support.read' }, { label: t('Assigned to me', 'Niliyopewa'), href: '/support?view=mine', icon: 'account', permission: 'support.read' }, { label: t('Accounts', 'Akaunti'), href: '/accounts', icon: 'account', permission: 'accounts.read' }, { label: t('Trips', 'Safari'), href: '/trips', icon: 'trips', permission: 'trips.read' }, { label: t('Payments', 'Malipo'), href: '/payments', icon: 'wallet', permission: 'payments.read' }, { label: t('Refer and earn', 'Alika upate'), href: '/referrals', icon: 'gift', permission: 'referrals.read' }],
  },
  {
    key: 'verification', signature: 'verification.review', title: t('Verification', 'Uthibitishaji'),
    description: t('Driver and partner documents waiting for a review decision.', 'Hati za madereva na washirika zinazosubiri uamuzi wa ukaguzi.'),
    tiles: [
      { source: 'verification', count: 'total', label: t('Cases in the queue', 'Mashauri kwenye foleni'), detail: t('Open review records', 'Rekodi za ukaguzi zilizo wazi'), href: '/verification', icon: 'shield' },
      { source: 'verificationOverdue', count: 'total', label: t('Past the review target', 'Zimepita muda wa ukaguzi'), detail: t('Older than the verification SLA', 'Zimezidi muda uliowekwa'), href: '/verification?filter=overdue', icon: 'alert', tone: 'urgent' },
      { source: 'verificationMine', count: 'total', label: t('Assigned to me', 'Nilizopewa'), detail: t('Cases you have claimed', 'Mashauri uliyochukua'), href: '/verification?filter=mine', icon: 'account' },
    ],
    list: { source: 'verification', title: t('Next in the queue', 'Zinazofuata kwenye foleni'), description: t('Oldest first', 'Za zamani kwanza'), href: '/verification', empty: t('The verification queue is clear', 'Foleni ya uthibitishaji iko wazi') },
    shortcuts: [{ label: t('Verification queue', 'Foleni ya uthibitishaji'), href: '/verification', icon: 'shield', permission: 'verification.read' }, { label: t('My cases', 'Mashauri yangu'), href: '/verification?filter=mine', icon: 'account', permission: 'verification.read' }, { label: t('Accounts', 'Akaunti'), href: '/accounts', icon: 'account', permission: 'accounts.read' }],
  },
  {
    key: 'finance', signature: 'payments.reconcile', title: t('Finance', 'Fedha'),
    description: t('Membership payments to reconcile, refunds and reward requests.', 'Malipo ya uanachama ya kuoanisha, marejesho na maombi ya zawadi.'),
    tiles: [
      { source: 'payments', count: 'awaiting', label: t('Awaiting the provider', 'Yanasubiri mtoa huduma'), detail: t('No final provider result yet', 'Bado hakuna jibu la mwisho'), href: '/payments?view=unreconciled', icon: 'wallet', tone: 'watch' },
      { source: 'payments', count: 'exceptions', label: t('Reconciliation exceptions', 'Hitilafu za uoanishaji'), detail: t('Provider and ledger disagree', 'Mtoa huduma na leja hazilingani'), href: '/payments?view=unreconciled', icon: 'alert', tone: 'urgent' },
      { source: 'payments', count: 'unknown', label: t('Unknown captures', 'Makato yasiyojulikana'), detail: t('Captured amount not yet confirmed', 'Kiasi kilichokatwa bado hakijathibitishwa'), href: '/payments?view=unreconciled', icon: 'wallet' },
      { source: 'refundRequests', count: 'total', label: t('Refund requests', 'Maombi ya kurejesha fedha'), detail: t('Payments with a refund request', 'Malipo yenye ombi la kurejesha'), href: '/payments?view=refund_requests', icon: 'wallet' },
      { source: 'rewardsPending', count: 'total', label: t('Reward requests pending', 'Maombi ya zawadi yanayosubiri'), detail: t('Waiting for an independent approver', 'Yanasubiri mwidhinishaji huru'), href: '/referrals?view=rewards', icon: 'gift' },
    ],
    list: { source: 'payments', title: t('Payments to reconcile', 'Malipo ya kuoanisha'), description: t('Unreconciled · newest first', 'Hayajaoanishwa · mapya kwanza'), href: '/payments?view=unreconciled', empty: t('Every payment is reconciled', 'Malipo yote yameoanishwa') },
    shortcuts: [{ label: t('Payments', 'Malipo'), href: '/payments', icon: 'wallet', permission: 'payments.read' }, { label: t('Failed payments', 'Malipo yaliyoshindikana'), href: '/payments?view=failed', icon: 'wallet', permission: 'payments.read' }, { label: t('Memberships', 'Uanachama'), href: '/memberships', icon: 'doc', permission: 'memberships.read' }, { label: t('Reward ledger', 'Leja ya zawadi'), href: '/referrals?view=ledger', icon: 'gift', permission: 'referrals.read' }, { label: t('Reports', 'Ripoti'), href: '/reports', icon: 'chart', permission: 'reports.read' }],
  },
  {
    key: 'marketplace', signature: 'marketplace.manage', title: t('Marketplace', 'Soko'),
    description: t('Partner listings, shops and offer redemptions waiting for review.', 'Uorodheshaji wa washirika, maduka na matumizi ya ofa yanayosubiri ukaguzi.'),
    tiles: [
      { source: 'partnersPending', count: 'total', label: t('Partners awaiting review', 'Washirika wanaosubiri ukaguzi'), detail: t('Listings submitted for approval', 'Uorodheshaji uliowasilishwa'), href: '/partners?view=onboarding', icon: 'market', tone: 'watch' },
      { source: 'shopsPending', count: 'total', label: t('Shops awaiting review', 'Maduka yanayosubiri ukaguzi'), detail: t('Registered from the partner app', 'Yaliyosajiliwa kupitia programu ya washirika'), href: '/partners?view=shops', icon: 'market', tone: 'watch' },
      { source: 'redemptionsPending', count: 'total', label: t('Redemptions to confirm', 'Matumizi ya kuthibitisha'), detail: t('Claimed savings awaiting review', 'Akiba iliyodaiwa inasubiri ukaguzi'), href: '/partners?view=redemptions', icon: 'gift' },
      { source: 'redemptionsDisputed', count: 'total', label: t('Disputed redemptions', 'Matumizi yanayobishaniwa'), detail: t('A member or partner disagrees', 'Mwanachama au mshirika hakubaliani'), href: '/partners?view=redemptions', icon: 'alert', tone: 'urgent' },
    ],
    list: { source: 'shopsPending', title: t('Shops awaiting review', 'Maduka yanayosubiri ukaguzi'), description: t('Newest first', 'Mapya kwanza'), href: '/partners?view=shops', empty: t('No shops are waiting', 'Hakuna duka linalosubiri') },
    shortcuts: [{ label: t('Partners', 'Washirika'), href: '/partners', icon: 'market', permission: 'marketplace.read' }, { label: t('Offers', 'Ofa'), href: '/partners?view=offers', icon: 'gift', permission: 'marketplace.read' }, { label: t('Categories', 'Makundi'), href: '/partners?view=categories', icon: 'market', permission: 'marketplace.read' }, { label: t('Services', 'Huduma'), href: '/services', icon: 'settings', permission: 'services.read' }],
  },
  {
    key: 'rewards', signature: 'rewards.approve', title: t('Rewards', 'Zawadi'),
    description: t('Referral rewards to approve and referrals flagged for review.', 'Zawadi za rufaa za kuidhinisha na rufaa zilizowekwa alama kwa ukaguzi.'),
    tiles: [
      { source: 'rewardsPending', count: 'total', label: t('Reward requests pending', 'Maombi ya zawadi yanayosubiri'), detail: t('Waiting for your decision', 'Yanasubiri uamuzi wako'), href: '/referrals?view=rewards', icon: 'gift', tone: 'watch' },
      { source: 'referrals', count: 'review', label: t('Referrals needing review', 'Rufaa zinazohitaji ukaguzi'), detail: t('Doubtful qualification', 'Ustahiki wenye shaka'), href: '/referrals?view=needs_review', icon: 'shield', tone: 'urgent' },
      { source: 'referrals', count: 'awaiting', label: t('Awaiting qualification', 'Zinasubiri kustahiki'), detail: t('Invitee has not completed a trip or payment', 'Aliyealikwa bado hajakamilisha safari au malipo'), href: '/referrals', icon: 'account' },
      { source: 'referrals', count: 'confirmed', label: t('Confirmed rewards', 'Zawadi zilizothibitishwa'), detail: t('Qualified under published terms', 'Zimestahiki kwa masharti yaliyochapishwa'), href: '/referrals?view=ledger', icon: 'gift' },
    ],
    list: { source: 'rewardsPending', title: t('Requests to decide', 'Maombi ya kuamua'), description: t('Pending reward requests', 'Maombi ya zawadi yanayosubiri'), href: '/referrals?view=rewards', empty: t('No reward requests are waiting', 'Hakuna ombi la zawadi linalosubiri') },
    shortcuts: [{ label: t('Reward requests', 'Maombi ya zawadi'), href: '/referrals?view=rewards', icon: 'gift', permission: 'referrals.read' }, { label: t('Needs review', 'Zinahitaji ukaguzi'), href: '/referrals?view=needs_review', icon: 'shield', permission: 'referrals.read' }, { label: t('Reward ledger', 'Leja ya zawadi'), href: '/referrals?view=ledger', icon: 'doc', permission: 'referrals.read' }],
  },
];

/** "My dashboard" adds one row of the most urgent counts across every queue the viewer can open. */
export const attentionTiles: Tile[] = [
  dashboards[0]!.tiles[0]!, dashboards[2]!.tiles[1]!, { ...dashboards[1]!.tiles[1]!, label: t('Unassigned support cases', 'Mashauri ya msaada bila mhudumu') }, dashboards[3]!.tiles[1]!,
  dashboards[3]!.tiles[3]!, dashboards[5]!.tiles[0]!, dashboards[4]!.tiles[0]!,
];

export const canSee = (permissions: readonly Permission[], tile: Pick<Tile, 'source'>) => permissions.includes(sourcePermission[tile.source]);

export type DashboardChoice = { kind: 'overview' } | { kind: 'role'; dashboard: Dashboard };

/**
 * Which dashboards a staff member gets. Roles are database records (custom roles exist), so the
 * choice follows grants: the full overview needs overview.read; a role dashboard needs its signature grant.
 */
export function availableDashboards(permissions: readonly Permission[], superAdmin: boolean): DashboardChoice[] {
  const roles = dashboards.filter(item => superAdmin || permissions.includes(item.signature)).map(dashboard => ({ kind: 'role' as const, dashboard }));
  return [...(superAdmin || permissions.includes('overview.read') ? [{ kind: 'overview' as const }] : []), ...roles];
}

/** Everyone but the super administrator gets one page: the overview, or the dashboard of their role. */
export function homeDashboard(permissions: readonly Permission[], superAdmin: boolean): { kind: 'overview' } | { kind: 'roles'; dashboards: Dashboard[] } {
  const choices = availableDashboards(permissions, superAdmin);
  if (choices[0]?.kind === 'overview') return { kind: 'overview' };
  // A custom role spanning several areas sees each area's section on one page.
  return { kind: 'roles', dashboards: choices.flatMap(choice => choice.kind === 'role' ? [choice.dashboard] : []) };
}
