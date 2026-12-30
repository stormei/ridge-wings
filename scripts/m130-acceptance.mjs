// Untimed WebGPU regression. Run against the regular local Vite server.
// Compare a stationary runway pose. Separate browser contexts prevent
// weather, runway and camera state leaking between feature configurations.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';

const source=process.argv[2]??'http://127.0.0.1:4177/';
const server=/^https?:/.test(source)?null:await preview({build:{outDir:source},preview:{host:'127.0.0.1',port:4199}});
const origin=new URL(server?.resolvedUrls.local[0]??source);
const isolated=process.env.FLIGHT_ISOLATED==='1';
const dir=isolated?'tmp/m130/qa-isolated':'tmp/m130/qa';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const result={browser:browser.version(),runs:{}};
async function flight(mode){
 const url=new URL('?location=bjorli&aircraft=as33me',origin);
 if(mode==='fallback')for(const key of ['forestGpu','terrainpages','renderGraph','adaptive'])url.searchParams.set(key,'0');
 const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
 const errors=[],frames=[];
 result.runs[mode]={url:url.href,errors,frames};
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(m.type()==='error'||/GPUValidationError|Error while parsing WGSL|invalid shader module|uncaptured error|device lost/i.test(m.text()))errors.push(m.text().slice(0,500));
 });
 await page.addInitScript(()=>{
  window.gridStats={jobs:0,wasm:0,parallel:0,failed:0};
  window.Worker=class extends Worker{
   constructor(url,...args){
    super(url,...args);
    if(String(url).includes('terrain-grid-worker'))this.addEventListener('message',({data})=>{
     const s=window.gridStats;
     if(data.error)s.failed++;
     s.jobs++;s.wasm+=data.result?.wasmVertices??0;s.parallel+=data.result?.parallelVertices??0;
    });
   }
  };
 });
 async function sample(station){
  await page.waitForFunction(station=>{
   const d=document.querySelector('#game').dataset;
   return JSON.parse(d.as33Me||'{}').station===station&&JSON.parse(d.forestIndirect||'{}').pages>0;
  },station);
  // Allow temporal history, foliage density and sixty-frame counters to settle.
  const stats=await page.evaluate(async()=>{
   for(let i=0;i<125;i++)await new Promise(requestAnimationFrame);
   const d=document.querySelector('#game').dataset,read=k=>JSON.parse(d[k]||'null');
   return {renderer:d.renderer,isolated:crossOriginIsolated,grid:window.gridStats,
    aircraft:read('as33Me'),resolution:d.meResolution,forest:read('forestIndirect'),
    far:read('forestFarIndirect'),trees:read('vegetationStats'),terrain:read('terrainPages'),
    atlas:read('terrainAtlas'),graph:read('renderGraph'),budget:read('frameBudget')};
  });
  frames.push(stats);
  await page.screenshot({path:dir+'/'+mode+'-'+station+'.png'});
  console.log(mode,station,{far:stats.far,terrain:stats.terrain,grid:stats.grid,graph:stats.graph,adaptive:stats.budget?.adaptive});
 }
 try{
  await page.goto(url.href);
  await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:120000});
  await page.locator('#me-cold').click();
  // Let the cold glider settle onto the runway before comparing poses.
  await page.waitForTimeout(5000);
  await sample('cockpit');
  await page.keyboard.press('c');
  await sample('exterior');
 }finally{await page.close();}
}

try{
 for(const mode of isolated?['candidate']:['candidate','fallback'])await flight(mode);
 for(const [mode,{errors,frames}] of Object.entries(result.runs)){
  assert.deepEqual(errors,[]);
  assert.deepEqual(frames.map(f=>f.aircraft.station),['cockpit','exterior']);
  for(const f of frames){
   assert.equal(f.renderer,'webgpu');
   assert.equal(f.aircraft.controls,65);
   assert.ok(f.trees?.visible>0);
   assert.ok(f.grid.jobs>0&&f.grid.wasm>0&&f.grid.failed===0);
   if(isolated)assert.ok(f.isolated&&f.grid.parallel>0,'parallel grid path');
   if(!f.isolated)assert.equal(f.grid.parallel,0);
  }
  if(mode==='candidate'){
   assert.ok(frames.some(f=>f.far?.pages>0&&f.far.depthFrames>0),'far forest occlusion');
   assert.ok(frames.some(f=>f.terrain?.shared>0&&f.terrain.savedBytes>0&&f.terrain.candidates>0),'terrain pages');
   assert.ok(frames.some(f=>f.graph?.frames>0&&f.graph.edges>0&&f.graph.reused>0),'render graph');
   assert.ok(frames.some(f=>f.budget?.adaptive?.frames>0),'adaptive budget');
  }else{
   assert.ok(frames.every(f=>!f.far?.pages&&!f.terrain?.shared&&!f.graph?.frames&&!f.budget?.adaptive?.frames),'fallback flags');
  }
 }
 if(!isolated)for(const [i,frame] of result.runs.candidate.frames.entries()){
  const reference=result.runs.fallback.frames[i];
  assert.equal(frame.resolution,reference.resolution);
  assert.ok(Math.abs(frame.aircraft.altitude-reference.aircraft.altitude)<1);
  assert.ok(Math.abs(frame.aircraft.heading-reference.aircraft.heading)<1);
 }
 console.log('PASS. Inspect cockpit and exterior captures in '+dir);
}finally{
 await writeFile(dir+'/report.json',JSON.stringify(result,null,2));
 await browser.close();
 await server?.close();
}
