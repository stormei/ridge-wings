import {terrainDepth} from '../src/scenery/terrain/terrain-depth.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {WebGPUEngine} from '@babylonjs/core/Engines/webgpuEngine.pure.js';
import {WebGPUCacheRenderPipeline} from '@babylonjs/core/Engines/WebGPU/webgpuCacheRenderPipeline.js';
import {WebGPUDepthCullingState} from '@babylonjs/core/Engines/WebGPU/webgpuDepthCullingState.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {createFlightPipelines} from '../src/rendering/babylon/flight-pipelines.js';

function fixture(t,{regional=false,cinematic=false,enabled=true,submit=()=>Promise.resolve()}={}){
 // Exercise the installed Babylon engine's actual bias mapping and descriptor
 // dispatch. Stop at the cache boundary so this runs without a GPU device.
 const cache=new WebGPUCacheRenderPipeline({limits:{}});
 const {createRenderPipelineAsync,getZOffset,getZOffsetUnits,setZOffset,setZOffsetUnits}=WebGPUEngine.prototype;
 const engine={currentRenderPassId:41,useReverseDepthBuffer:true,
  createRenderPipelineAsync,getZOffset,getZOffsetUnits,setZOffset,setZOffsetUnits,
  _cacheRenderPipeline:cache,_depthCullingState:new WebGPUDepthCullingState(cache),
  _alphaState:{_alphaBlend:[false],_blendFunctionParameters:[],_blendEquationParameters:[]},
  _stencilStateComposer:{enabled:false},_getTextureState:()=>0,
  onEndFrameObservable:{add(){},remove(){}}};
 engine.setZOffset(-6);
 engine.setZOffsetUnits(-7);
 const calls=[];
 cache.preWarmPipeline=(fill,effect,samples)=>{
  calls.push([engine.currentRenderPassId,effect.name,samples,cache._depthBiasSlopeScale,cache._depthBias]);
  return submit(calls.length);
 };
 const terrainRingOffsets=Array.from({length:6},(_,i)=>({
  ...terrainDepth(-3+i*.5,regional),slope:cinematic?i<5:i===0||i===2
 }));
 const entries=new Map(),dataset={};
 function add(i,ready=true){
  const {slope,...depth}=terrainRingOffsets[i];
  const object={userData:{terrainRingOffsets},material:{...depth,userData:{elevationNormals:slope}}};
  const m={getClassName:()=>'PBRMaterial',stencil:{enabled:false},needAlphaBlendingForMesh:()=>false,fillMode:0};
  const mesh={isVisible:true,isDisposed:()=>false,lightSources:[],
   geometry:{getVertexBuffers:()=>({}),getIndexBuffer:()=>null},getWorldMatrix:()=>({determinant:()=>1}),
   subMeshes:[{getMaterial:()=>m,effect:{name:slope?'slope':'plain',isReady:()=>ready}}]};
  entries.set(object,{mesh});
  return mesh;
 }
 const target={renderPassId:3,samples:1,depthStencilTexture:{format:Constants.TEXTUREFORMAT_DEPTH32_FLOAT},
  getInternalTexture:()=>({format:Constants.TEXTUREFORMAT_RGBA,type:Constants.TEXTURETYPE_HALF_FLOAT})};
 const state={scenery:target,current:target,frame:{...target,samples:4},foreground:new Set()};
 const pipelines=createFlightPipelines(engine,{dataset},true,enabled);
 t.after(()=>pipelines.dispose());
 return {add,calls,dataset,engine,cache,prepare:()=>pipelines.prepare(new Set(),entries,state)};
}

test('regional lake terrain uses only constant depth units for resident and prepared rings',async t=>{
 const {add,calls,prepare}=fixture(t,{regional:true});
 for(const offset of [-3.25,-3,-2.5,-2,-1.5,-1,-.5,0]){
  assert.equal(terrainDepth(offset,true).polygonOffsetFactor,0);
 }
 add(0);add(3);
 await prepare();
 assert.deepEqual(calls.map(([pass,name,samples,factor,units])=>[name,Math.abs(factor),units]),
  [['slope',0,3],['plain',0,3],['plain',0,1]]);
});

test('wide departure prepares only missing landscape rings with the matching shader and reversed rounded bias',async t=>{
 const {add,calls,dataset,prepare,engine,cache}=fixture(t);
 add(0);add(2);add(3);
 await prepare();
 assert.deepEqual(calls,[[3,'plain',1,2.5,3],[3,'plain',1,1,2],[3,'plain',1,.5,1]]);
 assert.equal(dataset.pipelinesTerrainWarm,'3');
 assert.equal(dataset.pipelinesTerrainFailed,'0');
 assert.equal(dataset.pipelinesRetained,'0');
 assert.equal(engine.currentRenderPassId,41);
 assert.deepEqual([cache._depthBiasSlopeScale,cache._depthBias],[6,7]);
});

test('cinematic departure skips the unmatched horizon effect and counts rejected jobs separately',async t=>{
 const {add,calls,dataset,prepare}=fixture(t,{cinematic:true,submit:i=>i===1?Promise.reject(Error('GPU')):Promise.resolve()});
 add(0);add(2);add(3);
 await prepare();
 assert.deepEqual(calls,[[3,'slope',1,2.5,3],[3,'slope',1,1,2]]);
 assert.equal(dataset.pipelinesTerrainWarm,'1');
 assert.equal(dataset.pipelinesTerrainFailed,'1');
});

test('resident, unready, instanced, hidden and disabled preparations submit no speculative work',async t=>{
 for(const enabled of [true,false]){
  const {add,calls,prepare}=fixture(t,{enabled});
  add(0);add(2);
  add(3,!enabled);
  add(1).hasThinInstances=true;
  add(4).isVisible=false;
  await prepare();
  assert.deepEqual(calls,[]);
 }
});

test('synchronous descriptor failure restores both offsets and leaves earlier jobs observed',async t=>{
 const {add,cache,dataset,engine,prepare}=fixture(t,{submit(i){
  if(i===2)throw Error('descriptor unavailable');
  return Promise.reject(Error('async rejection'));
 }});
 t.mock.method(console,'warn',()=>{});
 add(3);
 await prepare();
 assert.equal(dataset.pipelinesTerrainFailed,'2');
 assert.equal(engine.currentRenderPassId,41);
 assert.deepEqual([cache._depthBiasSlopeScale,cache._depthBias],[6,7]);
});

test('a cache hit and two references to one pending job count as one terrain fill',async t=>{
 const shared=Promise.resolve();
 const {add,calls,dataset,prepare}=fixture(t,{submit:i=>i===1?null:shared});
 add(3);
 await prepare();
 assert.equal(calls.length,3);
 assert.equal(dataset.pipelinesTerrainWarm,'1');
 assert.equal(dataset.pipelinesTerrainFailed,'0');
});
