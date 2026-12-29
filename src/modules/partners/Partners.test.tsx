import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../app/i18n';
import { loadRegistrationDocuments } from '../../api/partner-documents';
import { createBusinessType, deleteAllDeletedPartners, updateBusinessType, createPartner, createPartnerCategory, deleteBusinessType, loadBusinessTypes, deletePartnerCategory, deletePartnerPermanently, editPartner, loadPartner, loadPartnerCategories, loadPartners, readLicence, runPartnerStep, updatePartnerCategory, type Partner } from '../../api/partners';
import { StaffAuthError, reauthenticateStaff } from '../../api/staff-auth';
import { CategoriesPanel } from './CategoriesPanel';
import { PartnerForm, partnerCommand } from './PartnerForm';
import { PartnerRecordScreen } from './PartnerRecord';
import { PartnersScreen } from './PartnersScreen';

vi.mock('../../api/staff-auth', async original => ({ ...await original<typeof import('../../api/staff-auth')>(), reauthenticateStaff: vi.fn() }));

const permissions = vi.hoisted(() => ({ list: ['marketplace.read', 'marketplace.manage'] as string[], superAdmin: false }));
vi.mock('../../app/StaffSession', () => ({ useStaffSession: () => ({ clear: vi.fn(), session: { permissions: permissions.list, is_super_admin: permissions.superAdmin } }) }));
const category = (id: string, name: string, name_sw: string | null) => ({ id, version: 1, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: null, updated_by: null, name, name_sw, business_type_id: null as string | null });
const businessType = (id: string, name: string, name_sw: string, benefits: string | null = null) => ({ id, version: 1, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: null, updated_by: null, name, name_sw, benefits, benefits_sw: null });
vi.mock('../../api/partner-documents', () => ({ loadRegistrationDocuments: vi.fn(async () => ({ data: [], meta: { record_version: 3, business_version: null, server_time: '2026-12-01T08:00:00Z', request_id: null } })), readRegistrationDocument: vi.fn() }));
vi.mock('../../api/partners', () => ({ createPartner: vi.fn(), editPartner: vi.fn(), loadPartner: vi.fn(), loadPartners: vi.fn(), runPartnerStep: vi.fn(), uploadPartnerLicence: vi.fn(), readLicence: vi.fn(),
  loadShops: vi.fn(), loadShop: vi.fn(async () => { throw new Error('not loaded'); }), loadPartnerCategories: vi.fn(async () => [category('1', 'Restaurants', 'Migahawa'), category('2', 'Fuel', null)]), createPartnerCategory: vi.fn(),
  loadBusinessTypes: vi.fn(async () => [businessType('5', 'Health & welfare', 'Afya na ustawi'), businessType('6', 'Spare parts', 'Vipuri')]), createBusinessType: vi.fn(), updateBusinessType: vi.fn(), updatePartnerCategory: vi.fn(),
  deletePartnerCategory: vi.fn(), deleteBusinessType: vi.fn(), deletePartnerPermanently: vi.fn(), deleteAllDeletedPartners: vi.fn() }));

function partner(overrides: Partial<Partner> = {}): Partner {
  return {
    id: '7', version: 3, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', created_by: '1', updated_by: '1',
    name: 'Example Café', category: 'Restaurants', contact_masked: '+255 *** *** 678', address: 'Samora Avenue', contact_verified: false, address_verified: false,
    consent_evidence_id: 'consent-1', copy: { en: 'Ten percent off.', sw: 'Punguzo la asilimia kumi.' }, status: 'draft',
    shop: null, owner: null, shops: [],
    reviews: [{ language: 'en', status: 'not_reviewed', copy_hash: 'a'.repeat(64), reviewer_id: null, reviewed_at: null },
      { language: 'sw', status: 'not_reviewed', copy_hash: 'b'.repeat(64), reviewer_id: null, reviewed_at: null }],
    policy_approval: { status: 'not_approved', request_hash: null, requested_by: null, approved_by: null, approved_at: null },
    tin: '123456789', business_licence_number: 'BL-1', business_licence_expires_on: '2027-06-30', business_licence_document: null,
    locations: [{ id: '11', label: 'Samora branch', address: 'Samora Avenue', area_code: null, phone_masked: '+255 *** *** 111', latitude: null, longitude: null, is_primary: true,
      uses_business_tin: true, tin: null, uses_business_licence: false, business_licence_number: 'BL-2', business_licence_expires_on: '2027-01-31' }],
    testing_approval: 'unavailable', publish_blockers: ['Upload the business licence document before approval.', 'Verify the partner contact.'],
    ...overrides,
  };
}

function wrap(node: React.ReactNode, path = '/') {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[path]}>{node}</MemoryRouter></QueryClientProvider>);
}

beforeEach(() => { vi.clearAllMocks(); permissions.list = ['marketplace.read', 'marketplace.manage']; });
const page = (rows: Partner[]) => ({ data: rows, meta: { pagination: { page: 1, per_page: 25, total: rows.length, last_page: 1 }, server_time: '2026-12-02T08:00:00Z' } });

// Typing a whole form with user-event takes several seconds; allow for slower CI runners.
describe('Partner form', { timeout: 20_000 }, () => {
  it('requires a branch’s own licence only when its switch is off, and sends shared values as null', async () => {
    const user = userEvent.setup();
    vi.mocked(createPartner).mockResolvedValue(partner());
    const saved = vi.fn();
    wrap(<PartnerForm onSaved={saved} onCancel={vi.fn()}/>);
    await user.type(screen.getByLabelText('Business name'), 'Example Café');
    const picker = await screen.findByRole('combobox', { name: 'Business type' });
    await vi.waitFor(() => expect(picker).toBeEnabled());
    await user.type(picker, 'migah');
    await user.click(await screen.findByRole('option', { name: /Restaurants/ }));
    expect(picker).toHaveValue('Restaurants');
    await user.type(screen.getByLabelText('Contact phone'), '+255712345678');
    await user.type(screen.getByLabelText('Registered address'), 'Samora Avenue');
    await user.type(screen.getByLabelText('TIN'), '123-456-789');
    await user.type(screen.getByLabelText('Business licence number'), 'BL-1');
    await user.type(screen.getByLabelText('Licence expiry date'), '2027-06-30');
    const location = screen.getByRole('listitem', { name: 'Location 1' });
    await user.type(within(location).getByLabelText('Address'), 'Samora Avenue');
    expect(within(location).queryByLabelText('This location’s licence number')).not.toBeInTheDocument();
    await user.click(within(location).getByRole('switch', { name: 'Same licence as business' }));
    await user.type(screen.getByLabelText('English copy'), 'Ten percent off.');
    await user.type(screen.getByLabelText('Swahili copy'), 'Punguzo la asilimia kumi.');
    await user.type(screen.getByLabelText('Reason · audited'), 'Fictional partner onboarding.');
    await user.click(screen.getByRole('checkbox', { name: 'I checked these details against the evidence.' }));
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await within(location).findAllByText('Required.')).toHaveLength(2);
    expect(createPartner).not.toHaveBeenCalled();

    // An error message sits inside its label, so match the label text as a prefix.
    await user.type(within(location).getByLabelText(/^This location’s licence number/), 'BL-2');
    await user.type(within(location).getByLabelText(/^Licence expiry date/), '2027-01-31');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await vi.waitFor(() => expect(saved).toHaveBeenCalled());
    const [command, key] = vi.mocked(createPartner).mock.calls[0]!;
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(command).toMatchObject({ tin: '123456789', contact: '+255712345678', confirmed: true, reason: 'Fictional partner onboarding.' });
    expect(command.locations).toEqual([expect.objectContaining({ is_primary: true, uses_business_tin: true, tin: null, uses_business_licence: false,
      business_licence_number: 'BL-2', business_licence_expires_on: '2027-01-31', phone: null })]);
  });

  it('keeps masked contact and branch phones when an edit leaves them blank', async () => {
    const user = userEvent.setup();
    vi.mocked(editPartner).mockResolvedValue(partner({ version: 4 }));
    wrap(<PartnerForm partner={partner()} onSaved={vi.fn()} onCancel={vi.fn()}/>);
    await user.type(screen.getByLabelText('Reason · audited'), 'Fictional partner correction.');
    await user.click(screen.getByRole('checkbox', { name: 'I checked these details against the evidence.' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await vi.waitFor(() => expect(editPartner).toHaveBeenCalled());
    const [id, command] = vi.mocked(editPartner).mock.calls[0]!;
    expect(id).toBe('7');
    expect(command).not.toHaveProperty('contact');
    expect(command.version).toBe(3);
    expect(command.locations[0]).toEqual(expect.objectContaining({ id: '11', business_licence_number: 'BL-2' }));
    expect(command.locations[0]).not.toHaveProperty('phone');
  });

  it('opens a legacy partner with no TIN or licence and requires them before saving', async () => {
    const user = userEvent.setup();
    wrap(<PartnerForm partner={partner({ tin: null, business_licence_number: null, business_licence_expires_on: null })} onSaved={vi.fn()} onCancel={vi.fn()}/>);
    expect(screen.getByLabelText('TIN')).toHaveValue('');
    await user.type(screen.getByLabelText('Reason · audited'), 'Fictional partner correction.');
    await user.click(screen.getByRole('checkbox', { name: 'I checked these details against the evidence.' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findAllByText('Required.')).not.toHaveLength(0);
    expect(editPartner).not.toHaveBeenCalled();
  });

  it('pre-selects the partner category and adds a typed one from the same field', async () => {
    const user = userEvent.setup();
    vi.mocked(createPartnerCategory).mockResolvedValue(category('3', 'Pharmacies', 'Maduka ya dawa'));
    wrap(<PartnerForm partner={partner({ category: 'Restaurants' })} onSaved={vi.fn()} onCancel={vi.fn()}/>);
    const picker = await screen.findByRole('combobox', { name: 'Business type' });
    await vi.waitFor(() => expect(picker).toHaveValue('Restaurants'));
    await vi.waitFor(() => expect(picker).toBeEnabled());
    await user.clear(picker);
    await user.type(picker, 'restaurants');
    expect(screen.queryByRole('option', { name: /as a new business type/ })).not.toBeInTheDocument();
    await user.clear(picker);
    await user.type(picker, ' Pharmacies');
    await user.click(await screen.findByRole('option', { name: 'Add “Pharmacies” as a new business type' }));
    const dialog = screen.getByRole('dialog', { name: 'Add business type' });
    expect(within(dialog).getByLabelText(/^Business type name in English/)).toHaveValue('Pharmacies');
    await user.click(within(dialog).getByRole('button', { name: 'Add business type' }));
    expect(within(dialog).getAllByText('Required.')).toHaveLength(1);
    expect(within(dialog).getByText('Choose a category.')).toBeInTheDocument();
    await vi.waitFor(() => expect(within(dialog).getByLabelText(/^Category/)).toBeEnabled());
    await user.selectOptions(within(dialog).getByLabelText(/^Category/), '5');
    await user.type(within(dialog).getByLabelText(/^Business type name in Swahili/), 'Maduka ya dawa');
    await user.type(within(dialog).getByLabelText(/^Reason · audited/), 'Fictional new partner category.');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Add business type' }));
    await vi.waitFor(() => expect(picker).toHaveValue('Pharmacies'));
    expect(vi.mocked(createPartnerCategory).mock.calls[0]![0]).toEqual({ name: 'Pharmacies', name_sw: 'Maduka ya dawa', business_type_id: '5', reason: 'Fictional new partner category.', confirmed: true });
    expect(editPartner).not.toHaveBeenCalled();
  });

  it('lists categories type by type and finds them by business type', async () => {
    const user = userEvent.setup();
    vi.mocked(loadPartnerCategories).mockResolvedValueOnce([category('1', 'Restaurants', 'Migahawa'), { ...category('2', 'Tyres', 'Matairi'), business_type_id: '6' },
      { ...category('3', 'Pharmacies', 'Maduka ya dawa'), business_type_id: '5' }]);
    wrap(<PartnerForm partner={partner({ category: 'Restaurants' })} onSaved={vi.fn()} onCancel={vi.fn()}/>);
    const picker = await screen.findByRole('combobox', { name: 'Business type' });
    await vi.waitFor(() => expect(picker).toBeEnabled());
    await user.clear(picker);
    await user.type(picker, 'health');
    const options = await screen.findAllByRole('option');
    expect(options.map(option => option.textContent).filter(label => !label?.startsWith('Add'))).toEqual(['PharmaciesHealth & welfare · Maduka ya dawa']);
  });

  it('keeps a legacy category that is not in the list selected', async () => {
    const user = userEvent.setup();
    wrap(<PartnerForm partner={partner({ category: 'Old spelling' })} onSaved={vi.fn()} onCancel={vi.fn()}/>);
    const picker = await screen.findByRole('combobox', { name: 'Business type' });
    await vi.waitFor(() => expect(picker).toHaveValue('Old spelling'));
    await user.click(screen.getByRole('button', { name: 'Show business types' }));
    expect(await screen.findByRole('option', { name: /Old spelling.*Not in the managed list/ })).toBeInTheDocument();
  });

  it('offers no add option to staff who cannot manage partners', async () => {
    const user = userEvent.setup();
    permissions.list = ['marketplace.read'];
    wrap(<PartnerForm partner={partner()} onSaved={vi.fn()} onCancel={vi.fn()}/>);
    const picker = await screen.findByRole('combobox', { name: 'Business type' });
    await vi.waitFor(() => expect(picker).toBeEnabled());
    await user.clear(picker);
    await user.type(picker, 'Pharmacies');
    expect(await screen.findByText('No business type matches “Pharmacies”.')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /as a new business type/ })).not.toBeInTheDocument();
  });

  it('builds a command that drops a branch’s own values once its switch is back on', () => {
    const command = partnerCommand({ name: 'N', category: 'C', contact: '', address: 'A', consent_evidence_id: '', copy_en: 'e', copy_sw: 's', tin: '111 222 333',
      business_licence_number: 'BL', business_licence_expires_on: '2027-01-01', primary: 0, reason: 'x'.repeat(10), confirmed: true,
      locations: [{ label: 'L', address: 'A', area_code: '', phone: '', uses_business_tin: true, tin: '999999999', uses_business_licence: true, business_licence_number: 'OLD', business_licence_expires_on: '2026-01-01' }] }, false);
    expect(command.tin).toBe('111222333');
    expect(command.consent_evidence_id).toBeNull();
    expect(command.locations[0]).toMatchObject({ tin: null, business_licence_number: null, business_licence_expires_on: null, area_code: null });
  });
});

describe('Partner record', () => {
  function mountRecord() {
    wrap(<Routes><Route path="/partners/:partnerId" element={<PartnerRecordScreen/>}/></Routes>, '/partners/7');
  }
  it('lists what blocks publication and only offers the steps the staff member may take', async () => {
    vi.mocked(loadPartner).mockResolvedValue(partner());
    mountRecord();
    expect(await screen.findByText('Upload the business licence document before approval.')).toBeInTheDocument();
    const documents = await screen.findByRole('region', { name: 'Registration documents' });
    expect(await within(documents).findByText('0 of 4 documents on file')).toBeInTheDocument();
    expect(within(documents).getAllByText('Not uploaded')).toHaveLength(4);
    expect(screen.getByText(/BL-2 · expires/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit for approval…' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Publish listing…' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review English copy…' })).not.toBeInTheDocument();
  });
  it('lets an approver review copy and decisions but not edit', async () => {
    permissions.list = ['marketplace.read', 'marketplace.approve'];
    vi.mocked(loadPartner).mockResolvedValue(partner({ status: 'approved', policy_approval: { status: 'approved', request_hash: 'c'.repeat(64), requested_by: '1', approved_by: '2', approved_at: '2026-12-01T09:00:00Z' } }));
    mountRecord();
    expect(await screen.findByRole('button', { name: 'Publish listing…' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review Swahili copy…' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit partner…' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit for approval…' })).not.toBeInTheDocument();
  });
  it('shows the linked merchant shop and a link to its review', async () => {
    vi.mocked(loadPartner).mockResolvedValue(partner({ shop: { id: '55', name: 'Kahawa Shop', status: 'pending',
      business_licence_document: { mime: 'application/pdf', size: 2048, uploaded_at: '2026-12-02T10:00:00Z' } } }));
    mountRecord();
    expect(await screen.findByText('Merchant shop')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kahawa Shop' })).toHaveAttribute('href', '/partners/shops/55');
    const shopDocuments = screen.getByRole('region', { name: 'Shop documents' });
    expect(await within(shopDocuments).findByText(/Uploaded · PDF · 2 Dec 2026/)).toBeInTheDocument();
  });
  it('marks a business licence uploaded on the partner portal as on file, the same as the licence document', async () => {
    vi.mocked(loadPartner).mockResolvedValue(partner());
    vi.mocked(loadRegistrationDocuments).mockResolvedValueOnce({ data: [
      { id: '1', version: 1, type: 'business_licence', location_id: null, location_label: null, mime: 'image/jpeg', size: 140_000, uploaded_at: '2026-12-11T08:00:00Z', available: true },
      { id: '2', version: 1, type: 'tin_certificate', location_id: null, location_label: null, mime: 'application/pdf', size: 826_000, uploaded_at: '2026-12-10T08:00:00Z', available: true },
    ], meta: { record_version: 3, business_version: 1, server_time: '2026-12-11T08:00:00Z', request_id: null } });
    mountRecord();
    const documents = await screen.findByRole('region', { name: 'Registration documents' });
    expect(await within(documents).findByText('2 of 4 documents on file')).toBeInTheDocument();
    const licence = within(documents).getByText('Business licence').closest('li')!;
    expect(licence).toHaveClass('is-on-file');
    expect(licence).toHaveTextContent('Uploaded · Image · 11 Dec 2026');
    expect(within(documents).getByText('TIN certificate').closest('li')).toHaveClass('is-on-file');
    expect(within(documents).getByText('Owner’s ID').closest('li')).toHaveClass('is-missing');
  });
  it('opens an app licence in place only after current sensitive-data proof', async () => {
    permissions.list.push('pii.disclose');
    const user = userEvent.setup();
    vi.mocked(loadPartner).mockResolvedValue(partner({
      business_licence_document: { mime: 'image/png', size: 4, uploaded_at: '2026-12-01T08:00:00Z' },
    }));
    vi.mocked(reauthenticateStaff).mockResolvedValue({ action: 'pii.disclose', expires_at: '2026-12-01T08:05:00Z' });
    vi.mocked(readLicence).mockResolvedValue(new Blob(['test'], { type: 'image/png' }));
    const oldUrl = globalThis.URL;
    vi.stubGlobal('URL', class extends oldUrl {
      static createObjectURL = vi.fn(() => 'blob:licence');
      static revokeObjectURL = vi.fn();
    });
    try {
      mountRecord();
      const open = await screen.findByRole('button', { name: 'Open licence document' });
      expect(open).toBeDisabled();
      await user.type(screen.getByLabelText('Purpose for opening the licence · audited'), 'Checking the original upload');
      await user.type(screen.getByLabelText('Current password for the licence'), 'Fictional password');
      await user.click(open);
      expect(await screen.findByRole('region', { name: 'Private licence preview' })).toBeInTheDocument();
      expect(reauthenticateStaff).toHaveBeenCalledWith({ action: 'pii.disclose', password: 'Fictional password' }, expect.any(AbortSignal));
      expect(vi.mocked(reauthenticateStaff).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(readLicence).mock.invocationCallOrder[0]!);
      await user.click(screen.getByRole('button', { name: 'Close licence' }));
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:licence');
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('shows the merchant behind the partner with a masked email and lists the merchant’s other shops', async () => {
    const shop = (id: string, name: string, status: 'approved' | 'pending') => ({ id, name, status, business_licence_document: null });
    vi.mocked(loadPartner).mockResolvedValue(partner({ shop: shop('55', 'Kahawa Shop', 'approved'), shops: [shop('55', 'Kahawa Shop', 'approved'), shop('56', 'Kahawa Two', 'pending')],
      owner: { name: 'Asha Merchant', email_masked: 'a***@example.test', phone_masked: '+255 *** *** 678', status: 'active' } }));
    mountRecord();
    expect(await screen.findByText('Merchant shops · 2')).toBeInTheDocument();
    expect(screen.getByText('Asha Merchant')).toBeInTheDocument();
    expect(screen.getByText('a***@example.test')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kahawa Two' })).toHaveAttribute('href', '/partners/shops/56');
    expect(screen.getByText(/Passwords are never shown/)).toBeInTheDocument();
  });
});

describe('Partner directory actions', () => {
  it('shows each partner’s merchant, masked email, shops on hover, category and listing', async () => {
    const user = userEvent.setup();
    const shop = (id: string, name: string) => ({ id, name, status: 'approved' as const, business_licence_document: null });
    vi.mocked(loadPartners).mockResolvedValue(page([partner({ status: 'published', shop: shop('55', 'Kahawa Shop'), shops: [shop('55', 'Kahawa Shop'), shop('56', 'Kahawa Two')],
      owner: { name: 'Asha Merchant', email_masked: 'a***@example.test', phone_masked: null, status: 'active' } })]));
    wrap(<PartnersScreen/>, '/partners');
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Business type' })).toBeInTheDocument();
    expect(within(table).getByText('Asha Merchant').tagName).toBe('STRONG');
    expect(within(table).getByText('Example Café')).toBeInTheDocument();
    expect(within(table).getByText('a***@example.test')).toBeInTheDocument();
    expect(within(table).getByText('Kahawa Shop')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'View shop Kahawa Shop' })).toHaveAttribute('href', '/partners/shops/55');
    expect(within(table).getByRole('link', { name: 'View profile Example Café' })).toHaveAttribute('href', '/partners/7');
    await user.click(within(table).getByRole('button', { name: /^\+1 more: all 2 shops of Example Café$/ }));
    expect(await screen.findByRole('link', { name: /Kahawa Two/ })).toHaveAttribute('href', '/partners/shops/56');
  });
  it('offers edit to managers and disable or delete to approvers, each confirmed and versioned', async () => {
    const user = userEvent.setup();
    permissions.list = ['marketplace.read', 'marketplace.manage', 'marketplace.approve'];
    vi.mocked(loadPartners).mockResolvedValue(page([partner({ status: 'published' })]));
    vi.mocked(runPartnerStep).mockResolvedValue(partner({ status: 'suspended', version: 4 }));
    wrap(<PartnersScreen/>, '/partners');
    expect(await screen.findByRole('link', { name: 'Edit details Example Café' })).toHaveAttribute('href', '/partners/7/edit');
    await user.click(screen.getByRole('button', { name: 'More actions Example Café' }));
    expect(await screen.findByRole('menuitem', { name: 'Delete…' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Disable…' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Fictional partner closed for renovation.');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: /confirm/i }));
    await vi.waitFor(() => expect(runPartnerStep).toHaveBeenCalled());
    const [id, command, key] = vi.mocked(runPartnerStep).mock.calls[0]!;
    expect(id).toBe('7');
    expect(command).toEqual({ step: 'suspend', body: { version: 3, confirmed: true, reason: 'Fictional partner closed for renovation.' } });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByRole('status')).toHaveTextContent('Example Café: Disabled');
  });

  it('hides restore and permanent delete of deleted partners from staff who are not Super Administrators', async () => {
    permissions.list = ['marketplace.read', 'marketplace.approve', 'access.manage', 'access.approve'];
    permissions.superAdmin = false;
    vi.mocked(loadPartners).mockResolvedValue(page([partner({ status: 'archived' })]));
    wrap(<PartnersScreen/>, '/partners?view=deleted');
    expect(await screen.findByRole('link', { name: 'View profile Example Café' })).toBeInTheDocument();
    expect(vi.mocked(loadPartners).mock.calls[0]![0]).toMatchObject({ status: 'archived' });
    expect(screen.queryByRole('link', { name: /^Edit details/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^More actions/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete all permanently…' })).not.toBeInTheDocument();
  });

  const deleteAll = async () => {
    permissions.list = ['marketplace.read', 'marketplace.approve', 'access.manage', 'access.approve'];
    permissions.superAdmin = true;
    vi.mocked(loadPartners).mockResolvedValue(page([partner({ status: 'archived' }), partner({ id: '8', name: 'Example Garage', status: 'archived' })]));
    wrap(<PartnersScreen/>, '/partners?view=deleted');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Delete all permanently…' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Delete all 2 deleted partners permanently · cannot be undone · partners with offers are kept');
    await user.type(within(dialog).getByRole('textbox'), 'Fictional clean-up of deleted partners.');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: /confirm/i }));
    const proof = await screen.findByRole('dialog', { name: /verify|confirm/i });
    expect(deleteAllDeletedPartners).not.toHaveBeenCalled();
    await user.type(within(proof).getByLabelText('Current password'), 'Fictional password');
    await user.click(within(proof).getByRole('button', { name: 'Verify and continue' }));
    await vi.waitFor(() => expect(deleteAllDeletedPartners).toHaveBeenCalled());
    permissions.superAdmin = false;
  };

  it('lets a Super Administrator delete all deleted partners permanently after step-up', async () => {
    vi.mocked(deleteAllDeletedPartners).mockResolvedValue({ deleted: 1, kept: 1 });
    await deleteAll();
    const [command, key] = vi.mocked(deleteAllDeletedPartners).mock.calls[0]!;
    expect(command).toEqual({ expected_count: 2, confirmed: true, reason: 'Fictional clean-up of deleted partners.' });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByRole('status')).toHaveTextContent('Partners deleted permanently: 1. Kept because they have offers, offer drafts or offer requests: 1.');
  });

  it('says nothing was deleted when the deleted list changed before Delete all ran', async () => {
    vi.mocked(deleteAllDeletedPartners).mockRejectedValue(new StaffAuthError(409, 'deleted_partners_changed'));
    await deleteAll();
    expect(await screen.findByRole('status')).toHaveTextContent('so nothing was deleted');
  });

  it('lets a Super Administrator restore a deleted partner or delete it permanently after step-up', async () => {
    permissions.list = ['marketplace.read', 'marketplace.approve', 'access.manage', 'access.approve'];
    permissions.superAdmin = true;
    vi.mocked(loadPartners).mockResolvedValue(page([partner({ status: 'archived' })]));
    vi.mocked(deletePartnerPermanently).mockResolvedValue({ deleted: true });
    wrap(<PartnersScreen/>, '/partners?view=deleted');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'More actions Example Café' }));
    expect(await screen.findByRole('menuitem', { name: 'Restore…' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /^Delete…/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Delete permanently…' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Delete partner permanently · cannot be undone · Example Café');
    await user.type(within(dialog).getByRole('textbox'), 'Fictional duplicate partner registration.');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: /confirm/i }));
    expect(deletePartnerPermanently).not.toHaveBeenCalled();
    const proof = await screen.findByRole('dialog', { name: /verify|confirm/i });
    await user.type(within(proof).getByLabelText('Current password'), 'Fictional password');
    await user.click(within(proof).getByRole('button', { name: 'Verify and continue' }));
    await vi.waitFor(() => expect(deletePartnerPermanently).toHaveBeenCalled());
    const [id, command, key] = vi.mocked(deletePartnerPermanently).mock.calls[0]!;
    expect(id).toBe('7');
    expect(command).toEqual({ version: 3, confirmed: true, reason: 'Fictional duplicate partner registration.' });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByRole('status')).toHaveTextContent('Example Café: deleted permanently.');
    permissions.superAdmin = false;
  });

  it('gives managers without approval only the two views and Edit', async () => {
    vi.mocked(loadPartners).mockResolvedValue(page([partner({ status: 'suspended' })]));
    wrap(<PartnersScreen/>, '/partners');
    expect(await screen.findByRole('link', { name: 'View profile Example Café' })).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit details Example Café' })).toHaveAttribute('href', '/partners/7/edit');
    expect(screen.queryByRole('button', { name: /^More actions/ })).not.toBeInTheDocument();
  });
});

describe('Business types and categories', () => {
  const linked = () => [{ ...category('1', 'Pharmacy', 'Duka la dawa'), business_type_id: '5' }, { ...category('2', 'Tyres', 'Matairi'), business_type_id: '6' }, category('3', 'Food and Beverage', 'Chakula na Vinywaji')];
  const row = (name: string) => screen.getAllByRole('row').find(item => within(item).queryByText(name, { selector: 'strong' }))!;
  const verify = async (user: ReturnType<typeof userEvent.setup>, reason: string) => {
    const confirm = screen.getByRole('dialog', { name: /^Delete / });
    await user.type(within(confirm).getByLabelText(/^Reason/), reason);
    await user.click(within(confirm).getByRole('checkbox'));
    await user.click(within(confirm).getByRole('button', { name: 'Confirm' }));
    const proof = await screen.findByRole('dialog', { name: /verify|confirm/i });
    await user.type(within(proof).getByLabelText('Current password'), 'Fictional password');
    await user.click(within(proof).getByRole('button', { name: 'Verify and continue' }));
  };

  it('shows one row per category with its business types, and finds a category by a business type', async () => {
    const user = userEvent.setup();
    vi.mocked(loadPartnerCategories).mockResolvedValue(linked());
    wrap(<CategoriesPanel/>);
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Business types' })).toBeInTheDocument();
    expect(within(row('Health & welfare')).getByRole('list')).toHaveTextContent('Pharmacy');
    expect(within(row('Spare parts')).getByRole('list')).toHaveTextContent('Tyres');
    expect(within(row('No category')).getByRole('list')).toHaveTextContent('Food and Beverage');
    expect(screen.getByText('2 categories · 3 business types')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Search categories and business types' }), 'tyre');
    expect(within(table).queryByText('Pharmacy')).not.toBeInTheDocument();
    expect(within(table).getByText('Tyres')).toHaveClass('is-match');
  });

  it('views a category and moves an unlinked business type into one', async () => {
    const user = userEvent.setup();
    vi.mocked(loadPartnerCategories).mockResolvedValue(linked());
    vi.mocked(updatePartnerCategory).mockResolvedValue({ ...category('3', 'Food and Beverage', 'Chakula na Vinywaji'), business_type_id: '6', version: 2 });
    wrap(<CategoriesPanel/>);
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'Update No category' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View No category' }));
    const view = screen.getByRole('dialog', { name: 'No category' });
    await user.click(within(view).getByRole('button', { name: 'Set category Food and Beverage' }));
    const dialog = screen.getByRole('dialog', { name: 'Put “Food and Beverage” in a category' });
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Spare parts');
    await user.type(within(dialog).getByLabelText(/^Reason · audited/), 'Fictional business type link.');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Save category' }));
    await vi.waitFor(() => expect(updatePartnerCategory).toHaveBeenCalled());
    expect(vi.mocked(updatePartnerCategory).mock.calls[0]!.slice(0, 2)).toEqual(['3', { business_type_id: '6', version: 1, reason: 'Fictional business type link.', confirmed: true }]);
    expect(await within(view).findByRole('status')).toHaveTextContent('“Food and Beverage” is now under Spare parts.');
  });

  it('deletes a business type from the category view after a reason and identity check', async () => {
    const user = userEvent.setup();
    vi.mocked(loadPartnerCategories).mockResolvedValue(linked());
    vi.mocked(reauthenticateStaff).mockResolvedValue({ action: 'marketplace.manage', expires_at: '2026-12-01T08:05:00Z' });
    vi.mocked(deletePartnerCategory).mockResolvedValue({ deleted: true });
    wrap(<CategoriesPanel/>);
    await user.click(await screen.findByRole('button', { name: 'View Spare parts' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Spare parts' })).getByRole('button', { name: 'Delete business type Tyres' }));
    expect(screen.getByRole('dialog', { name: 'Delete business type: Tyres' })).toBeInTheDocument();
    await verify(user, 'Fictional category no longer offered.');
    await vi.waitFor(() => expect(deletePartnerCategory).toHaveBeenCalled());
    expect(reauthenticateStaff).toHaveBeenCalledWith({ action: 'marketplace.manage', password: 'Fictional password' }, expect.any(AbortSignal));
    expect(vi.mocked(deletePartnerCategory).mock.calls[0]!.slice(0, 2)).toEqual(['2', { version: 1, reason: 'Fictional category no longer offered.', confirmed: true }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Business type “Tyres” was deleted.');
  });

  it('says what to move first when partners still use the business type', async () => {
    const user = userEvent.setup();
    vi.mocked(loadPartnerCategories).mockResolvedValue(linked());
    vi.mocked(reauthenticateStaff).mockResolvedValue({ action: 'marketplace.manage', expires_at: '2026-12-01T08:05:00Z' });
    vi.mocked(deletePartnerCategory).mockRejectedValue(new StaffAuthError(409, 'category_in_use'));
    wrap(<CategoriesPanel/>);
    await user.click(await screen.findByRole('button', { name: 'View Health & welfare' }));
    await user.click(screen.getByRole('button', { name: 'Delete business type Pharmacy' }));
    await verify(user, 'Fictional category no longer offered.');
    expect(await screen.findByText('Partners still use “Pharmacy”, so it was not deleted. Move them to another business type first.')).toBeInTheDocument();
  });

  it('says the server failed, with the error number, when a delete breaks on the server', async () => {
    const user = userEvent.setup();
    vi.mocked(loadPartnerCategories).mockResolvedValue([{ ...category('1', 'Pharmacy', 'Duka la dawa'), business_type_id: '5' }]);
    vi.mocked(reauthenticateStaff).mockResolvedValue({ action: 'marketplace.manage', expires_at: '2026-12-01T08:05:00Z' });
    vi.mocked(deleteBusinessType).mockRejectedValue(new StaffAuthError(500, 'server_error'));
    wrap(<CategoriesPanel/>);
    await user.click(await screen.findByRole('button', { name: 'Delete Spare parts' }));
    await verify(user, 'Fictional business type no longer offered.');
    expect(await screen.findByRole('alert')).toHaveTextContent('The server failed while deleting “Spare parts” (error 500), so nothing was deleted.');
  });

  it('deletes a category only once nothing is under it', async () => {
    const user = userEvent.setup();
    vi.mocked(loadPartnerCategories).mockResolvedValue([{ ...category('1', 'Pharmacy', 'Duka la dawa'), business_type_id: '5' }]);
    vi.mocked(reauthenticateStaff).mockResolvedValue({ action: 'marketplace.manage', expires_at: '2026-12-01T08:05:00Z' });
    vi.mocked(deleteBusinessType).mockResolvedValue({ deleted: true });
    wrap(<CategoriesPanel/>);
    await user.click(await screen.findByRole('button', { name: 'Delete Health & welfare' }));
    const view = screen.getByRole('dialog', { name: 'Health & welfare' });
    expect(within(view).getByRole('alert')).toHaveTextContent('To delete Health & welfare, first move or delete the business type under it.');
    await user.click(within(view).getAllByRole('button', { name: 'Close' })[0]!);
    await user.click(screen.getByRole('button', { name: 'Delete Spare parts' }));
    expect(screen.getByRole('dialog', { name: 'Delete category: Spare parts' })).toBeInTheDocument();
    await verify(user, 'Fictional business type no longer offered.');
    await vi.waitFor(() => expect(deleteBusinessType).toHaveBeenCalled());
    expect(vi.mocked(deleteBusinessType).mock.calls[0]!.slice(0, 2)).toEqual(['6', { version: 1, reason: 'Fictional business type no longer offered.', confirmed: true }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Category “Spare parts” was deleted.');
  });

  it('gives staff who cannot manage partners only View', async () => {
    permissions.list = ['marketplace.read'];
    vi.mocked(loadPartnerCategories).mockResolvedValue(linked());
    wrap(<CategoriesPanel/>);
    expect(await screen.findByRole('button', { name: 'View Spare parts' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Update|Delete) / })).not.toBeInTheDocument();
  });

  it('shows member benefits, adds a category and updates one', async () => {
    const user = userEvent.setup();
    vi.mocked(loadPartnerCategories).mockResolvedValue(linked());
    vi.mocked(loadBusinessTypes).mockResolvedValue([businessType('5', 'Health & Welfare', 'Afya na ustawi', 'Health & welfare.'), businessType('6', 'Spare parts', 'Vipuri')]);
    vi.mocked(createBusinessType).mockResolvedValue(businessType('7', 'Fuel & Energy', 'Mafuta na nishati', 'Member savings.'));
    vi.mocked(updateBusinessType).mockResolvedValue({ ...businessType('5', 'Health & Wellbeing', 'Afya na ustawi', 'Clinics.'), version: 2 });
    wrap(<CategoriesPanel/>);
    expect(within(await screen.findByRole('table')).getByText('Health & welfare.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add category' }));
    const dialog = screen.getByRole('dialog', { name: 'Add category' });
    await user.type(within(dialog).getByLabelText('Name in English'), 'Fuel & Energy');
    await user.type(within(dialog).getByLabelText('Name in Swahili'), 'Mafuta na nishati');
    await user.type(within(dialog).getByLabelText(/^Member benefits in English/), 'Member savings.');
    await user.type(within(dialog).getByLabelText(/^Reason · audited/), 'Fictional new business type.');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Add category' }));
    await vi.waitFor(() => expect(createBusinessType).toHaveBeenCalled());
    expect(vi.mocked(createBusinessType).mock.calls[0]![0]).toEqual({ name: 'Fuel & Energy', name_sw: 'Mafuta na nishati', benefits: 'Member savings.', benefits_sw: null, reason: 'Fictional new business type.', confirmed: true });
    await user.click(screen.getByRole('button', { name: 'Update Health & Welfare' }));
    const update = screen.getByRole('dialog', { name: 'Update Health & Welfare' });
    expect(within(update).getByLabelText('Name in English')).toHaveValue('Health & Welfare');
    await user.clear(within(update).getByLabelText('Name in English'));
    await user.type(within(update).getByLabelText('Name in English'), 'Health & Wellbeing');
    await user.clear(within(update).getByLabelText(/^Member benefits in English/));
    await user.type(within(update).getByLabelText(/^Member benefits in English/), 'Clinics.');
    await user.type(within(update).getByLabelText(/^Reason · audited/), 'Fictional clearer name.');
    await user.click(within(update).getByRole('checkbox'));
    await user.click(within(update).getByRole('button', { name: 'Save changes' }));
    await vi.waitFor(() => expect(updateBusinessType).toHaveBeenCalled());
    expect(vi.mocked(updateBusinessType).mock.calls[0]!.slice(0, 2)).toEqual(['5', { name: 'Health & Wellbeing', name_sw: 'Afya na ustawi', benefits: 'Clinics.', benefits_sw: null,
      reason: 'Fictional clearer name.', confirmed: true, version: 1 }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Category “Health & Wellbeing” was updated.');
  });
});
