import {expandAxes,gridSurface} from './terrain-grid-surface.js';
import {gridIndices} from './terrain-grid-indices.js';
import {BufferGeometry,BufferAttribute,MathUtils} from 'three';
import {sampleLodSurfaceHeight} from './terrain-clipmap.js';

// Only opaque terrain-grid layouts opt in. Cut-outs and custom meshes
// continue to carry their own index buffer.
const layouts=new Map();
function regularIndices(segments){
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
 const p=new BufferAttribute(positions,3);
 const parent=coarse?{...coarse,mesh:{geometry:{attributes:{position:new BufferAttribute(coarse.positions,3)}}}}:null;
 const span=Math.min(bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ),band=Math.min(900,Math.max(80,span*.055));
 for(let i=0;i<p.count;i++){
  let height=baseHeights[i];
  if(parent){const x=p.getX(i),z=p.getZ(i),edge=Math.min(x-bounds.minX,bounds.maxX-x,z-bounds.minZ,bounds.maxZ-z);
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
  p.setY(i,height);
 }
 if(!index)return gridSurface(positions,regularIndices(segments));
 const geometry=new BufferGeometry();
 geometry.setAttribute('position',p);
 geometry.setIndex(new BufferAttribute(index,1));
 geometry.computeBoundingBox();const box={min:geometry.boundingBox.min.toArray(),max:geometry.boundingBox.max.toArray()};
 geometry.computeVertexNormals();geometry.computeBoundingSphere();
 return {positions:p.array,normals:geometry.attributes.normal.array,box,sphere:{center:geometry.boundingSphere.center.toArray(),radius:geometry.boundingSphere.radius}};
}
export function prepareTerrainChain({surfaces,coarse}){
 return surfaces.map(surface=>{const result=prepareTerrainSurface({...surface,coarse});coarse={positions:result.positions,bounds:surface.bounds,segments:surface.segments};return result;});
}
