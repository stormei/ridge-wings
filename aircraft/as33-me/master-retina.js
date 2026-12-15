import {ShaderChunk,Vector2} from 'three';

// The world composer owns its existing adaptive resolution. Only the final
// drawing buffer and the foreground MSAA target follow the panel density.
export function createMeRetina(mode){
 // At lower density the four temporal samples already cover a pixel.
 // Let them see finer print, with a half-mip limit to avoid shimmering.
 const printBias={value:0},viewSize=new Vector2();
 function bindPrint(model){
  const bound=new Set();
  model.traverse(mesh=>{
   const m=mesh.material;
   if(!mesh.isMesh||!m?.map||!m.name.startsWith('R2 | Print ')||bound.has(m))return;
   bound.add(m);
   const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
   m.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.uniforms.uMePrintBias=printBias;
    // The mechanical dials use displaced UVs for the glass meniscus.
    // Preserve those UVs and leave the daylight, carbon and AO maps alone.
    shader.fragmentShader='uniform float uMePrintBias;\n'+shader.fragmentShader
     .replace('#include <map_fragment>',ShaderChunk.map_fragment)
     .replace('texture2D( map, vMapUv )','texture2D( map, vMapUv, uMePrintBias )')
     .replace('texture2D(map,vMapUv+axis*(.0028*rr))','texture2D(map,vMapUv+axis*(.0028*rr),uMePrintBias)');
   };
   m.customProgramCacheKey=()=>key+'-me-retina-print';
   m.needsUpdate=true;
  });
 }
 const forced=mode==='1';
 let enabled=forced,stable=0,retryAt=0,settleUntil=0;
 function reset(){
  enabled=forced;
  stable=0;
 }
 function sample(fps,now,worldAtMax){
  if(forced||mode==='0')return false;
  if(now<settleUntil)return true;
  if(enabled){
   if(fps>=58&&worldAtMax)return false;
   // Give the regular cloud and world budgets a fresh measurement after
   // stepping down. Avoid repeatedly reallocating targets near the limit.
   reset();
   retryAt=now+45000;
   settleUntil=now+1200;
   return true;
  }
  stable=now>=retryAt&&worldAtMax&&fps>=59?stable+1:0;
  if(stable>=3)enabled=true;
  return false;
 }
 function prepare(renderer,worldScale,eligible,dpr){
  if(renderer.xr.isPresenting||renderer.getRenderTarget())return false;
  const canvas=renderer.domElement;
  const requested=Math.min(2,dpr);
  const native=enabled&&eligible&&dpr>1.5&&
   Math.max(canvas.width,canvas.height)*requested/renderer.getPixelRatio()<=renderer.capabilities.maxTextureSize;
  const ratio=native?requested:worldScale;
  printBias.value=eligible&&dpr>1.5&&mode!=='0'?Math.max(-.5,Math.log2(ratio/requested)):0;
  if(renderer.getPixelRatio()!==ratio){
   const size=renderer.getSize(viewSize);
   renderer.setDrawingBufferSize(size.x,size.y,ratio);
  }
  const label=ratio.toFixed(2);
  if(canvas.dataset.mePanelScale!==label)canvas.dataset.mePanelScale=label;
  return native;
 }
 return {reset,sample,prepare,bindPrint,get enabled(){return enabled;}};
}
