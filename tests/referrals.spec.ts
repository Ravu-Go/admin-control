import { test,expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockReferralsApi } from './support/referrals-api';

for(const lang of ['en','sw']) for(const width of [1440,390]) {
  test(`A13 layout and accessibility ${lang} ${width}`,async({page},info)=>{
    await mockReferralsApi(page);await page.setViewportSize({width,height:1042});await page.goto('/referrals');
    await expect(page.getByRole('heading',{name:'Referral cases',exact:true})).toBeVisible();
    if(lang==='sw') await page.getByRole('button',{name:'EN · Switch to Swahili',exact:true}).click();
    await expect(page.getByRole('heading',{name:lang==='en'?'Referral cases':'Kesi za mwaliko',exact:true})).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(4);await expect(page.locator('.referral-metrics .kpi-card')).toHaveCount(4);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations).toEqual([]);
    await page.screenshot({path:info.outputPath(`A13-${lang}-${width}.png`),fullPage:true});
  });
}
test('tabs, server audience filters and ledger keep separate recorded states',async({page})=>{
  const state=await mockReferralsApi(page);await page.goto('/referrals');await expect(page.getByRole('heading',{name:'Referral cases',exact:true})).toBeVisible();
  await page.getByLabel('Referral audience').selectOption('client');await expect(page.locator('.referral-table tbody tr')).toHaveCount(1);expect(state.queries.some(q=>q.includes('audience=client'))).toBe(true);
  await page.getByLabel('Referral audience').selectOption('all');await page.getByRole('tab',{name:'Needs review',exact:true}).click();await expect(page.locator('.referral-table tbody tr')).toHaveCount(2);
  await page.getByRole('tab',{name:'Reward ledger',exact:true}).click();await expect(page.getByRole('heading',{name:'Reward ledger',exact:true})).toBeVisible();await expect(page.getByText('TZS 5,000',{exact:true})).toBeVisible();await expect(page.getByText(/not a cash balance or a payout/)).toBeVisible();expect(state.writes).toEqual([]);
});
test('programme status does not invent amounts or expose publication actions',async({page})=>{
  const state=await mockReferralsApi(page);await page.goto('/referrals');await page.getByRole('button',{name:'View programme status',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Programme approval status'})).toBeVisible();await expect(page.getByText('Not approved',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:/publish|approve|award/i})).toHaveCount(0);expect(state.writes).toEqual([]);
});
test('case record shows distinct statuses and original ledger without mutations',async({page})=>{
  const state=await mockReferralsApi(page);await page.goto('/referrals');await page.getByRole('link',{name:'Open case REF-101',exact:true}).click();await expect(page.getByRole('heading',{name:'Referral record',exact:true})).toBeVisible();await expect(page.getByText('Amina M.',{exact:true})).toBeVisible();await expect(page.getByText('TZS 5,000',{exact:true})).toBeVisible();expect(state.writes).toEqual([]);
});
test('denied reads hide cached cases and totals and reload current data',async({page})=>{
  const state=await mockReferralsApi(page);await page.goto('/referrals');await expect(page.getByRole('link',{name:'Open case REF-101',exact:true})).toBeVisible();state.status=403;await page.getByRole('tab',{name:'Needs review',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Your access changed');await expect(page.getByText('Amina M.',{exact:false})).toHaveCount(0);await expect(page.locator('.referral-metrics strong').first()).toHaveText('—');
  state.status=200;state.rows=[];await page.getByRole('button',{name:'Reload',exact:true}).click();await expect(page.getByText('No referral cases match this selection.',{exact:true})).toBeVisible();await expect(page.locator('.referral-metrics strong').first()).toHaveText('0');
});
test('malformed responses fail closed and never fabricate a zero summary',async({page})=>{
  const state=await mockReferralsApi(page);state.malformed=true;await page.goto('/referrals');await expect(page.getByRole('alert')).toBeVisible();await expect(page.locator('.referral-metrics strong').first()).toHaveText('—');await expect(page.getByRole('link',{name:'Open case REF-101',exact:true})).toHaveCount(0);
});
test('keyboard tabs and reload preserve the selected view',async({page})=>{
  await mockReferralsApi(page);await page.goto('/referrals');const all=page.getByRole('tab',{name:'All referrals',exact:true});await all.focus();await page.keyboard.press('ArrowRight');await expect(page.getByRole('tab',{name:'Needs review',exact:true})).toBeFocused();await page.reload();await expect(page.getByRole('tab',{name:'Needs review',exact:true})).toHaveAttribute('aria-selected','true');
});
test('missing referral capability offers no referral data',async({page})=>{
  const state=await mockReferralsApi(page,{denied:true});await page.goto('/referrals');await expect(page.getByRole('heading',{name:'Referral cases',exact:true})).toHaveCount(0);expect(state.queries).toEqual([]);
});
