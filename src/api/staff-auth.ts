import { z } from 'zod';
import type { components } from './generated/admin';

export type StaffBootstrap = components['schemas']['Bootstrap'];
export type StaffLogin = components['schemas']['LoginRequest'];
export type StaffAuthState = components['schemas']['AuthState'];
export type StaffMfaCode = components['schemas']['MfaCode'];
export type StaffMfaSetup = components['schemas']['MfaSetup'];
export type StaffPasswordCodeRequest = components['schemas']['StaffPasswordCodeRequest'];
export type StaffPasswordCodeSent = components['schemas']['StaffPasswordCodeSent'];
export type StaffPasswordChangeRequest = components['schemas']['StaffPasswordChangeRequest'];
export type StaffStepUpRequest = components['schemas']['StepUpRequest'];
export type StaffStepUp = components['schemas']['StepUp'];
export class StaffAuthError extends Error {
  constructor(public status: number, public code: string, public requestId?: string) { super(code); }
}
const bootstrapSchema: z.ZodType<StaffBootstrap> = z.object({
  staff_id: z.string().min(1), display_name: z.string().min(1).max(255), role: z.string().min(1), is_super_admin: z.boolean().default(false),
  permissions: z.array(z.custom<StaffBootstrap['permissions'][number]>(value => typeof value === 'string')),
  environment: z.enum(['local','testing','staging','production']), demo_mode: z.boolean(), demo_banner_required: z.boolean(),
  timezone: z.literal('Africa/Dar_es_Salaam'), locale: z.enum(['en','sw']), enabled_features: z.array(z.string()),
  open_sos_count: z.number().int().nonnegative().nullable(), session_expires_at: z.iso.datetime({ offset: true }), idle_expires_at: z.iso.datetime({ offset: true }),
});
const stateSchema: z.ZodType<StaffAuthState> = z.object({
  state: z.enum(['mfa_required','enrollment_required','password_change_required','authenticated','logged_out']), staff_id: z.string().nullable(), absolute_expires_at: z.iso.datetime({ offset: true }).nullable(),
});
export function origin() {
  const url = new URL(import.meta.env.VITE_API_BASE_URL || 'https://staging-api.ravultd.com');
  if (url.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(url.hostname)) throw new StaffAuthError(0, 'unavailable');
  return url.origin;
}
function csrfToken() {
  try { return decodeURIComponent(document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN='))?.slice(11) || ''); }
  catch { return ''; }
}
export async function staffRequest(path: string, body?: object | FormData, signal?: AbortSignal, csrfRefreshed = false, idempotencyKey?: string, method: 'POST' | 'PATCH' = 'POST', format: 'json' | 'blob' | 'csv' | 'receipt' = 'json'): Promise<unknown> {
  if (body && signal?.aborted) throw new StaffAuthError(0, 'unavailable');
  const token = body ? csrfToken() : '';
  if (body && !token) {
    if (csrfRefreshed) throw new StaffAuthError(419, 'csrf_expired');
    await staffRequest('/sanctum/csrf-cookie', undefined, signal);
    return staffRequest(path, body, signal, true, idempotencyKey, method, format);
  }
  // Mail submission is synchronous on the existing reset contract. Give this command room
  // to finish its bounded SMTP exchange without relaxing other console request deadlines.
  const timeoutMs = format === 'blob' ? 60_000 : body && /^\/api\/v1\/admin\/console\/users\/[^/]+\/password-reset$/.test(path) ? 45_000 : 15_000;
  let response: Response;
  try {
    response = await fetch(new URL(path, origin()), {
      method: body ? method : 'GET', credentials: 'include', redirect: 'error', cache: 'no-store',
      // A FormData body sets its own multipart boundary, so it must not carry a JSON content type.
      headers: { Accept: 'application/json', ...(body ? { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), 'X-XSRF-TOKEN': token } : {}), ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
      ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}), signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
    });
  } catch { throw new StaffAuthError(0, 'unavailable'); }
  // Laravel rejects 419 before the controller runs. Refresh once, reread the
  // cookie, then retry that rejected POST; never replay a 401, 429 or timeout.
  if (response.status === 419 && body && !csrfRefreshed) {
    await staffRequest('/sanctum/csrf-cookie', undefined, signal);
    return staffRequest(path, body, signal, true, idempotencyKey, method, format);
  }
  if (!response.ok) {
    let code = response.status === 401 ? 'unauthenticated' : 'request_failed';
    let requestId: string | undefined;
    try {
      const body: unknown = await response.json();
      const known = z.object({ error: z.string().max(100) }).safeParse(body);
      const reference = z.object({ request_id: z.string().regex(/^[a-zA-Z0-9_-]{8,100}$/) }).safeParse(body);
      if (reference.success) requestId = reference.data.request_id;
      // A Laravel validation failure names its fields but no code: keep the field names (never their messages) so the console can say what was refused.
      const invalid = z.object({ errors: z.record(z.string().regex(/^[A-Za-z0-9_.*]{1,60}$/), z.unknown()) }).safeParse(body);
      if (known.success) code = known.data.error;
      else if (invalid.success && Object.keys(invalid.data.errors).length) code = `invalid:${Object.keys(invalid.data.errors).slice(0, 3).join(',')}`;
    } catch { /* Do not display raw server messages or HTML. */ }
    throw new StaffAuthError(response.status, code, requestId);
  }
  if (response.status === 204) return null;
  if (format === 'receipt') {
    if ((response.headers.get('content-type') ?? '').split(';')[0] !== 'text/plain') throw new StaffAuthError(0, 'unavailable');
    return response.blob();
  }
  if (format === 'csv') {
    if ((response.headers.get('content-type') ?? '').split(';')[0] !== 'text/csv') throw new StaffAuthError(0, 'unavailable');
    return response.blob();
  }
  if (format === 'blob') {
    if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes((response.headers.get('content-type') ?? '').split(';')[0] ?? '')) throw new StaffAuthError(0, 'unavailable');
    return response.blob();
  }
  if (!response.headers.get('content-type')?.includes('application/json')) throw new StaffAuthError(0, 'unavailable');
  try { return await response.json() as unknown; } catch { throw new StaffAuthError(0, 'unavailable'); }
}
const request = staffRequest;
function data(value: unknown): unknown { return z.object({ data: z.unknown() }).parse(value).data; }
export async function loadStaffSession(): Promise<StaffBootstrap> {
  const result = bootstrapSchema.safeParse(data(await request('/api/v1/admin/console/bootstrap')));
  if (!result.success) throw new StaffAuthError(0, 'unavailable');
  if (Math.min(Date.parse(result.data.session_expires_at), Date.parse(result.data.idle_expires_at)) <= Date.now()) throw new StaffAuthError(401, 'session_expired');
  return result.data;
}
export async function signInStaff(values: StaffLogin): Promise<StaffAuthState> {
  await request('/sanctum/csrf-cookie');
  return stateSchema.parse(data(await request('/api/v1/admin/console/auth/login', values)));
}
export async function verifyStaffMfa(values: StaffMfaCode): Promise<StaffAuthState> {
  return stateSchema.parse(data(await request('/api/v1/admin/console/auth/mfa/verify', values)));
}
export async function signOutStaff(): Promise<void> {
  await request('/sanctum/csrf-cookie');
  await request('/api/v1/admin/console/auth/logout', {});
}
export async function setupStaffMfa(): Promise<StaffMfaSetup> {
  return z.object({ secret: z.string().min(16), otpauth_uri: z.string().startsWith('otpauth://totp/') }).parse(data(await request('/api/v1/admin/console/auth/mfa/setup', {})));
}
export async function confirmStaffMfa(values: StaffMfaCode): Promise<StaffAuthState> {
  return stateSchema.parse(data(await request('/api/v1/admin/console/auth/mfa/confirm', values)));
}
export async function sendPasswordCode(values: StaffPasswordCodeRequest, signal?: AbortSignal): Promise<StaffPasswordCodeSent> {
  await request('/sanctum/csrf-cookie', undefined, signal);
  if (signal?.aborted) throw new StaffAuthError(0, 'unavailable');
  return z.object({ expires_in: z.literal(600), resend_after: z.literal(60) }).strict().parse(data(await request('/api/v1/admin/console/auth/password/code', values, signal)));
}
export async function changeStaffPassword(values: StaffPasswordChangeRequest, signal?: AbortSignal): Promise<void> {
  const result = stateSchema.parse(data(await request('/api/v1/admin/console/auth/password/change', values, signal)));
  if (result.state !== 'logged_out') throw new StaffAuthError(0, 'unavailable');
}

export async function reauthenticateStaff(values: StaffStepUpRequest, signal?: AbortSignal): Promise<StaffStepUp> {
  await request('/sanctum/csrf-cookie', undefined, signal);
  const result = z.object({ action: z.string(), expires_at: z.iso.datetime({ offset: true }) }).strict()
    .parse(data(await request('/api/v1/admin/console/auth/step-up', values, signal)));
  if (result.action !== values.action || Date.parse(result.expires_at) <= Date.now()) throw new StaffAuthError(401, 'step_up_expired');
  return result;
}
