import {createKernel} from '../../wasm/kernel.js';
export const vegetationKernel=createKernel(new URL('../../wasm/vegetation.wasm',import.meta.url));

export function candidates(start,end,salt,tx,tz,span){
 if(end<=start||end>4096||start<0)return null;
 return vegetationKernel.run(w=>{
  const ptr=w.candidates(start,end,salt,tx,tz,span);
  // Generators interleave across tiles. Snapshot before yielding.
  return new Float64Array(w.memory.buffer,ptr,3*(end-start)).slice();
 });
}

export function crowns(data,width,rank,height,tile){
 if(!(data instanceof Float32Array)||data.length%12||width>256||data.length>12*4096)return null;
 return vegetationKernel.run(w=>{
  const ptr=w.stems(data.length);
  new Float32Array(w.memory.buffer,ptr,data.length).set(data);
  const out=w.crowns(width,rank,height,tile);
  return new Uint8Array(w.memory.buffer,out,width*width).slice();
 });
}
