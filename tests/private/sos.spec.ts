import {test,expect} from '@playwright/test';
import {mockSosApi} from '../support/sos-api';
for(const width of [1440,390])test(`A06/A07/A26 private visual evidence ${width}px`,async({page},info)=>{
  await mockSosApi(page,{assigned:true});await page.setViewportSize({width,height:1042});
  await page.goto('/sos');await expect(page.getByRole('table')).toBeVisible();
  for(const [frame,open] of [
    ['A06',async()=>{}],
    ['A07',async()=>{await page.getByRole('link',{name:'Open incident',exact:true}).click();await expect(page.getByRole('heading',{name:'Last reported location',exact:true})).toBeVisible();}],
    ['A26',async()=>{await page.getByRole('button',{name:'Review resolution…',exact:true}).click();await expect(page.getByLabel('Outcome · required',{exact:true})).toBeVisible();}],
  ] as const){
    await open();await page.evaluate(()=>{window.scrollTo(0,0);return document.fonts.ready;});
    const path=info.outputPath(`${frame}-${width}.png`);await page.screenshot({path,fullPage:true});await info.attach(`${frame}-runtime-${width}`,{path,contentType:'image/png'});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(width===1440){const box=await page.locator(frame==='A06'?'.sos-queue':'.sos-review-grid').first().boundingBox();expect(box?.x).toBe(256);}
  }
});
