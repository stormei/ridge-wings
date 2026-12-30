import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const origin=process.argv[2]??'http://127.0.0.1:4177/';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  const weather={'lift-guide-setting':'flow'};
  localStorage.setItem('flightline-weather-v10',JSON.stringify(weather));
  localStorage.setItem('flightline-plan-v1',JSON.stringify({weather}));
 });
 await page.goto(origin+'?setup=1');
 assert.equal(await page.locator('#plan-control-lift-guide-setting').inputValue(),'off');
 await page.goto(origin+'?aircraft=as33me&location=bjorli');
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:120000});
 await page.locator('#start-free').click();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.telemetry||'{}').speed>20);
 const guide=page.locator('#lift-guide-setting');
 async function checkOff(){
  assert.equal(await guide.inputValue(),'off');
  await page.waitForFunction(()=>{
   const d=document.querySelector('#game').dataset;
   return d.thermalStreaks==='0'&&d.liftFlow==='0'&&!d.thermalVision;
  });
  for(const id of ['thermal-finder','thermal-center','lift-brightness-quick']){
   assert.equal(await page.locator('#'+id).isVisible(),false,id);
  }
 }
 await checkOff();
 await page.screenshot({path:'tmp/lift-guide-off.png'});
 await page.keyboard.press('l');
 await page.waitForFunction(()=>document.querySelector('#game').dataset.thermalVision);
 assert.equal(await guide.inputValue(),'vision');
 await page.keyboard.press('l');
 await checkOff();
 await page.keyboard.press('l');
 assert.equal(await guide.inputValue(),'vision');
 await page.keyboard.press('r');
 await checkOff();
 assert.deepEqual(errors,[]);
 console.log('Passed planner, free flight, Thermal Vision toggle and restart with saved flow settings');
}finally{await browser.close();}
