import type { StaffBootstrap } from '../../src/api/staff-auth';
import type { Page, Route } from '@playwright/test';
import type { Referral, RewardEntry } from '../../src/api/referrals';
import { mockStaffApi } from './staff-api';
import { testOrigin } from './test-origin';

export async function mockReferralsApi(page: Page, options: { denied?: boolean; permissions?: StaffBootstrap['permissions'] } = {}) {
  await mockStaffApi(page,{authenticated:true,enabledFeatures:['referrals'],permissions:options.permissions??(options.denied?['accounts.read']:['referrals.read'])});
  const now=new Date().toISOString();
  const base: Referral={id:'101',version:1,reference:'REF-101',referrer:{id:'14',display_name:'Amina M.'},invitee:{id:'15',display_name:'Driver A.'},surface:'driver',attribution_status:'recorded',qualification_status:'qualified',reward_status:'credited',review_required:false,programme_version_id:null,qualification:null,created_at:now,updated_at:now};
  const rows: Referral[]=[base,{...base,id:'102',reference:'REF-102',surface:'client',invitee:{id:'16',display_name:'Client B.'},qualification_status:'pending',reward_status:'not_requested'}, {...base,id:'103',reference:'REF-103',qualification_status:'human_review',reward_status:'pending',review_required:true}, {...base,id:'104',reference:'REF-104',attribution_status:'disputed',qualification_status:'pending',reward_status:'not_requested',review_required:true}];
  const entries: RewardEntry[]=[{id:'201',referral_id:'101',kind:'credit',amount_minor:500000,currency:'TZS',reverses_id:null,created_at:now}];
  const state={rows,entries,status:200,malformed:false,queries:[] as string[],writes:[] as string[]};
  const headers={'access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,x-xsrf-token,idempotency-key','content-type':'application/json'};
  const handler=async (route: Route)=>{
    const request=route.request(); if(request.method()==='OPTIONS') return route.fulfill({status:204,headers});
    if(request.method()!=='GET') {state.writes.push(request.url());return route.fulfill({status:403,headers,json:{error:'unavailable'}});}
    const url=new URL(request.url());state.queries.push(url.pathname+url.search); const path=url.pathname;
    const reply=(data:unknown,meta:Record<string,unknown>={})=>route.fulfill({status:state.status,headers,json:state.status===200?{data,meta:{server_time:now,writes_available:false,...meta}}:{error:'unavailable'}});
    const pagination=(total:number)=>({page:Number(url.searchParams.get('page')??1),per_page:25,last_page:1,total});
    if(path.endsWith('/referral-programmes')) return reply([{id:'1',version:1,revision:1,recorded_status:'draft',terms_status:'not_approved',reward_amount_minor:null,eligibility:null,max_rewards_per_referrer:null,expiry:null,currency:'TZS',publication_available:false}],{pagination:pagination(1)});
    const audience=url.searchParams.get('audience')??'all';let filtered=state.rows.filter(row=>audience==='all'||row.surface===audience);
    if(path.endsWith('/reward-ledger')) {const id=url.searchParams.get('referral_id');const entries=state.entries.filter(entry=>(!id||entry.referral_id===id)&&filtered.some(row=>row.id===entry.referral_id));return reply(entries,{pagination:pagination(entries.length),append_only:true,cash_balance:false});}
    if(!path.endsWith('/referrals')) return reply(state.rows.find(row=>path.endsWith('/'+row.id)));
    const summary={invitations:filtered.length,awaiting_qualification:filtered.filter(row=>row.qualification_status==='pending').length,confirmed_rewards:filtered.filter(row=>row.reward_status==='credited').length,review_required:filtered.filter(row=>row.review_required).length};
    const view=url.searchParams.get('view')??'all';if(view==='needs_review') filtered=filtered.filter(row=>row.review_required);
    return reply(state.malformed?[{...base,version:null}]:filtered,{pagination:pagination(filtered.length),summary,filters:{view,audience},counts_scope:'permitted_referrals_for_audience'});
  };
  await page.route('**/api/v1/admin/console/referral**',handler);await page.route('**/api/v1/admin/console/reward-ledger**',handler);
  return state;
}
