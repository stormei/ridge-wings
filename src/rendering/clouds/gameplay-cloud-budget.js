import {createRenderScaleController} from '../render-scale.js';

export function gameplayCloudResolution(quality){
 return quality==='low'?.34:quality==='cinematic'?.92:quality==='high'?.68:.5;
}

// Reuse gameplay's sustained-load / slow-recovery policy, not the showcase's
// 30 fps budget. Scale only cloud pixels before sacrificing cockpit clarity.
export function createGameplayCloudBudget({minFactor=.65,maxResolution=Infinity,minResolution=.28}={}){
 let controller=createRenderScaleController(),factor=1,key='',changedAt=-Infinity;
 return {update({fps,now,quality,enabled}){
  const nextKey=`${quality}:${enabled}`;
  if(nextKey!==key){key=nextKey;factor=1;changedAt=now;controller=createRenderScaleController();}
  const base=Math.min(gameplayCloudResolution(quality),maxResolution),minimum=Math.max(minFactor,minResolution/base);
  if(enabled){
   const next=controller.update({fps,now,scale:factor,min:minimum,max:1});
   if(next!==factor){factor=next;changedAt=now;}
  }
  return {resolution:base*factor,
   blockGlobalReduction:enabled&&(factor>minimum+.001||now-changedAt<4000)};
 }};
}
