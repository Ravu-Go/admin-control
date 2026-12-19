import { testOrigin } from './test-origin';
import type { Page, WebSocketRoute } from '@playwright/test';
import type { TripDetail } from '../../src/api/trips';
import { mockStaffApi } from './staff-api';
export async function mockTripsApi(page:Page,options:{completed?:boolean;readOnly?:boolean;live?:boolean}={}){
  await mockStaffApi(page,{authenticated:true,enabledFeatures:['trips'],permissions:options.readOnly?['trips.read']:['trips.read','dispatch.manage','disputes.manage','pii.disclose','sos.read','accounts.read']});
  const now=new Date().toISOString();
  const record:TripDetail={id:'402',version:1,status:options.completed?'completed':'accepted',area_code:'DAR',rider:{id:'14',display_name:'Alex M.'},driver:{id:'15',display_name:'Amina M.'},fare_amount:600000,currency:'TZS',commission_amount:0,created_at:now,scheduled_at:null,accepted_at:now,started_at:options.completed?now:null,ended_at:options.completed?now:null,pickup:null,destination:null,
    receipt:options.completed?{fare_amount:600000,commission_amount:0,driver_gross_amount:600000,currency:'TZS',payment_method:'cash_direct_to_driver',fare_collected_at:now,ended_at:now,estimated_distance_meters:6400,estimated_duration_seconds:1080,trip_duration_seconds:1080,latra_levy_basis_points:100,latra_levy_amount:null,digital_payout_status:'not_applicable'}:null,
    events:[{id:'81',event:options.completed?'ride.completed':'ride.accepted',created_at:now}],disputes:[],safety_incident_ids:[],driver_eligibility_blockers:[]};
  const state={record,readCount:0,listCount:0,commands:[] as {body:Record<string,unknown>;key:string;path:string}[],status:200,commandStatus:200,empty:false,disclosures:0,authCalls:0,socket:null as WebSocketRoute|null,receiptSnapshot:null as TripDetail['receipt']};
  const headers={'access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,x-xsrf-token,idempotency-key','content-type':'application/json'};
  await page.route('**/api/v1/admin/console/auth/step-up',route=>route.fulfill({headers,json:{data:{action:'pii.disclose',expires_at:new Date(Date.now()+300000).toISOString()}}}));
  await page.route('**/api/v1/admin/console/dispatch-stream**',route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(new URL(route.request().url()).pathname.endsWith('/auth')){state.authCalls++;return route.fulfill({headers,json:{auth:'fictional-key:fictional-signature'}});}
    return route.fulfill({headers,json:{data:options.live?{available:true,key:'fictional-key',host:'staging-api.ravultd.com',port:443,channel:'private-console.1.1.dispatch'}:{available:false}}});
  });
  await page.route('**/api/v1/admin/console/disputes/*/resolution',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const body=route.request().postDataJSON();state.commands.push({body,key:(await route.request().allHeaders())['idempotency-key']??'',path:new URL(route.request().url()).pathname});
    if(state.commandStatus!==200)return route.fulfill({status:state.commandStatus,headers,json:{error:'retry_required'}});
    const dispute=record.disputes.find(value=>new URL(route.request().url()).pathname.includes(`/disputes/${value.id}/`));if(!dispute)return route.fulfill({status:404,headers,json:{error:'not_found'}});
    dispute.version++;dispute.status='resolved';dispute.resolved_at=new Date().toISOString();record.version++;
    return route.fulfill({headers,json:{data:{id:dispute.id,version:dispute.version,created_at:dispute.created_at,updated_at:dispute.resolved_at,created_by:'7',updated_by:'7',trip_id:record.id,receipt_id:dispute.receipt_hash,status:'resolved',summary:'Fictional',evidence_ids:body.evidence_ids,outcome:body.outcome},meta:{server_time:new Date().toISOString()}}});
  });
  await page.route('**/api/v1/admin/console/trips**',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const url=new URL(route.request().url()),path=url.pathname;
    const reply=(data:unknown,meta={})=>route.fulfill({status:state.status,headers,json:state.status===200?{data,meta:{server_time:new Date().toISOString(),...meta}}:{error:'unavailable'}});
    if(path.endsWith('/trips')){state.listCount++;const filter=url.searchParams.get('filter');const show=!state.empty&&(filter==='completed'?record.status==='completed':filter==='scheduled'?record.status==='scheduled':filter==='exceptions'?['cancelled','expired'].includes(record.status):!['completed','cancelled','expired'].includes(record.status));return reply(show?[record]:[],{active_count:['completed','cancelled','expired'].includes(record.status)?0:1,awaiting_assignment_count:record.driver?0:1,areas:['DAR'],pagination:{page:1,last_page:1,total:show?1:0,per_page:25}});}
    if(path.endsWith('/disclosures')){state.disclosures++;return reply({trip_id:record.id,version:record.version,expires_at:new Date(Date.now()+180000).toISOString(),pickup:'PRIVATE fictional Mlimani gate',destination:'PRIVATE fictional Samora destination',disputes:record.disputes.map(dispute=>({id:dispute.id,summary:'PRIVATE fictional dispute narrative'}))});}
    if(route.request().method()==='POST'){
      const body=route.request().postDataJSON();state.commands.push({body,key:(await route.request().allHeaders())['idempotency-key']??'',path});
      if(state.commandStatus!==200)return route.fulfill({status:state.commandStatus,headers,json:{error:'retry_required'}});
      record.version++;
      if(path.endsWith('/reassignment')){record.status='searching';record.driver=null;}
      if(path.endsWith('/cancellation'))record.status='cancelled';
      if(path.endsWith('/disputes')){state.receiptSnapshot=structuredClone(record.receipt);record.disputes.push({id:'92',version:1,status:'open',support_ticket_id:'901',receipt_hash:'a'.repeat(64),created_at:new Date().toISOString(),resolved_at:null,evidence:['receipt:'+'a'.repeat(64),'ticket:901'],summary:null});}
      return reply(record);
    }
    state.readCount++;return reply(record);
  });
  if(options.live)await page.routeWebSocket('wss://staging-api.ravultd.com/app/**',socket=>{
    state.socket=socket;socket.send(JSON.stringify({event:'pusher:connection_established',data:JSON.stringify({socket_id:'123.456',activity_timeout:120})}));
    socket.onMessage(message=>{const event=JSON.parse(String(message));if(event.event==='pusher:subscribe')socket.send(JSON.stringify({event:'pusher_internal:subscription_succeeded',channel:event.data.channel,data:'{}'}));if(event.event==='pusher:ping')socket.send(JSON.stringify({event:'pusher:pong',data:'{}'}));});
  });
  return state;
}
