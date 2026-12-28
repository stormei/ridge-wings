import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  window.pulses=[];
  const pad={mapping:'standard',id:'Xbox test',connected:true,index:0,axes:[0,0,0,0],
   buttons:Array.from({length:17},()=>({pressed:false,value:0})),
   vibrationActuator:{effects:['dual-rumble'],reset:async()=>{},
    playEffect:async(_,params)=>{window.pulses.push(params);return 'complete'}}};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
 });
 await page.goto((process.env.M72_URL||'http://127.0.0.1:4174/')+'?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1',{waitUntil:'domcontentloaded'});
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:160000});
 await page.click('#me-cold');
 await page.locator('#surface-roll').waitFor();
 const rows={};
 for(const material of ['dry','concrete','gravel','grass']){
  await page.selectOption('#landing-surface',material);
  await page.click('#surface-roll');
  await page.waitForTimeout(350);
  await page.evaluate(()=>{window.pulses=[]});
  await page.waitForTimeout(3000);
  const calls=await page.evaluate(()=>window.pulses);
  assert.ok(calls.length>=5,material+' motor samples '+calls.length);
  const average=k=>calls.reduce((v,c)=>v+c[k],0)/calls.length;
  rows[material]={heavy:average('strongMagnitude'),fine:average('weakMagnitude'),
   peak:Math.max(...calls.map(c=>c.strongMagnitude)),samples:calls.length};
  console.log(await page.locator('#me-surface').innerText(),rows[material]);
 }
 assert.ok(rows.concrete.peak>rows.dry.peak*1.5);
 assert.ok(rows.gravel.fine>rows.dry.fine*1.5);
 assert.ok(rows.grass.heavy>rows.dry.heavy*1.5);
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
