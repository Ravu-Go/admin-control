import type { Page } from '@playwright/test';
import type { Investigation } from '../../src/api/referral-decisions';
import { mockReferralsApi } from './referrals-api';
import { testOrigin } from './test-origin';
export async function mockDecisionsApi(page:Page,options:{reviewer?:boolean;readOnly?:boolean}={}){
 const referral=await mockReferralsApi(page,{permissions:options.readOnly?['referrals.read']:['referrals.read','referrals.manage','accounts.read']});
 referral.entries=[];const now=new Date().toISOString(),item={...referral.rows[1]!,id:'101',reference:'REF-101',version:1};
 const context:Investigation={case:item,investigation:{evidence:[{id:'account:14:v1',label:'Referrer account · 14 · v1',account_id:'14'},{id:'account:16:v1',label:'Invitee account · 16 · v1',account_id:'16'}],source_hash:'a'.repeat(64),qualify_available:false,reward_issuance_available:false,blockers:[],can_propose:!options.readOnly,can_review:false,can_approve:false,current:false,history:[]}};
 if(options.reviewer){context.investigation.can_propose=false;context.investigation.can_review=!options.readOnly;context.investigation.can_approve=!options.readOnly;context.investigation.current=true;context.investigation.history=[{id:'81',version:1,referral_version:1,requested_by:'8',decision:'decline',request_hash:'c'.repeat(64),public_reason:'Fictional independent member explanation',evidence_ids:context.investigation.evidence.map(e=>e.id),created_at:now,review:null}];}
 const state={context,status:200,commandStatus:200,commands:[] as {path:string;key:string;body:Record<string,unknown>}[],stepCalls:0};
 const headers={'access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,x-xsrf-token,idempotency-key','content-type':'application/json'};
 await page.route('**/api/v1/admin/console/auth/step-up',async route=>{if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});state.stepCalls++;return route.fulfill({headers,json:{data:{action:'referrals.manage',expires_at:new Date(Date.now()+300000).toISOString()}}});});
 await page.route('**/api/v1/admin/console/referrals/101/**',async route=>{
  const request=route.request();if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(request.method()==='GET')return route.fulfill({status:state.status,headers,json:state.status===200?{data:state.context}:{error:'unavailable'}});
  const path=new URL(request.url()).pathname,body=request.postDataJSON();state.commands.push({path,key:request.headers()['idempotency-key']??'',body});
  if(state.commandStatus!==200)return route.fulfill({status:state.commandStatus,headers,json:{error:'unavailable'}});
  context.case.version++;context.investigation.source_hash='b'.repeat(64);context.investigation.can_propose=false;
  if(path.endsWith('/decision')){context.investigation.current=true;context.investigation.history=[{id:'81',version:1,referral_version:context.case.version,requested_by:'7',decision:body.decision,request_hash:'c'.repeat(64),public_reason:body.public_reason,evidence_ids:body.evidence_ids,created_at:now,review:null}];}
  else {context.investigation.can_review=false;context.investigation.can_approve=false;context.investigation.current=false;context.investigation.history[0]!.review={decision:body.decision,reviewed_by:'7',created_at:now};if(body.decision==='approve')context.case.qualification_status='declined';}
  return route.fulfill({status:path.endsWith('/decision')?201:200,headers,json:{data:{id:'81',version:1,referral_version:context.case.version,request_hash:'c'.repeat(64),status:path.endsWith('/decision')?'pending':body.decision==='approve'?'approved':'rejected'}}});
 });
 return state;
}
