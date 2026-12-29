import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

export type Partner = components['schemas']['Partner'];
export type ConsoleShop = components['schemas']['ConsoleShop'];
export type MerchantAccount = components['schemas']['ConsoleMerchantAccount'];
export type BusinessLocation = components['schemas']['BusinessLocation'];
export type BusinessLocationInput = components['schemas']['BusinessLocationInput'];
export type PartnerCreate = components['schemas']['PartnerCreate'];
export type PartnerEdit = components['schemas']['PartnerEdit'];
export type PartnerCategory = components['schemas']['PartnerCategory'];
export type PartnerCategoryCreate = components['schemas']['PartnerCategoryCreate'];
export type PartnerCategoryUpdate = components['schemas']['PartnerCategoryUpdate'];
export type BusinessType = components['schemas']['BusinessType'];
export type BusinessTypeCreate = components['schemas']['BusinessTypeCreate'];
export type BusinessTypeUpdate = components['schemas']['BusinessTypeUpdate'];
export type PartnerStatus = Partner['status'];
export type ShopStatus = ConsoleShop['status'];
export type PartnerShopLink = components['schemas']['PartnerShopLink'];
export type PartnerOwner = components['schemas']['PartnerOwner'];
export type ConsoleOffer = components['schemas']['ConsoleOffer'];
export type ConsoleRedemption = components['schemas']['ConsoleRedemption'];
export type Audience = ConsoleOffer['audience'];

const timestamp = z.iso.datetime({ offset: true });
const date = z.iso.date();
const id = z.string().min(1).max(100);
const location: z.ZodType<BusinessLocation> = z.object({
  id, label: z.string(), address: z.string(), area_code: z.string().nullable(), phone_masked: z.string().nullable(),
  latitude: z.number().nullable(), longitude: z.number().nullable(), is_primary: z.boolean(),
  uses_business_tin: z.boolean(), tin: z.string().nullable(),
  uses_business_licence: z.boolean(), business_licence_number: z.string().nullable(), business_licence_expires_on: date.nullable(),
});
const document = z.object({ mime: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']), size: z.number().int().positive(), uploaded_at: timestamp }).nullable();
const partnerShop: z.ZodType<PartnerShopLink> = z.object({ id, name: z.string(), status: z.enum(['pending', 'approved', 'rejected', 'suspended', 'archived']), business_licence_document: document });
// Staging only: the server says "unavailable" in production, and older API builds omit it.
const testingApproval = z.enum(['unavailable', 'available', 'active']).default('unavailable');
const metadata = { id, version: z.number().int().positive(), created_at: timestamp, updated_at: timestamp, created_by: id.nullable(), updated_by: id.nullable() };
const partner: z.ZodType<Partner> = z.object({
  ...metadata, name: z.string(), category: z.string(), contact_masked: z.string(), address: z.string(),
  contact_verified: z.boolean(), address_verified: z.boolean(), consent_evidence_id: id.nullable(),
  copy: z.object({ en: z.string(), sw: z.string() }).nullable(),
  status: z.enum(['draft', 'pending', 'approved', 'published', 'suspended', 'archived']),
  reviews: z.array(z.object({ language: z.enum(['en', 'sw']), status: z.enum(['not_reviewed', 'approved', 'rejected']), copy_hash: z.string(),
    reviewer_id: id.nullable(), reviewed_at: timestamp.nullable() })),
  policy_approval: z.object({ status: z.enum(['not_approved', 'pending', 'approved', 'rejected']), request_hash: z.string().nullable(),
    requested_by: id.nullable(), approved_by: id.nullable(), approved_at: timestamp.nullable() }),
  // Null only on legacy partners created before registration became mandatory; publish_blockers then names what to add.
  tin: z.string().nullable(), business_licence_number: z.string().nullable(), business_licence_expires_on: date.nullable(), business_licence_document: document,
  shop: partnerShop.nullable(),
  // Older API builds omit the merchant owner and their shop list; treat that as "none linked".
  owner: z.object({ name: z.string(), email_masked: z.string().nullable(), phone_masked: z.string().nullable(), status: z.string() }).nullable().default(null),
  shops: z.array(partnerShop).max(21).default([]),
  locations: z.array(location), testing_approval: testingApproval, publish_blockers: z.array(z.string()),
});
const shop: z.ZodType<ConsoleShop> = z.object({
  ...metadata, owner_id: id, name: z.string(), business_category: z.string(), contact_masked: z.string(), address: z.string(), area_code: z.string(),
  status: z.enum(['pending', 'approved', 'rejected', 'suspended', 'archived']), consent_confirmed: z.boolean(),
  review_reason: z.string().nullable(), reviewed_at: timestamp.nullable(),
  tin: z.string().nullable(), business_licence_number: z.string().nullable(), business_licence_expires_on: date.nullable(), business_licence_document: document,
  locations: z.array(location), testing_approval: testingApproval, approval_blockers: z.array(z.string()),
});
const pagination = z.object({ page: z.number().int().positive(), per_page: z.number().int().positive(), total: z.number().int().nonnegative(), last_page: z.number().int().positive() });

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new StaffAuthError(0, 'unavailable');
  return result.data;
}
const base = '/api/v1/admin/console';
const one = (value: unknown) => parse(z.object({ data: partner }), value).data;
const oneShop = (value: unknown) => parse(z.object({ data: shop }), value).data;

export interface Confirmation { version: number; confirmed: true; reason: string }

export async function loadPartners(filters: { page: number; status?: PartnerStatus | 'onboarding'; q?: string }, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(filters.page) });
  if (filters.status) params.set('status', filters.status);
  if (filters.q) params.set('q', filters.q);
  return parse(z.object({ data: z.array(partner), meta: z.object({ pagination, server_time: timestamp }) }), await staffRequest(`${base}/partners?${params}`, undefined, signal));
}
export async function loadPartner(partnerId: string, signal?: AbortSignal) {
  return one(await staffRequest(`${base}/partners/${encodeURIComponent(partnerId)}`, undefined, signal));
}
export async function createPartner(command: PartnerCreate, key: string) {
  return one(await staffRequest(`${base}/partners`, command, undefined, false, key));
}
export async function editPartner(partnerId: string, command: PartnerEdit, key: string) {
  return one(await staffRequest(`${base}/partners/${encodeURIComponent(partnerId)}`, command, undefined, false, key, 'PATCH'));
}
export type PartnerStep =
  | { step: 'verification'; body: Confirmation & { contact_verified: boolean; address_verified: boolean; evidence_ids: string[] } }
  | { step: 'language-reviews'; body: Confirmation & { language: 'en' | 'sw'; copy_hash: string; decision: 'approve' | 'reject' } }
  | { step: 'submit'; body: Confirmation }
  | { step: 'review'; body: Confirmation & { decision: 'approve' | 'reject'; request_hash: string } }
  | { step: 'publish'; body: Confirmation & { testing?: true } }
  | { step: 'suspend' | 'reinstate' | 'archive'; body: Confirmation };
export async function runPartnerStep(partnerId: string, command: PartnerStep, key: string) {
  return one(await staffRequest(`${base}/partners/${encodeURIComponent(partnerId)}/${command.step}`, command.body, undefined, false, key));
}
export async function uploadPartnerLicence(partnerId: string, command: Confirmation, file: File, key: string) {
  const form = new FormData();
  form.set('version', String(command.version));
  form.set('confirmed', '1');
  form.set('reason', command.reason);
  form.set('file', file);
  return one(await staffRequest(`${base}/partners/${encodeURIComponent(partnerId)}/business-licence`, form, undefined, false, key));
}

const category: z.ZodType<PartnerCategory> = z.object({ ...metadata, name: z.string().min(1).max(60), name_sw: z.string().min(1).max(60).nullable(), business_type_id: id.nullable() });
export async function loadPartnerCategories(signal?: AbortSignal) {
  return parse(z.object({ data: z.array(category) }), await staffRequest(`${base}/partner-categories`, undefined, signal)).data;
}
export async function createPartnerCategory(command: PartnerCategoryCreate, key: string) {
  return parse(z.object({ data: category }), await staffRequest(`${base}/partner-categories`, command, undefined, false, key)).data;
}
/** Link a category to a business type, or move it to another one. */
export async function updatePartnerCategory(categoryId: string, command: PartnerCategoryUpdate, key: string) {
  return parse(z.object({ data: category }), await staffRequest(`${base}/partner-categories/${encodeURIComponent(categoryId)}`, command, undefined, false, key, 'PATCH')).data;
}

/** Delete a category no partner uses; 409 category_in_use otherwise. Needs fresh marketplace.manage proof. */
export async function deletePartnerCategory(categoryId: string, command: Confirmation, key: string) {
  return parse(z.object({ data: z.object({ deleted: z.literal(true) }) }),
    await staffRequest(`${base}/partner-categories/${encodeURIComponent(categoryId)}/deletion`, command, undefined, false, key)).data;
}

const businessType: z.ZodType<BusinessType> = z.object({ ...metadata, name: z.string().min(1).max(60), name_sw: z.string().min(1).max(60),
  benefits: z.string().max(255).nullable(), benefits_sw: z.string().max(255).nullable() });
export async function loadBusinessTypes(signal?: AbortSignal) {
  return parse(z.object({ data: z.array(businessType) }), await staffRequest(`${base}/business-types`, undefined, signal)).data;
}
export async function createBusinessType(command: BusinessTypeCreate, key: string) {
  return parse(z.object({ data: businessType }), await staffRequest(`${base}/business-types`, command, undefined, false, key)).data;
}
/** Rename a business type or change its benefits; 409 business_type_exists or version_conflict. */
export async function updateBusinessType(typeId: string, command: BusinessTypeUpdate, key: string) {
  return parse(z.object({ data: businessType }), await staffRequest(`${base}/business-types/${encodeURIComponent(typeId)}`, command, undefined, false, key, 'PATCH')).data;
}
/** Delete a business type with no categories under it; 409 business_type_in_use otherwise. Needs fresh marketplace.manage proof. */
export async function deleteBusinessType(typeId: string, command: Confirmation, key: string) {
  return parse(z.object({ data: z.object({ deleted: z.literal(true) }) }),
    await staffRequest(`${base}/business-types/${encodeURIComponent(typeId)}/deletion`, command, undefined, false, key)).data;
}

export async function loadShops(filters: { page: number; status?: ShopStatus | 'onboarding'; q?: string }, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(filters.page) });
  if (filters.status) params.set('status', filters.status);
  if (filters.q) params.set('q', filters.q);
  return parse(z.object({ data: z.array(shop), meta: z.object({ pagination, server_time: timestamp }) }), await staffRequest(`${base}/shops?${params}`, undefined, signal));
}
/** Merchant app sign-ups that have not registered a business (no shop that is not deleted), oldest first. */
const merchantAccount = z.object({ id: z.string(), display_name: z.string(), status: z.string(), email_masked: z.string().nullable(),
  phone_masked: z.string().nullable(), phone_verified: z.boolean(), created_at: timestamp }).strict();
export async function loadMerchantAccounts(page: number, signal?: AbortSignal): Promise<{ data: MerchantAccount[]; meta: { pagination: z.infer<typeof pagination> } }> {
  return parse(z.object({ data: z.array(merchantAccount), meta: z.object({ pagination, server_time: timestamp }) }),
    await staffRequest(`${base}/merchant-accounts?page=${page}`, undefined, signal));
}
export async function loadShop(shopId: string, signal?: AbortSignal) {
  return oneShop(await staffRequest(`${base}/shops/${encodeURIComponent(shopId)}`, undefined, signal));
}
/** Permanently delete a merchant shop and its data. Super Administrator only; money records stay under an anonymous shop. */
export async function deleteShopPermanently(shopId: string, command: Confirmation, key: string) {
  return parse(z.object({ data: z.object({ deleted: z.literal(true), records_kept: z.boolean().default(false) }) }),
    await staffRequest(`${base}/shops/${encodeURIComponent(shopId)}/permanent-deletion`, command, undefined, false, key)).data;
}
/** Permanently delete a partner that was already deleted (archived). Super Administrator only; the server enforces it. */
export async function deletePartnerPermanently(partnerId: string, command: Confirmation, key: string) {
  return parse(z.object({ data: z.object({ deleted: z.literal(true) }) }),
    await staffRequest(`${base}/partners/${encodeURIComponent(partnerId)}/permanent-deletion`, command, undefined, false, key)).data;
}
/** Permanently delete every deleted (archived) partner; ones with offers are kept. 409 deleted_partners_changed when the total moved. */
export async function deleteAllDeletedPartners(command: components['schemas']['DeleteAllPartnersCommand'], key: string) {
  return parse(z.object({ data: z.object({ deleted: z.number().int().nonnegative(), kept: z.number().int().nonnegative() }) }),
    await staffRequest(`${base}/partners/deleted/permanent-deletion`, command, undefined, false, key)).data;
}
export async function reviewShop(shopId: string, command: Confirmation & { decision: 'approve' | 'reject' | 'suspend'; evidence: string | null; testing?: true }, key: string) {
  return oneShop(await staffRequest(`${base}/shops/${encodeURIComponent(shopId)}/review`, command, undefined, false, key));
}

/** Private licence file: purpose is audited and each key is consumed once, so always pass a fresh key. */
export async function readLicence(kind: 'partners' | 'shops', recordId: string, command: Confirmation & { purpose: string }, signal?: AbortSignal) {
  const blob = await staffRequest(`${base}/${kind}/${encodeURIComponent(recordId)}/business-licence/evidence`, command, signal, false, crypto.randomUUID(), 'POST', 'blob');
  if (!(blob instanceof Blob)) throw new StaffAuthError(0, 'unavailable');
  return blob;
}

const money = z.object({ currency: z.literal('TZS'), amount_minor: z.number().int().nonnegative() });
const copy = z.object({ en: z.string(), sw: z.string() });
const offer: z.ZodType<ConsoleOffer> = z.object({
  ...metadata, partner_id: id, partner_name: z.string(), title: copy, audience: z.enum(['all', 'clients', 'drivers']),
  status: z.enum(['draft', 'published', 'suspended', 'expired', 'deleted']), starts_at: timestamp, ends_at: timestamp,
  deleted_at: timestamp.nullable().default(null), deleted_by: id.nullable().default(null), deleted_by_name: z.string().nullable().default(null),
  redemption_limit: z.number().int().positive().nullable(),
  discount_percent: z.number().int().min(1).max(100).nullable(), discount_code: z.string().regex(/^[A-Z0-9]{3,24}$/).nullable(),
  redemptions: z.object({ confirmed: z.number().int().nonnegative(), pending: z.number().int().nonnegative() }), confirmed_savings: money,
});
const redemption: z.ZodType<ConsoleRedemption> = z.object({
  ...metadata, offer_id: id, offer_title: copy, partner_id: id, partner_name: z.string(),
  member: z.object({ account_id: id, kind: z.enum(['client', 'driver', 'other']), label: z.string() }),
  quoted_amount_minor: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable().default(null), paid_amount_minor: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable().default(null),
  status: z.enum(['pending', 'confirmed', 'rejected', 'disputed']), claimed_savings: money, confirmed_savings: money.nullable(), has_evidence: z.boolean(),
});
type ListFilters = { page: number; q?: string; audience?: Audience; status?: string; partner_id?: string };
function listQuery(filters: ListFilters) {
  const params = new URLSearchParams({ page: String(filters.page) });
  for (const key of ['q', 'audience', 'status', 'partner_id'] as const) { const value = filters[key]; if (value && !(key === 'audience' && value === 'all')) params.set(key, value); }
  return params;
}
/** Offers by partner. Audience clients/drivers includes offers for everyone; it is left out of the request for "all". */
export async function loadOffers(filters: ListFilters, signal?: AbortSignal) {
  return parse(z.object({ data: z.array(offer), meta: z.object({ pagination, server_time: timestamp }) }), await staffRequest(`${base}/offers?${listQuery(filters)}`, undefined, signal));
}
/** Offers redeemed by members; members appear only by type and account ID. */
export async function loadRedemptions(filters: ListFilters, signal?: AbortSignal) {
  return parse(z.object({ data: z.array(redemption), meta: z.object({ pagination, server_time: timestamp }) }), await staffRequest(`${base}/redemptions?${listQuery(filters)}`, undefined, signal));
}
