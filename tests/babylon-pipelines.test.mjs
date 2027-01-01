import test from 'node:test';
import assert from 'node:assert/strict';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {createFlightPipelines} from '../src/rendering/babylon/flight-pipelines.js';

function fixture(t,enabled=true){
 const references=[],batch=[],seen=[],dataset={};
 const effect={
  name:'airfield',defines:'#define SHADOWPCF0',getAttributesNames:()=>['position'],
  getUniformNames:()=>[],getSamplers:()=>['shadowTexture0'],dispose(){this.disposed=true;}
 };
 const engine={
  currentRenderPassId:7,
  onEndFrameObservable:{add:()=>1,remove:id=>assert.equal(id,1)},
  createEffect(name,options){references.push({name,options});return effect;},
  createRenderPipelineAsync(work){
   batch.push(...work);
   const shared=Promise.resolve();
   return [shared,shared,Promise.resolve()];
  }
 };
 const material={getClassName:()=>'PBRMaterial',stencil:{enabled:false},
  isReadyForSubMesh(){seen.push(engine.currentRenderPassId);return true;},
  needAlphaBlendingForMesh:m=>m.transparent,backFaceCulling:true,cullBackFaces:true,
  alphaMode:Constants.ALPHA_COMBINE,fillMode:Constants.MATERIAL_TriangleFillMode};
 const subMesh={getMaterial:()=>material,effect,materialDefines:{SHADOWPCF0:true}};
 const shadow={depthStencilTexture:{format:Constants.TEXTUREFORMAT_DEPTH32_FLOAT}};
 const near={target:{depthStencilTexture:{name:'near'}}},far={target:{depthStencilTexture:{name:'far'}}};
 material.pluginManager={getPlugin:name=>name==='FlightCloudShadows'?{scenery:{near,far}}:null};
 const mesh={isVisible:true,geometry:{},subMeshes:[subMesh],isDisposed:()=>false,
  getWorldMatrix:()=>({determinant:()=>1}),sideOrientation:Constants.MATERIAL_CounterClockWiseSideOrientation,
  lightSources:[{getShadowGenerator:()=>({getShadowMapForRendering:()=>shadow})}]};
 const parked={},interior={},canopy={material:{userData:{meComposite:true}}};
 const entries=new Map([[parked,{mesh}],[interior,{mesh:{...mesh,transparent:true,getWorldMatrix:()=>({determinant:()=>-1})}}],
  [canopy,{mesh}],[{},{mesh}]]);
 const target=(renderPassId,samples)=>({
  renderPassId,samples,depthStencilTexture:shadow.depthStencilTexture,
  getInternalTexture:()=>({format:Constants.TEXTUREFORMAT_RGBA,type:Constants.TEXTURETYPE_HALF_FLOAT})
 });
 const state={scenery:target(1,1),frame:target(2,4),current:target(3,1),
  foreground:new WeakSet([interior,canopy]),interior:new WeakSet([interior])};
 const pipelines=createFlightPipelines(engine,{dataset},enabled);
 t.after(()=>pipelines.dispose());
 return {state,mesh,prepare:seat=>pipelines.prepare(new Set([parked]),entries,state,seat),engine,seen,batch,shadow,material,effect,references,dataset,pipelines};
}

test('airfield, cockpit and probe preparation uses the actual pass, reverse depth and flipped RTT winding',async t=>{
 const {prepare,engine,seen,batch,shadow,references,dataset}=fixture(t);
 await prepare();
 assert.equal(engine.currentRenderPassId,7);
 assert.deepEqual(seen,[1,2,3]);
 assert.deepEqual(batch.map(p=>p.sampleCount),[1,4,1]);
 assert.deepEqual(batch.map(p=>p.frontFace),[2,1,1]);
 assert.deepEqual(batch.map(p=>p.depthWrite),[true,false,false]);
 assert.deepEqual(batch.map(p=>p.alphaMode),[Constants.ALPHA_DISABLE,Constants.ALPHA_COMBINE,Constants.ALPHA_COMBINE]);
 for(const p of batch){
  assert.equal(p.colorFormat,'rgba16float');
  assert.equal(p.depthStencilFormat,'depth32float');
  assert.equal(p.depthCompare,Constants.GEQUAL);
  assert.equal(p.textures.shadowTexture0,shadow.depthStencilTexture);
  assert.equal(p.textures.sceneryNearDepth.name,'near');
  assert.equal(p.textures.sceneryFarDepth.name,'far');
 }
 assert.equal(references.length,1);
 assert.equal(references[0].options.defines,'#define SHADOWPCF0');
 assert.equal(dataset.pipelinesWarm,'2');
 assert.equal(dataset.pipelinesFailed,'0');
});

test('preparation settles before reporting unique pending jobs and preserves normal draws on errors',async t=>{
 const {prepare,engine,material,seen,dataset}=fixture(t);
 const raf=globalThis.requestAnimationFrame;
 globalThis.requestAnimationFrame=queueMicrotask;
 t.after(()=>{if(raf)globalThis.requestAnimationFrame=raf;else delete globalThis.requestAnimationFrame;});
 let first=true;
 const ready=material.isReadyForSubMesh;
 material.isReadyForSubMesh=()=>{if(first){first=false;return false;}return ready();};
 engine.createRenderPipelineAsync=()=>[Promise.reject(new Error('adapter rejected pipeline')),Promise.resolve()];
 await prepare();
 assert.deepEqual(seen,[2,3,1]);
 assert.equal(engine.currentRenderPassId,7);
 assert.equal(dataset.pipelinesWarm,'1');
 assert.equal(dataset.pipelinesFailed,'1');
 assert.equal(engine.asynchronousPipelineCreation,undefined);
});

test('the A/B switch keeps shader and mesh lifetimes unchanged',async t=>{
 const {prepare,seen,batch,references,dataset}=fixture(t,false);
 await prepare();
 assert.deepEqual(seen,[]);
 assert.deepEqual(batch,[]);
 assert.deepEqual(references,[]);
 assert.equal(dataset.pipelinesWarm,'0');
});

test('a preflight delayed by shader preparation is canceled if the renderer is disposed',async t=>{
 const {prepare,seen,batch,references,pipelines}=fixture(t);
 const done=prepare();
 pipelines.dispose();
 await done;
 assert.deepEqual(seen,[]);
 assert.deepEqual(batch,[]);
 assert.deepEqual(references,[]);
});

test('M81 prepares hidden native seat draws once with cockpit attachments',async t=>{
 const {state,mesh,prepare,seen,dataset,engine,batch}=fixture(t);
 const original=mesh.subMeshes[0];
 const native={...mesh,isVisible:false,subMeshes:[{...original,effect:{...original.effect,
  isReady(){seen.push(engine.currentRenderPassId);return true;}},
  getMaterial:()=>({...original.getMaterial(),isReadyForSubMesh(){assert.fail('changed cockpit light defines');}})}]};
 state.frame.renderList=[native,native,{...mesh,isDisposed:()=>true},{...mesh,geometry:null},{...mesh,hasThinInstances:true}];
 await prepare(false);
 assert.ok(!batch.some(item=>item.mesh===native));
 await prepare(true);
 assert.equal(dataset.pipelinesSeatCandidates,'1');
 assert.equal(batch.filter(item=>item.mesh===native).length,1);
 assert.equal(batch.at(-1).sampleCount,4);
 assert.equal(seen.at(-1),state.frame.renderPassId);
 assert.equal(engine.currentRenderPassId,7);
 assert.equal(native.isVisible,false);
});

test('hidden river layout compiles against landscape depth samplers without joining the draw list',async t=>{
 const {pipelines,state,mesh,material,batch}=fixture(t);
 mesh.isVisible=false;
 mesh.transparent=true;
 material.getClassName=()=>'ShaderMaterial';
 material.sceneryDepth=material.pluginManager.getPlugin('FlightCloudShadows').scenery;
 delete material.pluginManager;
 const entries=[[{userData:{pipelineOnly:true}},{mesh}],[{},{mesh}]];
 await pipelines.prepare(new Set(),entries,state);
 assert.equal(batch.length,1);
 assert.equal(batch[0].textures.sceneryNearDepth.name,'near');
 assert.equal(batch[0].textures.sceneryFarDepth.name,'far');
 assert.equal(batch[0].sampleCount,1);
 assert.equal(batch[0].depthWrite,false);
 assert.equal(mesh.isVisible,false);
});

test('preflight holds each blend mode through descriptor creation and restores engine state',async t=>{
 const {engine,prepare,dataset}=fixture(t);
 let alpha=Constants.ALPHA_ADD,depth=false;
 const modes=[];
 Object.assign(engine,{
  getAlphaMode:()=>alpha,getDepthWrite:()=>depth,
  setAlphaMode(mode){alpha=mode;},setDepthWrite(value){depth=value;},
  createRenderPipelineAsync(entries){
   modes.push([alpha,...entries.map(e=>e.alphaMode)]);
   depth=true;
   return [];
  }
 });
 await prepare();
 const combine=Constants.ALPHA_COMBINE,opaque=Constants.ALPHA_DISABLE;
 assert.deepEqual(modes,[[opaque,opaque],[combine,combine,combine]]);
 assert.equal(alpha,Constants.ALPHA_ADD);
 assert.equal(depth,false);
 assert.equal(dataset.pipelinesFailed,'0');
});
