// Short production weather checks. Uses live terrain imagery, writes local evidence.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {preview} from 'vite';
import {chromium} from 'playwright';
import config from '../benchmarks/foundation.json' with {type:'json'};

const dir='tmp/m28';
mkdirSync(dir,{recursive:true});
const server=await preview({build:{outDir:process.argv[2]??'dist'},preview:{host:'127.0.0.1',port:4198,strictPort:true}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 console.log(browser.version());
 const errors=[];
 const planner=await browser.newPage();
 await planner.goto(server.resolvedUrls.local[0]+'?setup=1&location=bjorli&aircraft=as33me');
 await planner.waitForSelector('#plan-control-atmosphere-model option[value="frya"]',{state:'attached'});
 await planner.locator('#plan-control-atmosphere-model').selectOption('frya',{force:true});
 for(const [id,value] of Object.entries({'condition-date':'2026-05-24','wind-direction-setting':'293','wind-speed-setting':'8'})){
  assert.equal(await planner.locator('#plan-control-'+id).inputValue(),value);
 }
 await planner.close();
 for(const flight of process.argv.includes('--explorer')?[false]:[true,false]){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Regional air surface unavailable/.test(m.text()))errors.push(m.text().slice(0,250));});
  const url=server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&perf=1';
  await page.addInitScript(weather=>sessionStorage.setItem('flightline-launch-plan',JSON.stringify({
   location:'bjorli',mode:'free',realism:0,weather:{...weather,dropoff:{x:67330,z:53500},'dropoff-height-ft':4000,'terrain-flow-setting':'on','atmosphere-model':'fair'}
  })),config.weather);
  await page.goto(url+(flight?'&plan=1':'&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer'),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(f=>{
   const c=document.querySelector('#game');
   return c?.dataset.terrainLods?.split(',').length===7&&(f?!!c.dataset.terrainAir:!!c.flightViewTrack);
  },flight,{timeout:120000}).catch(e=>{console.error(errors, e.message);throw e;});
  if(!flight)await page.locator('.explorer select').selectOption('fjordNorth');
  for(const preset of flight?['streets','wave','frya']:['streets']){
   await page.evaluate(name=>{
    const select=document.querySelector(name==='frya'?'#atmosphere-model':'#weather-preset');
    select.value=name;select.dispatchEvent(new Event('change',{bubbles:true}));
   },preset);
   await page.waitForTimeout(flight?4000:8000);
   const data=await page.evaluate(()=>{
    const d=document.querySelector('#game').dataset;
    return {surface:d.airSurface,air:JSON.parse(d.soaringWeather??'{}'),clouds:d.soaringClouds,
     model:document.querySelector('#atmosphere-model').value,terrain:JSON.parse(d.terrainAir??'{}').weather,
     explorer:document.querySelector('.explorer')?.innerText.slice(0,180)};
   });
   console.log(flight?'flight':'explorer',preset,data,errors.slice(0,3));
   await page.screenshot({path:dir+'/'+(flight?'flight-':'explorer-')+preset+'.png'});
   assert.equal(data.surface,'nhm100-worldcover');
   assert.equal(data.model,preset==='wave'?'stable':preset==='frya'?'frya':'fair');
   if(preset==='frya'){
    assert.equal(await page.locator('#wind-direction-setting').inputValue(),'293');
    assert.equal(await page.locator('#condition-date').inputValue(),'2026-05-24');
   }
   if(flight)assert.equal(data.terrain.source,'M28 NHM');
   for(const key of ['up','ridge','wave','thermal','valleyEast','street'])assert.ok(Number.isFinite(data.air[key]),key);
   if(preset==='wave')assert.equal(data.air.street,0);
   else assert.ok(+data.clouds>0);
  }
  if(!flight){
   await page.locator('.explorer select').selectOption('home');
   await page.mouse.move(450,420);
   for(const delta of [500,400])await page.mouse.wheel(0,delta);
   await page.waitForTimeout(5500);
   await page.screenshot({path:dir+'/above.png'});
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{
 await browser?.close();
 await server.close();
}
