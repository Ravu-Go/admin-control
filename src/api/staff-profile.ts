import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

export type StaffProfile = components['schemas']['StaffProfile'];
export type StaffPhoneCodeSent = components['schemas']['StaffPhoneCodeSent'];

const profile: z.ZodType<StaffProfile> = z.object({
  staff_id: z.string().regex(/^[0-9]{1,18}$/), display_name: z.string().min(1).max(255), email: z.string().min(3),
  phone: z.string().nullable(), phone_verified: z.boolean(), version: z.number().int().nonnegative(),
});
const codeSent: z.ZodType<StaffPhoneCodeSent> = z.object({
  challenge_id: z.uuid(), expires_at: z.iso.datetime({ offset: true }), expires_in: z.literal(300), resend_after: z.literal(60),
});
const envelope = <T>(data: z.ZodType<T>) => z.object({ data, meta: z.object({ server_time: z.iso.datetime({ offset: true }) }) });

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = envelope(schema).safeParse(value);
  if (!result.success) throw new StaffAuthError(0, 'unavailable');
  return result.data.data;
}

/** Tanzanian mobile numbers the API accepts: +255 then 6 or 7 and eight digits. Spaces and a leading 0 are normalised. */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, '');
  const local = /^0[67][0-9]{8}$/.test(digits) ? `+255${digits.slice(1)}` : /^255[67][0-9]{8}$/.test(digits) ? `+${digits}` : digits;
  return /^\+255[67][0-9]{8}$/.test(local) ? local : null;
}

export async function loadOwnProfile(signal?: AbortSignal) {
  return parse(profile, await staffRequest('/api/v1/admin/console/profile', undefined, signal));
}

/** Own display name only; confirmation and the current version, no reason (owner decision). */
export async function updateOwnName(name: string, version: number, idempotencyKey: string) {
  return parse(profile, await staffRequest('/api/v1/admin/console/profile', { name, version, confirmed: true }, undefined, false, idempotencyKey, 'PATCH'));
}

/** The account keeps its current number until the code sent to the new one is proven. */
export async function sendPhoneCode(phone: string, currentPassword: string, signal?: AbortSignal) {
  return parse(codeSent, await staffRequest('/api/v1/admin/console/auth/phone/code', { phone, current_password: currentPassword }, signal));
}

export async function verifyPhone(challengeId: string, code: string, signal?: AbortSignal) {
  return parse(profile, await staffRequest('/api/v1/admin/console/auth/phone/verify', { challenge_id: challengeId, code }, signal));
}
