import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import '../../app/i18n';
import { PaymentReview } from './PaymentEvidence';
import { loadPayment } from '../../api/payments';
vi.mock('../../api/payments', async original => ({ ...await original<typeof import('../../api/payments')>(), loadPayment: vi.fn() }));
vi.mock('../../app/StaffSession', () => ({ useStaffSession: () => ({ session: { permissions: ['payments.read'] }, clear: vi.fn() }) }));

it('renders unknown charge components as unconfirmed and leaves pending status unresolved', async () => {
  vi.mocked(loadPayment).mockResolvedValue({ id: '1', version: 1, reference: 'PAY-TEST-1', account: { id: '7', display_name: 'Fictional M.' }, purpose: 'annual_membership', plan_code: 'PRO', provider: 'azampesa', provider_reference_masked: null, status: 'unknown', reconciliation: 'awaiting_provider', issues: [], annual_price_minor: 35000000, carrier_fee_minor: null, captured_amount_minor: null, refunded_amount_minor: 0, refund_request_count: 0, pending_refund_count: 0, currency: 'TZS', simulated: true, area_code: 'DAR', created_at: '2026-12-02T09:00:00Z', settled_at: null, provider_lookup_available: false, paid_period_starts_at: null, paid_period_ends_at: null, internal_timeline: [], receipt_available: false, refund_review: { full_annual_only: true, execution_available: false, entitlements_changed: false, blockers: [], can_request: false, can_approve: false, can_reject: false, request: null }, latest_review: null, events: [], ledger_entries: [] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/payments/1']}><Routes><Route path="/payments/:paymentId" element={<PaymentReview/>}/></Routes></MemoryRouter></QueryClientProvider>);
  await screen.findByText('Captured amount', { exact: true });
  expect(screen.getByText('Captured amount', { exact: true }).nextElementSibling?.textContent).toBe('Unconfirmed');
  expect(screen.getByText('Carrier fee', { exact: true }).nextElementSibling?.textContent).toBe('Unconfirmed');
  expect(screen.getByText('Awaiting provider', { exact: true })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Review stored evidence$/ })).toBeNull();
  client.clear();
});
