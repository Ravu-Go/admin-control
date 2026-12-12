import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockVerificationApi as setup, openEvidence } from './support/verification-api';

test('A04/A05 masked queue and review preserve desktop/mobile geometry and accessibility',async({page},info)=>{
  await setup(page);
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:1000});await page.goto('/verification');await expect(page.getByRole('table')).toBeVisible();
    await page.screenshot({path:info.outputPath(`a04-${width}.png`),fullPage:true});
    await page.getByRole('link',{name:/Amina M/}).click();await expect(page.getByRole('heading',{name:'Captured document',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Approve… · A',exact:true})).toBeDisabled();
    await expect(page.getByText('2028-06-18',{exact:true})).toHaveCount(0);
    await page.screenshot({path:info.outputPath(`a05-masked-${width}.png`),fullPage:true});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(result.violations.filter(v=>['serious','critical'].includes(v.impact??''))).toEqual([]);
  }
});

test('verification keeps refreshing the authorized queue when realtime is unavailable',async({page})=>{
  const state=await setup(page,true);
  await page.clock.install();
  await page.goto('/verification?filter=overdue');
  await expect(page.getByRole('status').filter({hasText:'Polling every 15 seconds'})).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  const reads=state.queueReads;
  await page.clock.runFor(16_000);
  await expect.poll(()=>state.queueReads).toBeGreaterThan(reads);
  await expect(page).toHaveURL(/filter=overdue/);
});

test('private evidence requires purpose/password and bilingual rejection stays a preview until confirmed',async({page})=>{
  const state=await setup(page);await page.goto('/verification/101');await openEvidence(page);
  await expect(page.getByText('2028-06-18',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Approve… · A',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Reject… · R',exact:true}).click();
  await page.getByLabel('Expiry date cannot be read',{exact:false}).check();
  await page.getByLabel('Internal decision reason',{exact:true}).fill('The expiry cannot be read from this capture');
  await page.getByLabel('I reviewed this exact message · EN',{exact:true}).check();await page.getByLabel('I reviewed this exact message · SW',{exact:true}).check();
  await page.getByRole('button',{name:'Preview exact message',exact:true}).click();await expect(page.getByRole('button',{name:'Edit draft',exact:true})).toBeVisible();
  expect(state.decisions).toBe(0);expect(state.previews).toBe(1);
  await page.getByLabel('I confirm rejection of only this document using the exact preview above.',{exact:true}).check();
  await page.getByRole('button',{name:'Confirm rejection · Ctrl+Enter',exact:true}).click();
  await expect(page).toHaveURL(/\/verification$/);expect(state.decisions).toBe(1);expect(state.commands[0]).toMatchObject({preview_id:'401',copy_hash:'a'.repeat(64),confirmed:true});
});

test('read-only reviewers cannot disclose or decide and denied queue reads show no records',async({page})=>{
  const state=await setup(page,true);await page.goto('/verification/101');await expect(page.getByRole('button',{name:'View private evidence…',exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Reject… · R',exact:true})).toBeDisabled();state.status=403;await page.goto('/verification');await expect(page.getByRole('table')).toHaveCount(0);await expect(page.getByRole('alert')).toBeVisible();
});

test('PDF evidence renders as static pages before a document decision is enabled',async({page},info)=>{
  // The lazy PDF worker has a bounded 30s render deadline; image assertions keep their normal budget.
  test.setTimeout(45_000);
  await setup(page,false,true);await page.goto('/verification/101');await openEvidence(page,false);
  await expect(page.getByRole('img',{name:'Private captured PDF page · 1 / 1'})).toBeVisible({timeout:20_000});
  await expect(page.getByRole('button',{name:'Reject… · R',exact:true})).toBeEnabled();
  await expect(page.locator('iframe,embed,object')).toHaveCount(0);
  const canvas=page.getByRole('img',{name:'Private captured PDF page · 1 / 1'});
  await expect(canvas).toBeVisible();
  expect(await canvas.evaluate(element=>{const data=(element as HTMLCanvasElement).getContext('2d')?.getImageData(0,0,(element as HTMLCanvasElement).width,(element as HTMLCanvasElement).height).data;return data?Array.from(data).some((value,index)=>index%4!==3&&value<100):false;})).toBe(true);
  await page.screenshot({path:info.outputPath('a05-fictional-pdf.png'),fullPage:true});
  await page.getByRole('button',{name:'Hide',exact:true}).click();await expect(canvas).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Reject… · R',exact:true})).toBeDisabled();
});

test('an unreadable PDF clears private values and cannot enable a decision',async({page})=>{
  await setup(page,false,true,true);await page.goto('/verification/101');await openEvidence(page,false);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('img',{name:/Private captured PDF page/})).toHaveCount(0);
  await expect(page.getByText('2028-06-18',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Reject… · R',exact:true})).toBeDisabled();
});
