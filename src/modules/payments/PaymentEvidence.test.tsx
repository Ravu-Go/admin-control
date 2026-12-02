import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import '../../app/i18n';
import { PaymentReview } from './PaymentEvidence';
import { loadPayment, type PaymentDetail } from '../../api/payments';
import { proposeRefund } from '../../api/refunds';
vi.mock('../../api/payments', async original => ({ ...await original<typeof import('../../api/payments')>(), loadPayment: vi.fn() }));
vi.mock('../../api/refunds', async original => ({ ...await original<typeof import('../../api/refunds')>(), proposeRefund: vi.fn() }));
vi.mock('../../app/StaffSession', () => ({ useStaffSession: () => ({ session: { staff_id: '7', permissions: ['payments.read','refunds.request'], session_expires_at: new Date(Date.now()+1800000).toISOString(), idle_expires_at: new Date(Date.now()+600000).toISOString() }, clear: vi.fn() }) }));
const record: PaymentDetail = { id: '1', version: 2, reference: 'PAY-TEST-1', account: { id: '14', display_name: 'Fictional M.' }, purpose: 'annual_membership', plan_code: 'PRO', provider: 'azampesa', provider_reference_masked: '••••1234', status: 'settled', reconciliation: 'callback_matched', issues: [], annual_price_minor: 35000000, carrier_fee_minor: null, captured_amount_minor: 35000000, refunded_amount_minor: 0, refund_request_count: 0, pending_refund_count: 0, currency: 'TZS', simulated: true, area_code: 'DAR', created_at: '2026-12-02T09:00:00Z', settled_at: '2026-12-02T09:00:00Z', paid_period_starts_at: '2026-12-02T09:00:00Z', paid_period_ends_at: '2027-12-02T09:00:00Z', receipt_available: true, internal_timeline: [], provider_lookup_available: false, latest_review: null, events: [{ id: '1', status: 'settled', created_at: '2026-12-02T09:00:00Z' }], ledger_entries: [], refund_review: { full_annual_only: true, execution_available: false, entitlements_changed: false, blockers: [], can_request: true, can_approve: false, can_reject: false, request: null } };
beforeEach(() => { vi.mocked(loadPayment).mockResolvedValue(structuredClone(record)); vi.mocked(proposeRefund).mockReset(); });
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/payments/1']}><Routes><Route path="/payments/:paymentId" element={<PaymentReview/>}/></Routes></MemoryRouter></QueryClientProvider>); return client; }
it('requires recorded evidence and retains a read-only server amount', async () => {
  const client = mount(); const amount = await screen.findByLabelText('Requested amount'); expect(amount).toHaveAttribute('readonly');
  fireEvent.change(screen.getByLabelText('Reason · required'), { target: { value: 'Fictional duplicate payment reviewed' } }); fireEvent.change(screen.getByLabelText('Internal note'), { target: { value: 'Fictional latest paid period and account reviewed' } }); fireEvent.click(screen.getByRole('button', { name: 'Submit for approval…' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('select current recorded evidence'); expect(proposeRefund).not.toHaveBeenCalled(); client.clear();
});
it('prefills the confirmed purpose but sends no proposal before explicit protected confirmation', async () => {
  const client = mount(); await screen.findByLabelText('Requested amount'); const reason = 'Fictional duplicate payment reviewed';
  fireEvent.change(screen.getByLabelText('Reason · required'), { target: { value: reason } }); fireEvent.change(screen.getByLabelText('Internal note'), { target: { value: 'Fictional latest paid period and account reviewed' } }); fireEvent.click(screen.getByRole('checkbox', { name: /Verified settlement callback/ })); fireEvent.click(screen.getByRole('button', { name: 'Submit for approval…' }));
  const dialog = await screen.findByRole('dialog'); expect(within(dialog).getByLabelText('Reason — required')).toHaveValue(reason); expect(within(dialog).getByRole('checkbox')).not.toBeChecked(); expect(proposeRefund).not.toHaveBeenCalled(); client.clear();
});
