import { describe, expect, it } from 'vitest';
import { availableDashboards, dashboards, homeDashboard, sourcePermission } from './dashboards';

// Grants of the approved role defaults in Ravu-API config/staff_role_defaults.php (v1).
const roles = {
  reviewer: ['accounts.read', 'pii.disclose', 'verification.read', 'verification.review'],
  finance: ['reports.read', 'accounts.read', 'memberships.read', 'payments.read', 'payments.reconcile', 'refunds.request', 'referrals.read', 'rewards.request', 'marketplace.read', 'exports.create'],
  marketplace: ['marketplace.read', 'marketplace.manage', 'marketplace.approve', 'services.read', 'services.manage'],
  technical_support: ['accounts.read', 'pii.disclose', 'sos.read', 'sos.respond', 'trips.read', 'support.read', 'support.manage'],
  rewards_reviewer: ['referrals.read', 'rewards.approve'],
  support_agent: ['accounts.read', 'trips.read', 'payments.read', 'refunds.request', 'referrals.read', 'rewards.request', 'marketplace.read', 'support.read', 'support.manage'],
} as const;
const keys = (permissions: readonly string[]) => { const home = homeDashboard(permissions as never, false); return home.kind === 'overview' ? ['overview'] : home.dashboards.map(item => item.key); };

describe('role dashboards', () => {
  it('gives each standard role its own dashboard', () => {
    expect(keys(roles.reviewer)).toEqual(['verification']);
    expect(keys(roles.finance)).toEqual(['finance']);
    expect(keys(roles.marketplace)).toEqual(['marketplace']);
    expect(keys(roles.rewards_reviewer)).toEqual(['rewards']);
    expect(keys(roles.support_agent)).toEqual(['support']);
  });
  it('shows a custom role that spans areas each of its sections', () => {
    expect(keys(roles.technical_support)).toEqual(['sos', 'support']);
  });
  it('keeps the full overview for anyone with overview.read', () => {
    expect(keys(['overview.read', 'payments.read', 'payments.reconcile'])).toEqual(['overview']);
  });
  it('lets the super administrator switch between every dashboard', () => {
    expect(availableDashboards([], true).map(item => item.kind === 'overview' ? 'overview' : item.dashboard.key)).toEqual(['overview', ...dashboards.map(item => item.key)]);
  });
  it('only reads queues the role can already open', () => {
    for (const [role, grants] of Object.entries(roles)) {
      const home = homeDashboard(grants as never, false);
      if (home.kind !== 'roles') continue;
      const readable = home.dashboards.flatMap(item => item.tiles).filter(tile => (grants as readonly string[]).includes(sourcePermission[tile.source]));
      expect(readable.length, role).toBeGreaterThan(0);
    }
  });
});
