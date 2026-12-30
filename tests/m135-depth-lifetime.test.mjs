import test from 'node:test';
import assert from 'node:assert/strict';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {WebGPURenderTargetWrapper} from '@babylonjs/core/Engines/WebGPU/webgpuRenderTargetWrapper.js';
import {Observable} from '@babylonjs/core/Misc/observable.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createFlightRenderGraph} from '../src/rendering/babylon/flight-render-graph.js';
import {depthHistory} from '../src/rendering/babylon/scenery-depth.js';

// Real Babylon shareDepth and dispose, with counted CPU stand-ins for the
// underlying device allocations. Every test verifies the final references.
function fixture(t,webgpu=true){
 const resources=[];
 const engine={isWebGPU:webgpu,_releaseRenderTargetWrapper(){},
  createDepthStencilTexture(size,{depthTextureFormat:format}){
   const texture={...size,format,refs:1,_hardwareTexture:{view:{}},
    incrementReferences(){this.refs++;},dispose(){assert.ok(--this.refs>=0);}};
   resources.push(texture);
   return texture;
  }};
 const canvas={dataset:{}},scene={customRenderTargets:[],getEngine:()=>engine};
 const graph=createFlightRenderGraph(scene,canvas);
 function target(){
  const t={refreshRate:1,onAfterUnbindObservable:new Observable(),samples:1,renderPassId:7,
   get depthStencilTexture(){return this.renderTarget.depthStencilTexture;},
   resize(width=1280,height=800){
    this.renderTarget?.dispose();
    this.renderTarget=new WebGPURenderTargetWrapper(false,false,{width,height},engine);
    this.renderTarget.createDepthStencilTexture(0,false,false,1,Constants.TEXTUREFORMAT_DEPTH32_FLOAT);
   }};
  t.resize();
  return t;
 }
 const eye=target(),land=target();
 graph.registerEyeDepth(eye,land);
 t.after(()=>{
  graph.release();
  land.renderTarget.dispose();
  eye.renderTarget.dispose();
  for(const texture of resources)assert.equal(texture.refs,0);
 });
 function submit({landscape=true,cockpit=true,complete=true}={}){
  if(landscape)graph.enqueue(land,'landscape');
  if(cockpit)graph.enqueue(eye,'eyeDepth');
  try{
   graph.bind();
   if(cockpit&&landscape)assert.deepEqual(scene.customRenderTargets,[eye,land]);
   if(landscape&&complete)land.onAfterUnbindObservable.notifyObservers(land);
  }finally{graph.release();}
  assert.deepEqual(scene.customRenderTargets,[]);
 }
 return {eye,land,graph,canvas,submit};
}

test('a matched cockpit pair reuses one attachment and the published landscape depth survives',t=>{
 const {eye,land,graph,submit,canvas}=fixture(t);
 const initial=land.depthStencilTexture,privateDepth=eye.depthStencilTexture;
 submit();submit();
 assert.equal(privateDepth.refs,0);
 assert.equal(eye.depthStencilTexture,initial);
 assert.equal(initial.refs,2);
 assert.equal(graph.stats.depthAliases,1);
 assert.equal(JSON.parse(canvas.dataset.renderGraph).sharedDepthBytes,4096000);
 submit({cockpit:false});
 assert.equal(JSON.parse(canvas.dataset.renderGraph).sharedDepthBytes,0);
 submit();
 assert.equal(graph.stats.depthAliases,1);
 assert.equal(graph.stats.depthRecoveries,0);
});

test('resize and rebuilt targets recheck depth identity and exclude scaled scenery',t=>{
 const {eye,land,graph,submit}=fixture(t);
 submit();
 const previous=land.depthStencilTexture;
 land.resize(960,600);
 submit();
 assert.equal(graph.stats.sharedDepthBytes,0);
 assert.equal(previous.refs,1);
 assert.notEqual(eye.depthStencilTexture,land.depthStencilTexture);
 eye.resize(960,600);
 assert.equal(previous.refs,0);
 submit();
 assert.equal(graph.stats.sharedDepthBytes,960*600*4);
 const before=eye.depthStencilTexture;
 land.resize();
 eye.resize();
 submit();
 assert.equal(before.refs,0);
 assert.equal(eye.depthStencilTexture,land.depthStencilTexture);
 assert.equal(graph.stats.depthAliases,3);
});

test('an absent or cached landscape cannot be overwritten by a later eye pass',t=>{
 const {eye,land,submit}=fixture(t);
 const published=land.depthStencilTexture;
 submit();
 submit({landscape:false});
 assert.equal(published.refs,1);
 assert.notEqual(eye.depthStencilTexture,published);
 submit();
 land.refreshRate=0;
 submit();
 assert.notEqual(eye.depthStencilTexture,published);
 land.refreshRate=1;
 submit();
 land.skipInitialClear=true;
 submit();
 assert.notEqual(eye.depthStencilTexture,published);
 assert.equal(land.depthStencilTexture,published);
});

test('an aborted landscape invalidates visibility history before the next depth reduction',t=>{
 const {eye,land,submit,graph}=fixture(t);
 const projection=Matrix.FromValues(1,0,0,0,0,2,0,0,0,0,.000001,-1,0,0,.1,0);
 land.activeCamera={position:new Vector3(),projection,view:Matrix.Identity()};
 const prepare=depthHistory(),data=new Float32Array(44);
 const history=frame=>prepare(land,projection,frame,1,data);
 assert.equal(history(1),false);
 submit();
 assert.equal(history(2),true);
 submit({complete:false});
 assert.equal(graph.stats.depthRecoveries,1);
 assert.notEqual(eye.depthStencilTexture,land.depthStencilTexture);
 assert.equal(history(3),false);
 submit();
 assert.equal(history(4),true);
});

test('non-WebGPU scenes and incompatible attachments retain independent depth',t=>{
 const legacy=fixture(t,false);
 legacy.submit();
 assert.notEqual(legacy.eye.depthStencilTexture,legacy.land.depthStencilTexture);
 const {eye,land,submit}=fixture(t);
 eye.renderTarget._samples=4;
 submit();
 assert.notEqual(eye.depthStencilTexture,land.depthStencilTexture);
 eye.renderTarget._samples=1;
 eye.depthStencilTexture.format=Constants.TEXTUREFORMAT_DEPTH24;
 submit();
 assert.notEqual(eye.depthStencilTexture,land.depthStencilTexture);
});
