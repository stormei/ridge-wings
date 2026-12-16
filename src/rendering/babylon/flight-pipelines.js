import {Constants} from '@babylonjs/core/Engines/constants.js';
import {WebGPUCacheRenderPipeline} from '@babylonjs/core/Engines/WebGPU/webgpuCacheRenderPipeline.js';
import {WebGPUTextureHelper} from '@babylonjs/core/Engines/WebGPU/webgpuTextureHelper.js';

// The WebGPU cache key includes the effect ID, vertex layout, attachment formats,
// sample count, winding, depth/blend state and which samplers read depth.
function attachment(texture){
 return WebGPUTextureHelper.GetWebGPUTextureFormat(texture.type,texture.format);
}

function pass(target){
 return {
  renderPassId:target.renderPassId,
  colorFormat:attachment(target.getInternalTexture()),
  depthStencilFormat:attachment(target.depthStencilTexture),
  sampleCount:target.samples
 };
}

function pipeline(mesh,subMesh,material,target){
 const blend=material.needAlphaBlendingForMesh(mesh);
 // Our flight RTTs are Y-flipped. A reflected world transform changes the
 // winding independently, just as it does in Babylon's Mesh.render.
 const clockwise=(material.sideOrientation??mesh.sideOrientation)===Constants.MATERIAL_ClockWiseSideOrientation;
 const mirrored=mesh.getWorldMatrix().determinant()<0;
 const textures={};
 const scenery=material.pluginManager?.getPlugin('FlightCloudShadows')?.scenery;
 if(scenery){
  textures.sceneryNearDepth=scenery.near.target.depthStencilTexture;
  textures.sceneryFarDepth=scenery.far.target.depthStencilTexture;
 }
 const defines=subMesh.materialDefines;
 for(let i=0;i<mesh.lightSources.length;i++){
  if(!defines?.['SHADOWPCF'+i]&&!defines?.['SHADOWPCSS'+i])continue;
  const shadow=mesh.lightSources[i].getShadowGenerator()?.getShadowMapForRendering();
  if(shadow?.depthStencilTexture)textures['shadowTexture'+i]=shadow.depthStencilTexture;
 }
 return {
  effect:subMesh.effect,mesh,subMesh,textures,
  sampleCount:target.sampleCount,colorFormat:target.colorFormat,depthStencilFormat:target.depthStencilFormat,
  fillMode:material.fillMode,frontFace:clockwise!==mirrored?1:2,
  cullEnabled:material.backFaceCulling,cullFace:material.cullBackFaces?1:2,
  depthCompare:material.depthFunction||Constants.GEQUAL,
  depthWrite:!material.disableDepthWrite&&(!blend||!!material.forceDepthWrite),
  writeMask:material.disableColorWrite?0:15,alphaMode:blend?material.alphaMode:Constants.ALPHA_DISABLE
 };
}

// Request the actual per-pass effects. A generic forceCompilation on a dummy
// submesh would lose multi-material slots and the shadow texture bindings.
function collect(engine,work,batch){
 const saved=engine.currentRenderPassId;
 let pending=0;
 try{
  for(const item of work){
   const {mesh,subMesh,target}=item;
   if(mesh.isDisposed()||!mesh.geometry)continue;
   engine.currentRenderPassId=target.renderPassId;
   const m=subMesh.getMaterial(false);
   // Offset surfaces, instanced vertex streams and custom materials retain
   // their ordinary first draw. The prewarm API cannot express every state.
   if(m?.getClassName()!=='PBRMaterial'||m.zOffset||m.zOffsetUnits||m.stencil.enabled)continue;
   if(!m.isReadyForSubMesh(mesh,subMesh,false)){
    work[pending++]=item;
    continue;
   }
   batch.push(pipeline(mesh,subMesh,m,target));
  }
 }finally{
  engine.currentRenderPassId=saved;
 }
 work.length=pending;
}

export function createFlightPipelines(engine,canvas,enabled=new URLSearchParams(globalThis.location?.search).get('prewarm')!=='0'){
 const data=canvas.dataset;
 let sync=0,disposed=false;
 const retained=new Set();
 data.pipelinesSync=data.pipelinesWarm=data.pipelinesFailed=data.pipelinesRetained='0';
 const observer=engine.onEndFrameObservable.add(()=>{
  // Babylon counts synchronous creations separately from async cache fills.
  const count=WebGPUCacheRenderPipeline.NumPipelineCreationLastFrame;
  if(count)data.pipelinesSync=String(sync+=count);
 });

 async function prepare(airfield,entries,state){
  if(!enabled||!state?.scenery||!state.frame||!engine.createRenderPipelineAsync)return;
  // Finish the preflight frame and unbind its targets before touching the cache.
  await Promise.resolve();
  if(disposed)return;
  try{
   const landscape=pass(state.scenery),cockpit=pass(state.frame),probe=pass(state.current);
   const work=[];
   for(const [object,{mesh}] of entries){
    if(!mesh.isVisible||mesh.hasThinInstances)continue;
    const part=object.batchSource??object;
    const parked=airfield.has(object);
    if(!parked&&(!state.foreground.has(part)||part.material?.userData?.meComposite))continue;
    for(const subMesh of mesh.subMeshes){
     work.push({mesh,subMesh,target:parked?landscape:cockpit});
     if(!parked&&state.interior.has(part))work.push({mesh,subMesh,target:probe});
    }
   }
   const batch=[];
   // The first dispatch can start loading shader sources. Revisit only
   // unresolved entries and leave slow or unavailable assets to normal draws.
   for(let i=0;i<6&&work.length;i++){
    if(i)await new Promise(requestAnimationFrame);
    if(disposed)return;
    collect(engine,work,batch);
   }
   if(!batch.length)return;
   for(const {effect} of batch){
    if(retained.has(effect))continue;
    // A parked mesh is evicted after 180 unseen frames. Hold a single cached
    // effect reference per program so recreating that mesh reuses its ID
    // without keeping the geometry, bind groups or instance data alive.
    const reference=engine.createEffect(effect.name,{
     attributes:effect.getAttributesNames(),uniformsNames:effect.getUniformNames(),
     samplers:effect.getSamplers(),defines:effect.defines,shaderLanguage:effect.shaderLanguage
    },engine);
    if(reference===effect)retained.add(reference);
    else reference.dispose();
   }
   data.pipelinesRetained=String(retained.size);
   // Identical requests share one promise. Cache hits return no promise.
   const tasks=new Set(engine.createRenderPipelineAsync(batch));
   const results=await Promise.allSettled(tasks);
   if(disposed)return;
   const failed=results.filter(item=>item.status==='rejected').length;
   data.pipelinesWarm=String(results.length-failed);
   data.pipelinesFailed=String(failed);
  }catch(error){
   data.pipelinesFailed='1';
   console.warn('Preflight pipeline preparation unavailable. Using normal rendering.',error);
  }
 }
 return {prepare,dispose(){
  disposed=true;
  engine.onEndFrameObservable.remove(observer);
  for(const effect of retained)effect.dispose();
  retained.clear();
 }};
}
