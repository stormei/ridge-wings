// Exercise the installed Babylon engine from its public pipeline batch call to the cache boundary.
// No device, shader compilation or GPU timestamps. One active ring of each shader type.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {WebGPUEngine} from '@babylonjs/core/Engines/webgpuEngine.js';
import {WebGPUDepthCullingState} from '@babylonjs/core/Engines/WebGPU/webgpuDepthCullingState.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

async function verify(createFlightPipelines,enabled=true){
 const calls=[],dataset={};
 const cache=new Proxy({
  setDepthBias(v){this.units=v;},
  setDepthBiasSlopeScale(v){this.factor=v;},
  preWarmPipeline(mode,effect,samples){
   calls.push([effect.slope,this.factor,this.units,engine.currentRenderPassId,samples]);
   return Promise.resolve();
  }
 },{get:(o,key)=>o[key]??(()=>{})});
 const engine={
  _cacheRenderPipeline:cache,_alphaState:{},_stencilStateComposer:{},
  _depthCullingState:new WebGPUDepthCullingState(cache),currentRenderPassId:7,useReverseDepthBuffer:true,
  onEndFrameObservable:{add(){},remove(){}}
 };
 for(const key of ['setZOffset','setZOffsetUnits','getZOffset','getZOffsetUnits','createRenderPipelineAsync','_getTextureState']){
  engine[key]=WebGPUEngine.prototype[key];
 }
 engine.setZOffset(-9);
 engine.setZOffsetUnits(-10);
 const entries=new Map();
 const terrainRingOffsets=[-3,-2.5,-2,-1.5,-1,-.5].map(offset=>({offset,slope:offset===-3||offset===-2}));
 for(const {offset,slope} of terrainRingOffsets.filter(r=>r.offset===-2||r.offset===-.5)){
  const object={material:{polygonOffsetFactor:offset,userData:{elevationNormals:slope}},userData:{terrainRingOffsets}};
  const material={getClassName:()=>'PBRMaterial',stencil:{enabled:false},needAlphaBlendingForMesh:()=>false};
  const sub={effect:{slope,isReady:()=>true},getMaterial:()=>material};
  const mesh={isVisible:true,subMeshes:[sub],isDisposed:()=>false,
   geometry:{getVertexBuffers:()=>({}),getIndexBuffer:()=>({})},
   getWorldMatrix:()=>({determinant:()=>1}),lightSources:[]};
  entries.set(object,{mesh});
 }
 const target=renderPassId=>({renderPassId,samples:1,depthStencilTexture:{format:Constants.TEXTUREFORMAT_DEPTH32_FLOAT},
  getInternalTexture:()=>({format:Constants.TEXTUREFORMAT_RGBA,type:Constants.TEXTURETYPE_HALF_FLOAT})});
 const state={scenery:target(1),frame:target(2),current:target(3),foreground:new WeakSet(),interior:new WeakSet()};
 const api=createFlightPipelines(engine,{dataset},true,enabled);
 await api.prepare(new Set(),entries,state);
 assert.deepEqual([cache.factor,cache.units,engine.currentRenderPassId],[9,10,7]);
 assert.equal(Number(dataset.pipelinesTerrainFailed??0),0);
 assert.equal(Number(dataset.pipelinesTerrainWarm??0),calls.length);
 api.dispose();
 return calls;
}
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m8-pipeline-');
try{
 for(const rev of ['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','47449b1','83494d8','f1b2437','working']){
  const source='src/rendering/babylon/flight-pipelines.js';
  const file=rev==='working'?resolve(source):resolve(dir,rev+'.mjs');
  if(rev!=='working')writeFileSync(file,execFileSync('git',['show',rev+':'+source]));
  const {createFlightPipelines}=await import(pathToFileURL(file));
  assert.deepEqual(await verify(createFlightPipelines,false),[]);
  const calls=await verify(createFlightPipelines);
  console.log(rev,JSON.stringify(calls));
  assert.deepEqual(calls,rev==='working'?[[true,3,4,1,1],[false,2.5,3,1,1],[false,1.5,2,1,1],[false,1,2,1,1]]:[]);
 }
}finally{rmSync(dir,{recursive:true,force:true});}
