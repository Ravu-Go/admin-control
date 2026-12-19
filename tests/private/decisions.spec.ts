import { test,expect } from '@playwright/test';
import { mockDecisionsApi } from '../support/decisions-api';
for(const width of [1440,390])test(`A14 private native evidence and decision ${width}px`,async({page},info)=>{
 await mockDecisionsApi(page);await page.setViewportSize({width,height:1042});await page.goto('/referrals/101');await expect(page.getByRole('heading',{name:'Review decision',exact:true})).toBeVisible();await page.evaluate(()=>document.fonts.ready);const left=await page.locator('.referral-investigation-left').boundingBox(),right=await page.locator('.referral-decision-panel').boundingBox();
 if(width===1440){expect(left!.x).toBe(256);expect(left!.y).toBe(right!.y);expect(right!.x-left!.x-left!.width).toBeCloseTo(24,0);expect(left!.width/right!.width).toBeCloseTo(1.35,1);}else{expect(left!.x).toBe(right!.x);expect(right!.y).toBeGreaterThan(left!.y+left!.height);}
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const path=info.outputPath(`A14-${width}.png`);await page.screenshot({path,fullPage:true});await info.attach(`A14-runtime-${width}`,{path,contentType:'image/png'});
});
