import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockSosApi } from './support/sos-api';

for(const width of [1440,390])test(`A06/A07 preserve masked layout and accessibility at ${width}px`,async({page},info)=>{
  await mockSosApi(page);

    await page.setViewportSize({width,height:1042});await page.goto('/sos');await expect(page.getByRole('table')).toBeVisible();
    await page.screenshot({path:info.outputPath(`a06-${width}.png`),fullPage:true});
    await page.getByRole('link',{name:'Open incident',exact:true}).click();await expect(page.getByRole('heading',{name:'Last reported location',exact:true})).toBeVisible();
    await expect(page.getByText(/-6\.7712345/)).toHaveCount(0);await expect(page.getByRole('link',{name:'Call driver',exact:true})).toHaveCount(0);
    await page.screenshot({path:info.outputPath(`a07-${width}.png`),fullPage:true});
    const layout=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,offenders:Array.from(document.querySelectorAll('body *')).map(element=>({tag:element.tagName,class:element.getAttribute('class'),right:element.getBoundingClientRect().right})).filter(value=>value.right>innerWidth+1).slice(0,12)}));expect(layout.overflow,JSON.stringify(layout.offenders)).toBe(false);
    const guidance=page.getByRole('button',{name:'More information: Resolve incident · recorded outcome',exact:true});
    await guidance.click();await expect(page.getByRole('tooltip').filter({visible:true})).toBeInViewport();
    await guidance.press('Escape');await expect(guidance).toBeFocused();await expect(guidance).toHaveAttribute('aria-expanded','false');await guidance.press('Space');await expect(guidance).toHaveAttribute('aria-expanded','true');await guidance.press('Escape');
    const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(result.violations.filter(v=>['serious','critical'].includes(v.impact??''))).toEqual([]);
});
test('acknowledgement is explicitly confirmed and does not resolve the incident',async({page})=>{
  const state=await mockSosApi(page);await page.goto('/sos/82');await page.getByRole('button',{name:'Acknowledge and take ownership…',exact:true}).click();
  await page.getByRole('button',{name:'Confirm',exact:true}).click();expect(state.commands).toHaveLength(0);
  await page.getByLabel('Reason — required',{exact:true}).fill('I take responsibility for this fictional alert');await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(page.getByText('Assigned responder #STAFF-TEST-001',{exact:true})).toBeVisible();expect(state.record.status).toBe('acknowledged');expect(state.commands).toHaveLength(1);
  await expect(page.getByRole('button',{name:'Review resolution…',exact:true})).toBeDisabled();
});
test('A26 closure requires outcome, retained evidence, eligible follow-up and reviewed bilingual copy',async({page},info)=>{
  const state=await mockSosApi(page,{assigned:true});await page.goto('/sos/82');await page.getByRole('button',{name:'Review resolution…',exact:true}).click();
  await page.getByRole('button',{name:'Review safe resolution…',exact:true}).click();expect(state.commands).toHaveLength(0);await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Outcome · required',{exact:true}).fill('Fictional driver confirmed safe after direct contact');
  await page.getByLabel('Retained response evidence · required',{exact:true}).selectOption('91');await page.getByLabel('Follow-up owner · required',{exact:true}).selectOption('STAFF-TEST-001');
  await page.getByLabel('I reviewed this exact message · EN',{exact:true}).check();await page.getByLabel('I reviewed this exact message · SW',{exact:true}).check();await page.getByLabel('I confirm that location is no longer needed for the response.',{exact:true}).check();
  await page.screenshot({path:info.outputPath('a26-draft.png'),fullPage:true});await page.getByRole('button',{name:'Review safe resolution…',exact:true}).click();expect(state.commands).toHaveLength(0);
  await page.getByLabel('Reason — required',{exact:true}).fill('Outcome and retained evidence reviewed for safe closure');await page.getByRole('dialog').getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(page.getByText('This incident is resolved. Its history is retained.',{exact:true})).toBeVisible();expect(state.commands).toHaveLength(1);expect(state.commands[0]).toMatchObject({evidence_ids:['91'],confirmed:true,location_no_longer_needed:true,follow_up_owner_id:'STAFF-TEST-001'});
});
test('private coordinates and call links require purpose/password; read-only staff cannot disclose or act',async({page})=>{
  const state=await mockSosApi(page);await page.goto('/sos/82');await page.getByRole('button',{name:'View private location and contacts…',exact:true}).click();
  await page.getByLabel('Reason — required',{exact:true}).fill('Locate the fictional incident and contact its participant');await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await page.getByLabel('Current password',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Verify and continue',exact:true}).click();
  await expect(page.getByRole('link',{name:'Call driver',exact:true})).toHaveAttribute('href','tel:+255700000014');expect(state.disclosures).toBe(1);
  await page.getByRole('button',{name:'Hide private details',exact:true}).click();await expect(page.getByRole('link',{name:'Call driver',exact:true})).toHaveCount(0);
  await mockSosApi(page,{readOnly:true});await page.reload();await expect(page.getByRole('button',{name:'View private location and contacts…',exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Assign or reassign…',exact:true})).toBeDisabled();
});
test('websocket invalidations refetch scoped state instead of trusting event-supplied status',async({page})=>{
  const state=await mockSosApi(page,{live:true});await page.goto('/sos/82');await expect(page.getByText('Live updates connected',{exact:true})).toBeVisible();expect(state.authCalls).toBeGreaterThan(0);
  const reads=state.readCount;state.socket?.send(JSON.stringify({event:'sos.changed',channel:'private-console.1.1.sos',data:JSON.stringify({incident_id:82,status:'resolved',open_count:0})}));
  await expect.poll(()=>state.readCount).toBeGreaterThan(reads);await expect(page.getByText('Unacknowledged',{exact:true})).toBeVisible();expect(state.record.status).toBe('received');
});

test('Swahili SOS closure fits mobile and its native responder selector supports keyboard use',async({page})=>{
  await mockSosApi(page,{assigned:true});await page.setViewportSize({width:390,height:844});await page.goto('/sos/82');
  await page.getByRole('button',{name:'EN · Switch to Swahili',exact:true}).click();await page.getByRole('button',{name:'Kagua matokeo…',exact:true}).click();
  const owner=page.getByLabel('Msimamizi wa ufuatiliaji · lazima',{exact:true});await expect(owner).toBeEnabled();await owner.focus();await page.keyboard.press('Space');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
  await expect(owner).toHaveValue('STAFF-TEST-001');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(result.violations.filter(v=>['serious','critical'].includes(v.impact??''))).toEqual([]);
});
