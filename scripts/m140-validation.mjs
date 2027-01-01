import {trialSuffix,flightEvidence} from './terrain-flight.mjs';
// Continuous AS 33 Me flight with two camera cuts. Capture only after timing.
import {powerSample} from './m10-power.mjs';
import {evaluateFlight} from './bjorli10-pacing.mjs';
import assert from 'node:assert/strict';
import {cpus,platform,arch} from 'node:os';
import {mkdir,writeFile} from 'node:fs/promises';
import {preview} from 'vite';
import {chromium} from 'playwright';

const [, ,outDir='tmp/m140/release',label='candidate']=process.argv;
const cycles=process.argv.includes('--endurance')?3:1;
const mode=process.argv.includes('--native')?'native':process.argv.includes('--adaptive')?'adaptive':null;
const trace=process.argv.includes('--trace');
const stalls=process.argv.includes('--stalls');
assert.ok(!stalls||mode==='native'&&!trace,'Use --stalls with --native in a separate diagnostic run');
assert.ok(!trace||mode,'--trace requires --native or --adaptive');
assert.match(label,/^[a-z0-9_-]+$/i);
const directory='tmp/m140/'+label;
await mkdir(directory,{recursive:true});
const viewport={width:1280,height:800};
const errors=[],report={outDir,label,cycles,viewport,dpr:1,cpu:cpus()[0]?.model,platform:platform(),arch:arch(),node:process.version,errors};
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
let browser;
function pacing(gaps){
 const sorted=[...gaps].sort((a,b)=>a-b);
 const at=p=>+sorted[Math.ceil(sorted.length*p)-1].toFixed(2);
 return {frames:gaps.length,fps:+(1000*gaps.length/gaps.reduce((a,b)=>a+b,0)).toFixed(2),
  median:at(.5),p95:at(.95),p99:at(.99),max:at(1),over25:gaps.filter(ms=>ms>25).length,over50:gaps.filter(ms=>ms>50).length};
}
try{
 browser=await chromium.launch({channel:'chrome',args:['--enable-precise-memory-info']});
 report.chrome=browser.version();
 report.power=powerSample();
 const page=await browser.newPage({viewport,deviceScaleFactor:1});
 function record(message){
  if(errors.length<3)console.error(message);
  if(errors.length<100)errors.push(message);
 }
 page.on('pageerror',e=>record(e.message));
 page.on('console',m=>{
  if(m.type()==='error'||/GPUValidationError|Error while parsing WGSL|invalid shader module|uncaptured error|device lost/i.test(m.text()))record(m.text().slice(0,350));
 });
 report.url=server.resolvedUrls.local[0]+'?aircraft=as33me&location=bjorli';
 if(mode)report.url+='&bjorli10='+mode;
 const trial=process.argv.find(a=>a.startsWith('--trial='))?.slice(8);
 if(trial){
  assert.ok(['forest','ground','exterior','scenery','combined'].includes(trial));
  report.url+='&b10trial='+trial;
 }
 if(stalls)report.url+='&stalltrace=1&passprofile=gpu&profileScale=fixed';
 if(process.argv.includes('--shadowpack'))report.url+='&shadowpack=1';
 if(trace)report.url+='&b10trace=1';
 report.url+=trialSuffix(process.argv);
 const navigationStart=performance.now();
 await page.goto(report.url,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#setup-progress.complete')||document.body.innerText.includes('Flight could not start'),null,{timeout:120000});
 report.readyMs=performance.now()-navigationStart;
 assert.equal(await page.getByText('Flight could not start').count(),0,'startup failed');
 await page.locator('#start-free').click();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.telemetry||'{}').speed>20);
 console.log('Bjorli flight started',label);
 // One RAF stream includes camera transition stalls. The only driver input
 // during the sample is switching station after 21 and 42 wall seconds.
 await page.evaluate(({cycles,mode,stalls})=>{
  const d=document.querySelector('#game').dataset,read=k=>JSON.parse(d[k]||'null');
  let last,start,next=0;
  const monitor=stalls?document.querySelector('#game').stallTrace:null;
  if(stalls&&!monitor)throw Error('Stall instrumentation unavailable');
  const r=window.flightCheck={gaps:[],samples:[],ms:0,hidden:document.hidden,shadowPacking:d.shadowPacking};
  const visibility=()=>{r.hidden=true;};
  document.addEventListener('visibilitychange',visibility);
  if(mode)r.sizes=[];
  function frame(t){
   if(start===undefined){
    start=t;r.firstRaf=t;monitor?.reset(t);
    if(mode)r.start=performance.now();
   }
   if(last!==undefined){
    r.gaps.push(t-last);
    if(mode)r.sizes.push(d.meResolution);
   }
   last=t;r.ms=t-start;
   if(r.ms>=next){
    const {speed,x,z}=read('telemetry'),trees=read('vegetationStats'),far=read('forestFarIndirect');
    const graph=read('renderGraph'),terrain=read('terrainPages'),mirror=read('lakeMirror');
    r.samples.push({ms:Math.round(r.ms),speed,x,z,renderer:d.renderer,station:read('as33Me')?.station,resolution:d.meResolution,
     rings:read('sceneryIndirect')?.rings,cloud:d.cloudHistory,shadowUpdates:Number(d.sceneryShadowUpdates),
     taa:d.sceneryTaa,visible:trees?.visible,treeBytes:trees?.bytes,farDepth:far?.depthFrames,terrain,graph,
     ...(mode?{march:d.cloudMarch,cloudResolution:d.cloudResolution,pressure:d.fieldPressure,probe:d.meProbe,reused:d.bundlesReused,created:d.bundlesCreated,budget:read('frameBudget')}:{}),
     water:mirror?.passes,mirror:mirror&&[mirror.width,mirror.height],heap:performance.memory?.usedJSHeapSize});
    next+=1000;
   }
   if(r.ms<63000*cycles)requestAnimationFrame(frame);
   else {r.lastRaf=t;r.done=true;document.removeEventListener('visibilitychange',visibility);}
  }
  requestAnimationFrame(frame);
 },{cycles,mode,stalls});
 for(let i=0;i<cycles;i++)for(const ms of [21000,42000]){
  await page.waitForFunction(ms=>window.flightCheck.ms>=ms,i*63000+ms,{timeout:70000});
  await page.keyboard.press('c');
 }
 await page.waitForFunction(()=>window.flightCheck.done,null,{timeout:45000});
 const {samples,gaps,sizes,start,firstRaf,lastRaf,hidden,shadowPacking}=await page.evaluate(()=>window.flightCheck);
 Object.assign(report,{hidden,shadowPacking,firstRaf,lastRaf});
 report.gaps=gaps;
 report.samples=samples;
 report.diagnostic=stalls||trace;
 if(stalls){
  report.stalls=await page.evaluate(end=>document.querySelector('#game').stallTrace.snapshot(end),lastRaf);
  assert.equal(report.stalls.firstRaf,firstRaf);
  assert.equal(report.stalls.lastRaf,lastRaf);
  assert.equal(report.stalls.intervals,gaps.length);
 }
 report.powerEnd=powerSample();
 report.flight=await flightEvidence(page,process.argv);
 if(mode)report.start=start;
 if(trace)report.trace=await page.evaluate(()=>document.querySelector('#game').b10trace);
 if(mode){
  report.quality=evaluateFlight(gaps,sizes,mode);
  report.resizes=sizes.flatMap((s,i)=>s===sizes[i-1]?[]:[[i,s]]);
  console.log(report.quality.total,report.quality.native,report.quality.checks);
 }
 const first=samples[0],last=samples.at(-1);
 report.pacing=pacing(gaps);
 report.distance=Math.hypot(last.x-first.x,last.z-first.z);
 console.log(report.pacing,report.distance,first,last);
 for(const station of ['exterior','cockpit']){
  if(station==='cockpit')await page.keyboard.press('c');
  await page.waitForFunction(station=>JSON.parse(document.querySelector('#game').dataset.as33Me).station===station,station,{timeout:6000});
  await page.waitForTimeout(1200);
  await page.screenshot({path:directory+'/'+station+'.jpg',quality:94});
 }
 assert.deepEqual(errors,[]);
 assert.equal(hidden,false,'Interrupted flight visibility');
 if(process.argv.includes('--shadowpack'))assert.equal(shadowPacking,'single');
 assert.ok(samples.every(s=>s.renderer==='webgpu'&&s.speed>0&&Number.isFinite(s.x+s.z)),'continuous WebGPU flight');
 assert.ok(report.distance>1000,'insufficient displacement');
 for(let i=0;i<cycles;i++)for(const [leg,station] of ['exterior','cockpit','exterior'].entries()){
  const start=i*63000+leg*21000;
  assert.ok(samples.filter(s=>s.ms>=start&&s.ms<start+21000&&s.station===station&&s.visible>0&&s.taa==='reproject').length>=15,
   'cycle '+(i+1)+' leg '+(leg+1)+' '+station+' history and forest');
 }
 assert.ok(last.farDepth>(first.farDepth??0)&&last.graph?.reused>(first.graph?.reused??0),'visibility and graph continued advancing');
 assert.ok(samples.some(s=>s.terrain?.shared>0&&s.terrain.candidates>0),'terrain submissions');
 if(last.terrain?.ringCandidates!==undefined)assert.ok(samples.some(s=>s.rings>0),'packed terrain indirect draw');
 if(last.graph?.depthAliases!==undefined){
  assert.equal(last.graph.depthRecoveries,0,'incomplete landscape pass');
  assert.equal(last.graph.sharedDepthBytes,0,'exterior depth no longer borrowed');
  for(let i=0;i<cycles;i++){
   const matched=samples.filter(s=>s.ms>63000*i+24000&&s.ms<63000*i+41000&&s.station==='cockpit'&&s.resolution==='1280x800 / 1280x800');
   if(matched.length)assert.ok(matched.some(s=>s.graph?.sharedDepthBytes===1280*800*4),'cockpit depth reuse cycle '+(i+1));
  }
 }
 assert.ok(last.water>0,'reflection pass');
 if(mode&&!stalls)assert.ok(report.quality.passed,'Bjorli 10 km pacing or resolution gate failed');
 if(!report.diagnostic)report.passed=true;
}finally{
 await writeFile(directory+'/report.json',JSON.stringify(report,null,2));
 await browser?.close();
 await server.close();
}
