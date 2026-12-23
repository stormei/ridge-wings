// Live JSBSim flight across the eastern DTM10 edge, separate from pose replay.
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {cpus,totalmem} from 'node:os';
import {preview} from 'vite';
import {chromium} from 'playwright';
import config from '../benchmarks/foundation.json' with {type:'json'};

const [outDir='dist']=process.argv.slice(2);
const weather={...config.weather,dropoff:{x:7000,z:2400},'dropoff-height-ft':4000,
 'terrain-flow-setting':'on','atmosphere-model':'fair'};
await mkdir('tmp',{recursive:true});
const dir=await mkdtemp('tmp/regional-flight-');
console.log(dir);
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4197}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:config.viewport,deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed/i.test(m.text()))errors.push(m.text().slice(0,300))});
 await page.addInitScript(weather=>{
  sessionStorage.setItem('flightline-launch-plan',JSON.stringify({location:'bjorli',mode:'free',realism:0,weather}));
 },weather);
 const url=new URL(server.resolvedUrls.local[0]);
 url.search=new URLSearchParams({location:'bjorli',aircraft:'as33me',plan:1,preview:'cockpit',perf:1,foundation:1,m28:0});
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainAir,null,{timeout:120000});
 for(const key of ['trees-setting','cloud-quality','terrain-flow-setting','atmosphere-model']){
  await page.locator('#'+key).selectOption(weather[key],{force:true});
 }
 await page.locator('#simulation-rate').selectOption('4',{force:true});
 const samples=await page.evaluate(()=>new Promise(resolve=>{
  const d=document.querySelector('#game').dataset,rows=[],deadline=performance.now()+60000;
  function frame(){
   const p=JSON.parse(d.terrainAir);
   if(p.time!==rows.at(-1)?.time)rows.push({...p,air:JSON.parse(d.soaringWeather),ground:JSON.parse(d.physicsGround)});
   if(p.x>=8600||performance.now()>=deadline)resolve(rows);
   else requestAnimationFrame(frame);
  }
  frame();
 }));
 const data=await page.evaluate(()=>({...document.querySelector('#game').dataset}));
 const system={cpu:cpus()[0].model,ram:totalmem(),browser:browser.version(),viewport:config.viewport,outDir};
 await page.screenshot({path:dir+'/crossing.png'});
 await writeFile(dir+'/results.json',JSON.stringify({system,weather,samples,data,errors}));
 const coverage=JSON.parse(data.weatherProfile).terrainCoverage;
 console.log(samples.length,samples[0].x,samples.at(-1).x,coverage,errors);
 assert.deepEqual(errors,[]);
 assert.equal(JSON.parse(data.as33Me).station,'cockpit');
 assert.equal(data.renderer,'webgpu');
 assert.ok(coverage.queries>0);
 assert.ok(samples[0].x<7760&&samples.at(-1).x>=8600);
 assert.ok(samples.some(p=>p.weather.terrariumWeight>0&&p.weather.terrariumWeight<1));
 assert.ok(samples.some(p=>p.x>8000&&p.weather.terrariumWeight===1));
 for(const {air,weather,ground,y,contactMslM} of samples){
  assert.ok(weather.available&&Number.isFinite(contactMslM));
  assert.ok([air.up,air.ridge,air.thermal,air.agl,ground.altitudeMslM,ground.terrainMslM,ground.physicsTerrainMslM].every(Number.isFinite));
  assert.ok(Math.abs(air.agl-Math.max(0,y+583-weather.elevationMslM))<.001);
  assert.ok(Math.abs(ground.terrainMslM-ground.physicsTerrainMslM)<.01);
 }
 console.log('Live terrain and weather references verified');
}finally{await browser?.close();await server.close()}
