// Exercise the production scheduler and atlas against two fixed event orders.
// The visible sync is represented by version checks with forced full uploads.
// Neither GPU time nor the distribution of real probe intervals is modeled.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

function run(terrain,create,repeat){
 const canvas={dataset:{}};
 let time=0,writes=0,bytes=0;
 const scheduler=create(canvas,{page:new EventTarget(),now:()=>time});
 const api=terrain({getRenderingCanvas:()=>canvas,updateDynamicTexture(target,image){
  assert.notEqual(target.retired,true);
  writes++;
  target.last=image;
  bytes+=image.width*image.height*4;
 }});
 const image=()=>({width:2048,height:2048});
 const rings=Array.from({length:7},()=>{
  const internal={};
  const source={image:image(),version:1,userData:{terrainAtlas:{allDirty:true}}};
  const entry={width:2048,height:2048,texture:{getInternalTexture:()=>internal}};
  api.record(entry,source);
  return {entry,source,internal};
 });
 function arrive(i){
  assert.equal(scheduler.terrain(17,false),null);
  rings[i].source.image=image();
  rings[i].source.version++;
 }
 function frame(indices=[],busy=false){
  const initial=writes;
  scheduler.begin();
  scheduler.shadows(busy);
  const reserved=scheduler.unusedTerrainSlot;
  const before=api.revision;
  for(const i of indices){
   const {entry,source,internal}=rings[i];
   if(entry.version!==source.version)api.update(entry,source);
   assert.equal(internal.last,source.image);
  }
  if(reserved)api.prepareHidden(before);
  time+=7;
  scheduler.finish();
  return writes-initial;
 }
 const trace=[];
 for(let i=0;i<5;i++){
  arrive(repeat?0:i);
  trace.push(frame());
 }
 const reveal=frame(repeat?[0]:[0,1,2,3,4]);
 trace.push(reveal);
 const result={total:writes,peak:Math.max(...trace),reveal,MiB:bytes/1048576};
 if(api.prepareHidden){
  // An empty slot is required. Hand back priority to moving shadows,
  // visible terrain and probes. Never update a released resident.
  arrive(5);assert.equal(frame([],true),0);
  assert.equal(frame(),0);
  arrive(6);assert.equal(frame([6]),1);
  rings[5].internal.retired=true;
  api.release(rings[5].entry);
  arrive(6);assert.equal(frame([6]),1);
  assert.equal(api.prepareHidden(api.revision),false);
 }
 scheduler.dispose();
 api.dispose();
 return result;
}
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m6-hidden-');
const revisions=['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','47449b1','working'];
const results=[];
try{
 for(const rev of revisions){
  if(rev==='working'){
   const path='src/rendering/babylon/terrain-latency.js';
   mkdirSync(dir+'/'+rev+'/src/rendering/babylon',{recursive:true});
   writeFileSync(dir+'/'+rev+'/'+path,readFileSync(path));
  }
  for(const path of ['src/rendering/babylon/terrain-atlas.js','src/rendering/babylon/flight-frame-budget.js','src/scenery/terrain/terrain-imagery-feather.js']){
   const file=dir+'/'+rev+'/'+path;
   mkdirSync(file.slice(0,file.lastIndexOf('/')),{recursive:true});
   writeFileSync(file,rev==='working'?readFileSync(path):execFileSync('git',['show',rev+':'+path]));
  }
  const load=file=>import(pathToFileURL(dir+'/'+rev+'/src/rendering/babylon/'+file+'.js'));
  const {createTerrainAtlas}=await load('terrain-atlas');
  const {createFlightFrameBudget}=await load('flight-frame-budget');
  for(const repeat of [false,true]){
   const result=run(createTerrainAtlas,createFlightFrameBudget,repeat);
   results.push({rev,repeat,...result});
  }
 }
}finally{rmSync(dir,{recursive:true,force:true});}
console.table(results);
for(const {rev,repeat,total,peak,reveal} of results){
 if(rev==='working'){
  assert.equal(peak,1);
  assert.equal(reveal,0);
 }else assert.equal(reveal,repeat?1:5);
 if(!repeat)assert.equal(total,5);
}
