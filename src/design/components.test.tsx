import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StaffAuthError } from '../api/staff-auth';
import { StaffAuthority } from '../app/StaffAuthority';
import { ConfirmDialog, MaskedField, type ConfirmedCommand } from './components';
import { ConfirmCancelled } from './confirm-failure';
import { LoadingState } from './States';

describe('controlled actions', () => {
  it('allows an optional owner note only for an explicitly eligible administrative dialog', async () => {
    const user = userEvent.setup(); const handler = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(<StaffAuthority.Provider value={true}><ConfirmDialog reasonOptional title="Publish programme" version={1} currentVersion={1} canConfirm onConfirm={handler} onCancel={vi.fn()}/></StaffAuthority.Provider>);
    await user.click(screen.getByRole('button', { name: 'Confirm' })); expect(handler).not.toHaveBeenCalled();
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
    expect(handler.mock.calls[0]?.[0]).toMatchObject({ reason: '', confirmed: true });
    handler.mockClear();
    rerender(<StaffAuthority.Provider value={true}><ConfirmDialog title="Approve refund" version={1} currentVersion={1} canConfirm onConfirm={handler} onCancel={vi.fn()}/></StaffAuthority.Provider>);
    await user.click(screen.getByRole('button', { name: 'Confirm' })); expect(handler).not.toHaveBeenCalled();
    rerender(<StaffAuthority.Provider value={false}><ConfirmDialog reasonOptional title="Publish programme" version={1} currentVersion={1} canConfirm onConfirm={handler} onCancel={vi.fn()}/></StaffAuthority.Provider>);
    await user.click(screen.getByRole('button', { name: 'Confirm' })); expect(handler).not.toHaveBeenCalled();
  });
  it('requires six trimmed reason characters, not ten', async () => {
    const user = userEvent.setup(); const handler = vi.fn().mockResolvedValue(undefined);
    render(<ConfirmDialog title="Review" version={1} currentVersion={1} canConfirm onConfirm={handler} onCancel={vi.fn()}/>);
    await user.type(screen.getByRole('textbox'), 'Reset');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(handler).not.toHaveBeenCalled();
    await user.clear(screen.getByRole('textbox'));
    await user.type(screen.getByRole('textbox'), 'Access');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(handler).toHaveBeenCalledWith(expect.objectContaining({ reason: 'Access', confirmed: true })));
  });
  it('blocks stale versions and permission loss', async () => {
    const handler = vi.fn();
    const { rerender } = render(<ConfirmDialog title="Review" version={3} currentVersion={4} canConfirm onConfirm={handler} onCancel={vi.fn()}/>);
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    rerender(<ConfirmDialog title="Review" version={4} currentVersion={4} canConfirm={false} onConfirm={handler} onCancel={vi.fn()}/>);
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(handler).not.toHaveBeenCalled();
  });
  it('requires a reason, explicit confirmation and reuses idempotency on an unchanged retry', async () => {
    const user = userEvent.setup();
    const handler = vi.fn<(command: ConfirmedCommand) => Promise<void>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    render(<ConfirmDialog title="Review" version={3} currentVersion={3} canConfirm onConfirm={handler} onCancel={vi.fn()}/>);
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(handler).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox'), 'Verified fictional evidence');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('alert')).toHaveTextContent('Action was not confirmed');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(handler).toHaveBeenCalledTimes(2));
    expect(handler.mock.calls[0]?.[0]).toMatchObject({ version: 3, reason: 'Verified fictional evidence', confirmed: true });
    expect(handler.mock.calls[0]?.[0].idempotencyKey).toBe(handler.mock.calls[1]?.[0].idempotencyKey);
  });
  it.each([
    [new StaffAuthError(0, 'unavailable'), 'did not get a clear answer', null],
    [new StaffAuthError(401, 'unauthenticated'), 'session has ended', null],
    [new StaffAuthError(403, 'request_failed'), 'access does not allow this', 'Error 403'],
    [new StaffAuthError(409, 'version_conflict'), 'changed since you opened it', 'Error 409'],
    [new StaffAuthError(409, 'invalid_transition'), 'does not allow this action', 'Error 409 · invalid_transition'],
    [new StaffAuthError(422, 'invalid:grace_days,new_code'), 'grace days, new code', 'Error 422'],
    [new StaffAuthError(429, 'request_failed'), 'Too many attempts', 'Error 429'],
    [new StaffAuthError(503, 'request_failed'), 'server had a problem', 'Error 503'],
  ])('says why a confirmed command failed: %s', async (error, reason, reference) => {
    const user = userEvent.setup();
    render(<ConfirmDialog title="Review" version={1} currentVersion={1} canConfirm onConfirm={vi.fn().mockRejectedValue(error)} onCancel={vi.fn()}/>);
    await user.type(screen.getByRole('textbox'), 'Verified fictional evidence');
    await user.click(screen.getByRole('checkbox')); await user.click(screen.getByRole('button', { name: 'Confirm' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(reason);
    if (reference) expect(alert).toHaveTextContent(`(${reference})`); else expect(alert).not.toHaveTextContent('Error');
  });
  it('stays quiet and keeps the reason when the password step is cancelled', async () => {
    const user = userEvent.setup(); const handler = vi.fn().mockRejectedValue(new ConfirmCancelled());
    render(<ConfirmDialog title="Review" version={1} currentVersion={1} canConfirm onConfirm={handler} onCancel={vi.fn()}/>);
    await user.type(screen.getByRole('textbox'), 'Verified fictional evidence');
    await user.click(screen.getByRole('checkbox')); await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(handler).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Verified fictional evidence');
  });
  it('keeps a pending confirmed command open and its inputs immutable', async () => {
    const user = userEvent.setup(); const cancel = vi.fn(); let resolve!: () => void;
    const handler = vi.fn(() => new Promise<void>(done => { resolve = done; }));
    render(<ConfirmDialog title="Review" version={1} currentVersion={1} canConfirm reasonLimit={500} onCancel={cancel} onConfirm={handler}/>);
    await user.type(screen.getByRole('textbox'), 'Review the captured document');
    await user.click(screen.getByRole('checkbox')); await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(handler).toHaveBeenCalledOnce());
    expect(screen.getByRole('textbox')).toBeDisabled(); expect(screen.getByRole('checkbox')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true })); expect(cancel).not.toHaveBeenCalled();
    resolve(); await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled());
  });
  it('keeps sensitive fields masked with no permission', () => {
    render(<MaskedField label="Contact" maskedValue="+255 *** *** 014" version={1} currentVersion={1}/>);
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByText('+255 *** *** 014')).toBeVisible();
  });
  it('keeps the previous timestamp visible while loading without fabricated table rows', () => {
    render(<LoadingState previousTimestamp="09:40 EAT"/>);
    expect(screen.getByRole('status')).toHaveTextContent('09:40 EAT');
    expect(screen.queryByRole('row')).not.toBeInTheDocument();
  });
});
