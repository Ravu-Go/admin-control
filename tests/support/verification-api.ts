import { testOrigin } from './test-origin';
import { expect, type Page } from '@playwright/test';
import { mockStaffApi } from './staff-api';

export async function mockVerificationApi(page: Page, readOnly=false, pdf=false, corrupt=false) {
  await mockStaffApi(page,{authenticated:true,enabledFeatures:['verification'],permissions:readOnly?['verification.read']:['verification.read','verification.review','pii.disclose']});
  const now=new Date().toISOString();
  const meta={version:1,created_at:now,updated_at:now,created_by:null,updated_by:null};
  const extraction={...meta,id:'301',field:'expires_on',extracted_value:null,profile_value:null,confidence:.61,provider:'fictional-ocr',flagged:true,confirmed_by:null as string|null};
  const document={...meta,id:'201',account_id:'14',kind:'licence',status:'under_review',expires_on:null,evidence_id:'201',driver_details_confirmed:true,mime:pdf?'application/pdf':'image/png',evidence_available:true,extractions:[extraction]};
  const record={...meta,id:'101',account_id:'14',display_name:'Amina M.',assigned_to:'STAFF-TEST-001',closed_at:null,status:'under_review',exception_reasons:['low_confidence'],queued_at:new Date(Date.now()-26*3600000).toISOString(),sla_hours:24,sla_proposed:true,automation_available:true,documents:[document],history:[]};
  const state={status:200,queueReads:0,decisions:0,disclosures:0,previews:0,commands:[] as Record<string,unknown>[]};
  const capture=await page.context().newPage();await capture.setViewportSize({width:520,height:360});
  await capture.setContent('<body style="margin:0;background:#F5F7FC;font:18px Arial;color:#111D38;padding:32px;box-sizing:border-box"><strong style="font-size:24px">FICTIONAL REVIEW SAMPLE</strong><p>NOT A REAL LICENCE</p><hr><p>Amina Mashauri · SAMPLE 123456</p><p>Class A</p><p>Issued 18 June 2024</p><strong>Expires 18 June 2029</strong></body>');
  const png=await capture.screenshot();await capture.close();
  await page.route('**/api/v1/admin/console/auth/step-up',route=>route.fulfill({headers:{'access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true','access-control-allow-headers':'content-type,x-xsrf-token','access-control-allow-methods':'POST,OPTIONS'},json:{data:{action:'pii.disclose',expires_at:new Date(Date.now()+300000).toISOString()}}}));
  await page.route('**/api/v1/admin/console/verification-stream', route=>route.fulfill({
    headers:{'access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true'},
    json:{data:{available:false}},
  }));
  await page.route('**/api/v1/admin/console/verification/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    const headers={'access-control-allow-origin':testOrigin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'content-type,x-xsrf-token,idempotency-key'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const json=(data:unknown)=>route.fulfill({status:state.status,headers:{...headers,'content-type':'application/json'},body:JSON.stringify(state.status===200?{data,meta:{server_time:new Date().toISOString(),pagination:{page:1,per_page:25,total:1,last_page:1}}}:{error:'version_conflict'})});
    if(path.endsWith('/cases')){state.queueReads++;return json([{...record,documents:[{id:'201',kind:'licence',status:'under_review'}]}]);}
    if(path.endsWith('/disclosures')){state.disclosures++;return json({id:'f0f0aadc-1249-4c79-9857-99dd99797711',document_id:'201',document_version:document.version,expires_at:new Date(Date.now()+180000).toISOString(),extractions:[{...extraction,extracted_value:'2028-06-18',profile_value:'2029-06-18'}]});}
    if(path.endsWith('/evidence'))return route.fulfill({headers:{...headers,'content-type':pdf?'application/pdf':'image/png'},body:pdf?(corrupt?Buffer.from('%PDF-1.4 corrupted fictional capture'):fictionalPdf()):png});
    if(path.includes('/extractions/')){extraction.confirmed_by='STAFF-TEST-001';extraction.version++;document.version++;return json({extraction,document_version:document.version,case_version:2});}
    if(path.endsWith('/rejection-previews')){state.previews++;const body=route.request().postDataJSON();return json({preview_id:'401',document_id:'201',document_version:document.version,copy_hash:'a'.repeat(64),member_message:body.member_message,expires_at:new Date(Date.now()+300000).toISOString()});}
    if(path.endsWith('/decisions')){state.decisions++;state.commands.push(route.request().postDataJSON());document.status='rejected';return json({document,delivery:{app:'recorded',whatsapp:'not_configured'}});}
    return json(record);
  });
  return state;
}

export async function openEvidence(page:Page, waitForRender=true){
  await page.getByRole('button',{name:'View private evidence…',exact:true}).click();
  await page.getByLabel('Reason — required',{exact:true}).fill('Check the captured document for this review');
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await page.getByLabel('Current password',{exact:true}).fill('fictional-password');
  await page.getByRole('button',{name:'Verify and continue',exact:true}).click();
  if(waitForRender)await expect(page.getByRole('img',{name:/Private captured (document for this review|PDF page)/})).toBeVisible();
}


export function fictionalPdf(){
  const stream='BT /F1 18 Tf 36 220 Td (FICTIONAL PDF - NOT A REAL LICENCE) Tj 0 -40 Td (SAMPLE 123456 - Expires 18 June 2029) Tj ET';
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 520 300] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf='%PDF-1.4\n';const offsets=[0];
  objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(pdf));pdf+=`${index+1} 0 obj\n${object}\nendobj\n`;});
  const start=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach(offset=>{pdf+=`${String(offset).padStart(10,'0')} 00000 n \n`;});
  pdf+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(pdf);
}
