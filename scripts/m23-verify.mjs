// Run against npm run dev. Capture Explorer and an unpaused AS 33 Me dropoff separately.
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {cpus} from 'node:os';

const m25=process.argv.includes('--m25');
const m24=process.argv.includes('--m24');
const modes=process.argv.slice(2).filter(k=>!k.startsWith('--'));
const dir=m25?'tmp/m25/checks':m24?'tmp/m24/checks':'tmp/m23/checks';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try{
 for(const mode of modes.length?modes:['explorer','flight']){
  const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed/.test(m.text()))errors.push(m.text().slice(0,250));});
  const url=new URL('http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&foundation=1');
  if(!m25)url.searchParams.set('scenery25','0');
  if(!m24&&!m25)url.searchParams.set('scenery24','0');
  if(mode==='explorer'){
   url.search+='&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer';
  }else{
   url.search+='&plan=1';
   await page.addInitScript(()=>sessionStorage.setItem('flightline-launch-plan',JSON.stringify({
    mode:'free',location:'bjorli',weather:{dropoff:{x:7400,z:150},'dropoff-height-ft':2000}
   })));
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const capture=async name=>{
   await page.waitForFunction(()=>{const d=document.querySelector('#game').dataset;
    const s=JSON.parse(d.regionalSettlement||'null');
    return s?.roads&&s.buildings&&s.ready===s.wanted&&!s.pending;
   },null,{timeout:65000});
   const status=await page.evaluate(()=>{
    const d=document.querySelector('#game').dataset;
    return {renderer:d.renderer,...JSON.parse(d.regionalSettlement)};
   });
   console.log(name,browser.version(),cpus()[0].model,status,errors);
   await page.screenshot({path:dir+'/'+name+'.png'});
   assert.equal(status.renderer,'webgpu');
   assert.equal(status.failed,0);assert.ok(status.resident<=25);assert.deepEqual(errors,[]);
   if(m25&&name==='rana'){
    await page.waitForTimeout(1800);
    await page.screenshot({path:dir+'/moving.png'});
   }
   if(m25){
    assert.ok(status.cars>0&&status.cars<=192);
    assert.ok(status.bridgeSegments>0);
   }
   return status;
  };
  if(mode==='explorer'){
   const select=page.locator('.explorer select');
   await select.waitFor({timeout:120000});
   const views=m25?['rana','raumaRoad','valsoy','home']:m24?['farmstead','cabins','houses','andalsnes','home']:['lesja','dombas','andalsnes','lesja'];
   for(const id of views){
    await select.selectOption(id);
    await page.waitForTimeout(12000);
    const status=await capture(id);
    assert.equal(await select.inputValue(),id);
    assert.ok(status.evicted>0);
   }
  }else{
   await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:120000});
   await page.locator('#start').click();
   await page.waitForTimeout(7000);
   await capture('flight');
  }
  await page.close();
 }
}finally{await browser.close();}
