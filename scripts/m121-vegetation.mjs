// Short uninterrupted free flight. Sample the published forest, not queued jobs.
import {chromium} from 'playwright';
import {preview} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const [, ,outDir='tmp/m121/build',label='candidate',location='bjorli']=process.argv;
assert.match(label,/^[a-z0-9_-]+$/i);
assert.match(location,/^[a-z0-9_-]+$/i);
const dir=(process.env.FLIGHT_REPORT_DIR??'tmp/m121')+'/'+label+'-'+location;
await mkdir(dir,{recursive:true});
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200));});
 await page.goto(server.resolvedUrls.local[0]+'?aircraft=as33me&location='+location);
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:120000});
 await page.locator('#start-free').click();
 await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('#game').dataset.telemetry||'{}').speed)>20);
 const result=await page.evaluate(async()=>{
  const d=document.querySelector('#game').dataset,gaps=[],samples=[];
  const start=performance.now();
  let last,next=0;
  while(next<=16000){
   const now=await new Promise(requestAnimationFrame);
   if(last)gaps.push(now-last);
   last=now;
   if(now-start<next)continue;
   const {x,z,speed}=JSON.parse(d.telemetry);
   const {visible,generated,tiles,pending,submitted,workMs}=JSON.parse(d.vegetationStats||'{}');
   samples.push({ms:Math.round(now-start),x,z,speed,visible,generated,tiles,pending,submitted,workMs});
   next+=500;
  }
  return {renderer:d.renderer,samples,gaps,budget:JSON.parse(d.frameBudget||'{}'),forest:JSON.parse(d.forestIndirect||'{}')};
 });
 await page.screenshot({path:dir+'/end.png'});
 const {samples,gaps}=result;
 await writeFile(dir+'/flight.json',JSON.stringify({...result,browser:browser.version(),errors}));
 const distance=Math.hypot(samples.at(-1).x-samples[0].x,samples.at(-1).z-samples[0].z);
 console.log({distance,counts:samples.filter((_,i)=>i%4===0).map(s=>[s.visible,s.tiles]),frames:gaps.length,errors});
 assert.equal(result.renderer,'webgpu');
 assert.deepEqual(errors,[]);
 assert.ok(distance>200&&samples.at(-1).visible>0);
}finally{await browser?.close();await server.close();}
