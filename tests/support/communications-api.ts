import type { Page } from '@playwright/test';
import { mockStaffApi } from './staff-api';
import type { Template, Campaign } from '../../src/api/communications';
export async function mockCommunications(page:Page,readOnly=false){
 await mockStaffApi(page,{authenticated:true,superAdmin:true,permissions:['communications.read',...(readOnly?[]:['communications.manage','communications.approve','communications.send'] as const)]});
 const template:Template={id:'11',legacy_record:false,key:'membership.reminder',revision:1,version:1,request_hash:'a'.repeat(64),classification:'transactional',channel:'in_app',preference:'reminders',copy:{en:{title:'Membership reminder',body:'Review your annual membership before it expires.'},sw:{title:'Kumbusho la uanachama',body:'Hakiki uanachama wako wa mwaka kabla haujaisha.'}},copy_hash:'b'.repeat(64),status:'draft',created_at:new Date().toISOString(),can_manage:!readOnly,can_review:!readOnly,can_publish:!readOnly,reviews:[]};
 const campaign:Campaign={id:'21',legacy_record:false,version:1,request_hash:'c'.repeat(64),template_id:'11',template_version:2,classification:'transactional',channel:'in_app',preference:'reminders',copy:template.copy,copy_hash:template.copy_hash,audience:{kind:'drivers'},timezone:'Africa/Dar_es_Salaam',scheduled_at:null,status:'draft',transport_status:'not_connected',can_manage:!readOnly,can_send:!readOnly};
 const state={template,campaign,calls:[] as {path:string;body:Record<string,unknown>;key:string}[],failure:0};
 await page.route('https://staging-api.ravultd.com/api/v1/admin/console/**',async route=>{
  const req=route.request();const url=new URL(req.url());const path=url.pathname.replace('/api/v1/admin/console/','');
  if(!/^(notification-templates|campaigns|deliveries)/.test(path))return route.fallback();
  const headers={'access-control-allow-origin':new URL(page.url()==='about:blank'?'http://127.0.0.1:4287':page.url()).origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET, POST, PATCH, OPTIONS','access-control-allow-headers':'content-type, x-xsrf-token, idempotency-key','content-type':'application/json'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(req.method()==='GET'){const rows=path==='notification-templates'?[state.template]:path==='campaigns'?[state.campaign]:[];return route.fulfill({status:200,headers,body:JSON.stringify({data:rows,meta:{server_time:new Date().toISOString(),page:1,last_page:1,total:rows.length}})});}
  const body=req.postDataJSON() as Record<string,unknown>;state.calls.push({path,body,key:(await req.allHeaders())['idempotency-key']??''});
  if(state.failure)return route.fulfill({status:state.failure,headers,body:JSON.stringify({error:state.failure===409?'version_conflict':'unavailable'})});
  let data:unknown;
  if(path.endsWith('/recipient-preview'))data={campaign_id:'21',version:state.campaign.version,eligible_count:3,excluded_count:2,preview_hash:'d'.repeat(64),expires_at:new Date(Date.now()+300000).toISOString(),transport_status:'not_connected'};
  else if(path.startsWith('notification-templates')){
   if(path.endsWith('/publish'))state.template={...state.template,status:'published',version:state.template.version+1};
   else if(path.endsWith('/language-reviews'))state.template={...state.template,version:state.template.version+1,reviews:[...state.template.reviews,{language:body.language as 'en'|'sw',decision:body.decision as 'approved'|'rejected'}]};
   else state.template={...state.template,...body,version:state.template.version+1} as Template;
   // Commands do not belong in DTOs.
   const {confirmed:_confirmed,reason:_reason,...safe}=state.template as Template & {confirmed?:boolean;reason?:string};void _confirmed;void _reason;state.template=safe;data=state.template;
  }else{if(path.endsWith('/schedule'))state.campaign={...state.campaign,status:'scheduled',scheduled_at:body.scheduled_at as string,version:state.campaign.version+1};if(path.endsWith('/cancel'))state.campaign={...state.campaign,status:'cancelled',version:state.campaign.version+1};data=state.campaign;}
  return route.fulfill({status:200,headers,body:JSON.stringify({data,meta:{server_time:new Date().toISOString()}})});
 });
 await page.route('**/api/v1/admin/console/auth/step-up',async route=>{const headers={'access-control-allow-origin':new URL(page.url()).origin,'access-control-allow-credentials':'true','access-control-allow-headers':'content-type, x-xsrf-token','access-control-allow-methods':'POST, OPTIONS'};if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});return route.fulfill({headers,json:{data:{action:route.request().postDataJSON().action,expires_at:new Date(Date.now()+300000).toISOString()}}});});return state;
}
