// Short camera exercises independent of JSBSim. Keep canvas readbacks
// outside the timing windows. Use the same UI controls as Terrain Explorer.
import {chromium} from 'playwright';
import {preview} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const [, ,outDir,label]=process.argv;
assert.match(label,/^[a-z0-9_-]+$/i);
const folder='tmp/m133/'+label+'-motion';
await mkdir(folder,{recursive:true});
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(m.type()==='error'||/GPUValidationError|Error while parsing WGSL|device lost/i.test(m.text()))errors.push(m.text().slice(0,250));
 });
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer&clean=1');
 const panel=page.locator('.explorer');
 await panel.locator('[data-move]').waitFor({timeout:120000});
 for(const [name,view] of [['forest','ranakollen'],['turn','ski']]){
  await panel.locator('select').first().selectOption(view);
  await page.waitForTimeout(3000);
  await page.waitForFunction(()=>{
   const c=document.querySelector('#game'),t=c.readTerrainActivity?.();
   return t&&!t.loadingRings&&!t.pending&&!t.blends&&JSON.parse(c.dataset.vegetationStats||'{}').visible>100;
  },null,{timeout:120000});
  await page.screenshot({path:folder+'/'+name+'-start.png'});
  await panel.locator('[data-move]').click();
  if(name==='turn'){
   await page.evaluate(()=>window.addEventListener('pointerdown',e=>window.turnPointer=e.pointerId,{capture:true,once:true}));
   await page.mouse.move(240,380);
   await page.mouse.down({button:'right'});
  }
  const result=await page.evaluate(async turn=>{
   const canvas=document.querySelector('#game'),d=canvas.dataset,frames=[],tick=()=>new Promise(requestAnimationFrame);
   const start=await tick();
   let last=start;
   while(last-start<6000){
    const now=await tick();
    // 12 degrees per second. The UI converts each five pixels to a degree.
    if(turn)canvas.dispatchEvent(new PointerEvent('pointermove',{pointerId:window.turnPointer,clientX:240+.06*(now-start),clientY:380,buttons:2,bubbles:true}));
    frames.push([now-last,d.sceneryTaa,d.meResolution]);
    last=now;
   }
   return {frames,renderer:d.renderer,trees:JSON.parse(d.vegetationStats),pose:document.querySelector('.explorer output').textContent};
  },name==='turn');
  if(name==='turn')await page.mouse.up({button:'right'});
  await panel.locator('[data-move]').click();
  await page.screenshot({path:folder+'/'+name+'-end.png'});
  await writeFile(folder+'/'+name+'.json',JSON.stringify({...result,errors}));
  console.log(name,result.pose,result.frames.length,result.trees.visible);
  if(name==='turn')assert.match(result.pose,/AGL\s+9[012]°/);
  assert.equal(result.renderer,'webgpu');
  assert.ok(result.trees.visible>100);
  assert.ok(result.frames.filter(f=>f[1]==='reproject').length>result.frames.length*.95);
  assert.deepEqual(errors,[]);
 }
}finally{await browser?.close();await server.close();}
