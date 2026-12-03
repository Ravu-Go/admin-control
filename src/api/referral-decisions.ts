import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';
import { referralSchema } from './referrals';
export type Investigation = components['schemas']['ConsoleReferralInvestigation'];
export type Proposal = components['schemas']['ConsoleReferralDecisionView'];
export type Command = components['schemas']['ConfirmedVersion'];
const id=z.string().regex(/^[0-9]{1,18}$/),version=z.number().int().positive(),hash=z.string().regex(/^[a-f0-9]{64}$/),date=z.iso.datetime({offset:true}),evidenceId=z.string().regex(/^account:[1-9][0-9]{0,17}:v[1-9][0-9]{0,9}$/);
const proposal: z.ZodType<Proposal>=z.object({id,version,referral_version:version,requested_by:id,decision:z.enum(['qualify','decline','human_review']),request_hash:hash,public_reason:z.string().nullable(),evidence_ids:z.array(evidenceId),created_at:date,review:z.object({decision:z.enum(['approve','reject']),reviewed_by:id,created_at:date}).nullable()});
const investigation: z.ZodType<Investigation>=z.object({case:referralSchema,investigation:z.object({evidence:z.array(z.object({id:evidenceId,label:z.string(),account_id:id})),source_hash:hash,qualify_available:z.literal(false),reward_issuance_available:z.literal(false),blockers:z.array(z.string()),can_propose:z.boolean(),can_review:z.boolean(),can_approve:z.boolean(),current:z.boolean(),history:z.array(proposal).max(50)})});
const mutation=z.object({data:z.object({id,version,referral_version:version,request_hash:hash,status:z.enum(['pending','approved','rejected'])})});
function parse<T>(schema:z.ZodType<T>,value:unknown):T {const result=schema.safeParse(value);if(!result.success)throw new StaffAuthError(0,'unavailable');return result.data;}
const base='/api/v1/admin/console/referrals';
export async function loadInvestigation(id:string,signal?:AbortSignal){return parse(z.object({data:investigation}),await staffRequest(`${base}/${encodeURIComponent(id)}/investigation`,undefined,signal)).data;}
export type Draft={decision:'decline'|'human_review';public_reason:string;evidence_ids:string[];source_hash:string};
export async function proposeDecision(id:string,draft:Draft,command:Command,key:string){return parse(mutation,await staffRequest(`${base}/${encodeURIComponent(id)}/decision`,{decision:draft.decision,public_reason:draft.public_reason,evidence_ids:draft.evidence_ids,source_hash:draft.source_hash,version:command.version,confirmed:command.confirmed,reason:command.reason},undefined,false,key)).data;}
export async function reviewDecision(id:string,proposal:Proposal,decision:'approve'|'reject',command:Command,key:string){return parse(mutation,await staffRequest(`${base}/${encodeURIComponent(id)}/decisions/${encodeURIComponent(proposal.id)}/review`,{version:command.version,confirmed:command.confirmed,reason:command.reason,decision,request_hash:proposal.request_hash},undefined,false,key)).data;}
