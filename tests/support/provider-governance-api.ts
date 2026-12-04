import type { Page } from '@playwright/test';
import { mockStaffApi, bootstrapFixture } from './staff-api';
import { testOrigin } from './test-origin';
import type { ProviderDraft, ProviderContext } from '../../src/api/provider-governance';
export function draftFixture():ProviderDraft{return {id:'91',version:3,provider_id:null,base_version:null,area_code:'DAR',payload:{name:'Fictional Recovery',category:'towing_recovery',description:{en:'Fictional recovery and towing service available in the operating area.',sw:'Huduma ya mfano ya kuvuta na kuokoa magari katika eneo la huduma.'},policies:{en:'Confirm the quoted scope before accepting. Contact the provider about cancellations and disputes.',sw:'Thibitisha huduma na bei kabla ya kukubali. Wasiliana na mtoa huduma kuhusu kughairi na migogoro.'},consent_confirmed:true,contact_checked:true},contact_masked:'+255 *** *** 678',status:'draft',request_hash:'a'.repeat(64),requested_by:'1',reviewed_by:null,reviewed_at:null,owner_approval:false,decision_reason:null,published_provider_id:null,published_at:null,created_at:'2026-12-04T08:00:00Z',credentials:[{id:'61',kind:'service_credential',mime:'image/png',size:68,expires_on:'2027-12-04',uploaded_by:'1',uploaded_at:'2026-12-04T08:00:00Z',available:true,expired:false,decision:'approved',reviewed_by:'2',reviewed_at:'2026-12-04T08:05:00Z',owner_approval:false}],blockers:[],can_manage:true,can_edit:true,can_review:false,can_publish:true,can_view_evidence:true};}
export async function mockProviderGovernance(page:Page,owner=true){
 const permissions:ReturnType<typeof bootstrapFixture>['permissions']=['services.read','services.manage','pii.disclose'];await mockStaffApi(page,{authenticated:true,enabledFeatures:['services'],permissions});
 const state={row:draftFixture(),status:200,failCommand:false,calls:[] as {path:string;body:Record<string,unknown>;key:string}[],stepCalls:0};
 const headers={'content-type':'application/json','access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'content-type,x-xsrf-token,idempotency-key,accept'};
 await page.route('**/api/v1/admin/console/bootstrap',async route=>{if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});return route.fulfill({headers,json:{data:{...bootstrapFixture(await page.evaluate(()=>Date.now())),staff_id:'1',is_super_admin:owner,permissions,enabled_features:['services']}}});});
 await page.route('**/api/v1/admin/console/auth/step-up',async route=>{if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});state.stepCalls++;return route.fulfill({headers,json:{data:{action:route.request().postDataJSON().action,expires_at:new Date(Date.now()+300000).toISOString()}}});});
 await page.route(/\/api\/v1\/admin\/console\/service-provider-(governance|drafts)/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});const path=new URL(route.request().url()).pathname;const meta={server_time:new Date().toISOString(),request_id:null,money_moved:false};
  if(route.request().method()==='GET'){
   if(state.status!==200)return route.fulfill({status:state.status,headers,json:{error:'unavailable'}});
   if(path.endsWith('service-provider-governance')){const context:ProviderContext={provider:null,areas:[{code:'DAR',name:{en:'Dar es Salaam',sw:'Dar es Salaam'},can_manage:true}],drafts:[{id:state.row.id,version:state.row.version,name:state.row.payload.name,category:state.row.payload.category,area_code:'DAR',status:state.row.status,owner_approval:false,created_at:state.row.created_at,published_provider_id:null}]};return route.fulfill({headers,json:{data:context,meta}});}
   return route.fulfill({headers,json:{data:state.row,meta}});
  }
  const body=route.request().postDataJSON() as Record<string,unknown>;state.calls.push({path,body,key:route.request().headers()['idempotency-key']??''});if(state.failCommand)return route.fulfill({status:503,headers,json:{error:'unavailable'}});
  if(path.endsWith('/evidence'))return route.fulfill({headers:{...headers,'content-type':'image/png'},body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zef8AAAAASUVORK5CYII=','base64')});
  if(path.endsWith('/publish'))state.row={...state.row,status:'published',version:state.row.version+1,can_edit:false,can_publish:false,published_provider_id:'7',owner_approval:owner};
  else if(path.endsWith('/review'))state.row={...state.row,version:state.row.version+1,credentials:state.row.credentials.map(doc=>({...doc,decision:body.decision as 'approved'|'rejected'}))};
  else if(route.request().method()==='PATCH')state.row={...state.row,version:state.row.version+1,payload:{...state.row.payload,name:String(body.name)}};
  return route.fulfill({headers,json:{data:state.row,meta}});
 });return state;
}
