// Accelerated graphics replay. No pose is written to JSBSim.
import assert from 'node:assert/strict';
import {appendFile,mkdir,mkdtemp,writeFile,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpus,totalmem} from 'node:os';
import {preview} from 'vite';
import {chromium} from 'playwright';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {powerSample} from './m10-power.mjs';
import {continuousMotion} from './regional-continuous.mjs';
import {heapCensus} from './regional-heap.mjs';
import standard from '../benchmarks/regional.json' with {type:'json'};
import config from '../benchmarks/foundation.json' with {type:'json'};
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

const [outDir='dist',profile='standard']=process.argv.slice(2);
assert.ok(['standard','cinematic'].includes(profile));
const offline=process.argv.includes('--offline');
const soak=process.argv.includes('--soak');
if(soak)assert.ok(offline&&profile==='standard','Use standard --offline --soak');
const hour=process.argv.includes('--hour');
if(hour)assert.ok(offline&&!soak&&profile==='standard'&&!process.argv.includes('--focus'),'Use standard --offline --hour');
const continuous=process.argv.includes('--continuous');
const trace=process.argv.includes('--trace');
const power=process.argv.includes('--power')?[]:undefined;
if(power)assert.ok(continuous,'Use --continuous --power');
const disableRetention=process.argv.includes('--airfield-off');
if(disableRetention)assert.ok(trace,'Use --airfield-off only for separate diagnostic traces');
const disableClusters=process.argv.includes('--clusters-off');
if(disableClusters)assert.ok(trace,'Use --clusters-off only for separate diagnostic traces');
const retention=process.argv.includes('--retention');
if(retention)assert.ok(hour,'Use --hour --retention for the 20-minute paused diagnostic');
if(trace)assert.ok(continuous,'Use --continuous --trace for latency diagnostics');
const trial=process.argv.includes('--trial');
if(trial)assert.ok(continuous&&!trace);
if(continuous)assert.ok(offline&&!hour&&!soak&&profile==='standard'&&!process.argv.includes('--focus'));
const route=continuous?{...standard,framesPerLeg:1800,laps:null,settleMs:0,minMotionMs:trial?1:trace?180000:3600000}:hour?{...standard,framesPerLeg:1800,laps:null,settleMs:1500,minMotionMs:retention?1200000:3600000}:offline?{...standard,framesPerLeg:120,laps:soak?18:6,settleMs:1500}:standard;
const {viewport,framesPerLeg,laps,settleMs}=route;
const start=new Vector3(...route.start),turn=new Vector3(...route.turn);
const heading=Math.atan2(turn.x-start.x,start.z-turn.z);
function pose(t,reverse){
 const p=Vector3.Lerp(start,turn,t);
 // Rise early over the valley walls and descend on the return.
 p.y=start.y+(turn.y-start.y)*(1-(1-t)**3);
 const yaw=(reverse?0:Math.PI)-heading;
 const plane=Quaternion.RotationYawPitchRoll(yaw,0,0);
 const eye=new Vector3(...route.eye).applyRotationQuaternionInPlace(plane).add(p);
 const camera=Quaternion.RotationYawPitchRoll(yaw+Math.PI,route.pitchDegrees*Math.PI/180,0);
 return [...p.asArray(),...plane.asArray(),...eye.asArray(),...camera.asArray()];
}
const legs=[false,true].map(reverse=>Array.from({length:framesPerLeg},(_,i)=>{
 const t=i/(framesPerLeg-1);
 return pose(reverse?1-t:t,reverse);
}));
await mkdir('tmp',{recursive:true});
const dir=await mkdtemp('tmp/regional-');
console.log(dir,outDir);
const served={photo:0,height:0};
const fixture={name:'local-tile-fixture',configurePreviewServer(server){
 // Same payload across all URLs. This stresses decoding and cache lifetimes
 // independently of network timing. Never evaluate scenery from this run.
 server.middlewares.use('/fixture',(req,res)=>{
  const kind=req.url.split('/')[1];
  assert.ok(Object.hasOwn(served,kind));
  served[kind]++;
  res.setHeader('Content-Type','image/png');
  res.end(tile);
 });
}};
const tile=offline?await readFile('tmp/m2-qa/11-1070-568.png'):null;
const revision=offline?JSON.parse(await readFile(outDir+'/replay.json','utf8')):undefined;
assert.equal(!!revision?.trace,trace,'Use matching --trace build and run flags');
if(offline)assert.equal(createHash('sha256').update(tile).digest('hex'),'5d580587f66198d247196f6518a35b640e296f061fa5d08a5a55b7c5e5547efb');
const server=await preview({plugins:offline?[fixture]:[],build:{outDir},preview:{host:'127.0.0.1',port:4196}});
// Runtime.getHeapUsage on the page excludes dedicated workers. Attach to
// each worker in this isolated Chrome instance between timed sections.
async function workerHeaps(session){
 const {targetInfos}=await session.send('Target.getTargets');
 const heaps=[];
 for(const {targetId,type,url} of targetInfos){
  if(type!=='worker')continue;
  const {sessionId}=await session.send('Target.attachToTarget',{targetId,flatten:false});
  async function query(id,method){
   const response=Promise.withResolvers();
   const timer=setTimeout(()=>response.reject(Error('Worker timeout '+method)),5000);
   function receive(event){
    if(event.sessionId!==sessionId)return;
    const message=JSON.parse(event.message);
    if(message.id===id)response.resolve(message);
   }
   session.on('Target.receivedMessageFromTarget',receive);
   try{
    await session.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method})});
    const {result,error}=await response.promise;
    assert.ok(!error,JSON.stringify(error));
    return result;
   }finally{
    clearTimeout(timer);
    session.off('Target.receivedMessageFromTarget',receive);
   }
  }
  try{
   await query(1,'HeapProfiler.collectGarbage');
   heaps.push({url,...await query(2,'Runtime.getHeapUsage')});
  }finally{await session.send('Target.detachFromTarget',{sessionId});}
 }
 return heaps;
}
// OS resident set for this Chrome instance only. A GPU-process RSS
// reading includes CPU-side memory and cannot quantify GPU allocations.
async function residentKiB(session){
 const result={};
 const {processInfo}=await session.send('SystemInfo.getProcessInfo');
 for(const {type,id} of processInfo){
  if(!['GPU','renderer','browser'].includes(type))continue;
  try{
   const size=Number(execFileSync('ps',['-p',String(id),'-o','rss='],{encoding:'utf8',stdio:['ignore','pipe','ignore']}));
   if(size>0)result[type]=(result[type]??0)+size;
  }catch{} // A process can exit between enumeration and sampling.
 }
 return result;
}
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const targets=offline?await browser.newBrowserCDPSession():null;
 const page=await browser.newPage({viewport,deviceScaleFactor:1});
 if(offline)await page.context().route(/^https?:\/\/(?!127\.0\.0\.1:)/,request=>request.abort());
 const cdp=await page.context().newCDPSession(page);
 const errors=[],results=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed/i.test(m.text()))errors.push(m.text().slice(0,300))});
 const weather={...config.weather,dropoff:{x:0,z:0},'dropoff-height-ft':500};
 await page.addInitScript(weather=>{
  sessionStorage.setItem('flightline-launch-plan',JSON.stringify({location:'bjorli',mode:'free',realism:0,weather}));
 },weather);
 const system={cpu:cpus()[0].model,memory:totalmem(),browser:browser.version(),profile,viewport,outDir,revision};
 const url=new URL(server.resolvedUrls.local[0]);
 url.search=new URLSearchParams({location:'bjorli',aircraft:'as33me',plan:1,preview:'cockpit',cockpitinspect:1,
  viewtrack:'replay',foundation:1,perf:1,...(profile==='cinematic'?{atmosphere:profile}:{})});
 if(disableClusters){
  url.searchParams.set('airfieldClusters','0');
  system.airfieldClusters='off';
 }
 if(disableRetention){
  url.searchParams.set('airfieldRetention','0');
  system.airfieldRetention='off';
 }
 const stopTrace=trace?await (await import('./m9-trace.mjs')).startTrace(page,cdp):null;
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>{
  const d=document.querySelector('#game')?.dataset;
  return d?.terrainLods?.split(',').length===7&&JSON.parse(d.as33Me||'{}').station==='cockpit';
 },null,{timeout:120000});
 for(const key of ['trees-setting','cloud-quality'])await page.locator('#'+key).selectOption(weather[key],{force:true});
 await page.evaluate(row=>document.querySelector('#game').flightViewTrack.load([row]),legs[0][0]);
 await page.waitForTimeout(settleMs);
 await page.screenshot({path:dir+'/low.png'});
 if(process.argv.includes('--focus')){
  assert.equal(profile,'cinematic');
  const row=pose(0,false);
  row[8]+=750-row[1];
  row[1]=750;
  await page.evaluate(row=>document.querySelector('#game').flightViewTrack.load([row]),row);
  await page.mouse.move(viewport.width/2,viewport.height/2);
  for(const delta of [0,-1200,1200,-1200,1200]){
   if(delta)await page.mouse.wheel(0,delta);
   await page.waitForTimeout(5000);
   const d=await page.evaluate(()=>({...document.querySelector('#game').dataset}));
   const focus=JSON.parse(d.terrainFocus),atlas=JSON.parse(d.terrainAtlas);
   results.push({delta,focus,atlas});
   await page.screenshot({path:dir+'/focus-'+results.length+'.png'});
   console.log(delta,focus.key,focus.released,atlas.liveAtlases);
   assert.equal(atlas.created-atlas.released,atlas.liveAtlases);
   assert.ok(atlas.liveAtlases<=11);
  }
  await writeFile(dir+'/focus.json',JSON.stringify({system,weather,route,results,errors},null,2));
  assert.deepEqual(errors,[]);
  assert.ok(results.some(r=>r.focus.patches>0)&&results.at(-1).focus.released>0);
  assert.ok(new Set(results.map(r=>r.focus.key)).size>1);
 }else{
  async function collect(){
   let storage,workers,heap,d,stream;
   for(let attempt=0;;attempt++){
    if(offline){
     // Require four consecutive idle observations before sampling memory.
     await page.evaluate(async()=>{
      let idle=0;
      for(let i=0;i<100;i++){
       await new Promise(resolve=>setTimeout(resolve,100));
       const game=document.querySelector('#game');
       const s=game.readTerrainActivity?.()??JSON.parse(game.dataset.terrainStream);
       idle=(s.loadingRings||s.blends||s.active||s.pending||s.heightRequests||s.heightUpdates)?0:idle+1;
       if(idle===4)return;
      }
      throw Error('Terrain did not drain');
     });
     workers=await workerHeaps(targets);
     storage=await page.evaluate(()=>navigator.storage.estimate());
     assert.ok(served.photo>0&&served.height>0,'Use m3-replay-build bundles for --offline');
    }
    await cdp.send('HeapProfiler.collectGarbage');
    heap=await cdp.send('Runtime.getHeapUsage');
    d=await page.evaluate(()=>{
     const game=document.querySelector('#game');
     return {...game.dataset,activity:game.readTerrainActivity?.()};
    });
    stream={...JSON.parse(d.terrainStream),...d.activity};
    // A delayed ring may start during collection. Discard that sample.
    if(!offline||!(stream.loadingRings||stream.blends||stream.active||stream.pending||stream.heightRequests||stream.heightUpdates))break;
    assert.ok(attempt<4,'Terrain resumed during collection');
   }
   return {storage,workers,heap,d,stream};
  }
  if(continuous){
   assert.ok(!revision.capture,'Keep trace instrumentation out of continuous runs');
   await page.waitForTimeout(1500);
   const before=await collect();
   const initial={heap:before.heap,workers:before.workers,storage:before.storage};
   const save=final=>writeFile(dir+'/results.json',JSON.stringify({system,weather,route,initial,results,errors,final,power}));
   await page.exposeFunction('saveCheckpoint',async row=>{
    const heap=await cdp.send('Runtime.getHeapUsage');
    assert.equal(2*row.lap+row.leg,results.length);
    assert.equal(row.renderer,'webgpu');
    assert.equal(row.gaps.length,framesPerLeg);
    assert.deepEqual(errors,[]);
    results.push({...row,heap});
    power?.push(powerSample());
    await save();
    console.log(row.lap,row.leg,row.motionMs,row.wallMs,row.maxWallGapMs,heap.usedSize,row.stream.closed);
   });
   power?.push(powerSample());
   await page.evaluate(continuousMotion,{legs,minMotionMs:route.minMotionMs});
   if(stopTrace)await writeFile(dir+'/latency.json',JSON.stringify(await stopTrace(results)));
   await page.waitForTimeout(1500);
   const {storage,workers,heap,d,stream}=await collect();
   const final={storage,workers,heap,stream,served,renderer:d.renderer,rssKiB:await residentKiB(targets),
    atlas:JSON.parse(d.terrainAtlas),resources:JSON.parse(d.foundation)};
   await page.screenshot({path:dir+'/final.png'});
   power?.push(powerSample());
   await save(final);
   assert.deepEqual(errors,[]);
  }else{
  const startTime=performance.now();
  let motionMs=0;
  for(let lap=0;hour?motionMs<route.minMotionMs:lap<laps;lap++)for(let leg=0;leg<2;leg++){
   const gaps=await page.evaluate(rows=>new Promise(resolve=>{
    const track=document.querySelector('#game').flightViewTrack,times=[];
    track.load(rows);
    requestAnimationFrame(t=>{
     track.play();
     function frame(now){
      times.push(now-t);t=now;
      if(track.playing)requestAnimationFrame(frame);else resolve(times);
     }
     requestAnimationFrame(frame);
    });
   }),legs[leg]);
   assert.ok(Math.abs(gaps.length-framesPerLeg)<=1);
   // Collection and screenshots never enter the timed window.
   await page.waitForTimeout(settleMs);
   const {storage,workers,heap,d,stream}=await collect();
   if(revision?.capture){
    const frames=await page.evaluate(()=>globalThis.flightlineBudgetTrace.splice(0));
    assert.ok(frames.length,'Missing budget trace');
    await appendFile(dir+'/trace.ndjson',JSON.stringify(frames)+'\n');
   }
   const atlas=JSON.parse(d.terrainAtlas);
   const {fps,p95,p99,stalls}=summarizeFrames(gaps.map(gap=>({gap})));
   motionMs+=gaps.reduce((sum,value)=>sum+value,0);
   const extra=hour?{motionMs,rssKiB:await residentKiB(targets),
    budget:JSON.parse(d.frameBudget||'null'),performance:JSON.parse(d.flightPerformance||'null')}:null;
   const sample={lap,leg,...extra,elapsedMs:performance.now()-startTime,...(offline?{served:{...served},storage,workers}:{}),fps,p95,p99,stalls,heap,stream,atlas,resources:JSON.parse(d.foundation||'null'),focus:JSON.parse(d.terrainFocus||'null'),gaps};
   if(soak&&leg===1&&(lap===0||lap===laps-1)){
    const census=await heapCensus(cdp);
    await writeFile(dir+'/heap-'+lap+'.json',JSON.stringify(census));
   }
   results.push(sample);
   console.log(lap,leg,fps.toFixed(2),p99.toFixed(2),heap.usedSize,stream.evictions,atlas.partial,stream.active);
   await writeFile(dir+'/results.json',JSON.stringify({system,weather,route,results,errors},null,2));
   assert.equal(d.renderer,'webgpu');
   assert.ok(stream.decodedBytes<=48*1024**2);
   assert.deepEqual(errors,[]);
   if(!lap||lap===laps-1||(hour&&leg&&motionMs>=route.minMotionMs))await page.screenshot({path:dir+'/'+lap+'-'+leg+'.png'});
  }
  assert.ok(results.at(-1).stream.evictions>results[0].stream.evictions);
  assert.ok(results.at(-1).atlas.partial>results[0].atlas.partial);
  }
 }
}finally{await browser?.close();await server.close()}
