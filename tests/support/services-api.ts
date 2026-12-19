import { operationsFixture } from './service-operations-api';
import type { Page } from '@playwright/test';
import type { ProviderDetail, ServiceRequest, ProviderPage } from '../../src/api/services';
import { mockPartners } from './partners-api';
import { bootstrapFixture } from './staff-api';
import { testOrigin } from './test-origin';
export const providerFixture: ProviderDetail = { id: '7', version: 1, name: 'Fictional Recovery', category: 'towing_recovery', area_code: 'DAR', status: 'published', verified_on_file: true, credentials_on_file: true, policies_on_file: true, contact_masked: '+255 *** *** 678', open_requests: 2, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', description: 'Fictional provider description', policy_terms: 'Fictional cancellation and dispute policy.' };
export const requestFixture: ServiceRequest = { id: '81', version: 1, provider_id: '7', provider_name: 'Fictional Recovery', category: 'towing_recovery', area_code: 'DAR', status: 'awaiting_quote', quoted_amount_minor: null, currency: 'TZS', contact_consent: true, consented_at: '2026-12-01T10:00:00Z', quote_expires_at: null, quote_expired: false, proposed_at: null, accepted_at: null, created_at: '2026-12-01T10:00:00Z' };
export function pageFixture(): ProviderPage {
 const { description: _description, policy_terms: _terms, ...row } = providerFixture; void _description; void _terms;
 const data = [row, { ...row, id:'8', name:'Fictional Building Advisory', category:'building_consultation', status:'pending' as const, verified_on_file:false, open_requests:1 }, { ...row, id:'9', name:'Fictional Salon', category:'salon', open_requests:0 }, { ...row, id:'10', name:'Fictional Electrical', category:'electrical', status:'paused' as const, open_requests:0 }, { ...row, id:'11', name:'Fictional Plumbing', category:'plumbing', open_requests:1 }, { ...row, id:'12', name:'Fictional Childcare', category:'babysitting', status:'draft' as const, verified_on_file:false, open_requests:0 }];
 return { data, meta: { server_time:'2026-12-04T08:00:00Z',request_id:null,pagination:{page:1,per_page:25,total:data.length,last_page:1},summary:{providers:data.length,published:3,awaiting_quote:1,open_requests:4},categories:data.map(item=>({key:item.category,total:1})),areas:['DAR'],awaiting_requests:[requestFixture] } };
}
export async function mockServices(page: Page) {
 await mockPartners(page, ['services.read']);
 const state = { status: 200, requestStatus: 200, empty: false, request: { ...requestFixture }, paths: [] as string[] };
 const headers = { 'content-type':'application/json','access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':'content-type,x-xsrf-token' };
 await page.route('**/api/v1/admin/console/bootstrap',route => route.fulfill({headers,json:{data:{...bootstrapFixture(),permissions:['services.read'],enabled_features:['services']}}}));
 await page.route(/\/api\/v1\/admin\/console\/service-(providers|requests)(?:[/?]|$)/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const url=new URL(route.request().url());state.paths.push(url.pathname+url.search);const isRequest=url.pathname.includes('service-requests');const status=isRequest?state.requestStatus:state.status;
  if(status!==200)return route.fulfill({status,headers,json:{error:status===403?'access_denied':'unavailable'}});
  const meta={server_time:'2026-12-04T08:00:00Z',request_id:null};
  if(url.pathname.endsWith('/operations'))return route.fulfill({headers,json:{data:{...operationsFixture(),status:state.request.status,quoted_amount_minor:state.request.quoted_amount_minor,quote_expires_at:state.request.quote_expires_at,quote_expired:state.request.quote_expired,accepted_at:state.request.accepted_at,proposed_at:state.request.proposed_at,contact_consent:state.request.contact_consent,terms:null,can_manage:false,can_quote:false,transitions:[],can_disclose:false},meta:{...meta,money_moved:false}}});
  if(/\/7$/.test(url.pathname))return route.fulfill({headers,json:{data:providerFixture,meta}});
  if(/\/81$/.test(url.pathname))return route.fulfill({headers,json:{data:state.request,meta}});
  if(isRequest)return route.fulfill({headers,json:{data:state.empty||url.searchParams.get('status')==='disputed'?[]:[state.request],meta:{...meta,pagination:{page:1,per_page:25,total:state.empty?0:1,last_page:1}}}});
  const data=pageFixture();const query=url.searchParams.get('q')??'';
  data.data=data.data.filter(row=>!state.empty&&(!query||row.name.toLowerCase().includes(query.toLowerCase()))&&(!url.searchParams.get('category')||row.category===url.searchParams.get('category'))&&(!url.searchParams.get('status')||row.status===url.searchParams.get('status')));
  const hasRequest=data.data.some(row=>row.id==='7');data.meta.pagination.total=data.data.length;data.meta.summary={providers:data.data.length,published:data.data.filter(row=>row.status==='published'&&row.verified_on_file).length,awaiting_quote:hasRequest?1:0,open_requests:data.data.reduce((sum,row)=>sum+row.open_requests,0)};data.meta.categories=data.data.map(row=>({key:row.category,total:1}));data.meta.awaiting_requests=hasRequest?[requestFixture]:[];
  return route.fulfill({headers,json:data});
 });
 return state;
}
