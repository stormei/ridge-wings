import {Vector2} from '@babylonjs/core/Maths/math.vector.js';

// Keep the additional print detail within half a mip, including when
// browser zoom pushes the physical device density beyond the 2x limit.
export function printMipBias(scale,deviceScale){
 const requested=Math.min(2,deviceScale);
 return requested>1.5?Math.max(-.5,Math.log2(scale/requested)):0;
}

export function createMeRetina(mode){
 const viewSize=new Vector2();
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
  if(renderer.getPixelRatio()!==ratio){
   const size=renderer.getSize(viewSize);
   renderer.setDrawingBufferSize(size.x,size.y,ratio);
  }
  const label=ratio.toFixed(2);
  if(canvas.dataset.mePanelScale!==label)canvas.dataset.mePanelScale=label;
  return native;
 }
 return {reset,sample,prepare,get enabled(){return enabled;}};
}
