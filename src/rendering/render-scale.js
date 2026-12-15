// Called once per FPS measurement window. Favor a steady picture over chasing
// 60 FPS with a resize every few seconds (which resets temporal cloud history).
export function createRenderScaleController(){
 let slowSince=null,fastSince=null,criticalSince=null,lastChange=-Infinity;
 let previousScale=null,lastUp=-Infinity,ceiling=Infinity,ceilingUntil=0;
 const reset=()=>{slowSince=fastSince=criticalSince=null};
 return {update({fps,scale,min,max,now,targetFps=48}){
  min=Math.min(min,max);
  if(!Number.isFinite(fps)||fps<=0){reset();return scale}
  if(previousScale!==null&&Math.abs(scale-previousScale)>.001){reset();lastChange=now}
  previousScale=scale;
  if(now>=ceilingUntil)ceiling=Infinity;
  slowSince=fps<targetFps?(slowSince??now):null;
  criticalSince=fps<30?(criticalSince??now):null;
  fastSince=fps>59?(fastSince??now):null;
  let next=scale;
  const critical=criticalSince!==null&&now-criticalSince>=1000;
  if((critical||slowSince!==null&&now-slowSince>=4000)&&now-lastChange>=(critical?2000:8000)){
   next=Math.max(min,Math.round((scale-.1)*100)/100);
   if(next<scale&&now-lastUp<30000){ceiling=next;ceilingUntil=now+120000}
  }else if(fastSince!==null&&now-fastSince>=20000&&now-lastChange>=30000){
   next=Math.min(max,ceiling,Math.round((scale+.05)*100)/100);
   next=Math.max(scale,next);
   if(next>scale)lastUp=now;
  }
  if(next!==scale){lastChange=now;previousScale=next;reset()}
  return next;
 }};
}
