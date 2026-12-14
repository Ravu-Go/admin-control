import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import '../../app/i18n';
import type { SuperAdministrator } from '../../api/staff-admin';
import { SuperAdminsPanel } from './SuperAdminsPanel';

const now = '2026-12-13T10:00:00Z';
const rows: SuperAdministrator[] = [
  { id: '1', version: 3, display_name: 'Fictional owner', email_masked: 'o***@example.test', status: 'active', mfa_enrolled: true, is_self: true, removable: false, created_at: now },
  { id: '2', version: 5, display_name: 'Fictional co-owner', email_masked: 'c***@example.test', status: 'active', mfa_enrolled: true, is_self: false, removable: true, created_at: now },
];
const api = vi.hoisted(() => ({ loadSuperAdministrators: vi.fn(), removeSuperAdministrator: vi.fn() }));
vi.mock('../../api/staff-admin', () => api);
vi.mock('../../app/StaffSession', () => ({ useStaffSession: () => ({ clear: vi.fn() }) }));

const show = (authorize = vi.fn((_context: string, run: () => Promise<void>) => run())) => {
  api.loadSuperAdministrators.mockResolvedValue(rows);
  api.removeSuperAdministrator.mockResolvedValue(undefined);
  render(<QueryClientProvider client={new QueryClient()}><SuperAdminsPanel authorize={authorize}/></QueryClientProvider>);
  return authorize;
};

describe('super admin management', () => {
  it('never offers to remove yourself', async () => {
    show();
    const self = (await screen.findByText(/Fictional owner/)).closest('tr');
    expect(self).not.toBeNull();
    expect(within(self as HTMLElement).getByText('You cannot remove yourself')).toBeInTheDocument();
    expect(within(self as HTMLElement).queryByRole('button')).toBeNull();
  });
  it('removes another super admin role after a named confirmation and step-up', async () => {
    const user = userEvent.setup();
    const authorize = show();
    const other = (await screen.findByText('Fictional co-owner')).closest('tr') as HTMLElement;
    await user.click(within(other).getByRole('button', { name: 'More actions Fictional co-owner' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove super admin role…' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove super admin role: Fictional co-owner' });
    await user.type(within(dialog).getByRole('textbox'), 'Fictional ownership change');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: /confirm/i }));
    expect(authorize).toHaveBeenCalledTimes(1);
    expect(api.removeSuperAdministrator).toHaveBeenCalledWith(rows[1], 'demote', 'Fictional ownership change', expect.any(String));
    expect(await screen.findByText(/Super admin role removed/)).toBeInTheDocument();
  });
});
