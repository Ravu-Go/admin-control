import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockServices } from './support/services-api';
import { bootstrapFixture } from './support/staff-api';
for (const width of [1440,390]) for(const locale of ['en','sw']) test(`A18 bento layout and accessibility ${width} ${locale}`,async({page})=>{
 await page.setViewportSize({width,height:1100});await mockServices(page);await page.goto('/services');await expect(page.getByRole('heading',{name:'Service provider directory',exact:true})).toBeVisible();
 if(locale==='sw')await page.getByRole('button',{name:/Switch to Swahili/}).click();
 await expect(page.getByRole('heading',{name:locale==='en'?'Services marketplace':'Soko la huduma',exact:true})).toBeVisible();
 await page.evaluate(()=>document.fonts.ready);
 expect(await page.evaluate(()=>Array.from(document.fonts).some(font=>font.family.includes('Inter')&&font.status==='loaded'))).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
});
test('provider details preserve filter navigation and expose recorded checks without credential secrets',async({page})=>{
 await mockServices(page);await page.goto('/services?category=towing_recovery');await page.getByRole('link',{name:'Fictional Recovery',exact:true}).first().click();await expect(page).toHaveURL(/providers\/7$/);await expect(page.getByText('+255 *** *** 678')).toBeVisible();await expect(page.getByText('Fictional cancellation and dispute policy.')).toBeVisible();
 await expect(page.getByText('Recorded credentials and verification do not establish an independent review or a safety guarantee.')).toBeAttached();expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
 await page.getByRole('navigation',{name:'Breadcrumb'}).getByRole('link',{name:'Services',exact:true}).click();await expect(page).toHaveURL(/category=towing_recovery/);
});
test('requests show unquoted value and acceptance honestly and keep private fields hidden',async({page})=>{
 await mockServices(page);await page.goto('/services?view=requests');await page.getByRole('link',{name:'SRV-81',exact:true}).click();await expect(page.getByText('Not quoted', {exact:true})).toBeVisible();await expect(page.locator('dl>div').filter({has:page.getByText('Member acceptance',{exact:true})}).getByText('Not recorded',{exact:true})).toBeVisible();await expect(page.getByText('Recorded',{exact:true})).toBeVisible();expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
});
test('filters are submitted to the server and empty categories have no fake totals',async({page})=>{
 const state=await mockServices(page);await page.goto('/services');await page.getByRole('searchbox',{name:'Search providers'}).fill('No such provider');await page.getByRole('button',{name:'Search',exact:true}).click();await expect(page.getByText('0 matching providers in your permitted areas',{exact:false})).toBeVisible();expect(state.paths.some(path=>path.includes('q=No+such+provider'))).toBe(true);
 await page.getByRole('button',{name:'Clear filters'}).click();await expect(page.getByRole('link',{name:'Fictional Recovery',exact:true}).first()).toBeVisible();await page.getByRole('tab',{name:'Disputes',exact:true}).click();await expect(page.getByRole('heading',{name:'Disputed service requests'})).toBeVisible();await expect(page.getByRole('link',{name:'SRV-81',exact:true})).toHaveCount(0);
});
test('temporary read failures can reload; permission denial removes previously visible provider data',async({page})=>{
 const state=await mockServices(page);state.status=503;await page.goto('/services');await expect(page.getByRole('heading',{name:'Services unavailable'})).toBeVisible();state.status=200;await page.getByRole('button',{name:'Reload'}).click();await expect(page.getByRole('link',{name:'Fictional Recovery',exact:true}).first()).toBeVisible();
 state.status=403;await page.getByRole('combobox',{name:'Category',exact:true}).selectOption('electrical');await expect(page.getByRole('heading',{name:'Access unavailable'})).toBeVisible();await expect(page.getByText('Fictional Recovery',{exact:true})).toHaveCount(0);
});

test('quote expiry includes the exact EAT time rather than only its date',async({page})=>{
 const state=await mockServices(page);state.request={...state.request,status:'quoted',quoted_amount_minor:5000000,quote_expires_at:'2026-12-04T09:00:00Z',quote_expired:true};await page.goto('/services/requests/81');await expect(page.getByText(/12:00 EAT/)).toBeVisible();await expect(page.getByText('Expired',{exact:true})).toBeVisible();await expect(page.locator('dl>div').filter({has:page.getByText('Member acceptance',{exact:true})}).getByText('Not recorded',{exact:true})).toBeVisible();
});

test('the header uses the console tabs and a single Add provider action', async ({ page }) => {
 await mockServices(page);await page.goto('/services');await expect(page.getByRole('tablist',{name:'Service views'})).toBeVisible();
 await expect(page.getByRole('link',{name:'Add provider…',exact:true})).toHaveCount(0);
 await page.route('**/api/v1/admin/console/bootstrap',route=>route.fulfill({json:{data:{...bootstrapFixture(),permissions:['services.read','services.manage'],enabled_features:['services']}}}));await page.reload();
 await expect(page.getByRole('link',{name:'Add provider…',exact:true})).toHaveClass(/button/);
 const tabs=page.getByRole('tablist',{name:'Service views'});await expect(tabs.getByRole('tab')).toHaveText(['Providers','Requests','Categories','Disputes']);
 await expect(tabs.getByRole('tab',{name:'Providers'})).toHaveAttribute('aria-selected','true');
 await tabs.getByRole('tab',{name:'Providers'}).focus();await page.keyboard.press('ArrowRight');
 await expect(page).toHaveURL(/view=requests/);await expect(tabs.getByRole('tab',{name:'Requests'})).toHaveAttribute('aria-selected','true');
 if(process.env.SERVICE_SHOTS){await page.goto('/services');await page.waitForTimeout(400);await page.screenshot({path:'/tmp/services-1440.png',clip:{x:0,y:0,width:1440,height:620}});await page.setViewportSize({width:390,height:900});await page.screenshot({path:'/tmp/services-390.png',fullPage:false});}
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
