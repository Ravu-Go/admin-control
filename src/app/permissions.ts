import type { StaffBootstrap } from '../api/staff-auth';

type Permission = StaffBootstrap['permissions'][number];
/** A label never grants access. These keys come from the generated API contract. */
export const routePermissions: Record<string, readonly Permission[]> = {
  '/administration/access': ['access.read'],
  '/administration/settings': ['settings.read'],
  '/administration/audit': ['audit.read'],
  // Home is open to every signed-in staff member: it shows the overview or the dashboard for their grants.
  '/': [], '/accounts': ['accounts.read'], '/verification': ['verification.read'],
  '/sos': ['sos.read'], '/trips': ['trips.read'], '/memberships': ['memberships.read'],
  '/payments': ['payments.read'], '/referrals': ['referrals.read'], '/partners': ['marketplace.read'],
  '/services': ['services.read'], '/support': ['support.read'], '/notifications': [],
  '/reports': ['reports.read'], '/administration': ['access.read', 'audit.read', 'settings.read', 'integrations.read'],
};
export function canOpenRoute(permissions: readonly Permission[], path: string): boolean {
  const required = routePermissions[path];
  // An empty list means every signed-in staff member (home and the personal Notification Center).
  if (required?.length === 0) return true;
  return required?.some(permission => permissions.includes(permission)) ?? false;
}
