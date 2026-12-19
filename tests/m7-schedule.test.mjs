import assert from 'node:assert/strict';
import test from 'node:test';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';
import {createTerrainAtlas} from '../src/rendering/babylon/terrain-atlas.js';

const MiB=1048576;
function fixture(terrainUploads){
 let time=0;
 const budget=createFlightFrameBudget({dataset:{}},{page:new EventTarget(),now:()=>time,terrainUploads});
 function frame({elapsed=2,cpu=8,shadow=false,probe=false,engine}={}){
  assert.equal(budget.terrain(17),null);
  budget.begin();
  if(engine)budget.sampleGpu(engine);
  budget.shadows(shadow);
  budget.captures(probe,false,false,probe,false);
  time+=elapsed;
  const limit=budget.hiddenByteLimit;
  time+=cpu-elapsed;
  if(engine)budget.endSample(engine);
  budget.finish();
  return limit;
 }
 return {frame,budget};
}

test('current and previous submission costs constrain optional bytes without delaying near grants',()=>{
 const {frame,budget}=fixture();
 assert.equal(frame(),8*MiB);
 assert.equal(frame({elapsed:6}),4*MiB);
 assert.equal(frame({elapsed:10,cpu:12}),0);
 assert.equal(frame({cpu:15}),4*MiB);
 assert.equal(frame(),0);
 assert.equal(frame({shadow:true}),0);
 assert.equal(frame({probe:true}),0);
 assert.equal(frame(),8*MiB);
 assert.equal(budget.stats.deferredTerrain,0);
 budget.dispose();
});

test('asynchronous GPU pressure expires and missing timings do not stall',()=>{
 const {frame,budget}=fixture();
 const engine={getCaps:()=>({timerQuery:true}),gpuTimeInFrameForMainPass:{counter:{current:18e6}}};
 for(let i=0;i<23;i++)assert.equal(frame({engine}),8*MiB);
 assert.equal(frame(),0);
 assert.equal(budget.stats.gpuMs,18);
 // The last GPU-busy submission also leaves previous-frame pressure.
 for(let i=0;i<120;i++)assert.equal(frame(),0);
 assert.equal(frame(),8*MiB);
 budget.dispose();
});

test('policy switches preserve eager scheduling and visible-only mode',()=>{
 for(const [mode,expected] of [['eager',Infinity],['off',0],['unknown',8*MiB]]){
  const {frame,budget}=fixture(mode);
  assert.equal(frame(),expected);
  assert.equal(frame({shadow:true}),0);
  budget.dispose();
 }
});

function ring(){
 const gpu={usage:3,format:'rgba8unorm'};
 const internal={_hardwareTexture:{underlyingResource:gpu},generateMipMaps:true};
 const entry={texture:{getInternalTexture:()=>internal},width:2048,height:2048};
 const position={x:0,y:0,fade:.035};
 const source={version:1,userData:{terrainAtlas:position},image:{width:2048,height:2048}};
 const dataset={};
 const engine={getRenderingCanvas:()=>({dataset}),updateDynamicTexture(){},generateMipmaps(){},
  _device:{createTexture:()=>({format:gpu.format,destroy(){}}),
   createCommandEncoder:()=>({copyTextureToTexture(){},finish(){}}),
   queue:{submit(){},copyExternalImageToTexture(){}}}};
 const atlas=createTerrainAtlas(engine,true);
 atlas.record(entry,source);
 const move=(x=1)=>{source.version++;position.x+=x;};
 const prepare=(bytes=8*MiB)=>atlas.prepareHidden(atlas.revision,bytes);
 return {source,entry,move,prepare,atlas,stats:()=>JSON.parse(dataset.terrainAtlas)};
}

test('limit contiguous hidden shifts to one atlas worth of bytes between material lookups',()=>{
 const {source,entry,move,prepare,atlas,stats}=ring();
 move();
 assert.equal(prepare(3*MiB),false);
 assert.equal(prepare(4*MiB),true);
 for(let i=1;i<5;i++){
  move();
  assert.equal(prepare(),true);
 }
 assert.equal(stats().uploadedBytes,16*MiB+5*3276800);
 move();
 assert.equal(prepare(),false);
 move();
 assert.equal(prepare(),false);
 atlas.consume(entry);
 atlas.update(entry,source);
 assert.equal(entry.version,source.version);
 assert.equal(stats().full,2);
 assert.equal(stats().hidden,5);
 move();
 assert.equal(prepare(),true);
 atlas.consume(entry);
 for(let i=0;i<5;i++){
  move();
  assert.equal(prepare(),true);
 }
 atlas.dispose();
});

test('oversize shifts, missed revisions and full repairs wait for demand',()=>{
 const {source,entry,move,prepare,atlas,stats}=ring();
 move(5);
 assert.equal(prepare(),false);
 move();
 assert.equal(prepare(),false);
 atlas.update(entry,source);
 source.userData.terrainAtlas.allDirty=true;
 for(let i=0;i<5;i++){
  move();
  assert.equal(prepare(),false);
 }
 atlas.update(entry,source);
 assert.equal(entry.version,source.version);
 assert.equal(stats().hidden,0);
 assert.equal(stats().full,3);
 atlas.dispose();
});
