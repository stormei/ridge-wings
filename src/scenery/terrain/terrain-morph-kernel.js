import {expandAxes,gridSurface} from './terrain-grid-surface.js';
import {gridIndices} from './terrain-grid-indices.js';
import * as MathUtils from './terrain-math.js';
import {sampleLodSurfaceHeight} from './terrain-clipmap.js';

// Only opaque terrain-grid layouts opt in. Cut-outs and custom meshes
// continue to carry their own index buffer.
const layouts=new Map();
export function regularIndices(segments){
 if(layouts.has(segments))return layouts.get(segments);
 const index=gridIndices(segments);
 if(layouts.size>=8)layouts.delete(layouts.keys().next().value);
 layouts.set(segments,index);
 return index;
}

// Used by the worker and regression tests. Keep Three's normal accumulation
// order and Float32 stores, including the exact triangle-edge interpolation.
export function prepareTerrainSurface({positions,axes,index,segments,baseHeights,bounds,coarse,focusTreeline}){
 if(axes)positions=expandAxes(axes,segments);
 const parent=coarse;
 const span=Math.min(bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ),band=Math.min(900,Math.max(80,span*.055));
 for(let i=0;i<baseHeights.length;i++){
  let height=baseHeights[i];
  if(parent){const x=positions[3*i],z=positions[3*i+2],edge=Math.min(x-bounds.minX,bounds.maxX-x,z-bounds.minZ,bounds.maxZ-z);
   if(edge<band||focusTreeline!==undefined){
    const h=sampleLodSurfaceHeight(parent,x,z);
    if(h!==null){
     // Keep inset vertices on the triangles supporting trees and roads.
     // Ease back to the finer DEM over 160 vertical metres of alpine heath.
     const detail=focusTreeline===undefined?1:MathUtils.smoothstep(Math.min(h,height),focusTreeline,focusTreeline+160);
     const q=MathUtils.clamp(edge/band,0,1);
     height=MathUtils.lerp(height,h,1-q*q*(3-2*q)*detail);
    }
   }
  }
  positions[3*i+1]=height;
 }
 return gridSurface(positions,index??regularIndices(segments));
}
export function prepareTerrainChain({surfaces,coarse}){
 return surfaces.map(surface=>{const result=prepareTerrainSurface({...surface,coarse});coarse={positions:result.positions,bounds:surface.bounds,segments:surface.segments};return result;});
}
