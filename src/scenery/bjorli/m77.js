import {m76For} from './m76.js';

export function m77For(search){
 const params=new URLSearchParams(search);
 return m76For(search)&&(params.get('field77')==='1'||(!params.has('field77')&&(params.get('field78')==='1'||(!params.has('field78')&&params.get('field79')==='1'))));
}
export const m77=m77For(fieldSearch(globalThis.location?.search));

export function comparisonUrl(href){
 const url=new URL(href);
 url.searchParams.set('field77',m77For(url.search)?'0':'1');
 url.searchParams.set('field76','1');
 return url.href;
}

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
// Second-stage adaptation for transitions between sunlit sky and shaded
// cockpit. The existing gaze meter still sets the base level.
export function adaptEye(previous,dt,up,sunDot,direct,cockpit){
 const shade=1-clamp(direct,0,1);
 const panel=clamp((-up-.02)*2.8,0,1);
 const glare=clamp((sunDot-.78)*5,0,1)*(1-shade);
 const target=cockpit?1+.085*panel+.035*shade-.087*glare:1;
 const seconds=target<previous ? .31 : 1.35;
 return previous+(target-previous)*(1-Math.exp(-clamp(dt,0,.16)/seconds));
}

// Wind is in east/north m/s. World +Z is south. Keep phase continuous
// through speed and heading changes, and limit deflection in gusts.
export const fieldWind={x:0,y:0,z:0,w:0};
export function plantWind(state,east,north,dt){
 const speed=Math.hypot(east,north);
 const k=Math.min(.08,1/Math.max(1,speed));
 const step=clamp(dt,0,.15),blend=1-Math.exp(-3.4*step);
 state.x+=(east*k-state.x)*blend;
 state.y+=(-north*k-state.y)*blend;
 state.z=(state.z+step*(1.1+.19*Math.min(speed,20)))%(Math.PI*2);
 state.w=Math.hypot(state.x,state.y);
 return state;
}

// Called once per FPS window. Wait for sustained pressure and recover
// gradually. Do not replace manual vegetation quality or cloud settings.
export function createFieldBudget(){
 let slow=0,fast=0,tier=0;
 return fps=>{
  if(!(fps>0&&Number.isFinite(fps))){slow=fast=0;return tier;}
  slow=fps<37?slow+1:0;
  fast=fps>48?fast+1:0;
  if(slow>=2){tier=Math.min(2,tier+1);slow=0;}
  if(fast>=9){tier=Math.max(0,tier-1);fast=0;}
  return tier;
 };
}

// Keep scenery comparisons separate from the renderer's m77–m79 flags.
export function fieldSearch(search){
 const p=new URLSearchParams(search);
 if(p.get('location')==='bjorli'&&!['field74','field75','field76','field77','field78','field79'].some(key=>p.has(key)))p.set('field79','1');
 return p;
}
