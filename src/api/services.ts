import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

export type Provider = components['schemas']['ConsoleServiceProvider'];
export type ProviderDetail = components['schemas']['ConsoleServiceProviderDetail'];
export type ServiceRequest = components['schemas']['ConsoleServiceRequest'];
export const categories = ['building_consultation', 'towing_recovery', 'salon', 'electrical', 'plumbing', 'babysitting'] as const;
export const providerStates = ['draft', 'pending', 'approved', 'published', 'paused', 'suspended', 'archived'] as const;
export const requestStates = ['awaiting_quote', 'quoted', 'accepted', 'declined', 'cancelled', 'completed', 'disputed'] as const;
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const id = z.string().regex(/^[0-9]{1,18}$/);
const time = z.iso.datetime({ offset: true }).nullable();
const provider = z.strictObject({ id, version: count.min(1), name: z.string(), category: z.string(), area_code: z.string(), status: z.enum([...providerStates, 'unknown']), verified_on_file: z.boolean(), credentials_on_file: z.boolean(), policies_on_file: z.boolean(), contact_masked: z.string(), open_requests: count, created_at: time, updated_at: time });
const request = z.strictObject({ id, version: count.min(1), provider_id: id, provider_name: z.string(), category: z.string(), area_code: z.string(), status: z.enum([...requestStates, 'unknown']), quoted_amount_minor: count.nullable(), currency: z.literal('TZS'), contact_consent: z.boolean(), consented_at: time, quote_expires_at: time, quote_expired: z.boolean(), proposed_at: time, accepted_at: time, created_at: time });
const meta = { server_time: z.iso.datetime({ offset: true }), request_id: z.string().nullable() };
const pagination = z.strictObject({ page: count.min(1), per_page: count.min(1).max(100), total: count, last_page: count.min(1) });
const providers = z.strictObject({ data: z.array(provider), meta: z.strictObject({ ...meta, pagination, summary: z.strictObject({ providers: count, published: count, awaiting_quote: count, open_requests: count }), categories: z.array(z.strictObject({ key: z.string(), total: count })), areas: z.array(z.string()), awaiting_requests: z.array(request) }) });
const requests = z.strictObject({ data: z.array(request), meta: z.strictObject({ ...meta, pagination }) });
export type ProviderPage = z.infer<typeof providers>;
export type RequestPage = z.infer<typeof requests>;
export type Filters = { page?: number; q?: string; category?: string; area_code?: string; status?: string; provider_id?: string };
export function parseService<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success) throw new StaffAuthError(0, 'unavailable'); return result.data; }
function query(filters: Filters) { const params = new URLSearchParams(); for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '') params.set(key, String(value)); return params.toString(); }
const base = '/api/v1/admin/console';
export async function loadProviders(filters: Filters, signal?: AbortSignal): Promise<ProviderPage> { return parseService(providers, await staffRequest(`${base}/service-providers?${query(filters)}`, undefined, signal)); }
export async function loadRequests(filters: Filters, signal?: AbortSignal): Promise<RequestPage> { return parseService(requests, await staffRequest(`${base}/service-requests?${query(filters)}`, undefined, signal)); }
export async function loadProvider(key: string, signal?: AbortSignal): Promise<ProviderDetail> { if (!id.safeParse(key).success) throw new StaffAuthError(404, 'not_found'); return parseService(z.strictObject({ data: provider.extend({ description: z.string(), policy_terms: z.string().nullable() }), meta: z.strictObject(meta) }), await staffRequest(`${base}/service-providers/${key}`, undefined, signal)).data; }
export async function loadServiceRequest(key: string, signal?: AbortSignal): Promise<ServiceRequest> { if (!id.safeParse(key).success) throw new StaffAuthError(404, 'not_found'); return parseService(z.strictObject({ data: request, meta: z.strictObject(meta) }), await staffRequest(`${base}/service-requests/${key}`, undefined, signal)).data; }
