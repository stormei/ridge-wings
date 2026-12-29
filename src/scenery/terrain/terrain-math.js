export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const lerp=(a,b,t)=>(1-t)*a+t*b;
export function smoothstep(x,lo,hi){
 if(x<=lo)return 0;
 if(x>=hi)return 1;
 const t=(x-lo)/(hi-lo);
 return t*t*(3-2*t);
}
