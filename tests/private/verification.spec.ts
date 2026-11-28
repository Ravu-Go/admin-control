import { test, expect } from '@playwright/test';
import { mockVerificationApi, openEvidence } from '../support/verification-api';

test('A04/A05/A25 private runtime visual review',async({page},info)=>{
  await mockVerificationApi(page);
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:1042});
    await page.goto('/verification?filter=overdue&page=1');
    await expect(page.getByRole('table')).toBeVisible();await page.evaluate(()=>document.fonts.ready);
    if(width===1440){const box=await page.locator('.verification-queue-panel').boundingBox();expect(box?.x).toBe(256);expect(Math.abs((box?.y??0)-268)).toBeLessThanOrEqual(24);}
    for(const [frame,open] of [
      ['A04',async()=>{}],
      ['A05',async()=>{await page.getByRole('link',{name:/Amina M/}).click();await openEvidence(page);} ],
      ['A25',async()=>{await page.getByRole('button',{name:'Reject… · R',exact:true}).click();await page.getByLabel('Expiry date cannot be read',{exact:false}).check();}],
    ] as const){
      await open();await page.evaluate(()=>document.fonts.ready);
      const path=info.outputPath(`${frame}-${width}.png`);await page.screenshot({path,fullPage:true});await info.attach(`${frame}-runtime-${width}`,{path,contentType:'image/png'});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  }
});
