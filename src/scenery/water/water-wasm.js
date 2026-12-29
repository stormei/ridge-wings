import {createKernel} from '../../wasm/kernel.js';
export const waterKernel=createKernel(new URL('../../wasm/water.wasm',import.meta.url));

export function distanceField(mask,n,pad,signed){
 return waterKernel.run(w=>{
  const ptr=w.mask(n);
  new Uint8Array(w.memory.buffer,ptr,mask.length).set(mask);
  const out=w.shore(n,pad,signed);
  return new Uint8Array(w.memory.buffer,out,(n-2*pad)**2).slice();
 });
}

export function lakeMesh(points,faces,level,base){
 return waterKernel.run(w=>{
  const ptr=w.allocate(points.length,faces.length);
  const indices=new Uint32Array(w.memory.buffer,w.indices(),faces.length);
  new Float64Array(w.memory.buffer,ptr,points.length).set(points);
  indices.set(faces);
  const xyz=w.mesh(level,base);
  return {positions:new Float32Array(w.memory.buffer,xyz,points.length/2*3).slice(),indices:indices.slice()};
 });
}
