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
 const scenery=material.sceneryDepth??material.pluginManager?.getPlugin('FlightCloudShadows')?.scenery;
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

// Babylon 9.40 keeps references to its blend arrays while preparing a
// descriptor. Restoring the previous mode internally can mutate those
// arrays before the descriptor reads them. Hold each group in its own
// mode until the synchronous descriptor build ends. Never await in here.
function warmBatch(engine,batch){
 if(!engine.getAlphaMode||!engine.setAlphaMode)return engine.createRenderPipelineAsync(batch);
 const groups=new Map(),tasks=[];
 for(const entry of batch){
  if(!groups.has(entry.alphaMode))groups.set(entry.alphaMode,[]);
  groups.get(entry.alphaMode).push(entry);
 }
 const mode=engine.getAlphaMode(),depth=engine.getDepthWrite();
 try{
  for(const [alpha,entries] of groups){
   engine.setAlphaMode(alpha,true);
   tasks.push(...engine.createRenderPipelineAsync(entries));
  }
 }finally{
  engine.setAlphaMode(mode,true);
  engine.setDepthWrite(depth);
 }
 return tasks;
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
   if(m?.getClassName()!==(item.shader?'ShaderMaterial':'PBRMaterial')||m.zOffset||m.zOffsetUnits||m.stencil.enabled)continue;
   // The briefing has already switched back to exterior lighting.
   // Re-evaluating seat-only materials here can overwrite their light
   // defines. Only reuse an effect created by the real cockpit pass.
   if(item.seat?!subMesh.effect?.isReady():!m.isReadyForSubMesh(mesh,subMesh,false)){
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

// Only use a real landscape effect from a resident ring with the same slope
// shader. The z12 base lacks the transition plugin and is absent from the plan.
function prepareRings(engine,rings,target,tasks){
 if(!rings.length||!engine.getZOffset||!engine.getZOffsetUnits)return;
 const key=(m,slope)=>[m.polygonOffsetFactor,m.polygonOffsetUnits,slope].join('/');
 const resident=new Set(rings.map(({object})=>key(object.material,!!object.material.userData.elevationNormals)));
 const saved=engine.currentRenderPassId,factor=engine.getZOffset(),units=engine.getZOffsetUnits();
 try{
  engine.currentRenderPassId=target.renderPassId;
  for(const {mesh,object} of rings){
   const plan=object.userData.terrainRingOffsets;
   const slope=!!object.material.userData.elevationNormals;
   if(!plan.some(r=>key(r,r.slope)===key(object.material,slope)))continue;
   if(mesh.isDisposed()||!mesh.geometry||mesh.subMeshes.length!==1)continue;
   const subMesh=mesh.subMeshes[0],m=subMesh.getMaterial(false);
   if(m?.getClassName()!=='PBRMaterial'||m.stencil.enabled||!subMesh.effect?.isReady())continue;
   for(const ring of plan){
    if(ring.slope!==slope||resident.has(key(ring,slope)))continue;
    // Babylon 9.40 takes bias from engine state when building the descriptor
    // synchronously. Its public setters also handle reversed depth.
    engine.setZOffset(ring.polygonOffsetFactor);
    engine.setZOffsetUnits(ring.polygonOffsetUnits);
    for(const task of engine.createRenderPipelineAsync([pipeline(mesh,subMesh,m,target)]))tasks.add(task);
    resident.add(key(ring,slope));
   }
  }
 }finally{
  engine.currentRenderPassId=saved;
  engine.setZOffset(factor);
  engine.setZOffsetUnits(units);
 }
}

export function createFlightPipelines(engine,canvas,enabled=new URLSearchParams(globalThis.location?.search).get('prewarm')!=='0',
 terrainEnabled=new URLSearchParams(globalThis.location?.search).get('terrainPrewarm')!=='0'){
 const data=canvas.dataset;
 let sync=0,disposed=false;
 const retained=new Set();
 data.pipelinesSync=data.pipelinesWarm=data.pipelinesFailed=data.pipelinesRetained='0';
 data.pipelinesTerrainWarm=data.pipelinesTerrainFailed='0';
 const observer=engine.onEndFrameObservable.add(()=>{
  // Babylon counts synchronous creations separately from async cache fills.
  const count=WebGPUCacheRenderPipeline.NumPipelineCreationLastFrame;
  if(count)data.pipelinesSync=String(sync+=count);
 });

 async function prepare(airfield,entries,state,includeSeat=false){
  if(!enabled||!state?.scenery||!state.frame||!engine.createRenderPipelineAsync)return;
  // Finish the preflight frame and unbind its targets before touching the cache.
  await Promise.resolve();
  if(disposed)return;
  try{
   const landscape=pass(state.scenery),cockpit=pass(state.frame),probe=pass(state.current);
   const work=[],rings=[];
   for(const [object,{mesh}] of entries){
    if(object.userData?.pipelineOnly){
     for(const subMesh of mesh.subMeshes)work.push({mesh,subMesh,target:landscape,shader:true});
     continue;
    }
    if(!mesh.isVisible||mesh.hasThinInstances)continue;
    if(terrainEnabled&&object.userData?.terrainRingOffsets)rings.push({mesh,object});
    const part=object.batchSource??object;
    const parked=airfield.has(object);
    if(!parked&&(!state.foreground.has(part)||part.material?.userData?.meComposite))continue;
    for(const subMesh of mesh.subMeshes){
     work.push({mesh,subMesh,target:parked?landscape:cockpit});
     if(!parked&&state.interior.has(part))work.push({mesh,subMesh,target:probe});
    }
   }
   // The last seat render list includes native instruments and packed
   // rigid draws absent from the object registry. Exterior visibility
   // does not describe this pass. Reuse its actual submeshes and layout.
   if(includeSeat){
    const queued=new Set(work.map(item=>item.mesh));
    let count=0;
    for(const mesh of state.frame.renderList??[]){
     if(queued.has(mesh)||mesh.hasThinInstances||mesh.isDisposed()||!mesh.geometry)continue;
     queued.add(mesh);
     for(const subMesh of mesh.subMeshes){
      work.push({mesh,subMesh,target:cockpit,seat:true});
      count++;
     }
    }
    data.pipelinesSeatCandidates=String(count);
   }
   const batch=[];
   // The first dispatch can start loading shader sources. Revisit only
   // unresolved entries and leave slow or unavailable assets to normal draws.
   for(let i=0;i<6&&work.length;i++){
    if(i)await new Promise(requestAnimationFrame);
    if(disposed)return;
    collect(engine,work,batch);
   }
   const terrainTasks=new Set();
   let terrainErrors=0;
   try{prepareRings(engine,rings,landscape,terrainTasks);}
   catch(error){
    terrainErrors++;
    console.warn('Terrain pipeline preparation unavailable. Using normal rendering.',error);
   }
   const terrainReady=Promise.allSettled(terrainTasks).then(results=>{
    if(disposed)return;
    const failed=results.filter(r=>r.status==='rejected').length;
    data.pipelinesTerrainWarm=String(results.length-failed);
    data.pipelinesTerrainFailed=String(failed+terrainErrors);
   });
   if(!batch.length)return terrainReady;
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
   const tasks=new Set(warmBatch(engine,batch));
   const [results]=await Promise.all([Promise.allSettled(tasks),terrainReady]);
   if(disposed)return;
   const failed=results.filter(item=>item.status==='rejected').length;
   data.pipelinesWarm=String(results.length-failed);
   data.pipelinesFailed=String(failed);
  }catch(error){
   data.pipelinesFailed='1';
   console.warn('Preflight pipeline preparation unavailable. Using normal rendering.',error);
  }
 }
 // Warm only the real landscape attachment. Hidden meshes never enter a
 // render list. Apply the same depth bias as the material for the descriptor.
 function prepareArrival(mesh,scenery,output,cameraPass){
  if(!enabled||disposed||!mesh.geometry||mesh.hasThinInstances||!engine.createRenderPipelineAsync)return;
  if(!scenery&&(!output?.texture||!output.depthStencilTexture||cameraPass==null))return;
  const target=scenery?pass(scenery):{
   renderPassId:cameraPass,colorFormat:attachment(output.texture),
   depthStencilFormat:attachment(output.depthStencilTexture),sampleCount:output.samples
  };
  const saved=engine.currentRenderPassId;
  const factor=engine.getZOffset(),units=engine.getZOffsetUnits();
  let pending=false;
  try{
   engine.currentRenderPassId=target.renderPassId;
   for(const sub of mesh.subMeshes){
    const m=sub.getMaterial(false);
    if(m?.getClassName()!=='PBRMaterial'||m.stencil.enabled)continue;
    if(!m.isReadyForSubMesh(mesh,sub,false)){pending=true;continue;}
    engine.setZOffset(m.zOffset);
    engine.setZOffsetUnits(m.zOffsetUnits);
    for(const task of warmBatch(engine,[pipeline(mesh,sub,m,target)])){
     task.catch(()=>{if(!disposed)data.pipelinesFailed=String(Number(data.pipelinesFailed)+1);});
    }
   }
  }finally{
   engine.currentRenderPassId=saved;
   engine.setZOffset(factor);
   engine.setZOffsetUnits(units);
  }
  return pending;
 }
 return {prepare,prepareArrival,dispose(){
  disposed=true;
  engine.onEndFrameObservable.remove(observer);
  for(const effect of retained)effect.dispose();
  retained.clear();
 }};
}
