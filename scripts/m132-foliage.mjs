// Dev-only A/B on one pinned Bjorli camera. Never expose controls in production.
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir=process.env.FLIGHT_REPORT_DIR??'tmp/m132/foliage';
await mkdir(dir,{recursive:true});
// The transform plugin changes Vite's dependency graph. Never replace
// the prebundled Babylon modules used by an already running simulator.
const server=await createServer({cacheDir:'node_modules/.vite-foliage',server:{hmr:false,host:'127.0.0.1',port:4298},plugins:[{
 name:'foliage-jitter-probe',transform(s,id){
  if(id.endsWith('/src/rendering/babylon/forest-far.js'))return s.replace('const useDepth=hierarchy','const useDepth=!window.plain&&hierarchy').replace('if(extraView||page.level','if(window.direct||extraView||page.level');
  if(id.endsWith('/src/app/game.js'))return s.replace('vegetation=createFlightForest();','vegetation=window.probe=createFlightForest();');
  if(id.endsWith('/src/rendering/babylon/horizon.js'))return s.replace('const jitter=material.getScene()',`
   if(window.rawCrowns&&material.getClassName()==='ShaderMaterial'&&material.shaderPath.vertexSource?.includes('stableCrown')){
    material.getEffect().setFloat2('sceneryJitter',0,0);
    return;
   }
   const jitter=material.getScene()`);
 }
}]});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);if(errors.length<3)console.error(e.message);});
 page.on('console',m=>{if(m.type()==='error'||/GPUValidationError|Error while parsing WGSL/i.test(m.text())){errors.push(m.text().slice(0,300));if(errors.length<3)console.error(errors.at(-1));}});
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer&clean=1',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.probe?.stats.submitted>100,null,{timeout:120000});
 console.log('loaded');
 await page.evaluate(()=>window.probe.setSettings({onlyLod:3,debug:true,adaptive:false}));
 await page.waitForFunction(()=>window.probe.stats.lod[3]>100&&!window.probe.stats.lod[2]&&!window.probe.stats.pending,null,{timeout:120000});
 await page.waitForFunction(()=>{const t=document.querySelector('#game').readTerrainActivity();return !t.loadingRings&&!t.pending&&!t.blends;},null,{timeout:120000});
 console.log('settled');
 const samples=[];
 for(const mode of ['uncentred','centred','plain','direct','repeat','moving']){
  if(mode==='moving')await page.locator('.explorer [data-move]').click();
  const result=await page.evaluate(async mode=>{
   window.rawCrowns=mode==='uncentred';
   window.direct=mode==='direct';
   window.plain=mode==='plain';
   const c=document.querySelector('#game'),scratch=document.createElement('canvas');
   scratch.width=c.width;scratch.height=c.height;
   const ctx=scratch.getContext('2d',{willReadFrequently:true});
   const tick=()=>new Promise(requestAnimationFrame);
   for(let i=0;i<45;i++)await tick();
   let prior;
   const frames=40,counts=[],flips=[];
   for(let i=0;i<frames;i++){
    await tick();
    let coverage=0,changes=0;
    ctx.drawImage(c,0,0);
    const p=ctx.getImageData(0,0,c.width,c.height).data;
    for(let k=0;k<p.length;k+=4){
     const purple=p[k]>p[k+1]+22&&p[k+2]>p[k+1]+22;
     if(purple)coverage++;
     if(prior&&purple!==(prior[k]>prior[k+1]+22&&prior[k+2]>prior[k+1]+22))changes++;
    }
    counts.push(coverage);flips.push(changes);prior=p;
   }
   return {mode,counts,flips,changes:flips.reduce((a,b)=>a+b)/(frames-1),coverage:counts.reduce((a,b)=>a+b)/frames,lod:window.probe.stats.lod,taa:c.dataset.sceneryTaa,resolution:c.dataset.meResolution};
  },mode);
  samples.push(result);
  console.log(result);
  await page.screenshot({path:dir+'/'+mode+'.png'});
  if(mode==='moving')await page.locator('.explorer [data-home]').click();
  assert.deepEqual(errors,[]);
 }
 // Compare against direct rendering with identical jitter compensation.
 // Allow minor temporal resolve variation while catching missing patches.
 const [raw,centred,plain,direct,repeat,moving]=samples;
 assert.ok(direct.coverage>100,'no visible far trees');
 for(const sample of [centred,plain,repeat]){
  assert.deepEqual(sample.lod,direct.lod);
  assert.ok(Math.abs(sample.coverage-direct.coverage)<direct.coverage*.1,sample.mode+' missing coverage');
  assert.ok(Math.max(...sample.flips)<direct.coverage*.15,sample.mode+' abrupt patch change');
 }
 // Motion changes projected area. Check for sudden losses or gains
 // between adjacent frames instead of comparing to stationary coverage.
 assert.ok(moving.coverage>100);
 for(let i=1;i<moving.counts.length;i++){
  assert.ok(Math.abs(moving.counts[i]-moving.counts[i-1])<moving.coverage*.2,'moving forest flash');
 }
 assert.ok(centred.changes<raw.changes,'expected less subpixel shimmer');
 await page.evaluate(()=>window.probe.setSettings({onlyLod:-1,debug:false}));
 await page.waitForFunction(()=>window.probe.stats.lod[2]>100);
 await page.waitForTimeout(2500);
 await page.screenshot({path:dir+'/normal.png'});
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
