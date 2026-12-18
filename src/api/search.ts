import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

export type MemberSearchHit = components['schemas']['SearchHit'];
const hit: z.ZodType<MemberSearchHit> = z.object({
  type: z.enum(['account', 'trip', 'payment', 'case']), id: z.string().min(1).max(100), masked_label: z.string().max(300), route: z.string().regex(/^\/(accounts|trips|payments|verification)\/[0-9]{1,18}$/),
}).strict();
const response = z.object({ data: z.array(hit).max(20), meta: z.object({ server_time: z.string(), request_id: z.string().nullable().optional() }) });

/** A full Tanzanian mobile number in any common spelling (+255 7XX…, 07XX…, 7XXXXXXXX). */
export const looksLikePhone = (query: string) => /^(?:\+?255|0)?[67][0-9]{8}$/.test(query.replace(/[\s().-]/g, ''));
/** Name words with at least three letters in all; shorter probes are refused by the API anyway. */
export const looksLikeName = (query: string) => /^[\p{L}\p{M}\s.'-]+$/u.test(query) && query.replace(/[^\p{L}\p{M}]/gu, '').length >= 3;

/** Members by name or full phone number, plus their open cases, recent trips and payments. POST keeps the query out of URLs. */
export async function searchMembers(q: string, signal?: AbortSignal): Promise<MemberSearchHit[]> {
  const result = response.safeParse(await staffRequest('/api/v1/admin/console/search', { q }, signal));
  if (!result.success) throw new StaffAuthError(0, 'unavailable');
  return result.data.data;
}
