import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

// Use separate production builds, one browser at a time, no screenshots during timing.
// node scripts/babylon-bjorli-compare.mjs <label> [dist] [seconds] [query]
const [label='flight',outDir='dist',seconds='176',extra='']=process.argv.slice(2);
// Fixed-size diagnostic run on the same Bjorli flight-test route. Keep
// geometry and cloud quality constant even when the FPS controller reacts.
const fixed=process.argv.includes('--fixed');
const refine=process.argv.includes('--refinement');
const skylight=process.argv.includes('--skylight');
const terrain=skylight||refine||process.argv.includes('--terrain');
const dir=(skylight?'tmp/skylight-comparison/':refine?'tmp/terrain-refinement/':terrain?'tmp/terrain-comparison/':'tmp/bjorli-comparison/')+label;
await mkdir(dir,{recursive:true});
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4198}});
const url=server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&'+extra;
const errors=[];
let browser,page;
async function open(query){
 await page?.close();
 page=await browser.newPage({viewport:{width:1100,height:680},deviceScaleFactor:2});
 if(process.argv.includes('--trace-tiles')){
  const counts={};
  page.on('response',r=>{
   const u=new URL(r.url());
   if(!/arcgisonline|amazonaws/.test(u.hostname))return;
   const key=u.hostname+' '+r.status();
   counts[key]=(counts[key]||0)+1;
   if(counts[key]===1||counts[key]%100===0)console.log('Tile',key,counts[key],u.pathname);
  });
  let failures=0;
  page.on('requestfailed',r=>{if(failures++<5)console.log('Failed',new URL(r.url()).pathname,r.failure()?.errorText);});
 }
 page.on('pageerror',e=>report(e.stack||e.message));
 page.on('console',m=>{
  const message=m.text();
  if(/WebGPU uncaptured|SHADER ERROR|BJS .*Error|Flight startup failed|model setup failed|Validation Error/.test(message)||
     (m.type()==='error'&&!message.includes('Failed to load resource')))report(message);
 });
 await page.addInitScript(()=>{
  window.pipelines={sync:0,async:0};
  for(const [name,key] of [['createRenderPipeline','sync'],['createRenderPipelineAsync','async']]){
   const original=GPUDevice.prototype[name];
   GPUDevice.prototype[name]=function(...args){window.pipelines[key]++;return original.apply(this,args);};
  }
 });
 if(terrain){
  page.on('console',m=>{if(m.type()==='warning'&&/terrain|imagery|atlas|stream/i.test(m.text()))console.log('Streaming warning',m.text().slice(0,300));});
  await page.addInitScript(()=>{
   window.landmarks={};
   const watch=()=>{
    const data=document.querySelector('#game')?.dataset;
    const time=performance.now(),state=window.landmarks;
    const mark=document.querySelector('#setup-progress-label')?.textContent;
    if(mark)state[mark]??=time;
    if(document.querySelector('#setup-progress.complete')&&!state.ready){
     state.ready=time;state.readyLayers=data?.terrainLods;state.readyStream=data?.terrainStream;
    }
    if(data?.terrainLods?.split(',').length===7)state.full??=time;
    if(!state.full||!state.ready)requestAnimationFrame(watch);
   };
   requestAnimationFrame(watch);
  });
 }
 await page.goto(url+query,{waitUntil:'domcontentloaded'});
}
function report(message){
 if(errors.length<12){errors.push(message.slice(0,2000));console.error(message.slice(0,420));}
}
async function launch(){
 const progress=setInterval(async()=>{
  const stage=await page.locator('#setup-progress-label').textContent({timeout:2500}).catch(()=>null);
  if(stage)console.log('Loading',stage);
 },15000);
 try{
  await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:180000});
 }finally{clearInterval(progress);}
 await page.locator('#start-free').click();
 await page.waitForFunction(()=>document.querySelector('#game').dataset.as33Me);
 await page.locator('#lift-guide-setting').selectOption('off',{force:true});
}
async function state(name){
 const data=await page.evaluate(()=>({...document.querySelector('#game').dataset,pipelines:window.pipelines}));
 await writeFile(dir+'/'+name+'.json',JSON.stringify(data,null,2));
 console.log(name,Object.fromEntries(Object.entries(data).filter(([k])=>/^(meResolution|meTemporal|cloudResolution|flightGpuMs|pipelines|drawCalls|renderScale|scenery.*|ktx.*|.*[Bb]undle.*|.*[Ww]arm.*|.*[Ff]sr.*|.*[Tt]aa.*)$/.test(k))));
 return data;
}
async function capture(name){
 await page.waitForTimeout(2400);
 await state(name);
 await page.screenshot({path:dir+'/'+name+'.png',style:'body > :not(#game){visibility:hidden!important}'});
}
async function seat(){
 await page.keyboard.press('c');
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).station==='cockpit');
}
async function loading(name,waitFull=true){
 if(waitFull)await page.waitForFunction(()=>window.landmarks.full&&window.landmarks.ready,null,{timeout:180000});
 const timing=await page.evaluate(()=>({...window.landmarks}));
 console.log(name,timing);
 await writeFile(dir+'/'+name+'.json',JSON.stringify(timing,null,2));
}
async function timed(){
 await open((fixed?'&flighttest=1&test1080=1':'')+(process.argv.includes('--normal')?'&perf=0':'&perf=1')+
  (process.argv.includes('--record-turn')?'&viewtrack=record':''));
 await launch();
 await seat();
 if(fixed){
  await page.locator('#trees-setting').selectOption('high',{force:true});
  await page.locator('#cloud-quality').selectOption('low',{force:true});
 }
 if(terrain)await loading('cold',false);
 await page.waitForTimeout(6000);
 const first=await state('start');
 if(errors.length||first.sceneryTaa==='pending'||Number(first.pipelinesFailed)>0)
  throw Error('Renderer is not ready for timing');
 const {gaps,samples,startTime,poses}=await page.evaluate(duration=>new Promise(resolve=>{
  const d=document.querySelector('#game').dataset,samples=[],gaps=[];
  const track=document.querySelector('#game').flightViewTrack;
  let start,last,sample=0,recording=false;
  function frame(now){
   start??=now;
   if(track&&!recording&&now-start>=duration-25000){track.start();recording=true;}
   if(last!=null)gaps.push(now-last);
   last=now;
   if(now-start>=sample){
    samples.push({time:now-start,resolution:d.meResolution,cloud:d.cloudResolution,draws:d.drawCalls,
     aircraft:JSON.parse(d.as33Me),gpu:d.flightGpuMs,frames:d.renderedFrames,stream:d.terrainStream,atlas:d.terrainAtlas,grid:d.terrainGrid,...window.pipelines});
    sample+=1000;
   }
   if(now-start<duration)requestAnimationFrame(frame);else resolve({gaps,samples,startTime:start,poses:track?.stop()});
  }
  requestAnimationFrame(frame);
 }),Number(seconds)*1000);
 if(poses?.length)await writeFile(dir+'/turn.json',JSON.stringify(poses));
 const end=await state('end');
 if(fixed){
  const sizes=new Set(samples.map(s=>s.resolution+' '+s.cloud));
  console.log('Fixed resolutions',Array.from(sizes),'GPU timer',end.flightGpuTiming,end.flightGpuMs);
  if(sizes.size!==1)throw Error('Resolution changed during fixed run');
 }
 const {fps,p95,p99,low1,stalls}=summarizeFrames(gaps.map(gap=>({gap})));
 const summary={fps,p95,p99,low1,stalls,longest:Math.max(...gaps),frames:gaps.length,
  sync:end.pipelines.sync-first.pipelines.sync,async:end.pipelines.async-first.pipelines.async};
 console.log('Flight',summary);
 await writeFile(dir+'/flight.json',JSON.stringify({summary,gaps,samples,startTime}));
 if(terrain){
  await loading('cold');
  await page.reload({waitUntil:'domcontentloaded'});
  await loading('warm');
 }
 if(first.as33Me===end.as33Me||end.renderer!=='webgpu')throw Error('No moving WebGPU flight');
}
try{
 browser=await chromium.launch({channel:'chrome'});
 if(Number(seconds)>0)await timed();
 if(!process.argv.includes('--timing-only')&&!process.argv.includes('--airfield-only')){
  await open('&cockpitinspect=1&reflectioncompare=1');
  await launch();
  await page.locator('#trees-setting').selectOption('high',{force:true});
  if(terrain){
   await page.screenshot({path:dir+'/departure.png',style:'body > :not(#game){visibility:hidden!important}'});
   await loading('inspection');
  }
  await capture('exterior');
  await seat();
  for(const [name,yaw,pitch,fov] of [['cockpit',0,-10,78],['valley',-50,-15,68],['panel',0,-20,36]]){
   await page.evaluate(v=>postMessage({type:'discus-reflection-camera',...v},location.origin),{yaw,pitch,fov});
   await capture(name);
  }
 }
 if(!process.argv.includes('--timing-only')){
  await open('&airfieldinspect=1');
  await page.waitForFunction(()=>{
   const s=JSON.parse(document.querySelector('#game')?.dataset.bjorliAirfield||'{}');
   return s.grounded&&s.loaded===s.total&&document.querySelector('#game').dataset.terrainLods?.includes('z16');
  },null,{timeout:120000});
  if(terrain)await loading('field');
  for(const name of ['Overview','On the apron','Approach']){
   await page.getByRole('button',{name,exact:true}).click();
   await capture(name.toLowerCase().replaceAll(' ','-'));
  }
 }
 await page.close();
 if(errors.length)throw Error('Browser reported errors');
} catch(error){
 await page?.screenshot({path:dir+'/error.png',timeout:8000}).catch(()=>{});
 await writeFile(dir+'/errors.json',JSON.stringify(errors,null,2));
 throw error;
} finally{
 await browser?.close();
 await server.close();
}
