import type { Page } from '@playwright/test';
import type { ProgrammeDraft } from '../../src/api/programmes';
import { mockReferralsApi } from './referrals-api';
import { testOrigin } from './test-origin';
export async function mockProgrammesApi(page:Page,options:{reviewer?:boolean;readOnly?:boolean;published?:boolean;approved?:boolean}={}){
 await mockReferralsApi(page,{permissions:options.readOnly?['referrals.read']:options.reviewer?['referrals.read','programmes.approve']:['referrals.read','programmes.manage']});
 const now=new Date().toISOString();
 const row:ProgrammeDraft={id:'51',version:1,revision:1,status:options.published?'published':options.approved?'approved':options.reviewer?'pending':'draft',terms:{en:'Fictional programme terms for testing only.',sw:'Masharti ya majaribio tu.'},audience:'all',qualification_rule:'first_completed_ride',reward_type:'credit',reward_amount_minor:10000,benefit:{en:'',sw:''},max_rewards_per_referrer:2,effective_at:'2027-01-01T00:00:00Z',ends_at:'2027-12-01T00:00:00Z',currency:'TZS',requested_by:'7',reviewed_by:options.published||options.approved?'8':null,request_hash:'a'.repeat(64),missing_terms:[],baseline_current:true,terms_status:options.published||options.approved?'approved':'not_approved',can_edit:!options.reviewer&&!options.published&&!options.approved,can_submit:!options.reviewer&&!options.published&&!options.approved,can_review:!!options.reviewer,can_approve:!!options.reviewer,can_publish:!!options.approved,published_at:options.published?now:null};
 const state={rows:[row],status:200,commandStatus:200,commands:[] as {body:Record<string,unknown>;key:string;path:string}[],stepCalls:0};
 const headers={'access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'content-type,x-xsrf-token,idempotency-key','content-type':'application/json'};
 await page.route('**/api/v1/admin/console/auth/step-up',async route=>{if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});state.stepCalls++;return route.fulfill({headers,json:{data:{action:route.request().postDataJSON().action,expires_at:new Date(Date.now()+300000).toISOString()}}});});
 await page.route('**/api/v1/admin/console/referral-programme-drafts**',async route=>{
  const req=route.request();if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const meta={server_time:now,reward_issuance_available:false};
  if(req.method()==='GET')return route.fulfill({status:state.status,headers,json:state.status===200?{data:state.rows,meta:{...meta,pagination:{page:1,last_page:1,per_page:25,total:state.rows.length}}}:{error:'unavailable'}});
  const body=req.postDataJSON(),path=new URL(req.url()).pathname;state.commands.push({body,key:req.headers()['idempotency-key']??'',path});if(state.commandStatus!==200)return route.fulfill({status:state.commandStatus,headers,json:{error:'unavailable'}});
  let item=state.rows.find(x=>path.includes('/'+x.id))??row;
  if(req.method()==='PATCH'||path.endsWith('/referral-programme-drafts')){item={...row,...body,id:path.endsWith('/referral-programme-drafts')?'52':row.id,version:row.version+1};if(item.id==='52')state.rows.unshift(item);else state.rows[0]=item;}
  else{item.version++;item.can_edit=false;item.can_submit=false;if(path.endsWith('/submit'))item.status='pending';if(path.endsWith('/review')){item.status=body.decision==='approve'?'approved':'rejected';item.can_review=false;item.can_approve=false;item.terms_status=body.decision==='approve'?'approved':'not_approved';item.reviewed_by='8';}if(path.endsWith('/publish')){item.status='published';item.published_at=now;item.can_publish=false;}}
  return route.fulfill({headers,status:path.endsWith('/referral-programme-drafts')?201:200,json:{data:item,meta}});
 });return state;
}
