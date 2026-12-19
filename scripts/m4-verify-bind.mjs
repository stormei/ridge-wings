// Independent retention test. The cache and bind-group lookup are Babylon's.
// Only the device and per-draw inputs are fakes. No GPU timing or VRAM estimate.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {WebGPUCacheBindGroups as Cache} from '@babylonjs/core/Engines/WebGPU/webgpuCacheBindGroups.js';
import {createBindGroupBudget} from '../src/rendering/babylon/bind-group-budget.js';

const cwd=fileURLToPath(new URL('../',import.meta.url));
const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'});
const lock=readFileSync(cwd+'package-lock.json','utf8');
const version=JSON.parse(lock).packages['node_modules/@babylonjs/core'].version;
assert.equal(JSON.parse(readFileSync(cwd+'node_modules/@babylonjs/core/package.json')).version,version);
// A single untreated control represents the historical policy only after
// checking that the lock file is identical and no revision resets this cache.
const historical=['6643ec5','ff52a29','dbe41e0','0cf061e'];
for(const rev of historical){
 assert.equal(git('show',rev+':package-lock.json'),lock);
 assert.throws(()=>git('grep','-qE','WebGPUCacheBindGroups|ResetCache\\(',rev,'--','src/rendering/babylon'),
  error=>error.status===1);
}

// Inspect actual reachable cache nodes independently of Babylon's counters.
function census(){
 let nodes=0,leaves=0;
 function visit(node){
  nodes++;
  if(node.bindGroups)leaves++;
  for(const child of Object.values(node.values))visit(child);
 }
 visit(Cache._Cache);
 return {nodes,leaves};
}

function run(bounded){
 Cache.ResetCache();
 const engine={isWebGPU:true},engines=[engine],budget=bounded?createBindGroupBudget(engine,Cache,engines):null;
 const names=Array.from({length:8},(_,i)=>'photo'+i);
 const context={bindGroupLayouts:[ [{}] ],shaderProcessingContext:{
  bufferNames:[],samplerNames:[],textureNames:names,
  bindGroupLayoutEntries:[names.map((_,binding)=>({binding,texture:{}}))],
  bindGroupLayoutEntryInfo:[names.map(name=>({name}))],
  bindGroupEntries:[names.map((_,binding)=>({binding}))]
 }};
 const material={textures:{},textureState:0};
 const draw={dirty:true,isDirty(){return this.dirty;},resetIsDirty(){this.dirty=false;}};
 let created=0;
 const cache=new Cache({createBindGroup({entries}){
  created++;
  return entries.map(e=>e.resource);
 }},null,engine);
 const get=()=>cache.getBindGroups(context,draw,material);
 const samples=[];
 let resets=0,peak=0;
 for(let frame=0;frame<528;frame++){
  const previous=draw.bindGroups;
  const before=Cache.Statistics.totalCreated;
  if(bounded&&before===8192){
   engines.push({isWebGPU:true});
   budget.beginFrame();
   assert.equal(Cache.Statistics.totalCreated,before,'another WebGPU engine is active');
   engines.pop();
  }
  budget?.beginFrame();
  if(before>0&&Cache.Statistics.totalCreated===0){
   resets++;
   assert.equal(before,8192);
   assert.deepEqual(census(),{nodes:1,leaves:0});
   assert.equal(get(),previous,'clean draw can retain live groups after reset');
  }
  for(let i=0;i<32;i++){
   const expected=names.map((name,j)=>{
    const uniqueId=j===0?100+frame*32+i:j;
    material.textures[name]={texture:{uniqueId,_hardwareTexture:{view:uniqueId}}};
    return uniqueId;
   });
   draw.dirty=true;
   const groups=get();
   assert.deepEqual(groups[0],expected);
   draw.dirty=true;
   assert.equal(get(),groups,'identical dirty lookup should reuse the cached set');
  }
  cache.endFrame();
  peak=Math.max(peak,Cache.Statistics.totalCreated);
  if((frame+1)%128===0||frame===527)samples.push(census());
 }
 assert.equal(created,528*32);
 if(bounded){
  assert.equal(resets,2);
  assert.equal(budget.stats.resets,resets);
  assert.equal(budget.stats.retiredCreations+budget.stats.createdSinceReset,created);
  assert.equal(peak,8192);
  assert.equal(samples.at(-1).leaves,512);
 }else assert.equal(samples.at(-1).leaves,created);
 for(const {nodes,leaves} of samples)assert.equal(nodes,1+8*leaves);
 return {created,resets,peak,samples};
}

const control=run(false),candidate=run(true);
Cache.ResetCache();
console.log(JSON.stringify({version,historical,control,candidate},null,2));
