import { testOrigin } from './test-origin';
import type { Page, WebSocketRoute } from '@playwright/test';
import type { SosDetail } from '../../src/api/sos';
import { mockStaffApi } from './staff-api';
export async function mockSosApi(page:Page, options:{readOnly?:boolean;assigned?:boolean;live?:boolean}={}){
  const permissions=options.readOnly?['sos.read'] as const:['sos.read','sos.respond','sos.assign','pii.disclose'] as const;
  await mockStaffApi(page,{authenticated:true,enabledFeatures:['sos'],permissions:[...permissions]});
  const now=new Date().toISOString();
  const record:SosDetail={id:'82',version:1,trip_id:'402',person:{id:'14',kind:'driver',display_name:'Amina M.'},status:options.assigned?'contacting':'received',assigned_to:options.assigned?'STAFF-TEST-001':null,received_at:new Date(Date.now()-84000).toISOString(),updated_at:now,acknowledged_at:options.assigned?now:null,resolved_at:null,position_at:new Date(Date.now()-360000).toISOString(),accuracy_meters:25,location_stale_after_seconds:120,location:null,outcome:null,follow_up_owner_id:null,
    events:[{id:'91',actor_id:'14',event:options.assigned?'contacting':'received',note:null,created_at:now}]};
  const state={record,readCount:0,listCount:0,commands:[] as Record<string,unknown>[],status:200,disclosures:0,authCalls:0,socket:null as WebSocketRoute|null};
  const headers={'access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,x-xsrf-token,idempotency-key','content-type':'application/json'};
  await page.route('**/api/v1/admin/console/auth/step-up',route=>route.fulfill({headers,json:{data:{action:'pii.disclose',expires_at:new Date(Date.now()+300000).toISOString()}}}));
  await page.route('**/api/v1/admin/console/sos**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const reply=(data:unknown,meta={})=>route.fulfill({status:state.status,headers,json:state.status===200?{data,meta:{server_time:new Date().toISOString(),...meta}}:{error:'forbidden'}});
    if(path.endsWith('sos-stream'))return reply(options.live?{available:true,key:'fictional-public-key',host:'staging-api.ravultd.com',port:443,channel:'private-console.1.1.sos'}:{available:false});
    if(path.endsWith('/sos-stream/auth')){state.authCalls++;return route.fulfill({headers,json:{auth:'fictional-public-key:fictional-signature'}});}
    if(path.endsWith('/sos')){state.listCount++;return reply([record],{open_count:record.status==='resolved'?0:1,unassigned_count:record.assigned_to?0:1,pagination:{page:1,last_page:1,total:1,per_page:25}});}
    if(path.endsWith('/responders'))return reply([{id:'STAFF-TEST-001',label:'Fictional responder'}],{page:1,last_page:1});
    if(path.endsWith('/disclosures')){state.disclosures++;return reply({incident_id:record.id,version:record.version,expires_at:new Date(Date.now()+180000).toISOString(),location:{latitude:-6.7712345,longitude:39.2312345},contacts:[{kind:'driver',phone:'+255700000014'}],events:record.events.map(event=>({...event,note:'Fictional retained contact evidence'})),outcome:null});}
    if(route.request().method()==='POST'){
      const body=route.request().postDataJSON();state.commands.push({...body,path});record.version++;
      if(path.endsWith('/acknowledge')){record.status='acknowledged';record.assigned_to='STAFF-TEST-001';record.acknowledged_at=new Date().toISOString();}
      if(path.endsWith('/transitions'))record.status=body.status;
      if(path.endsWith('/assignment')){record.status='received';record.assigned_to=body.responder_id;record.acknowledged_at=null;}
      if(path.endsWith('/closure')){record.status='resolved';record.resolved_at=new Date().toISOString();record.follow_up_owner_id=body.follow_up_owner_id;}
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
