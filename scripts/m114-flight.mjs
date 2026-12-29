// Short production WebGPU acceptance run. Keep captures and measurements local.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';

const [, ,build='tmp/m114/build',label='candidate',location='bjorli']=process.argv;
assert.match(label,/^[a-z0-9_-]+$/i);
assert.ok(['bjorli','molde'].includes(location));
const runway=process.argv.includes('--runway');
const terrain=process.argv.includes('--terrain');
const kernels=process.argv.includes('--kernels');
const dir=(kernels?'tmp/m120/':terrain?'tmp/m115/':'tmp/m114/')+label+'-'+location+(runway?'-runway':'');
await mkdir(dir,{recursive:true});
const server=await preview({build:{outDir:build},preview:{host:'127.0.0.1',port:4199}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[],samples=[];
 const modules=[];
 if(kernels){
  page.on('response',r=>{
   if(new URL(r.url()).pathname.endsWith('.wasm'))modules.push([new URL(r.url()).pathname,r.status()]);
  });
  await page.addInitScript(()=>{
   window.gridJobs=[];
   window.Worker=class extends Worker{
    constructor(url,...args){
     super(url,...args);
     if(String(url).includes('terrain-grid-worker'))this.addEventListener('message',({data})=>{
      window.gridJobs.push(data.result?.wasmVertices??0);
     });
    }
   };
  });
 }
 if(terrain)await page.addInitScript(()=>{
  // Measure actual worker round trips without enabling additional GPU probes.
  window.terrainJobs=[];
  window.Worker=class extends Worker{
   constructor(url,...args){
    super(url,...args);
    if(!String(url).includes('terrain-morph-worker'))return;
    const pending=new Map();
    this.addEventListener('message',({data})=>{
     const job=pending.get(data.id);
     if(!job)return;
     pending.delete(data.id);
     window.terrainJobs.push({...job,ms:performance.now()-job.start,...data.stats,error:data.error});
    });
    this.postMessage=(message,...rest)=>{
     pending.set(message.id,{start:performance.now(),sizes:message.input.surfaces.map(s=>s.segments)});
     super.postMessage(message,...rest);
    };
   }
  };
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(m.type()==='error'||(kernels&&m.text().includes('Using JavaScript for '))||/GPUValidationError|Error while parsing WGSL|invalid shader module/i.test(m.text()))errors.push(m.text().slice(0,500));
 });
 await page.goto(server.resolvedUrls.local[0]+'?location='+location+'&aircraft=as33me&passprofile=1');
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:120000});
 await page.locator(runway?'#me-cold':'#start-free').click();
 async function sample(name,station){
  // Avoid setup time and screenshot overhead in the animation interval sample.
  await page.waitForFunction(s=>JSON.parse(document.querySelector('#game').dataset.as33Me||'{}').station===s,station);
  await page.waitForTimeout(700);
  const result=await page.evaluate(async()=>{
   const gaps=[];
   await new Promise(resolve=>{
    let last;
    function frame(t){
     if(last!==undefined)gaps.push(t-last);
     last=t;
     if(gaps.length<120)requestAnimationFrame(frame);else resolve();
    }
    requestAnimationFrame(frame);
   });
   const d=document.querySelector('#game').dataset;
   gaps.sort((a,b)=>a-b);
   const read=k=>JSON.parse(d[k]||'null');
   return {gaps,p50:gaps[59],p95:gaps[113],p99:gaps[118],renderer:d.renderer,groups:Number(d.meRigidGroups),
    aircraft:read('as33Me'),passes:read('flightPasses'),budget:read('frameBudget'),forest:read('forestIndirect'),
    resolution:d.meResolution,clouds:d.cloudResolution,history:d.meTemporal,lake:read('lakeMirror')};
  });
  samples.push({name,...result});
  await page.screenshot({path:dir+'/'+name+'.png'});
  const {aircraft:a,passes:p}=result;
  console.log(name,JSON.stringify({station:a.station,gear:a.gear,flap:a.flap,travel:a.travel,p95:result.p95,
   scene:p.mean.sceneRender,sync:p.mean.syncObjects,forest:result.forest,history:result.history,resolution:result.resolution}));
  assert.equal(result.renderer,'webgpu');
  assert.equal(result.groups,84);
  assert.equal(a.controls,65);
  assert.equal(a.station,station);
  return a;
 }
 if(runway){
  await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.forestIndirect||'{}').pages>0,null,{timeout:30000});
  await sample('runway','cockpit');
  await page.keyboard.press('c');
  await sample('outside','exterior');
 }else{
  await sample('chase','exterior');
  await page.keyboard.press('c');
  const cockpit=await sample('cockpit','cockpit');
  for(const key of ['g','e','.'])await page.keyboard.press(key);
  const controls=await sample('controls','cockpit');
  assert.ok(controls.gear>0&&controls.travel>0&&controls.flap===cockpit.flap+1);
  await page.setViewportSize({width:1152,height:720});
  await sample('resize','cockpit');
  assert.notEqual(samples[2].resolution,samples[3].resolution);
  await page.keyboard.press('c');
  await sample('return','exterior');
 }
 const jobs=terrain?await page.evaluate(()=>window.terrainJobs):undefined;
 if(terrain){
  assert.ok(jobs.length>0);
  assert.ok(jobs.every(job=>!job.error&&!job.wasmFailure));
  if(process.argv.includes('--expect-wasm'))assert.ok(jobs.some(job=>job.wasmSurfaces>0));
  console.log('terrain',JSON.stringify(jobs));
 }
 const gridJobs=kernels?await page.evaluate(()=>window.gridJobs):undefined;
 if(kernels)console.log({modules,gridJobs});
 await writeFile(dir+'/report.json',JSON.stringify({browser:browser.version(),errors,samples,jobs,...(kernels?{modules,gridJobs}:{})},null,2));
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
