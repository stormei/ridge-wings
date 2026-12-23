// Run with a Vite development server. No output enters the production pack.
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {cpus} from 'node:os';

const dir='tmp/m26/checks';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try{
 const modes=process.argv.slice(2);
 for(const mode of modes.length?modes:['explorer','flight']){
  const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|forest unavailable|Coast tile unavailable|Using original lake estimates/.test(m.text()))errors.push(m.text().slice(0,250));});
  page.on('response',r=>{if(r.url().includes('/scenery/m26/')&&!r.ok()&&r.status()!==304)errors.push(r.url());});
  const url=new URL('http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&foundation=1&waterdebug=1');
  const flight=mode==='flight';
  if(!flight){
   url.search+='&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer';
  }else{
   url.search+='&plan=1';
   await page.addInitScript(()=>sessionStorage.setItem('flightline-launch-plan',JSON.stringify({
    mode:'free',location:'bjorli',weather:{dropoff:{x:67330,z:53500},'dropoff-height-ft':2300}
   })));
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  async function capture(name){
   const state=()=>{
    const d=document.querySelector('#game').dataset;
    const veg=JSON.parse(d.vegetationStats||'{}'),h=JSON.parse(d.hydro||'{}');
    return {renderer:d.renderer,forest:veg.regionalForest,cover:veg.regionalCover?.tiles,
     submitted:veg.submitted,coast:JSON.parse(d.coast||'{}'),lakes:h.lakes,channels:h.channels,
     failed:h.failed,waiting:h.waiting,shore:h.shoreUpdates,skipped:h.skipped};
   };
   for(let i=0;i<50;i++){
    await page.waitForTimeout(1000);
    const s=await page.evaluate(state);
    if(i>=13&&s.submitted>(flight?1000:0)&&s.forest?.tiles&&!s.forest.pending&&s.cover&&s.coast.overview&&s.channels&&s.lakes&&!s.waiting&&s.shore)break;
   }
   const s=await page.evaluate(state);
   console.log(name,browser.version(),cpus()[0].model,JSON.stringify(s),errors);
   await page.screenshot({path:dir+'/'+name+'.png'});
   assert.equal(s.renderer,'webgpu');
   assert.ok(s.forest?.tiles>0&&!s.forest.pending&&s.forest.tiles<=18&&s.cover);
   assert.ok(s.submitted>(flight?1000:0));
   assert.equal(s.forest.failed,0);assert.equal(s.failed,0);
   assert.ok(s.coast.overview&&s.channels>0&&s.lakes>0&&!s.waiting&&s.shore);
   if(name==='fjordNorth')assert.ok(s.coast.detail.length);
   assert.deepEqual(errors,[]);
  }
  if(flight){
   await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:120000});
   await page.locator('#start').click();
   await capture('flight');
  }else{
   const select=page.locator('.explorer select');
   await select.waitFor({timeout:120000});
   for(const name of mode==='explorer'?['fjordNorth','valleyRiver','forestLake','highLake','home']:[mode]){
    await select.selectOption(name);
    await capture(name);assert.equal(await select.inputValue(),name);
   }
  }
  await page.close();
 }
}finally{await browser.close();}
