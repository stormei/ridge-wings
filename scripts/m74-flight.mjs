import plan from '../benchmarks/m74.json' with {type:'json'};
import {powerSample} from './m10-power.mjs';
import {chromium} from 'playwright';
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {cpus,totalmem} from 'node:os';
import assert from 'node:assert/strict';

const mode=process.argv[2]??'pace';
const flags={pace:'',cockpit:'',queue:'',cpu:'&perf=1&passprofile=1&gputiming=0',gpu:'&perf=1&passprofile=gpu',memory:'&foundation=1',timer:'&perf=1&passprofile=0'};
assert.ok(Object.hasOwn(flags,mode));
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m74-'+mode+'-');
console.log(dir);
const save=(name,data)=>writeFileSync(dir+'/'+name+'.json',JSON.stringify(data));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const p=await browser.newPage({viewport:plan.viewport,deviceScaleFactor:1});
 const errors=[],failures={};
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.on('response',r=>{if(r.status()>=400)failures[r.status()]=(failures[r.status()]||0)+1});
 p.on('requestfailed',r=>{const key=r.failure().errorText;failures[key]=(failures[key]||0)+1});
 const url=(process.env.M74_URL||'http://127.0.0.1:4274/')+plan.query+flags[mode]+(process.env.M81==='1'?'&m81=1':'');
 const meta={plan,revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),power:powerSample(),mode,url,date:new Date(),browser:browser.version(),cpu:cpus()[0]?.model,ram:totalmem(),errors,failures};
 console.log(mode,meta.browser,meta.power);
 p.on('console',m=>{if(m.type()==='error')console.warn(m.text().slice(0,180))});
 if(mode==='queue')await p.addInitScript(()=>{
  // Sample graphics passes directly. Empty/compute-only bookends did
  // not give reliable graphics timings on the M5. Resolve once per encoder.
  const devices=new WeakMap(),active=new WeakMap(),pending=new WeakMap();
  const encode=GPUDevice.prototype.createCommandEncoder;
  GPUDevice.prototype.createCommandEncoder=function(){
   const encoder=encode.apply(this,arguments);
   devices.set(encoder,this);
   return encoder;
  };
  const proto=GPUCommandEncoder.prototype,{beginRenderPass,finish}=proto;
  proto.beginRenderPass=function(desc){
   const d=devices.get(this),capture=window.m74;
   if(!capture||capture.tick%15||!d?.features.has('timestamp-query')||desc.timestampWrites)
    return beginRenderPass.call(this,desc);
   let record=active.get(this);
   if(!record){
    const querySet=d.createQuerySet({type:'timestamp',count:512});
    const row={tick:capture.tick,phase:document.querySelector('#me-leg')?.textContent,labels:[]};
    capture.queue.push(row);
    record={querySet,row};
    active.set(this,record);
   }
   const {row,querySet}=record,index=row.labels.length*2;
   if(index>=512)throw Error('M74 render pass capacity exceeded');
   row.labels.push(desc.label||desc.colorAttachments?.[0]?.view?.label||'unnamed');
   return beginRenderPass.call(this,{...desc,timestampWrites:{querySet,beginningOfPassWriteIndex:index,endOfPassWriteIndex:index+1}});
  };
  proto.finish=function(){
   const record=active.get(this);
   if(!record)return finish.apply(this,arguments);
   const {querySet,row}=record,d=devices.get(this),count=row.labels.length*2,size=count*8;
   const resolve=d.createBuffer({size,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC});
   const output=d.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
   this.resolveQuerySet(querySet,0,count,resolve,0);
   this.copyBufferToBuffer(resolve,0,output,0,size);
   const buffer=finish.apply(this,arguments);
   pending.set(buffer,()=>output.mapAsync(GPUMapMode.READ).then(()=>{
    const stamps=new BigUint64Array(output.getMappedRange());
    row.stamps=Array.from(stamps,String);
    if(stamps.every((v,i)=>v>0n&&(!(i%2)||v>=stamps[i-1])))
     row.ms=Number(stamps.at(-1)-stamps[0])/1e6;
    output.unmap();
   }).catch(e=>{row.error=e.message}).finally(()=>{output.destroy();resolve.destroy();querySet.destroy()}));
   return buffer;
  };
  const submit=GPUQueue.prototype.submit;
  GPUQueue.prototype.submit=function(commands){
   const list=Array.from(commands);
   submit.call(this,list);
   for(const command of list)pending.get(command)?.();
  };
 });
 // Count transfers separately from the timing and V8 sampling controls.
 if(mode==='memory')await p.addInitScript(()=>{
  const totals=window.m74Uploads={calls:0,bytes:0,small:0,submits:0};
  const queue=GPUQueue.prototype,{writeBuffer,submit}=queue;
  queue.writeBuffer=function(buffer,offset,data,start=0,size){
   const unit=data.BYTES_PER_ELEMENT??1;
   const bytes=size===undefined?data.byteLength-start*unit:size*unit;
   totals.calls++;
   totals.bytes+=bytes;
   if(bytes<=1024)totals.small++;
   return writeBuffer.apply(this,arguments);
  };
  queue.submit=function(){
   totals.submits++;
   return submit.apply(this,arguments);
  };
 });
 if(process.env.M81_TRACE==='1')await (await import('./m81-trace.mjs')).traceTransitions(p);
 await p.goto(url,{waitUntil:'domcontentloaded'});
 for(let i=0;i<32;i++){
  if(await p.locator('#setup-progress.complete').count())break;
  console.log(await p.locator('#setup-progress-label').textContent(),failures);
  await p.waitForTimeout(5000);
 }
 await p.locator('#setup-progress.complete').waitFor({state:'attached',timeout:10000});
 console.log('ready');
 await p.click('#me-cold');
 await p.locator('#landing-start').waitFor();
 await p.waitForTimeout(3000);
 const cdp=await p.context().newCDPSession(p);
 const host=await browser.newBrowserCDPSession();
 const info=await host.send('SystemInfo.getInfo');
 meta.adapter=info.gpu.devices[0].deviceString;
 const memory=[];
 async function checkpoint(label){
  if(mode!=='memory')return;
  const phase=await p.locator('#me-leg').textContent();
  const heap=await cdp.send('Runtime.getHeapUsage');
  const dom=await cdp.send('Memory.getDOMCounters');
  const rss={},seconds={};
  for(const {type,id,cpuTime} of (await host.send('SystemInfo.getProcessInfo')).processInfo){
   if(!['browser','GPU','renderer'].includes(type))continue;
   seconds[type]=(seconds[type]??0)+cpuTime;
   const kib=Number(execFileSync('ps',['-p',String(id),'-o','rss='],{encoding:'utf8'}));
   rss[type]=(rss[type]??0)+kib;
  }
  const workers=[];
  // Dedicated workers have separate V8 isolates. Query them without forcing GC.
  for(const {targetId,type,url} of (await host.send('Target.getTargets')).targetInfos){
   if(type!=='worker')continue;
   const {sessionId}=await host.send('Target.attachToTarget',{targetId,flatten:false});
   const response=Promise.withResolvers();
   const receive=e=>{
    if(e.sessionId!==sessionId)return;
    const message=JSON.parse(e.message);
    if(message.id===1)response.resolve(message.result);
   };
   host.on('Target.receivedMessageFromTarget',receive);
   const timeout=setTimeout(()=>response.resolve(null),2000);
   try{
    await host.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id:1,method:'Runtime.getHeapUsage'})});
    workers.push({url,heap:await response.promise});
   }finally{
    host.off('Target.receivedMessageFromTarget',receive);
    clearTimeout(timeout);
    await host.send('Target.detachFromTarget',{sessionId});
   }
  }
  memory.push({workers,label,phase,time:Date.now(),heap,dom,rss,seconds});
  save('memory',memory);
 }
 await checkpoint('ready');
 if(mode==='memory'){
  await cdp.send('HeapProfiler.collectGarbage');
  await checkpoint('readyGC');
 }
 if(mode==='cpu'){
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval',{interval:1000});
  await cdp.send('Profiler.start');
 }
 await p.evaluate(mode=>{
  const c=document.querySelector('canvas[data-frame-budget]');
  const rows=[],samples=[];
  let last=0,phase='',at=0;
  window.m74={rows,samples,tick:0,queue:[],renderer:c.dataset.renderer,width:c.width,height:c.height};
  function frame(t){
   window.m74.tick++;
   const current=document.querySelector('#me-leg')?.textContent??'reset';
   if(last&&current===phase)rows.push([current,t-last,t,document.hidden]);
   phase=current;last=t;
   if(mode!=='pace'&&mode!=='cockpit'&&t>=at){
    at=t+500;
    const data={};
    for(const k of ['foundation','forestIndirect','lakeMirror','renderedFrames','renderScale','localCloudBudget','cloudResolution','vergeQuality','frameBudget','drawCalls','flightPerformance','flightPasses','flightGpuTiming','flightGpuSamples','flightGpuMs','terrainStream']){
     const v=c.dataset[k];
     if(v!=null)try{data[k]=JSON.parse(v)}catch{data[k]=v}
    }
    samples.push({phase,t,uploads:{...window.m74Uploads},readout:document.querySelector('#me-readout')?.textContent,...data});
   }
   requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
 },mode);
 const next=p.locator('#me-next'),leg=p.locator('#me-leg');
 for(let i=0;i<240;i++){
  if(await leg.textContent()==='Climb')break;
  if(mode==='memory'&&i%6===0)await checkpoint('launch');
  if(await next.isEnabled()&&await next.textContent()!=='Cut power & brake')await next.click({timeout:4000});
  await p.waitForTimeout(450);
 }
 assert.equal(await leg.textContent(),'Climb');
 console.log('Climb');
 await checkpoint('liftoff');
 for(let i=0;i<4;i++){
  await p.waitForTimeout(3000);
  if(i<3)await checkpoint('powered');
 }
 await checkpoint('climb');
 await p.keyboard.press('r');
 await p.getByRole('button',{name:'Switch on main bus'}).waitFor();
 await p.selectOption('#landing-wind',plan.wind);
 await p.click('#landing-start');
 console.log('Final');
 await p.waitForTimeout(2200);
 if(mode!=='cockpit')await p.keyboard.press('c');
 if(mode==='memory'){
  for(let i=0;i<60&&(await leg.textContent())==='Final';i++){
   await checkpoint('landing');
   await p.waitForTimeout(1800);
  }
 }
 for(const phase of ['Rollout','Parked']){
  await leg.getByText(phase,{exact:true}).waitFor({timeout:115000});
  console.log(phase);
  await checkpoint(phase);
  if(mode==='memory'&&phase==='Rollout'){
   while((await leg.textContent())==='Rollout'&&memory.length<120){
    await p.waitForTimeout(1800);
    await checkpoint('braking');
   }
  }
 }
 if(mode==='cpu')save('main.cpuprofile',(await cdp.send('Profiler.stop')).profile);
 if(mode==='memory'){
  await cdp.send('HeapProfiler.collectGarbage');
  await checkpoint('postGC');
 }
 meta.result=await p.locator('#me-result').innerText();
 const flight=await p.evaluate(()=>{
  const data=document.querySelector('canvas[data-frame-budget]').dataset;
  return {...window.m74,seatCandidates:data.pipelinesSeatCandidates,mePacing:data.mePacing,pipelinesSync:data.pipelinesSync,pipelinesWarm:data.pipelinesWarm,pipelinesFailed:data.pipelinesFailed,meOptimized:data.meOptimized,meSubmission:data.meSubmission,meNativeDeck:JSON.parse(data.meNativeDeck||'null'),stalls:JSON.parse(data.flightStalls||'[]'),passes:JSON.parse(data.flightPassStalls||'[]')};
 });
 meta.endPower=powerSample();
 if(process.env.M81_TRACE==='1')save('transition',await p.evaluate(()=>window.transitionTrace));
 save('flight',{...meta,...flight});
 console.log(meta.result,failures,flight.renderer,flight.width,flight.height);
 for(const phase of plan.phases){
  const dt=flight.rows.filter(r=>r[0]===phase).map(r=>r[1]);
  console.log(phase,dt.length,1000*dt.length/dt.reduce((a,b)=>a+b,0));
  assert.ok(dt.length>5,phase);
 }
 assert.equal(flight.renderer,'webgpu');
 assert.ok(!flight.rows.some(r=>r[3]));
 assert.match(meta.result,/kt IAS.*compression/);
 assert.doesNotMatch(meta.result,/excursion|Ground loop/i);
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
