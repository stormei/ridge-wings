import {createKernel} from '../../wasm/kernel.js';

export const visibilityKernel=createKernel(new URL('../../wasm/visibility.wasm',import.meta.url));
let cache;
// The result is consumed synchronously before another camera is queried.
function query(data,submit){
 if(!data||data.length>6*1024)return null;
 return visibilityKernel.run(w=>{
  const buffer=w.memory.buffer;
  cache??={input:new Float64Array(buffer,w.boxes(),6*1024),
   params:new Float64Array(buffer,w.params(),20),bits:new Uint8Array(buffer,w.bits(),1024)};
  cache.input.set(data);
  submit(w,cache.params,data.length/6);
  return cache.bits;
 });
}
export function cameraBlocks(data,frustum,planes,min,max){
 return query(data,(w,p,n)=>{
  for(let i=0;i<planes;i++){
   const {normal,d}=frustum[i+2];
   p[4*i]=normal.x;p[4*i+1]=normal.y;p[4*i+2]=normal.z;p[4*i+3]=d;
  }
  if(min){p[16]=min.x;p[17]=min.y;p[18]=max.x;p[19]=max.y;}
  w.camera(n,planes,!!min);
 });
}
export function probeBlocks(data,eye,matrix){
 const m=matrix.m;
 if(m[3]||m[7]||m[11]||m[15]!==1)return null;
 return query(data,(w,p,n)=>{
  p.set(matrix.m);
  p[16]=eye.x;p[17]=eye.y;p[18]=eye.z;
  w.probe(n);
 });
}
