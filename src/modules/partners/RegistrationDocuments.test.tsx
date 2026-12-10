import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import '../../app/i18n';
import { loadRegistrationDocuments, readRegistrationDocument, type RegistrationDocuments as DocumentResponse } from '../../api/partner-documents';
import { reauthenticateStaff, StaffAuthError } from '../../api/staff-auth';
import { RegistrationDocuments } from './RegistrationDocuments';
const auth = vi.hoisted(() => ({ permissions: ['marketplace.read', 'pii.disclose'], clear: vi.fn() }));
vi.mock('../../app/StaffSession', () => ({ useStaffSession: () => ({ session: { staff_id: '1', permissions: auth.permissions }, clear: auth.clear }) }));
vi.mock('../../api/partner-documents', () => ({ loadRegistrationDocuments: vi.fn(), readRegistrationDocument: vi.fn() }));
vi.mock('../../api/staff-auth', async original => ({ ...await original<typeof import('../../api/staff-auth')>(), reauthenticateStaff: vi.fn() }));
const blob = new Blob(['IMAGE'], { type: 'image/png' });
const data = (): DocumentResponse => ({ data: [{ id: '91', version: 2, type: 'tin_certificate', location_id: null, location_label: null, mime: 'image/png', size: 5, uploaded_at: '2026-12-01T08:00:00Z', available: true }],
  meta: { record_version: 3, business_version: 4, server_time: '2026-12-01T08:00:00Z', request_id: null } });
const node = (version = 3) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RegistrationDocuments kind="shops" recordId="7" version={version}/></QueryClientProvider>;
beforeEach(() => {
  vi.clearAllMocks(); auth.permissions = ['marketplace.read', 'pii.disclose'];
  vi.mocked(loadRegistrationDocuments).mockResolvedValue(data()); vi.mocked(readRegistrationDocument).mockResolvedValue(blob);
  vi.mocked(reauthenticateStaff).mockResolvedValue({ action: 'pii.disclose', expires_at: '2026-12-01T08:05:00Z' });
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:private-document'), revokeObjectURL: vi.fn() }));
});
async function enterProof() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Purpose for opening documents · audited'), 'TEST manual review');
  await user.type(screen.getByLabelText('Current password'), 'Test-Password1234!');
  return user;
}
it('opens actual uploaded bytes in the page after a fresh proof, without popup navigation, and revokes the view on close', async () => {
  const popup = vi.spyOn(window, 'open'); render(node()); const user = await enterProof();
  await user.click(screen.getByRole('button', { name: 'Open TIN certificate' }));
  expect(await screen.findByRole('img', { name: 'TIN certificate' })).toHaveAttribute('src', 'blob:private-document');
  expect(popup).not.toHaveBeenCalled();
  expect(reauthenticateStaff).toHaveBeenCalledWith({ action: 'pii.disclose', password: 'Test-Password1234!' }, expect.any(AbortSignal));
  expect(readRegistrationDocument).toHaveBeenCalledWith('shops', '7', '91', { version: 3, business_version: 4, document_version: 2, confirmed: true, purpose: 'TEST manual review', reason: 'TEST manual review' }, expect.any(AbortSignal));
  expect(screen.getByLabelText('Current password')).toHaveValue('');
  await user.click(screen.getByRole('button', { name: 'Close document' }));
  expect(screen.queryByRole('img', { name: 'TIN certificate' })).not.toBeInTheDocument();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:private-document');
});
it('keeps storage failures distinct from missing uploads and does not allow unpermissioned or stale reads', async () => {
  const missing = data(); missing.data[0]!.available = false; vi.mocked(loadRegistrationDocuments).mockResolvedValue(missing);
  const view = render(node()); expect(await screen.findByText('Private storage unavailable')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Open TIN certificate' })).toBeDisabled(); view.unmount();
  auth.permissions = ['marketplace.read']; vi.mocked(loadRegistrationDocuments).mockResolvedValue(data());
  const restricted = render(node()); expect(await screen.findByText('Opening private uploads requires sensitive-data access permission.')).toBeInTheDocument();
  expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument(); restricted.unmount();
  render(node(2)); expect(await screen.findByText('This business changed. Reload the record before opening its documents.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Open TIN certificate' })).toBeDisabled(); expect(readRegistrationDocument).not.toHaveBeenCalled();
});
it('aborts pending reads on navigation and never renders a late private response', async () => {
  let resolve!: (blob: Blob) => void; vi.mocked(readRegistrationDocument).mockImplementation(() => new Promise(done => { resolve = done; }));
  const view = render(node()); const user = await enterProof(); await user.click(screen.getByRole('button', { name: 'Open TIN certificate' }));
  await waitFor(() => expect(readRegistrationDocument).toHaveBeenCalled()); const signal = vi.mocked(readRegistrationDocument).mock.calls[0]![4]!;
  view.unmount(); expect(signal.aborted).toBe(true); resolve(blob);
  await waitFor(() => expect(URL.createObjectURL).not.toHaveBeenCalled());
});
it('shows file-substitution failures without suggesting approval or leaking the response', async () => {
  vi.mocked(readRegistrationDocument).mockRejectedValue(new StaffAuthError(409, 'registration_document_changed'));
  render(node()); const user = await enterProof(); await user.click(screen.getByRole('button', { name: 'Open TIN certificate' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('no longer matches the upload record'); expect(screen.queryByRole('img')).not.toBeInTheDocument();
});
