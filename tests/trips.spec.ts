import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {mockTripsApi} from './support/trips-api';

for(const width of [1440,390])test(`A08/A09 masked queue and record fit at ${width}px`,async({page},info)=>{
  await mockTripsApi(page);await page.setViewportSize({width,height:1042});await page.goto('/trips');await expect(page.getByRole('table')).toBeVisible();await page.screenshot({path:info.outputPath(`a08-${width}.png`),fullPage:true});
  const area=page.getByLabel('Area',{exact:true});await area.focus();await page.keyboard.press('Space');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await expect(page).toHaveURL(/area_code=DAR/);await page.getByRole('link',{name:'Open trip',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Journey and direct fare',exact:true})).toBeVisible();await expect(page.getByText('PRIVATE fictional Mlimani gate')).toHaveCount(0);
  await page.screenshot({path:info.outputPath(`a09-${width}.png`),fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(result.violations.filter(v=>['serious','critical'].includes(v.impact??''))).toEqual([]);
  await page.getByRole('navigation',{name:'Breadcrumb'}).getByRole('link',{name:'Trips and dispatch',exact:true}).click();await expect(page).toHaveURL(/area_code=DAR/);
});
test('reassignment requires explicit confirmation and preserves its retry key',async({page})=>{
  const state=await mockTripsApi(page);state.commandStatus=503;await page.goto('/trips/402');await page.getByRole('button',{name:'Reassign trip…',exact:true}).click();await page.getByRole('button',{name:'Confirm',exact:true}).click();expect(state.commands).toHaveLength(0);
  await page.getByLabel('Reason — required',{exact:true}).fill('Fictional reassignment reviewed with the participants');await page.getByRole('dialog').getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm',exact:true}).click();await expect.poll(()=>state.commands.length).toBe(1);await expect(page.getByRole('button',{name:'Confirm',exact:true})).toBeEnabled();state.commandStatus=200;await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);expect(state.commands).toHaveLength(2);expect(state.commands[0]?.key).toBe(state.commands[1]?.key);expect(state.record.status).toBe('searching');expect(state.record.driver).toBeNull();expect(state.commands[1]?.body).not.toHaveProperty('driver_id');
});
test('version conflict retains the cancellation reason and blocks a stale confirmation',async({page})=>{
  const state=await mockTripsApi(page);state.commandStatus=409;await page.goto('/trips/402');await page.getByRole('button',{name:'Cancel trip…',exact:true}).click();const reason=page.getByLabel('Reason — required',{exact:true});await reason.fill('Fictional cancellation reviewed before confirmation');await page.getByRole('dialog').getByRole('checkbox').check();state.record.version=2;await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(page.getByRole('button',{name:'Confirm',exact:true})).toBeDisabled();await expect(reason).toHaveValue('Fictional cancellation reviewed before confirmation');expect(state.record.status).toBe('accepted');expect(state.commands).toHaveLength(1);
});
test('support-linked dispute validates a summary and requires a separate final confirmation',async({page})=>{
  const state=await mockTripsApi(page,{completed:true});await page.goto('/trips/402?tab=receipt');await expect(page.getByRole('button',{name:'Cancel trip…',exact:true})).toBeDisabled();await page.getByRole('button',{name:'Create support case…',exact:true}).click();await page.getByRole('button',{name:'Review support case…',exact:true}).click();expect(state.commands).toHaveLength(0);await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Dispute summary · required',{exact:true}).fill('Fictional passenger requests a review of the recorded fare');await page.getByRole('button',{name:'Review support case…',exact:true}).click();expect(state.commands).toHaveLength(0);
  await page.getByLabel('Reason — required',{exact:true}).fill('Original receipt and fictional dispute reviewed');await page.getByRole('dialog').getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm',exact:true}).click();await expect(page.getByText('Linked support case · SUP-901',{exact:true})).toBeVisible();expect(state.commands).toHaveLength(1);expect(state.receiptSnapshot?.fare_amount).toBe(600000);await expect(page.getByRole('button',{name:'Create support case…',exact:true})).toBeDisabled();
});
test('dispute resolution cites the original receipt, needs an outcome and confirmation, and moves no money',async({page})=>{
  const state=await mockTripsApi(page,{completed:true});state.record.disputes.push({id:'92',version:1,status:'open',support_ticket_id:'901',receipt_hash:'a'.repeat(64),created_at:new Date().toISOString(),resolved_at:null,evidence:['receipt:'+'a'.repeat(64),'ticket:901'],summary:null});
  await page.goto('/trips/402');await page.getByRole('button',{name:'Record resolution…',exact:true}).click();
  const receipt=page.getByRole('checkbox',{name:'Original receipt (required)',exact:true});await expect(receipt).toBeChecked();await expect(receipt).toBeDisabled();
  await page.getByRole('button',{name:'Review resolution…',exact:true}).click();await expect(page.getByText('Describe the outcome in at least 10 characters.',{exact:true})).toBeVisible();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Outcome · required',{exact:true}).fill('Fictional fare confirmed against the original receipt');await page.getByRole('checkbox',{name:'Support case SUP-901',exact:true}).check();await page.getByRole('button',{name:'Review resolution…',exact:true}).click();
  await page.getByLabel('Reason — required',{exact:true}).fill('Fictional dispute reviewed with both participants');await page.getByRole('dialog').getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(page.getByText(/^Resolved ·/)).toBeVisible();await expect(page.getByRole('button',{name:'Record resolution…',exact:true})).toHaveCount(0);
  expect(state.commands).toHaveLength(1);expect(state.commands[0]?.path).toBe('/api/v1/admin/console/disputes/92/resolution');
  expect(state.commands[0]?.body).toEqual({version:1,reason:'Fictional dispute reviewed with both participants',confirmed:true,outcome:'Fictional fare confirmed against the original receipt',evidence_ids:['receipt:'+'a'.repeat(64),'ticket:901']});
});
test('read-only staff cannot record a dispute resolution',async({page})=>{
  const state=await mockTripsApi(page,{completed:true,readOnly:true});state.record.disputes.push({id:'92',version:1,status:'open',support_ticket_id:'901',receipt_hash:'a'.repeat(64),created_at:new Date().toISOString(),resolved_at:null,evidence:['receipt:'+'a'.repeat(64)],summary:null});
  await page.goto('/trips/402');await expect(page.getByText('DIS-92',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Record resolution…',exact:true})).toHaveCount(0);
});
test('private routes require purpose and password and clear on expiry',async({page})=>{
  await mockTripsApi(page);await page.clock.install();await page.goto('/trips/402');await page.getByRole('button',{name:'View private trip details…',exact:true}).click();await page.getByLabel('Reason — required',{exact:true}).fill('Fictional trip route review for a support investigation');await page.getByRole('dialog').getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm',exact:true}).click();await page.getByLabel('Current password',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Verify and continue',exact:true}).click();await expect(page.getByText('Pickup · PRIVATE fictional Mlimani gate',{exact:true})).toBeVisible();await page.clock.fastForward(181000);await expect(page.getByText('Pickup · PRIVATE fictional Mlimani gate',{exact:true})).toHaveCount(0);
});
test('read-only and failed/empty reads never enable trip interventions',async({page})=>{
  const state=await mockTripsApi(page,{readOnly:true});await page.goto('/trips/402');for(const name of ['Reassign trip…','Cancel trip…','View private trip details…'])await expect(page.getByRole('button',{name,exact:true})).toBeDisabled();state.status=503;await page.reload();await expect(page.getByRole('heading',{name:'Trips unavailable',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Cancel trip…',exact:true})).toHaveCount(0);state.status=200;state.empty=true;await page.goto('/trips');await expect(page.getByRole('table')).toBeVisible();await expect(page.getByRole('link',{name:'Open trip',exact:true})).toHaveCount(0);
});
test('dispatch websocket events invalidate scoped queries instead of supplying trusted status',async({page})=>{
  const state=await mockTripsApi(page,{live:true});await page.goto('/trips/402');await expect(page.getByText('Live dispatch updates connected',{exact:true})).toBeVisible();expect(state.authCalls).toBeGreaterThan(0);const reads=state.readCount;state.socket?.send(JSON.stringify({event:'dispatch.changed',channel:'private-console.1.1.dispatch',data:JSON.stringify({ride_id:402,status:'cancelled',driver_id:999})}));await expect.poll(()=>state.readCount).toBeGreaterThan(reads);expect(state.record.status).toBe('accepted');await expect(page.getByRole('region',{name:'Journey and direct fare',exact:true}).getByText('Accepted',{exact:true})).toBeVisible();
});
test('Swahili mobile record tabs support keyboard and fit without page overflow',async({page})=>{
  await mockTripsApi(page,{completed:true});await page.setViewportSize({width:390,height:844});await page.goto('/trips/402');await page.getByRole('button',{name:'EN · Switch to Swahili',exact:true}).click();const tab=page.getByRole('tab',{name:'Rekodi ya safari',exact:true});await tab.focus();await tab.press('ArrowRight');await expect(page.getByRole('tab',{name:'Risiti',exact:true})).toHaveAttribute('aria-selected','true');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(result.violations.filter(v=>['serious','critical'].includes(v.impact??''))).toEqual([]);
});
