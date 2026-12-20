// Logical RGBA8 equivalents for the Babylon texture cache, not device VRAM.
// Excludes transient allocations, padding, MSAA and non-Babylon textures.
export function rgba8EstimateBytes(textures){
 let bytes=0;
 for(const t of new Set(textures)){
  let {width:w,height:h}=t;
  if(!(w>0&&h>0))continue;
  let layers=(t.isCube?6:1)*Math.max(1,t.depth||1);
  for(;;){
   bytes+=w*h*layers*4;
   if(!t.generateMipMaps||(w===1&&h===1&&(!t.is3D||layers===1)))break;
   w=Math.max(1,w>>1);
   h=Math.max(1,h>>1);
   if(t.is3D)layers=Math.max(1,layers>>1);
  }
 }
 return bytes;
}

const display=n=>Number.isFinite(n)?n.toFixed(1):'n/a';

export function createFoundationDiagnostics(canvas,scene,engine,mode){
 if(mode!=='1'&&mode!=='overlay')return null;
 const data=canvas.dataset;
 const panel=mode==='overlay'?document.createElement('output'):null;
 if(panel){
  panel.style.cssText='position:fixed;right:12px;top:12px;pointer-events:none;z-index:20000;background:#071c2eee;color:white;padding:12px;font:12px monospace;white-space:pre';
  document.body.append(panel);
 }
 let shaderStarts=engine.onBeforeShaderCompilationObservable?0:null,meshesRemoved=0,texturesRemoved=0,sevenRingsMs=null;
 const observers=[
  engine.onBeforeShaderCompilationObservable?.add(()=>shaderStarts++),
  scene.onMeshRemovedObservable.add(()=>meshesRemoved++),
  scene.onTextureRemovedObservable.add(()=>texturesRemoved++)
 ];
 function sample(frame,info,bindGroups,hiddenAirfieldMeshes,airfieldClusters){
  // Navigation to first render with all seven Bjorli photographic levels.
  if(sevenRingsMs===null&&data.terrainLods?.split(',').length===7)sevenRingsMs=performance.now();
  if(frame!==1&&frame%30)return;
  const performanceWindow=JSON.parse(data.flightPerformance||'null');
  const textures=engine.getLoadedTexturesCache();
  const snapshot={
   frame,bindGroups,drawCalls:info.render.calls,activeIndices:scene.getActiveIndices(),triangleEquivalents:info.render.triangles,
   activeMeshes:scene.getActiveMeshes().length,textures:scene.textures.length,
   cachedTextures:textures.length,rgba8EstimateBytes:rgba8EstimateBytes(textures),
   heapBytes:performance.memory?.usedJSHeapSize??null,
   shaderStarts,meshesRemoved,texturesRemoved,sevenRingsMs,hiddenAirfieldMeshes,airfieldClusters,
   terrainTileSlots:data.terrainTileSlots===undefined?null:Number(data.terrainTileSlots),
   gpuMs:data.flightGpuTiming==='available'?Number(data.flightGpuMs):null,
   physicsWeatherMs:performanceWindow?.stages?.['physics + weather']??null
  };
  data.foundation=JSON.stringify(snapshot);
  if(panel)panel.textContent=[
   'BJORLI  /  WEBGPU',
   'Draws '+snapshot.drawCalls+'   active meshes '+snapshot.activeMeshes+'   triangle equiv. '+snapshot.triangleEquivalents,
   'Textures '+snapshot.textures+'   cache RGBA8 estimate '+display(snapshot.rgba8EstimateBytes/1048576)+' MiB',
   'Mesh / texture removals '+meshesRemoved+' / '+texturesRemoved+'   shader starts '+(shaderStarts??'n/a'),
   'Tile slots '+(snapshot.terrainTileSlots??'n/a')+'   seven rings '+display(sevenRingsMs)+' ms',
   'GPU '+display(snapshot.gpuMs)+' ms   physics + weather '+display(snapshot.physicsWeatherMs)+' ms'
  ].join('\n');
 }
 return {sample,dispose(){
  for(const observer of observers)observer?.remove(true);
  panel?.remove();
  delete data.foundation;
 }};
}
