// node scripts/foundation-benchmark.mjs <production build> [scenario id]
import {readFileSync} from 'node:fs';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {cpus,totalmem,release} from 'node:os';
import {chromium} from 'playwright';
import {preview} from 'vite';
import config from '../benchmarks/foundation.json' with {type:'json'};

// The native soaring engine uses its fixed default seed. Fail if that baseline changes.
const source=readFileSync(new URL('../src/atmosphere/soaring-weather.js',import.meta.url),'utf8');
if(!source.includes('seed='+config.defaultSoaringSeed+','))throw Error('Check default soaring seed');
const [outDir='dist',only]=process.argv.slice(2).filter(s=>!s.startsWith('--'));
const warm=process.argv.includes('--warm');
const sync=process.argv.includes('--sync-profile');
const timeline=sync||process.argv.includes('--timeline');
if(warm&&only!=='cross-country')throw Error('--warm requires cross-country');
const latency=process.argv.includes('--atlas-latency');
const uploads=process.argv.find(s=>s.startsWith('--uploads='))?.slice(10);
if(uploads&&!['adaptive','eager','off'].includes(uploads))throw Error('Unknown terrain upload policy');
const scenarios=config.scenarios.filter(s=>!only||s.id===only);
if(!scenarios.length)throw Error('Unknown scenario');
await mkdir('tmp',{recursive:true});
const dir=await mkdtemp('tmp/foundation-run-');
console.log(dir);
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const system={browser:browser.version(),cpu:cpus()[0].model,ram:totalmem(),kernel:release(),outDir};
 for(const scenario of scenarios){
  const {id,inspection,x,z,aglFt,live,durationMs=5000}=scenario;
  const page=await browser.newPage({viewport:config.viewport,deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Flight startup failed|Validation Error/.test(m.text()))errors.push(m.text().slice(0,300))});
  const url=new URL(server.resolvedUrls.local[0]);
  url.search=new URLSearchParams({location:'bjorli',aircraft:'as33me',plan:1,perf:1,foundation:1,
   ...(sync?{syncprofile:1}:{}),
   ...(latency?{atlaslatency:1}:{}),...(uploads?{terrainuploads:uploads}:{}),
   ...(inspection?{airfieldinspect:1}:{preview:'cockpit'}),...(!live?{cockpitinspect:1}:{})});
  const plan={location:'bjorli',mode:'free',realism:0,weather:{...config.weather,dropoff:{x,z},'dropoff-height-ft':aglFt}};
  try{
   console.log(id,url.href);
   await page.addInitScript(plan=>{
    if(location.protocol==='about:')return;
    sessionStorage.setItem('flightline-launch-plan',JSON.stringify(plan));
    window.events={};
    for(const key of ['createShaderModule','createRenderPipeline','createRenderPipelineAsync','createTexture']){
     const fn=globalThis.GPUDevice?.prototype[key];
     if(!fn)continue;
     window.events[key]=0;
     GPUDevice.prototype[key]=function(...args){window.events[key]++;return fn.apply(this,args)};
    }
    function tick(t){
     const data=document.querySelector('#game')?.dataset;
     if(document.querySelector('#setup-progress.complete'))window.events.readyMs??=t;
     if(data?.terrainLods?.split(',').length===7)window.events.layersMs??=t;
     if(!window.events.layersMs||!window.events.readyMs)requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
   },plan);
   if(timeline)await page.addInitScript(()=>{
    const events=window.syncEvents=[];
    // Diagnostic only. Record slow API calls even when they occur outside
    // a draw, with no trace payloads or source imagery.
    for(const [type,names] of [[globalThis.GPUDevice,['createRenderPipeline','createRenderPipelineAsync','createBuffer','createTexture']],
      [globalThis.GPUQueue,['writeBuffer','submit','copyExternalImageToTexture']]]){
     for(const name of names){
      const fn=type?.prototype[name];
      if(!fn)continue;
      type.prototype[name]=function(...args){
       const at=performance.now();
       try{return fn.apply(this,args);}
       finally{
        const ms=performance.now()-at;
        if(events.length<8192&&(ms>=1||name.startsWith('createRenderPipeline')))
         events.push({name,at,ms,label:args[0]?.label??''});
       }
      };
     }
    }
    if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
     new PerformanceObserver(list=>{
      for(const e of list.getEntries())if(events.length<8192)
       events.push({name:'longAnimationFrame',at:e.startTime,ms:e.duration,blocking:e.blockingDuration});
     }).observe({type:'long-animation-frame'});
    }
   });
   if(warm){
    // Prime the same origin's caches in the same browser context. Reload
    // with a new scene and launch plan so the measured route starts afresh.
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:120000});
    await page.waitForTimeout(3000);
    await page.goto('about:blank');
   }
   await page.goto(url.href,{waitUntil:'domcontentloaded'});
   await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:120000});
   if(inspection)await page.getByRole('button',{name:inspection,exact:true}).click();
   else await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.as33Me||'{}').station==='cockpit');
   await page.locator('#trees-setting').selectOption('high',{force:true});
   await page.locator('#cloud-quality').selectOption('low',{force:true});
   await page.waitForTimeout(2500);
   const sample=await page.evaluate(ms=>new Promise(resolve=>{
    const game=document.querySelector('#game'),gaps=[];
    let first,last;
    const start={...game.dataset};
    function frame(now){
     first??=now;
     if(last!=null)gaps.push(now-last);
     last=now;
     if(now-first<ms)return requestAnimationFrame(frame);
     const sorted=[...gaps].sort((a,b)=>a-b);
     const p=q=>sorted[Math.ceil(q*gaps.length)-1];
     resolve({first,last,fps:gaps.length*1000/(now-first),median:p(.5),p95:p(.95),p99:p(.99),gaps,start,end:{...game.dataset},events:window.events,
       heapBytes:performance.memory?.usedJSHeapSize??null,width:game.width,height:game.height,
       settings:Object.fromEntries(['condition-date','time-of-day','cloud-quality','trees-setting','weather-preset'].map(id=>[id,document.getElementById(id).value]))});
    }
    requestAnimationFrame(frame);
   }),durationMs);
   sample.warm=warm;
   if(timeline)sample.timeline=await page.evaluate(()=>window.syncEvents);
   if(sync){
    sample.syncProfile=await page.evaluate(()=>document.querySelector('#game').syncProfile?.snapshot());
    if(!sample.syncProfile)throw Error('Missing sync profile');
   }
   if(uploads)sample.uploadPolicy=uploads;
   if(latency){
    await page.waitForFunction(()=>document.querySelector('#game').atlasLatency?.snapshot().pending===0,null,{timeout:10000});
    sample.atlasLatency=await page.evaluate(()=>document.querySelector('#game').atlasLatency.snapshot());
   }
   const {fps,median,p95,p99,width,height,events,settings}=sample;
   console.log({id,fps,median,p95,p99,width,height,events,settings,profile:sample.end.flightPerformance});
   await page.screenshot({path:dir+'/'+id+'.png',style:'body > :not(#game){visibility:hidden!important}'});
   await writeFile(dir+'/'+id+'.json',JSON.stringify({system,plan,scenario,sample,errors},null,2));
   if(errors.length)throw Error(errors[0]);
   if(width!==config.viewport.width||height!==config.viewport.height||!events.createShaderModule)
    throw Error('Expected WebGPU at the configured resolution');
   for(const [key,value] of Object.entries(settings)){
    if(String(plan.weather[key])!==value)throw Error('Setting changed: '+key);
   }
   if(inspection?sample.end.bjorliInspection!==inspection:JSON.parse(sample.end.as33Me).station!=='cockpit')
    throw Error('Unexpected camera');
  }catch(e){
   console.error(e,errors.slice(0,3),await page.locator('#setup-progress-label').textContent({timeout:1000}).catch(()=>null));
   process.exitCode=1;
   if(!await page.locator('#setup-progress.complete').count())break;
  }finally{await page.close()}
 }
}finally{await browser?.close();await server.close()}
