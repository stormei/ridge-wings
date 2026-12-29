import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {BJORLI_RUNWAY as runway} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

// Visual workload only. Replay the same aircraft and camera transforms
// without advancing JSBSim or claiming matched weather or tile latencies.
const [folder='after',extra='',label='turn-profile']=process.argv.slice(2);
const skylight=process.argv.includes('--skylight');
const path=(skylight?'tmp/skylight-comparison/':'tmp/terrain-refinement/')+folder+'/';
const poses=JSON.parse(await readFile(skylight?'tmp/skylight-comparison/turn.json':path+'turn.json','utf8'));
const outDir=skylight&&folder==='before'?'tmp/skylight-comparison/baseline':'dist';
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1100,height:680},deviceScaleFactor:2});
 const errors=[];
 if(skylight)await page.addInitScript(()=>{
  const create=GPUDevice.prototype.createRenderPipeline,shader=GPUDevice.prototype.createShaderModule;
  const sources=new WeakMap();
  window.skyPipelines=[];
  GPUDevice.prototype.createShaderModule=function(desc){
   const module=shader.call(this,desc);
   sources.set(module,desc.code);
   return module;
  };
  GPUDevice.prototype.createRenderPipeline=function(desc){
   window.skyDevice=this;
   const at=performance.now(),result=create.call(this,desc),elapsed=performance.now()-at;
   const code=sources.get(desc.vertex.module)||'';
   window.skyPipelines.push({at,elapsed,label:desc.label,vertex:desc.vertex.module.label,
    flex:code.includes('meTips'),size:code.length,cull:desc.primitive?.cullMode});
   return result;
  };
 });
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,300));});
 page.on('console',m=>{if(/uncaptured|SHADER ERROR|Validation Error/i.test(m.text()))errors.push(m.text().slice(0,300));});
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&passprofile=1&viewtrack=replay&'+extra);
 const progress=setInterval(async()=>{
  const status=await page.evaluate(()=>{
   const d=document.querySelector('#game')?.dataset;
   return [document.querySelector('#setup-progress-label')?.textContent,d?.terrainLods,d?.renderer];
  }).catch(()=>null);
  if(status)console.log('Loading',status,errors.slice(0,2));
 },15000);
 try{
  await page.waitForFunction(()=>{
   const d=document.querySelector('#game')?.dataset;
   return d?.terrainLods?.split(',').length===7&&JSON.parse(d.as33Me||'{}').station==='cockpit';
  },null,{timeout:150000});
 }finally{clearInterval(progress);}
 await page.locator('#lift-guide-setting').selectOption('off',{force:true});
 const retained=await page.evaluate(rows=>{
  const canvas=document.querySelector('#game');
  canvas.flightViewTrack.load(rows);
  return JSON.parse(canvas.dataset.terrainVertices).retained;
 },poses);
 // Let close imagery recenter at the first pose, independent of network speed.
 await page.waitForFunction(previous=>{
  const d=document.querySelector('#game').dataset;
  return JSON.parse(d.terrainVertices||'{}').retained>previous&&JSON.parse(d.terrainStream||'{}').active===0;
 },skylight?retained:0,{timeout:90000});
 await page.waitForTimeout(2400);
 const result=await page.evaluate(()=>new Promise(resolve=>{
  const canvas=document.querySelector('#game'),track=canvas.flightViewTrack,gaps=[];
  requestAnimationFrame(start=>{
   let last=start;
   const sky=[],events=[];
   if(window.skyPipelines){
    window.skyPipelines.length=0;
    track.sampleSky=(at,ms,target)=>{
     const calls=window.skyPipelines;
     let first=calls.length;
     while(first>0&&calls[first-1].at>=at)first--;
     sky.push([at-start,ms,calls.length-first]);
     if(first<calls.length)events.push({frame:sky.length-1,at:at-start,calls:calls.slice(first),
      casters:target.renderList.filter(m=>m.material.shadowDepthWrapper).map(m=>m.name)});
    };
   }
   track.play();
   function frame(t){
    gaps.push(t-last);last=t;
    if(track.playing)requestAnimationFrame(frame);
    else{
     const d=canvas.dataset;
     delete track.sampleSky;
     resolve({start,gaps,sky,events,stalls:JSON.parse(d.flightPassStalls).filter(x=>x.at>=start),
      budget:JSON.parse(d.frameBudget),resolution:d.meResolution,terrain:d.terrainLods});
    }
   }
   requestAnimationFrame(frame);
  });
 }));
 const {fps,p95,p99,low1,stalls}=summarizeFrames(result.gaps.map(gap=>({gap})));
 result.summary={fps,p95,p99,low1,stalls,peak:Math.max(...result.gaps),poses:poses.length,frames:result.gaps.length};
 console.log(result.summary,result.budget);
 assert.deepEqual(errors.slice(0,3),[]);
 assert.ok(Math.abs(result.gaps.length-poses.length)<=1);
 if(skylight){
  assert.equal(result.sky.length,result.gaps.length);
  console.log('Skylight CPU peak',Math.max(...result.sky.map(s=>s[1])),'synchronous pipelines',result.sky.reduce((sum,s)=>sum+s[2],0));
 }
 await writeFile(path+label+'.json',JSON.stringify(result));
 await page.screenshot({path:path+label+'.png'});
 if(skylight&&process.argv.includes('--depth')){
  // Read the complete PCF depth attachment outside timing. Matching hashes
  // also detect a missing caster hidden behind the glare shield in a still.
  const maps=[];
  for(const index of [0,336,352,612,644,1100]){
   await page.evaluate(row=>document.querySelector('#game').flightViewTrack.load([row]),poses[index]);
   await page.waitForTimeout(900);
   for(const light of ['sky','sun']){
    const info=await page.evaluate(async which=>{
     const track=document.querySelector('#game').flightViewTrack;
     const sky=await new Promise(resolve=>{
      track.sampleSky=(at,ms,map)=>{delete track.sampleSky;resolve(map);};
     });
     const target=which==='sun'?sky.getScene().getLightByName('Sun').getShadowGenerator().getShadowMap():sky;
     const device=window.skyDevice,texture=target.depthStencilTexture._hardwareTexture.underlyingResource;
     const {width,height}=texture,size=width*height*4;
     const storage=device.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
     const read=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
     try{
      const module=device.createShaderModule({code:`
       @group(0) @binding(0) var shadow:texture_depth_2d;
       @group(0) @binding(1) var<storage,read_write> values:array<f32>;
       @compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) p:vec3u){
        values[p.y*textureDimensions(shadow).x+p.x]=textureLoad(shadow,vec2i(p.xy),0);
       }`});
      const pipeline=device.createComputePipeline({layout:'auto',compute:{module,entryPoint:'main'}});
      const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
       {binding:0,resource:texture.createView({aspect:'depth-only'})},{binding:1,resource:{buffer:storage}}]});
      const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(width/8,height/8);pass.end();
      encoder.copyBufferToBuffer(storage,0,read,0,size);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const data=read.getMappedRange().slice(0),values=new Float32Array(data);
      const digest=await crypto.subtle.digest('SHA-256',data);
      let covered=0;
      for(const value of values)if(value>0)covered++;
      return {width,height,covered,draws:target.renderList.length,
       hash:Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')};
     }finally{storage.destroy();read.destroy();}
    },light);
    console.log('Depth pose',index,light,info.covered,info.draws,info.hash.slice(0,12));
    assert.ok(info.covered>0&&info.width===2048&&info.height===2048);
    maps.push({index,light,...info});
   }
  }
  await writeFile(path+label+'-depth.json',JSON.stringify(maps,null,2));
  assert.deepEqual(errors.slice(0,3),[]);
 }
 // Extra camera checks are deliberately outside the timed replay. Use
 // the recorded eye offset, keeping the aircraft and pilot fixed together.
 if(process.argv.includes('--inspect')){
  if(skylight)for(const [i,index] of [351,627].entries()){
   await page.evaluate(row=>document.querySelector('#game').flightViewTrack.load([row]),poses[index]);
   await page.waitForTimeout(2200);
   await page.screenshot({path:path+'turn-'+(i+1)+'.png',style:'body > :not(#game){visibility:hidden!important}'});
  }
  const initial=poses[0],local=Quaternion.FromArray(initial,3).conjugate();
  const eye=Vector3.FromArray(initial,7).subtract(Vector3.FromArray(initial)).applyRotationQuaternionInPlace(local);
  const look=local.multiply(Quaternion.FromArray(initial,10));
  const heading=runway.headingDeg*Math.PI/180;
  for(const [name,distance,height,bank] of [['bank',800,550,50],['final',620,55,0]]){
   const position=new Vector3(runway.centerX-distance*Math.sin(heading),height,runway.centerZ+distance*Math.cos(heading));
   const q=Quaternion.RotationYawPitchRoll(Math.PI-heading,.04,bank*Math.PI/180);
   const camera=eye.clone().applyRotationQuaternionInPlace(q).add(position);
   const row=[...position.asArray(),...q.asArray(),...camera.asArray(),...q.multiply(look).asArray()];
   const previous=await page.evaluate(pose=>{
    const canvas=document.querySelector('#game');
    canvas.flightViewTrack.load([pose]);
    return JSON.parse(canvas.dataset.terrainBlends).started;
   },row);
   await page.waitForFunction(n=>JSON.parse(document.querySelector('#game').dataset.terrainBlends).started>n,previous,{timeout:30000});
   for(const phase of ['incoming','settled']){
    if(phase==='settled')await page.waitForTimeout(2200);
    await page.screenshot({path:path+name+'-'+phase+'.png',style:'body > :not(#game){visibility:hidden!important}'});
   }
  }
  assert.deepEqual(errors.slice(0,3),[]);
 }
}finally{await browser?.close();await server.close();}
