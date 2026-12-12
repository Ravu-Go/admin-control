import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';
export type Template = components['schemas']['ConsoleCommunicationTemplate'];
export type Campaign = components['schemas']['ConsoleCommunicationCampaign'];
export type Preview = components['schemas']['CommunicationRecipientPreview'];
export type Delivery = components['schemas']['ConsoleCommunicationDelivery'];
export type TemplateCreate = components['schemas']['CommunicationTemplateCreate'];
export type CampaignCreate = components['schemas']['CommunicationCampaignCreate'];
export type Command = components['schemas']['CommunicationCommand'];
export type Schedule = components['schemas']['CommunicationSchedule'];
export type Review = components['schemas']['CommunicationTemplateReview'];
const id=z.string().regex(/^[0-9]{1,18}$/);const version=z.number().int().positive();const hash=z.string().regex(/^[a-f0-9]{64}$/);const time=z.iso.datetime({offset:true});
const copy=z.object({en:z.object({title:z.string(),body:z.string()}).strict(),sw:z.object({title:z.string(),body:z.string()}).strict()}).strict();
const classification=z.enum(['transactional','marketing']);const channel=z.enum(['in_app','sms','whatsapp','email','push']);const preference=z.enum(['reminders','trip_updates','receipts','offers']);
const template: z.ZodType<Template>=z.object({id,legacy_record:z.boolean(),key:z.string(),revision:version,version,request_hash:hash,classification,channel,preference,copy,copy_hash:hash,status:z.enum(['draft','pending','approved','published','retired']),created_at:time,can_manage:z.boolean(),can_review:z.boolean(),can_publish:z.boolean(),reviews:z.array(z.object({language:z.enum(['en','sw']),decision:z.enum(['approved','rejected'])}).strict())}).strict();
const campaign:z.ZodType<Campaign>=z.object({id,legacy_record:z.boolean(),version,request_hash:hash,template_id:id,template_version:version,classification,channel,preference,copy:copy.nullable(),copy_hash:hash.nullable(),audience:z.object({kind:z.enum(['all','clients','drivers','unknown'])}).strict(),timezone:z.literal('Africa/Dar_es_Salaam'),scheduled_at:time.nullable(),status:z.enum(['draft','scheduled','sending','completed','cancelled']),transport_status:z.enum(['not_connected','connected']),can_manage:z.boolean(),can_send:z.boolean()}).strict();
const preview:z.ZodType<Preview>=z.object({campaign_id:id,version,eligible_count:z.number().int().nonnegative(),excluded_count:z.number().int().nonnegative(),preview_hash:hash,expires_at:time,transport_status:z.enum(['not_connected','connected'])}).strict();
const delivery:z.ZodType<Delivery>=z.object({id,campaign_id:id,channel:z.string(),status:z.enum(['queued','submitted','delivered','failed','opted_out']),occurred_at:time}).strict();
const meta=z.object({page:version,last_page:version,total:z.number().int().nonnegative(),server_time:time}).strict();
export type Page<T>={data:T[];meta:z.infer<typeof meta>};
const base='/api/v1/admin/console';
function decode<T>(schema:z.ZodType<T>,value:unknown):T {const parsed=schema.safeParse(value);if(!parsed.success)throw new StaffAuthError(0,'unavailable');return parsed.data;}
export async function loadCommunication(kind:'templates',query:string,signal?:AbortSignal):Promise<Page<Template>>;
export async function loadCommunication(kind:'campaigns',query:string,signal?:AbortSignal):Promise<Page<Campaign>>;
export async function loadCommunication(kind:'deliveries',query:string,signal?:AbortSignal):Promise<Page<Delivery>>;
export async function loadCommunication(kind:'templates'|'campaigns'|'deliveries',query:string,signal?:AbortSignal):Promise<Page<Template>|Page<Campaign>|Page<Delivery>> {
 const raw=await staffRequest(`${base}/${kind==='templates'?'notification-templates':kind}?${query}`,undefined,signal);
 if(kind==='templates')return decode(z.object({data:z.array(template),meta}).strict(),raw);
 if(kind==='campaigns')return decode(z.object({data:z.array(campaign),meta}).strict(),raw);
 return decode(z.object({data:z.array(delivery),meta}).strict(),raw);
}
async function command<T>(path:string,body:object,key:string,schema:z.ZodType<T>,method:'POST'|'PATCH'='POST'):Promise<T>{return decode(z.object({data:schema,meta:z.object({server_time:time}).strict()}).strict(),await staffRequest(`${base}/${path}`,body,undefined,false,key,method)).data;}
export const createTemplate=(body:TemplateCreate,key:string)=>command('notification-templates',body,key,template);
export const editTemplate=(t:Template,body:TemplateCreate & Command,key:string)=>command(`notification-templates/${t.id}`,body,key,template,'PATCH');
export const reviewTemplate=(t:Template,body:Review,key:string)=>command(`notification-templates/${t.id}/language-reviews`,body,key,template);
export const publishTemplate=(t:Template,body:Command,key:string)=>command(`notification-templates/${t.id}/publish`,body,key,template);
export const createCampaign=(body:CampaignCreate,key:string)=>command('campaigns',body,key,campaign);
export const previewCampaign=(c:Campaign,body:Command,key:string)=>command(`campaigns/${c.id}/recipient-preview`,body,key,preview);
export const scheduleCampaign=(c:Campaign,body:Schedule,key:string)=>command(`campaigns/${c.id}/schedule`,body,key,campaign);
export const cancelCampaign=(c:Campaign,body:Command,key:string)=>command(`campaigns/${c.id}/cancel`,body,key,campaign);
