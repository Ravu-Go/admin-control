import type { Page } from '@playwright/test';
import type { RedemptionReview } from '../../src/api/redemption-review';
import { mockPartners } from './partners-api';
import { bootstrapFixture } from './staff-api';
import { testOrigin } from './test-origin';

export async function mockRedemption(page: Page, options: { owner?: boolean; self?: boolean; readOnly?: boolean; noFile?: boolean; confirmed?: boolean; badPdf?: boolean } = {}) {
  const permissions: ReturnType<typeof bootstrapFixture>['permissions'] = options.readOnly ? ['marketplace.read'] : ['marketplace.read', 'marketplace.approve', 'pii.disclose'];
  await mockPartners(page, permissions);
  const row: RedemptionReview = { id: '81', version: 1, status: options.confirmed ? 'confirmed' : 'pending', request_hash: 'a'.repeat(64), partner_id: '7', partner_name: 'TEST Example workshop', offer_id: '91',
    offer_title: { en: 'Fictional workshop benefit', sw: 'Faida ya karakana ya majaribio' }, offer_terms: { en: 'Fictional test terms only.', sw: 'Masharti ya majaribio tu.' }, member_id: options.self ? '1' : '21', created_at: '2026-12-01T10:00:00Z',
    quoted_amount_minor: 5000000, paid_amount_minor: 4700000, claimed_saving_minor: 300000, confirmed_saving_minor: options.confirmed ? 300000 : null,
    evidence: { available: !options.noFile, mime: options.noFile ? null : options.badPdf ? 'application/pdf' : 'image/png' },
    can_view_evidence: !options.readOnly && !options.noFile, can_review: !options.readOnly && !options.self && !options.confirmed, can_confirm: !options.readOnly && !options.self && !options.noFile && !options.confirmed,
    confirm_blockers: options.noFile ? ['verified_receipt_required'] : [], history: options.confirmed ? [{ id: '1', decision: 'confirmed', reviewed_by: '2', created_at: '2026-12-02T10:00:00Z', reason_recorded: true }] : [],
  };
  const state = { row, status: 200, commandStatus: 200, stepCalls: 0, commands: [] as { path: string; body: Record<string, unknown>; key: string }[], views: [] as string[] };
  const headers = { 'content-type': 'application/json', 'access-control-allow-origin': testOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-xsrf-token,idempotency-key' };
  await page.route('**/api/v1/admin/console/bootstrap', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({status:204,headers});
    return route.fulfill({headers,json:{data:{...bootstrapFixture(),staff_id:'1',is_super_admin:options.owner??false,role:options.owner?'Super Administrator':'Reviewer',permissions,enabled_features:['partners']}}});
  });
  await page.route('**/api/v1/admin/console/auth/step-up', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({status:204,headers});
    state.stepCalls++; return route.fulfill({headers,json:{data:{action:route.request().postDataJSON().action,expires_at:new Date(Date.now()+300000).toISOString()}}});
  });
  await page.route(/\/api\/v1\/admin\/console\/redemptions\/81(?:\/|$)/, async route => {
    const request=route.request(),path=new URL(request.url()).pathname;
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const meta={server_time:new Date().toISOString(),money_moved:false};
    if(request.method()==='GET')return route.fulfill({status:state.status,headers,json:state.status===200?{data:state.row,meta}:{error:'unavailable'}});
    const body=request.postDataJSON();state.commands.push({path,body,key:request.headers()['idempotency-key']??''});
    if(state.commandStatus!==200)return route.fulfill({status:state.commandStatus,headers,json:{error:'unavailable'}});
    if(path.endsWith('/evidence')){
      state.views.push(body.view_id);
      const bytes=options.badPdf?Buffer.from('%PDF-1.4\ninvalid\n%%EOF'):Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jL1sAAAAASUVORK5CYII=','base64');
      return route.fulfill({headers:{...headers,'content-type':options.badPdf?'application/pdf':'image/png','cache-control':'private, no-store'},body:bytes});
    }
    if(body.decision==='confirmed'&&!state.views.includes(body.evidence_view_id))return route.fulfill({status:409,headers,json:{error:'unavailable'}});
    state.row={...state.row,version:state.row.version+1,status:body.decision,request_hash:'b'.repeat(64),confirmed_saving_minor:body.decision==='confirmed'?300000:null,can_review:body.decision==='disputed',can_confirm:body.decision==='disputed'&&!options.noFile,
      history:[{id:'1',decision:body.decision,reviewed_by:'1',created_at:new Date().toISOString(),reason_recorded:true},...state.row.history]};
    return route.fulfill({headers,json:{data:state.row,meta}});
  });
  return state;
}
