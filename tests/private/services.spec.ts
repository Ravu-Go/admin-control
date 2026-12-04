import { test, expect } from '@playwright/test';
import { mockServices } from '../support/services-api';
for(const width of [1440,390])test(`A18 private bento Services review ${width}px`,async({page},info)=>{
 await mockServices(page);await page.setViewportSize({width,height:1100});await page.goto('/services');
 for(const locale of ['en','sw']){
  if(locale==='sw')await page.getByRole('button',{name:/Switch to Swahili/}).click();
  await expect(page.getByRole('heading',{name:locale==='en'?'Service provider directory':'Orodha ya watoa huduma',exact:true})).toBeVisible();await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>Array.from(document.fonts).some(font=>font.family.includes('Inter')&&font.status==='loaded'))).toBe(true);
  const a=await page.locator('.service-directory').boundingBox(),b=await page.locator('.service-activity').boundingBox();
  if(width===1440){expect(a!.x).toBe(256);expect(a!.y).toBe(b!.y);expect(b!.x-a!.x-a!.width).toBeCloseTo(24,0);expect(a!.width/b!.width).toBeCloseTo(2.25,1);}else{expect(a!.x).toBe(b!.x);expect(a!.y).toBeGreaterThan(b!.y+b!.height);}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const path=info.outputPath(`A18-${width}-${locale}.png`);await page.screenshot({path,fullPage:true});await info.attach(`A18-${width}-${locale}`,{path,contentType:'image/png'});
 }
});
