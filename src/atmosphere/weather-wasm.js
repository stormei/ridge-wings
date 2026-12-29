import {createKernel} from '../wasm/kernel.js';
export const weatherKernel=createKernel(new URL('../wasm/weather.wasm',import.meta.url),{
 air:{sin:Math.sin,cos:Math.cos,exp:Math.exp,expm1:Math.expm1}
});

export function equilibrate(time,target,capacity,ground,top,base,preset,variation,scale,profile){
 if(!preset||!Number.isFinite(time)||Math.abs(time)>1e12)return null;
 return weatherKernel.run(w=>{
  const {surface,speed,veer,upper,drift}=preset;
  const ptr=w.spin(time,target,capacity,ground,top,base??Infinity,variation,scale,
   profile.charge/variation,profile.envelope,profile.limit,surface,speed,veer,upper,drift?.x??0,drift?.z??0,!!drift);
  const a=new Float64Array(w.memory.buffer,ptr);
  const cloudAt=i=>({amount:a[i],x:a[i+1],z:a[i+2],top:a[i+3],depth:a[i+4],supply:a[i+5]});
  const cloud=cloudAt(5),parcels=[];
  cloud.previous=cloudAt(11);
  for(let i=17;i<17+a[4]*10;i+=10)parcels.push({
   id:a[i],x:a[i+1],y:a[i+2],z:a[i+3],ground,top,envelope:profile.envelope,
   age:a[i+4],strength:a[i+5],dilution:a[i+6],vx:a[i+7],vy:a[i+8],vz:a[i+9]
  });
  return {time:a[0],heat:a[1],charge:a[2],serial:a[3],parcels,cloud};
 });
}
