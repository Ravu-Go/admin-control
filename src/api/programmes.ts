import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';
import type { ConfirmedCommand } from '../design/components';

export type ProgrammeDraft = components['schemas']['ConsoleProgrammeDraft'];
export type ProgrammeFields = Omit<components['schemas']['ProgrammeDraftCreate'], 'reason' | 'confirmed' | 'publish'>;
const id=z.string().regex(/^[0-9]{1,18}$/),version=z.number().int().positive(),date=z.iso.datetime({offset:true}),copy=z.object({en:z.string(),sw:z.string()});
export const programmeSchema:z.ZodType<ProgrammeDraft>=z.object({id,version,revision:version,status:z.enum(['draft','pending','approved','rejected','published','retired']),terms:copy,audience:z.enum(['all','client','driver']).nullable(),qualification_rule:z.enum(['first_completed_ride','first_membership_payment']).nullable(),reward_type:z.enum(['credit','benefit']).nullable(),reward_amount_minor:z.number().int().min(100).max(10000000000).multipleOf(100).nullable(),benefit:copy,max_rewards_per_referrer:z.number().int().min(1).max(100000).nullable(),effective_at:date.nullable(),ends_at:date.nullable(),currency:z.literal('TZS'),requested_by:id,reviewed_by:id.nullable(),request_hash:z.string().regex(/^[a-f0-9]{64}$/),missing_terms:z.array(z.string()),baseline_current:z.boolean(),terms_status:z.enum(['approved','not_approved']),can_edit:z.boolean(),can_submit:z.boolean(),can_review:z.boolean(),can_approve:z.boolean(),can_publish:z.boolean(),published_at:date.nullable()});
const meta={server_time:date,reward_issuance_available:z.literal(false)};
const result=z.object({data:programmeSchema,meta:z.object(meta)});
function parse<T>(schema:z.ZodType<T>,value:unknown):T{const parsed=schema.safeParse(value);if(!parsed.success)throw new StaffAuthError(0,'unavailable');return parsed.data;}
const base='/api/v1/admin/console/referral-programme-drafts';
export const programmeKeys={all:['referrals','governance'] as const,list:(page:number)=>['referrals','governance',page] as const};
export async function loadProgrammeDrafts(page:number,signal?:AbortSignal){return parse(z.object({data:z.array(programmeSchema),meta:z.object({...meta,pagination:z.object({page:version,last_page:version,per_page:version.max(100),total:z.number().int().nonnegative()})})}),await staffRequest(`${base}?page=${page}`,undefined,signal));}
/** save_publish is the Super Administrator's one step: save the terms and publish them in the same request. */
export type ProgrammeAction='create'|'edit'|'save_publish'|'submit'|'approve'|'reject'|'publish';
export async function programmeCommand(requested:ProgrammeAction,row:ProgrammeDraft|null,fields:ProgrammeFields,command:ConfirmedCommand){
  const publish=requested==='save_publish',action:ProgrammeAction=publish?(row?'edit':'create'):requested;
  const body={reason:command.reason,confirmed:command.confirmed,...(row?{version:command.version}:{}),...(['create','edit'].includes(action)?{terms:{en:fields.terms.en,sw:fields.terms.sw},audience:fields.audience,qualification_rule:fields.qualification_rule,reward_type:fields.reward_type,reward_amount_minor:fields.reward_amount_minor,benefit:{en:fields.benefit.en,sw:fields.benefit.sw},max_rewards_per_referrer:fields.max_rewards_per_referrer,effective_at:fields.effective_at,ends_at:fields.ends_at,...(publish?{publish:true}:{})}:{}),...(['approve','reject'].includes(action)?{decision:action==='approve'?'approve':'reject',request_hash:row?.request_hash}:{})};
  const suffix=action==='create'?'':`/${encodeURIComponent(row?.id ?? '')}${action==='edit'?'':`/${['approve','reject'].includes(action)?'review':action}`}`;
  return parse(result,await staffRequest(base+suffix,body,undefined,false,command.idempotencyKey,action==='edit'?'PATCH':'POST')).data;
}
