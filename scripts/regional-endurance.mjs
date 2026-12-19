// Accelerated graphics replay. No pose is written to JSBSim.
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {cpus,totalmem} from 'node:os';
import {preview} from 'vite';
import {chromium} from 'playwright';
import {Vector3,Quaternion,Euler} from 'three';
import route from '../benchmarks/regional.json' with {type:'json'};
import config from '../benchmarks/foundation.json' with {type:'json'};
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

const [outDir='dist',profile='standard']=process.argv.slice(2);
assert.ok(['standard','cinematic'].includes(profile));
const {viewport,framesPerLeg,laps,settleMs}=route;
const start=new Vector3(...route.start),turn=new Vector3(...route.turn);
const heading=Math.atan2(turn.x-start.x,start.z-turn.z);
function pose(t,reverse){
 const p=start.clone().lerp(turn,t);
 // Rise early over the valley walls and descend on the return.
 p.y=start.y+(turn.y-start.y)*(1-(1-t)**3);
 const yaw=(reverse?0:Math.PI)-heading;
 const plane=new Quaternion().setFromEuler(new Euler(0,yaw,0,'YXZ'));
 const eye=new Vector3(...route.eye).applyQuaternion(plane).add(p);
 const camera=new Quaternion().setFromEuler(new Euler(route.pitchDegrees*Math.PI/180,yaw+Math.PI,0,'YXZ'));
 return [...p,...plane,...eye,...camera];
}
const legs=[false,true].map(reverse=>Array.from({length:framesPerLeg},(_,i)=>{
 const t=i/(framesPerLeg-1);
 return pose(reverse?1-t:t,reverse);
}));
await mkdir('tmp',{recursive:true});
const dir=await mkdtemp('tmp/regional-');
console.log(dir,outDir);
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4196}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport,deviceScaleFactor:1});
 const cdp=await page.context().newCDPSession(page);
 const errors=[],results=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed/i.test(m.text()))errors.push(m.text().slice(0,300))});
 const weather={...config.weather,dropoff:{x:0,z:0},'dropoff-height-ft':500};
 await page.addInitScript(weather=>{
  sessionStorage.setItem('flightline-launch-plan',JSON.stringify({location:'bjorli',mode:'free',realism:0,weather}));
 },weather);
 const system={cpu:cpus()[0].model,memory:totalmem(),browser:browser.version(),profile,viewport,outDir};
 const url=new URL(server.resolvedUrls.local[0]);
 url.search=new URLSearchParams({location:'bjorli',aircraft:'as33me',plan:1,preview:'cockpit',cockpitinspect:1,
  viewtrack:'replay',foundation:1,perf:1,...(profile==='cinematic'?{atmosphere:profile}:{})});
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
  for(let lap=0;lap<laps;lap++)for(let leg=0;leg<2;leg++){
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
   await cdp.send('HeapProfiler.collectGarbage');
   const heap=await cdp.send('Runtime.getHeapUsage');
   const d=await page.evaluate(()=>({...document.querySelector('#game').dataset}));
   const stream=JSON.parse(d.terrainStream),atlas=JSON.parse(d.terrainAtlas);
   const {fps,p95,p99,stalls}=summarizeFrames(gaps.map(gap=>({gap})));
   const sample={lap,leg,fps,p95,p99,stalls,heap,stream,atlas,resources:JSON.parse(d.foundation||'null'),focus:JSON.parse(d.terrainFocus||'null'),gaps};
   results.push(sample);
   console.log(lap,leg,fps.toFixed(2),p99.toFixed(2),heap.usedSize,stream.evictions,atlas.partial,stream.active);
   await writeFile(dir+'/results.json',JSON.stringify({system,weather,route,results,errors},null,2));
   assert.equal(d.renderer,'webgpu');
   assert.ok(stream.decodedBytes<=48*1024**2);
   assert.deepEqual(errors,[]);
   if(!lap||lap===laps-1)await page.screenshot({path:dir+'/'+lap+'-'+leg+'.png'});
  }
  assert.ok(results.at(-1).stream.evictions>results[0].stream.evictions);
  assert.ok(results.at(-1).atlas.partial>results[0].atlas.partial);
 }
}finally{await browser?.close();await server.close()}
