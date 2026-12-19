import { testOrigin } from './support/test-origin';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockStaffApi } from './support/staff-api';
import { overviewFixture } from './support/overview-fixture';
import type { components } from '../src/api/generated/admin';

type Permission = components['schemas']['Bootstrap']['permissions'][number];
const now = '2026-12-18T09:00:00Z';
const pagination = (total: number) => ({ page: 1, last_page: 1, per_page: 25, total });

/** Page one of each queue the role dashboards read, with fixed totals and no rows. */
async function queues(page: Page) {
  const requests: string[] = [];
  await page.route('https://staging-api.ravultd.com/api/v1/admin/console/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.replace('/api/v1/admin/console/', ''); const query = url.searchParams;
    const meta = (() => {
      if (path === 'overview') return null;
      if (path === 'sos') return { server_time: now, open_count: 3, unassigned_count: 1, pagination: pagination(3) };
      if (path === 'trips') return { server_time: now, active_count: 42, awaiting_assignment_count: 5, areas: [], pagination: pagination(42) };
      if (path === 'support/cases') return { server_time: now, request_id: null, money_moved: false, page: 1, last_page: 1, total: query.get('view') === 'unassigned' ? 4 : 19,
        counts: { open: 7, assigned: 6, escalated: 2, resolved: 3, closed: 1 }, areas: [], whatsapp_connected: false };
      if (path === 'verification/cases') return { server_time: now, pagination: pagination(({ overdue: 2, mine: 1 } as Record<string, number>)[query.get('filter') ?? ''] ?? 11) };
      if (path === 'payments') return { server_time: now, filters: { view: query.get('view') }, purpose_scope: 'annual_memberships', provider_lookup_available: false, captured_total_minor: 0,
        unknown_capture_count: 1, awaiting_provider_count: 8, exception_count: 2, areas: [], providers: [], pagination: pagination(query.get('view') === 'refund_requests' ? 3 : 10) };
      if (path === 'reward-requests') return { server_time: now, request_id: 'fixture', pagination: pagination(6) };
      if (path === 'referrals') return { server_time: now, writes_available: false, pagination: pagination(0), summary: { invitations: 40, awaiting_qualification: 12, confirmed_rewards: 9, review_required: 4 },
        filters: { view: 'all', audience: 'all' }, counts_scope: 'permitted_referrals_for_audience' };
      if (['partners', 'shops', 'redemptions'].includes(path)) return { server_time: now, pagination: pagination(path === 'redemptions' ? (query.get('status') === 'disputed' ? 1 : 5) : path === 'shops' ? 2 : 3) };
      return undefined;
    })();
    if (meta === undefined) return route.fallback();
    requests.push(path);
    const body = meta === null ? { data: overviewFixture(), meta: { server_time: now, request_id: 'fixture-overview' } } : { data: [], meta };
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true' }, body: JSON.stringify(body) });
  });
  return requests;
}

const finance: Permission[] = ['reports.read', 'accounts.read', 'memberships.read', 'payments.read', 'payments.reconcile', 'refunds.request', 'referrals.read', 'rewards.request', 'marketplace.read', 'exports.create'];
const tile = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) });

test('a finance officer opens the Finance dashboard with live queue counts and no switcher', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['overview'], permissions: finance });
  const requests = await queues(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible();
  await expect(tile(page, 'Awaiting the provider')).toContainText('8');
  await expect(tile(page, 'Reconciliation exceptions')).toContainText('2');
  await expect(tile(page, 'Refund requests')).toContainText('3');
  await expect(tile(page, 'Reward requests pending')).toContainText('6');
  await expect(tile(page, 'Reward requests pending')).toHaveAttribute('href', '/referrals?view=rewards');
  await expect(page.getByText('Every payment is reconciled')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Choose a dashboard' })).toHaveCount(0);
  // Only the queues finance can open are read; no overview, SOS or support requests.
  expect(requests.some(path => ['overview', 'sos', 'support/cases', 'verification/cases'].includes(path))).toBe(false);
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(result.violations.filter(value => value.impact === 'serious' || value.impact === 'critical')).toEqual([]);
});

test('a reviewer opens the Verification dashboard in Swahili too', async ({ page }) => {
  await mockStaffApi(page, { authenticated: true, enabledFeatures: ['overview'], permissions: ['accounts.read', 'pii.disclose', 'verification.read', 'verification.review'] });
  await queues(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Verification' })).toBeVisible();
  await expect(tile(page, 'Cases in the queue')).toContainText('11');
  await expect(tile(page, 'Past the review target')).toContainText('2');
  await expect(tile(page, 'Assigned to me')).toContainText('1');
  await page.getByRole('button', { name: /Switch to Swahili/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Uthibitishaji' })).toBeVisible();
});

test('the super administrator keeps My dashboard and can switch to each role dashboard', async ({ page }) => {
  test.slow(); // Multiple routed dashboards and an accessibility scan.
  await mockStaffApi(page, { authenticated: true, superAdmin: true, enabledFeatures: ['overview'], permissions: ['overview.read', 'sos.read', 'sos.respond', 'trips.read', 'support.read', 'support.manage', 'verification.read', 'verification.review',
    'payments.read', 'payments.reconcile', 'referrals.read', 'rewards.approve', 'marketplace.read', 'marketplace.manage'] });
  await queues(page);
  await page.goto('/?period=30');
  const switcher = page.getByRole('navigation', { name: 'Choose a dashboard' });
  await expect(switcher).toBeVisible({ timeout: 15000 });
  await expect(switcher.getByRole('button')).toHaveText(['My dashboard', 'SOS & trips', 'Support', 'Verification', 'Finance', 'Marketplace', 'Rewards']);
  await expect(switcher.getByRole('button', { name: 'My dashboard' })).toHaveAttribute('aria-pressed', 'true');
  // My dashboard is the full overview plus a row of what needs attention.
  await expect(page.getByRole('heading', { name: 'User registrations', exact: true })).toBeVisible();
  const attention = page.getByRole('region', { name: 'Needs attention' });
  await expect(attention.getByRole('link', { name: /^Open SOS incidents/ })).toContainText('3');
  await expect(attention.getByRole('link', { name: /^Partners awaiting review/ })).toContainText('3');
  await expect(attention.getByRole('link', { name: /^Unassigned support cases/ })).toContainText('4');
  if (process.env.DASHBOARD_SHOTS) await page.screenshot({ path: `${process.env.DASHBOARD_SHOTS}/my-dashboard.png`, fullPage: true });

  await switcher.getByRole('button', { name: 'Support' }).click();
  await expect(page).toHaveURL(/\?dashboard=support$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Support' })).toBeVisible();
  await expect(tile(page, 'Unassigned')).toContainText('4');
  await expect(tile(page, 'Open cases')).toContainText('7');
  if (process.env.DASHBOARD_SHOTS) await page.screenshot({ path: `${process.env.DASHBOARD_SHOTS}/support.png`, fullPage: true });
  await switcher.getByRole('button', { name: 'Marketplace' }).click();
  await expect(tile(page, 'Disputed redemptions')).toContainText('1');
  await switcher.getByRole('button', { name: 'SOS & trips' }).click();
  await expect(tile(page, 'Live trips')).toContainText('42');
  if (process.env.DASHBOARD_SHOTS) await page.screenshot({ path: `${process.env.DASHBOARD_SHOTS}/sos.png`, fullPage: true });
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(result.violations.filter(value => value.impact === 'serious' || value.impact === 'critical')).toEqual([]);
  await switcher.getByRole('button', { name: 'My dashboard' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'User registrations', exact: true })).toBeVisible();
});
