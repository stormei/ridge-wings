// From checkout root. Replay identical completed rings before each draw.
// No artificial GPU latency. Count base texels presented to the queue,
// including visible catch-up, with independent visibility/version checks.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

function replay(terrain,budget,mode,{sequence,full=false,ms=7,size=2048}){
 const canvas={dataset:{}};
 let now=0,bytes=0,writes=0,band=0,fail=false;
 const scheduler=budget(canvas,{page:new EventTarget(),now:()=>now,terrainUploads:mode});
 const device={
  createTexture({size:[w,h,d=1],format}){
   assert.ok(w*h*d*4<=6*2**20);
   return {format,destroy(){}};
  },
  createCommandEncoder(){return {copyTextureToTexture(){},finish(){return {};}};},
  queue:{
   submit(){writes++;},
   copyExternalImageToTexture({source},{texture},[w,h]){
    assert.ok(!texture.disposed);
    if(fail)throw Error('strip failure');
    bytes+=4*w*h;
    texture.version=source.version;
   }
  }
 };
 const atlas=terrain({_device:device,getRenderingCanvas:()=>canvas,generateMipmaps(){},
  updateDynamicTexture(internal,image){
   const t=internal._hardwareTexture.underlyingResource;
   assert.ok(!t.disposed);
   t.version=image.version;
   bytes+=4*image.width*image.height;
   writes++;
  }});
 const rings=Array.from({length:5},()=>{
  const texture={format:'rgba8unorm',usage:3,version:1};
  const internal={_hardwareTexture:{underlyingResource:texture},generateMipMaps:true};
  const entry={width:size,height:size,texture:{getInternalTexture:()=>internal}};
  const source={version:1,image:{width:size,height:size,version:1},flipY:true,
   userData:{terrainAtlas:{x:0,y:0,fade:.035,allDirty:full}}};
  atlas.record(entry,source);
  return {texture,entry,source};
 });
 function arrive(i){
  assert.equal(scheduler.terrain(17,false),null);
  const s=rings[i].source;
  s.image={...s.image,version:++s.version};
  s.userData.terrainAtlas.x++;
 }
 function draw(visible=[],busy=false){
  const n=writes,cost=bytes;
  scheduler.begin();
  scheduler.shadows(busy);
  const reserved=scheduler.unusedTerrainSlot,before=atlas.revision;
  for(const i of visible){
   const {entry,source,texture}=rings[i];
   atlas.consume?.(entry);
   if(entry.version!==source.version)atlas.update(entry,source);
   assert.equal(texture.version,source.version);
   assert.equal(entry.image,source.image);
  }
  const after=writes;
  if(reserved)atlas.prepareHidden(before,scheduler.hiddenByteLimit);
  assert.ok(writes-after<=1);
  if(busy||after!==n)assert.equal(writes,after);
  band=Math.max(band,bytes-cost);
  now+=ms;
  scheduler.finish();
  return writes-n;
 }
 // Warm the previous-cost signal on a visible ring.
 arrive(4);draw([4]);
 const base=bytes;
 bytes=band=writes=0;
 const counts=[];
 for(const i of sequence){
  arrive(i);
  counts.push(draw());
 }
 const hidden=writes;
 const reveal=draw([...new Set(sequence)]);
 const peak=Math.max(reveal,...counts);
 const r={hidden,reveal,peak,bytes,maxBytes:band};
 assert.equal(JSON.parse(canvas.dataset.terrainAtlas).uploadedBytes,5*4*size**2+base+bytes);
 arrive(0);draw([],true);
 rings[0].texture.disposed=true;
 atlas.release?.(rings[0].entry);
 arrive(3);draw([3]);
 fail=true;
 arrive(2);draw([2]);
 // A recovered full upload must supply the latest image to subsequent draws.
 draw([2]);
 scheduler.dispose();
 atlas.dispose();
 return r;
}

const variants={
 independent:{sequence:[0,1,2,3]},
 pressure:{sequence:[0,1,2,3],ms:17},
 repeated:{sequence:[0,0,0,0,0]},
 two:{sequence:[0,0]},
 seven:{sequence:Array(7).fill(0)},
 eleven:{sequence:Array(11).fill(0)},
 full:{sequence:[0,0,0,0,0],full:true},
 fullBurst:{sequence:[0,1,2,3],full:true},
 mixed:{sequence:[0,1,2,2,3,1,0,1],size:3072}
};
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m7-schedule-');
const results={};
try{
 for(const rev of ['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','47449b1','83494d8','working']){
  if(rev!=='working')for(const path of ['src/rendering/babylon/terrain-atlas.js','src/rendering/babylon/flight-frame-budget.js','src/scenery/terrain/terrain-imagery-feather.js']){
   const file=dir+'/'+rev+'/'+path;
   mkdirSync(file.slice(0,file.lastIndexOf('/')),{recursive:true});
   writeFileSync(file,execFileSync('git',['show',rev+':'+path]));
  }
  const root=rev==='working'?'.':dir+'/'+rev;
  const load=name=>import(pathToFileURL(resolve(root,'src/rendering/babylon/'+name+'.js')));
  const {createTerrainAtlas}=await load('terrain-atlas');
  const {createFlightFrameBudget}=await load('flight-frame-budget');
  for(const mode of rev==='working'?[undefined,'off','eager']:[undefined]){
   results[mode??rev]=Object.fromEntries(Object.entries(variants).map(([name,args])=>
    [name,replay(createTerrainAtlas,createFlightFrameBudget,mode,args)]));
  }
 }
}finally{rmSync(dir,{recursive:true,force:true});}
console.table(Object.entries(results).flatMap(([rev,rows])=>Object.entries(rows).map(([workload,values])=>({rev,workload,...values}))));
for(const rev of ['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','47449b1'])assert.deepEqual(results[rev],results.off);
assert.deepEqual(results['83494d8'],results.eager);
assert.ok(results.working.independent.peak<results.off.independent.peak);
assert.equal(results.working.pressure.hidden,0);
assert.equal(results.working.full.bytes,results.off.full.bytes);
assert.equal(results.working.mixed.bytes,results.eager.mixed.bytes);
assert.equal(results.working.mixed.peak,1);
assert.equal(results.working.seven.hidden,5);
assert.ok(results.working.eleven.bytes<results.eager.eleven.bytes);
