import { test,expect } from '@playwright/test';
import { mockReferralsApi } from '../support/referrals-api';
for(const width of [1440,390]) test(`A13 private native directory ${width}px`,async({page},info)=>{
  await mockReferralsApi(page);await page.setViewportSize({width,height:1042});await page.goto('/referrals');await expect(page.getByRole('heading',{name:'Referral cases',exact:true})).toBeVisible();await page.evaluate(()=>document.fonts.ready);
  const cards=await page.locator('.referral-metrics .kpi-card').all();expect(cards).toHaveLength(4);const first=await cards[0]!.boundingBox(),last=await cards[3]!.boundingBox();
  if(width===1440) {expect(first!.x).toBe(256);expect(first!.y).toBe(last!.y);const second=await cards[1]!.boundingBox();expect(second!.x-first!.x-first!.width).toBeCloseTo(16,0);}
  else {expect(first!.x).toBe(last!.x);expect(last!.y).toBeGreaterThan(first!.y);}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const path=info.outputPath(`A13-${width}.png`);await page.screenshot({path,fullPage:true});await info.attach(`A13-runtime-${width}`,{path,contentType:'image/png'});
});
