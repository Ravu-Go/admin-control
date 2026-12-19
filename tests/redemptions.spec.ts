import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockRedemption } from './support/redemption-api';
async function confirm(page: import('@playwright/test').Page) { const dialog=page.getByRole('dialog');await dialog.getByRole('textbox').fill('Fictional original receipt reviewed for this claim');await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Confirm',exact:true}).click(); }
async function password(page: import('@playwright/test').Page) { await page.getByLabel('Current password',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Verify and continue',exact:true}).click(); }
async function open(page: import('@playwright/test').Page) { await page.getByRole('button',{name:'Open private receipt…',exact:true}).click();await confirm(page);await password(page);await expect(page.getByAltText('Private redemption receipt',{exact:true})).toBeVisible(); }
const confirmSaving=(page:import('@playwright/test').Page)=>page.getByRole('button',{name:'Confirm saving… TZS 3,000',exact:true});
for(const width of [1440,390])for(const sw of [false,true])test(`A17 receipt review layout and accessibility ${width} ${sw?'sw':'en'}`,async({page},info)=>{
 await mockRedemption(page);await page.setViewportSize({width,height:1042});await page.goto('/partners/redemptions/81');await expect(page.getByRole('heading',{name:'Claim and receipt',exact:true})).toBeVisible();if(sw)await page.getByRole('button',{name:'EN · Switch to Swahili',exact:true}).click();
 await expect(page.getByRole('heading',{name:sw?'Historia ya maamuzi':'Decision history',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);await page.screenshot({path:info.outputPath(`A17-receipt-${width}-${sw?'sw':'en'}.png`),fullPage:true});
});
test('confirmation needs an explicitly opened receipt, a purpose and two fresh password proofs',async({page})=>{
 const state=await mockRedemption(page);await page.goto('/partners/redemptions/81');await expect(confirmSaving(page)).toBeDisabled();
 await page.getByRole('button',{name:'Open private receipt…',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Confirm',exact:true}).click();expect(state.commands).toHaveLength(0);
 await confirm(page);expect(state.commands).toHaveLength(0);await password(page);await expect(page.getByAltText('Private redemption receipt')).toBeVisible();await expect(confirmSaving(page)).toBeEnabled();expect(state.commands).toHaveLength(1);
 await confirmSaving(page).click();await confirm(page);expect(state.commands).toHaveLength(1);await password(page);await expect(page.getByText('Decision recorded. No payment or wallet credit was made.',{exact:true})).toBeVisible();
 expect(state.commands).toHaveLength(2);expect(state.commands[1]!.body).toMatchObject({version:1,decision:'confirmed',request_hash:'a'.repeat(64),evidence_view_id:state.views[0]});expect(state.stepCalls).toBe(2);await expect(confirmSaving(page)).toHaveCount(0);await expect(page.getByRole('heading',{name:'Claim or receipt changed',exact:true})).toHaveCount(0);
});
test('Super Admin still needs a reason and cannot decide their own claim',async({page})=>{
 const state=await mockRedemption(page,{owner:true,self:true});await page.goto('/partners/redemptions/81');await expect(page.getByRole('heading',{name:'Review decision',exact:true})).toBeVisible();await expect(confirmSaving(page)).toHaveCount(0);await expect(page.getByRole('button',{name:'Reject claim…',exact:true})).toHaveCount(0);expect(state.commands).toHaveLength(0);
});
test('owner rejection needs a reason, confirmation and fresh password even without a receipt',async({page})=>{
 const state=await mockRedemption(page,{owner:true,noFile:true});await page.goto('/partners/redemptions/81');await expect(confirmSaving(page)).toBeDisabled();await page.getByRole('button',{name:'Reject claim…',exact:true}).click();await expect(page.getByLabel('Note · optional',{exact:true})).toHaveCount(0);const dialog=page.getByRole('dialog');await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Confirm',exact:true}).click();expect(state.commands).toHaveLength(0);await confirm(page);await password(page);await expect.poll(()=>state.commands.length).toBe(1);expect(state.commands[0]!.body).toMatchObject({decision:'rejected',evidence_view_id:null});
});
test('a missing receipt may be flagged as disputed without counting savings',async({page})=>{
 const state=await mockRedemption(page,{noFile:true});await page.goto('/partners/redemptions/81');await page.getByRole('button',{name:'Flag dispute…',exact:true}).click();await confirm(page);await password(page);await expect(page.getByText('Decision recorded. No payment or wallet credit was made.',{exact:true})).toBeVisible();expect(state.row.confirmed_saving_minor).toBeNull();expect(state.commands[0]!.body.decision).toBe('disputed');
});
test('read-permission loss removes a loaded receipt and all decision controls',async({page})=>{
 const state=await mockRedemption(page);await page.goto('/partners/redemptions/81');await open(page);state.status=403;await page.getByRole('button',{name:'Reload',exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByAltText('Private redemption receipt')).toHaveCount(0);await expect(confirmSaving(page)).toHaveCount(0);
});
test('uncertain decision retries keep the command key and require a new password check',async({page})=>{
 const state=await mockRedemption(page);await page.goto('/partners/redemptions/81');await open(page);state.commandStatus=503;await confirmSaving(page).click();await confirm(page);await password(page);await expect(page.getByRole('alert')).toBeVisible();state.commandStatus=200;await page.getByRole('button',{name:'Verify and retry',exact:true}).click();await password(page);await expect(page.getByText('Decision recorded. No payment or wallet credit was made.',{exact:true})).toBeVisible();expect(state.commands).toHaveLength(3);expect(state.commands[1]!.key).toBe(state.commands[2]!.key);expect(state.stepCalls).toBe(3);
});
test('changed claim versions block decisions and hide the previous receipt',async({page})=>{
 const state=await mockRedemption(page);await page.goto('/partners/redemptions/81');await open(page);state.row.version++;state.row.request_hash='c'.repeat(64);await page.getByRole('button',{name:'Reload',exact:true}).click();await expect(page.getByRole('heading',{name:'Claim or receipt changed',exact:true})).toBeVisible();await expect(page.getByAltText('Private redemption receipt')).toHaveCount(0);await expect(confirmSaving(page)).toBeDisabled();expect(state.commands).toHaveLength(1);
});
test('expiry clears the private receipt and requires it to be opened again',async({page})=>{
 await page.clock.install();await mockRedemption(page);await page.goto('/partners/redemptions/81');await open(page);await expect(confirmSaving(page)).toBeEnabled();await page.clock.fastForward(4*60_000+1000);await expect(page.getByAltText('Private redemption receipt')).toHaveCount(0);await expect(confirmSaving(page)).toBeDisabled();
});
test('a failed PDF preview cannot enable confirmation',async({page})=>{
 await mockRedemption(page,{badPdf:true});await page.goto('/partners/redemptions/81');await page.getByRole('button',{name:'Open private receipt…',exact:true}).click();await confirm(page);await password(page);await expect(page.getByRole('alert')).toContainText('receipt preview could not be verified');await expect(confirmSaving(page)).toBeDisabled();
});
test('read-only staff see masked claims and decision history without private access or mutation controls',async({page})=>{
 await mockRedemption(page,{readOnly:true,confirmed:true});await page.goto('/partners/redemptions/81');await expect(page.getByRole('heading',{name:'Decision history',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Open private receipt…',exact:true})).toHaveCount(0);await expect(confirmSaving(page)).toHaveCount(0);await expect(page.getByRole('cell',{name:'Recorded in audit',exact:true})).toBeVisible();
});

test('the global redemption list opens the protected review record',async({page})=>{
 await mockRedemption(page);await page.goto('/partners');await page.getByRole('tab',{name:'Redemptions',exact:true}).click();await page.getByRole('link',{name:/Review redemption #81$/}).click();await expect(page).toHaveURL(/\/partners\/redemptions\/81$/);await expect(page.getByRole('heading',{name:'Claim and receipt',exact:true})).toBeVisible();
});

test('leaving a loading receipt cancels the request and creates no late private URL',async({page})=>{
 await page.addInitScript(()=>{Reflect.set(window,'testReceiptUrlCount',0);const create=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{Reflect.set(window,'testReceiptUrlCount',Number(Reflect.get(window,'testReceiptUrlCount'))+1);return create(blob);};});
 await mockRedemption(page);let release!:()=>void;let started!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});const seen=new Promise<void>(resolve=>{started=resolve;});
 await page.route('**/api/v1/admin/console/redemptions/81/evidence',async route=>{started();await gate;try{await route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jL1sAAAAASUVORK5CYII=','base64')});}catch(error){if(!route.request().failure())throw error;}});
 await page.goto('/partners/redemptions/81');await page.getByRole('button',{name:'Open private receipt…',exact:true}).click();await confirm(page);await password(page);await seen;
 await page.getByRole('link',{name:'← Partner redemptions',exact:true}).click();await expect(page).toHaveURL(/\/partners\/7\/offers\?view=redemptions$/);release();
 await expect(page.getByRole('heading',{name:'Claim and receipt',exact:true})).toHaveCount(0);await expect.poll(()=>page.evaluate(()=>Reflect.get(window,'testReceiptUrlCount'))).toBe(0);
});
