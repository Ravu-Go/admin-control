import { test, expect } from '@playwright/test';
import { mockRedemption } from '../support/redemption-api';
for(const width of [1440,390])test(`A17 private native receipt review ${width}px`,async({page},info)=>{
 await mockRedemption(page);await page.setViewportSize({width,height:1042});await page.goto('/partners/redemptions/81');await expect(page.getByRole('heading',{name:'Claim and receipt',exact:true})).toBeVisible();await page.evaluate(()=>document.fonts.ready);
 const cards=page.locator('.redemption-review-grid > .panel');const a=await cards.nth(0).boundingBox(),b=await cards.nth(1).boundingBox();if(width===1440){expect(a!.x).toBe(256);expect(a!.y).toBe(b!.y);expect(b!.x-a!.x-a!.width).toBeCloseTo(24,0);expect(a!.width/b!.width).toBeCloseTo(1.35,1);}else{expect(a!.x).toBe(b!.x);expect(b!.y).toBeGreaterThan(a!.y+a!.height);}expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const path=info.outputPath(`A17-receipt-${width}.png`);await page.screenshot({path,fullPage:true});await info.attach(`A17-receipt-${width}`,{path,contentType:'image/png'});
});
