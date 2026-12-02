import {test,expect} from '@playwright/test';
import {mockTripsApi} from '../support/trips-api';
for(const width of [1440,390])test(`A08/A09 private runtime review ${width}px`,async({page},info)=>{
  await mockTripsApi(page);await page.setViewportSize({width,height:1042});await page.goto('/trips');await expect(page.getByRole('table')).toBeVisible();
  for(const frame of ['A08','A09']){if(frame==='A09'){await page.getByRole('link',{name:'Open trip',exact:true}).click();await expect(page.getByRole('heading',{name:'Journey and direct fare',exact:true})).toBeVisible();}await page.evaluate(()=>{window.scrollTo(0,0);return document.fonts.ready;});const path=info.outputPath(`${frame}-${width}.png`);await page.screenshot({path,fullPage:true});await info.attach(`${frame}-runtime-${width}`,{path,contentType:'image/png'});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);if(width===1440)expect((await page.locator(frame==='A08'?'.trips-queue':'.trips-review-grid').first().boundingBox())?.x).toBe(256);}
});
