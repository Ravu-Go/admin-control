import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';

export type Referral = components['schemas']['ConsoleReferral'];
export type RewardEntry = components['schemas']['ConsoleRewardEntry'];
export type Programme = components['schemas']['ConsoleProgrammeStatus'];
const id = z.string().regex(/^[0-9]{1,18}$/), integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), version = integer.positive(), date = z.iso.datetime({ offset: true });
const person = z.object({ id, display_name: z.string() });
export const referralSchema: z.ZodType<Referral> = z.object({ id, version, reference: z.string(), referrer: person, invitee: person, surface: z.enum(['client','driver','other']), attribution_status: z.enum(['recorded','blocked','disputed']), qualification_status: z.enum(['pending','qualified','declined','human_review']), reward_status: z.enum(['not_requested','pending','credited','reversed','unconfirmed']), review_required: z.boolean(), programme_version_id: id.nullable(), qualification: z.object({ rule: z.enum(['first_completed_ride','first_membership_payment']), evidence_id: z.string().regex(/^(ride|payment):[1-9][0-9]{0,17}$/), occurred_at: date, qualified_at: date.nullable(), review_reasons: z.array(z.enum(['referrer_was_trip_counterpart','participant_not_active'])) }).nullable(), created_at: date, updated_at: date });
const entry: z.ZodType<RewardEntry> = z.object({ id, referral_id: id, kind: z.string(), amount_minor: z.number().int().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER), currency: z.literal('TZS'), reverses_id: id.nullable(), created_at: date });
const programme: z.ZodType<Programme> = z.object({ id, version, revision: version, recorded_status: z.enum(['not_approved','draft','pending','approved','published','retired','rejected']), terms_status: z.enum(['not_approved','approved']), reward_amount_minor: integer.positive().multipleOf(100).nullable(), eligibility: z.enum(['first_completed_ride','first_membership_payment']).nullable(), max_rewards_per_referrer: version.nullable(), expiry: date.nullable(), currency: z.literal('TZS'), publication_available: z.literal(false) }).superRefine((value,ctx)=>{
  const privateValues=[value.reward_amount_minor,value.eligibility,value.max_rewards_per_referrer,value.expiry];
  if(value.terms_status==='not_approved'&&privateValues.some(item=>item!==null))ctx.addIssue({code:'custom',message:'Unapproved terms cannot be advertised.'});
  if(value.terms_status==='approved'&&(!['approved','published','retired'].includes(value.recorded_status)||value.eligibility===null||value.max_rewards_per_referrer===null||value.expiry===null))ctx.addIssue({code:'custom',message:'Approved programme proof is incomplete.'});
});
const pagination = z.object({ page: version, last_page: version, per_page: version.max(100), total: integer });
const baseMeta = { server_time: date, writes_available: z.literal(false) };
const summary = z.object({ invitations: integer, awaiting_qualification: integer, confirmed_rewards: integer, review_required: integer });
export type View = 'all' | 'needs_review' | 'ledger' | 'programme' | 'rewards';
export type Audience = 'all' | 'client' | 'driver';
function parse<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success) throw new StaffAuthError(0, 'unavailable'); return result.data; }
const base = '/api/v1/admin/console';
export const referralKeys = { all: ['referrals'] as const, list: (view: string, audience: string, page: number) => ['referrals','list',view,audience,page] as const, detail: (id: string) => ['referrals','detail',id] as const, ledger: (audience: string, page: number, id: string) => ['referrals','ledger',audience,page,id] as const, programmes: (page: number) => ['referrals','programmes',page] as const };
export async function loadReferrals(view: 'all' | 'needs_review', audience: Audience, page: number, signal?: AbortSignal) { return parse(z.object({ data: z.array(referralSchema), meta: z.object({ ...baseMeta, pagination, summary, filters: z.object({ view: z.enum(['all','needs_review']), audience: z.enum(['all','client','driver']) }), counts_scope: z.literal('permitted_referrals_for_audience') }) }), await staffRequest(`${base}/referrals?view=${view}&audience=${audience}&page=${page}`, undefined, signal)); }
export async function loadReferral(id: string, signal?: AbortSignal) { return parse(z.object({ data: referralSchema, meta: z.object(baseMeta) }), await staffRequest(`${base}/referrals/${encodeURIComponent(id)}`, undefined, signal)); }
export async function loadRewardLedger(audience: Audience, page: number, referralId = '', signal?: AbortSignal) { return parse(z.object({ data: z.array(entry), meta: z.object({ ...baseMeta, pagination, append_only: z.literal(true), cash_balance: z.literal(false) }) }), await staffRequest(`${base}/reward-ledger?audience=${audience}&page=${page}${referralId ? `&referral_id=${encodeURIComponent(referralId)}` : ''}`, undefined, signal)); }
export async function loadProgrammes(page: number, signal?: AbortSignal) { return parse(z.object({ data: z.array(programme), meta: z.object({ ...baseMeta, pagination }) }), await staffRequest(`${base}/referral-programmes?page=${page}`, undefined, signal)); }
