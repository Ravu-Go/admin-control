import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';
export type SosIncident=components['schemas']['SosIncident'];
export type SosDetail=components['schemas']['SosIncidentDetail'];
export type SosEvent=components['schemas']['SosEvent'];
export type SosDisclosure=components['schemas']['SosDisclosure'];
export type SosStream=components['schemas']['SosStream'];
export type SosResponder=components['schemas']['SosRosterResponse']['data'][number];
const id=z.string().min(1),date=z.iso.datetime({offset:true}),version=z.number().int().positive();
const event:z.ZodType<SosEvent>=z.object({id,actor_id:id,event:z.string(),note:z.string().nullable(),created_at:date});
const properties={id,version,trip_id:id,person:z.object({id,display_name:z.string(),kind:z.enum(['driver','client'])}),status:z.enum(['received','acknowledged','contacting','escalated','resolved']),assigned_to:id.nullable(),received_at:date,updated_at:date,acknowledged_at:date.nullable(),resolved_at:date.nullable(),position_at:date.nullable(),accuracy_meters:z.number().int().positive().nullable(),location_stale_after_seconds:z.number().int().positive(),location:z.null(),outcome:z.null(),follow_up_owner_id:id.nullable()};
const incident:z.ZodType<SosIncident>=z.object(properties);
const detail:z.ZodType<SosDetail>=z.object({...properties,events:z.array(event).max(100)});
export const sosKeys={all:['sos'] as const,list:(filter:string,page:number)=>['sos','list',filter,page] as const,detail:(id:string)=>['sos','detail',id] as const};
function parse<T>(schema:z.ZodType<T>,value:unknown):T{const result=schema.safeParse(value);if(!result.success)throw new StaffAuthError(0,'unavailable');return result.data;}
const base='/api/v1/admin/console/';
export async function loadSos(filter='open',page=1,signal?:AbortSignal){
  return parse(z.object({data:z.array(incident),meta:z.object({server_time:date,open_count:z.number().int().nonnegative(),unassigned_count:z.number().int().nonnegative(),pagination:z.object({page:version,last_page:version,per_page:version,total:z.number().int().nonnegative()})})}),await staffRequest(`${base}sos?filter=${encodeURIComponent(filter)}&page=${page}`,undefined,signal));
}
export async function loadSosDetail(id:string,signal?:AbortSignal){return parse(z.object({data:detail,meta:z.object({server_time:date})}),await staffRequest(`${base}sos/${encodeURIComponent(id)}`,undefined,signal));}
export async function loadSosResponders(id:string,page=1,signal?:AbortSignal){return parse(z.object({data:z.array(z.object({id:z.string(),label:z.string()})),meta:z.object({page:version,last_page:version})}),await staffRequest(`${base}sos/${encodeURIComponent(id)}/responders?page=${page}`,undefined,signal));}
export type SosCommand=components['schemas']['ConfirmedVersion']|components['schemas']['IncidentAssign']|components['schemas']['IncidentTransition']|components['schemas']['IncidentNote']|components['schemas']['IncidentClose'];
export async function commandSos(id:string,action:'acknowledge'|'assignment'|'transitions'|'notes'|'closure',command:SosCommand,key:string){return parse(z.object({data:incident}),await staffRequest(`${base}sos/${encodeURIComponent(id)}/${action}`,command,undefined,false,key)).data;}
export async function discloseSos(id:string,command:components['schemas']['ConfirmedVersion'],key:string,signal?:AbortSignal){
  const disclosure:z.ZodType<SosDisclosure>=z.object({incident_id:z.string(),version,expires_at:date,location:z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)}).nullable(),contacts:z.array(z.object({kind:z.enum(['driver','client']),phone:z.string().regex(/^\+[1-9]\d{7,14}$/).nullable()})),events:z.array(event),outcome:z.string().nullable()});
  return parse(z.object({data:disclosure}),await staffRequest(`${base}sos/${encodeURIComponent(id)}/disclosures`,command,signal,false,key)).data;
}
export async function loadSosStream(signal?:AbortSignal){return parse(z.object({data:z.discriminatedUnion('available',[z.object({available:z.literal(false)}),z.object({available:z.literal(true),key:z.string(),host:z.string(),port:z.number().int().min(1).max(65535),channel:z.string().regex(/^private-console\.\d+\.\d+\.sos$/)})])}),await staffRequest(`${base}sos-stream`,undefined,signal)).data;}
export async function authorizeSosStream(socket_id:string,channel_name:string,signal:AbortSignal){return parse(z.object({auth:z.string()}),await staffRequest(`${base}sos-stream/auth`,{socket_id,channel_name},signal));}
