import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';
export type Trip=components['schemas']['ConsoleTrip'];
export type TripDetail=components['schemas']['ConsoleTripDetail'];
export type TripPrivate=components['schemas']['ConsoleTripDisclosure'];
export type TripReceipt=components['schemas']['ConsoleTripReceipt'];
const id=z.string().min(1),date=z.iso.datetime({offset:true}),integer=z.number().int().nonnegative(),version=z.number().int().positive();
const person=z.object({id,display_name:z.string()});
const fields={id,version,status:z.enum(['scheduled','searching','accepted','arrived','in_progress','awaiting_fare','completed','cancelled','expired']),area_code:z.string().nullable(),rider:person.nullable(),driver:person.nullable(),fare_amount:integer,currency:z.literal('TZS'),commission_amount:z.literal(0),created_at:date,scheduled_at:date.nullable(),accepted_at:date.nullable(),started_at:date.nullable(),ended_at:date.nullable(),pickup:z.null(),destination:z.null()};
const trip:z.ZodType<Trip>=z.object(fields);
const receipt:z.ZodType<TripReceipt>=z.object({fare_amount:integer,commission_amount:z.literal(0),driver_gross_amount:integer,currency:z.literal('TZS'),payment_method:z.literal('cash_direct_to_driver'),fare_collected_at:date.nullable(),ended_at:date.nullable(),estimated_distance_meters:integer,estimated_duration_seconds:integer,trip_duration_seconds:integer.nullable(),latra_levy_basis_points:integer,latra_levy_amount:z.null(),digital_payout_status:z.literal('not_applicable')});
const detail:z.ZodType<TripDetail>=z.object({...fields,receipt:receipt.nullable(),events:z.array(z.object({id,event:z.string(),created_at:date})).max(100),disputes:z.array(z.object({id,version,status:z.enum(['open','under_review','resolved']),support_ticket_id:id.nullable(),receipt_hash:z.string().regex(/^[a-f0-9]{64}$/),created_at:date,resolved_at:date.nullable(),evidence:z.array(z.string().regex(/^(receipt:[a-f0-9]{64}|ticket:[1-9][0-9]{0,17})$/)).max(2),summary:z.null()})).max(50),safety_incident_ids:z.array(id).max(50),driver_eligibility_blockers:z.array(z.string())});
export const tripKeys={all:['trips'] as const,list:(filter:string,page:number,area:string)=>['trips','list',filter,page,area] as const,detail:(id:string)=>['trips','detail',id] as const};
const base='/api/v1/admin/console/trips';
function parse<T>(schema:z.ZodType<T>,value:unknown):T{const result=schema.safeParse(value);if(!result.success)throw new StaffAuthError(0,'unavailable');return result.data;}
export async function loadTrips(filter='live',page=1,area='',signal?:AbortSignal){return parse(z.object({data:z.array(trip),meta:z.object({server_time:date,active_count:integer,awaiting_assignment_count:integer,areas:z.array(z.string()),pagination:z.object({page:version,last_page:version,per_page:version,total:integer})})}),await staffRequest(`${base}?filter=${encodeURIComponent(filter)}&page=${page}${area?`&area_code=${encodeURIComponent(area)}`:''}`,undefined,signal));}
export async function loadTrip(id:string,signal?:AbortSignal){return parse(z.object({data:detail,meta:z.object({server_time:date})}),await staffRequest(`${base}/${encodeURIComponent(id)}`,undefined,signal));}
export type TripAction='dispatch'|'reassignment'|'cancellation'|'disputes';
export async function commandTrip(id:string,action:TripAction,command:components['schemas']['ConsoleTripCommand']|components['schemas']['ConsoleTripDisputeCommand'],key:string){return parse(z.object({data:trip}),await staffRequest(`${base}/${encodeURIComponent(id)}/${action}`,command,undefined,false,key)).data;}
export async function discloseTrip(tripId:string,command:components['schemas']['ConsoleTripCommand'],key:string,signal:AbortSignal){const schema:z.ZodType<TripPrivate>=z.object({trip_id:z.string().min(1),version,expires_at:date,pickup:z.string(),destination:z.string(),disputes:z.array(z.object({id,summary:z.string()})).max(50)});return parse(z.object({data:schema}),await staffRequest(`${base}/${encodeURIComponent(tripId)}/disclosures`,command,signal,false,key)).data;}
export type DisputeResolution=components['schemas']['DisputeDecision'];
/** Record the outcome of an open dispute. It cites the frozen receipt and changes no fare, payout or refund. */
export async function resolveDispute(disputeId:string,body:DisputeResolution,key:string){const schema=z.object({id,version,status:z.literal('resolved'),outcome:z.string().nullable()}).loose();return parse(z.object({data:schema}),await staffRequest(`/api/v1/admin/console/disputes/${encodeURIComponent(disputeId)}/resolution`,body,undefined,false,key)).data;}
