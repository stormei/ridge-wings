import {terrainBlockSize} from './terrain-block-bounds.js';
import {prepareTerrainSurface} from './terrain-morph-kernel.js';

export async function loadTerrainWasm(){
 const response=await fetch(new URL('./terrain.wasm',import.meta.url));
 if(!response.ok)throw Error('Terrain WASM unavailable');
 const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
 return instance.exports;
}

// Only grids identified by the builder have the canonical triangle order.
// A custom index or parent height offset stays on the reference kernel.
function compatible({axes,index,segments:n,baseHeights},parent){
 return Number.isInteger(n)&&n>0&&n<=1024&&!index&&axes?.length===2*(n+1)&&
  baseHeights.length===(n+1)**2&&(!parent||(!parent.heightOffset&&
   Number.isInteger(parent.segments)&&parent.segments>0&&parent.segments<=1024&&
   parent.positions?.length===3*(parent.segments+1)**2));
}

function grid(wasm,{axes,segments:n,baseHeights,bounds:b,focusTreeline},parent){
 const m=parent?.segments??0,c=parent?.bounds??b;
 const ptr=wasm.reserve(n,m,terrainBlockSize);
 // reserve may grow linear memory. Never retain views between calls or
 // transfer the worker's memory to the renderer.
 const {buffer}=wasm.memory;
 const input=new Float32Array(buffer,ptr,axes.length+baseHeights.length+(parent?.positions.length??0));
 input.set(axes);
 input.set(baseHeights,axes.length);
 if(parent)input.set(parent.positions,axes.length+baseHeights.length);
 const pos=wasm.prepare(n,m,terrainBlockSize,b.minX,b.maxX,b.minZ,b.maxZ,
  c.minX,c.maxX,c.minZ,c.maxZ,focusTreeline??NaN);
 const length=3*baseHeights.length;
 const box=new Float64Array(buffer,wasm.bounds(),10+6*Math.ceil(n/terrainBlockSize)**2);
 const result={
  positions:new Float32Array(buffer,pos,length).slice(),
  normals:new Float32Array(buffer,wasm.normals(),length).slice(),
  box:{min:Array.from(box.subarray(0,3)),max:Array.from(box.subarray(3,6))},
  sphere:{center:Array.from(box.subarray(6,9)),radius:box[9]}
 };
 if(n>=3*terrainBlockSize)result.blocks=box.slice(10);
 return result;
}

export function prepareWasmChain(wasm,{surfaces,coarse},stats){
 return surfaces.map(surface=>{
  const use=compatible(surface,coarse);
  const result=use?grid(wasm,surface,coarse):prepareTerrainSurface({...surface,coarse});
  if(use)stats.wasmSurfaces++;
  coarse={positions:result.positions,bounds:surface.bounds,segments:surface.segments};
  return result;
 });
}
