import {TerrainStreamAttribute as Stream,publishNormalsAndBounds} from '../terrain/terrain-surface.js';
import {gridSurface} from '../terrain/terrain-grid-surface.js';

// CPU-only stream construction is shared with the subdivision worker.
// The fourth component of the colour field is wake intensity, not alpha.
export function riverStreams(indices,fields){
 const attributes={};
 for(const [key,values,width] of fields){
  attributes[key]=new Stream(values instanceof Float32Array?values:new Float32Array(values),width);
 }
 const Index=attributes.position.count>65535?Uint32Array:Uint16Array;
 const index=new Stream(ArrayBuffer.isView(indices)?indices:new Index(indices),1);
 const surface={
  attributes,index,userData:{},
  computeVertexNormals(){
   publishNormalsAndBounds(this,gridSurface(attributes.position.array,this.index.array));
  },
  computeBoundingSphere(){
   if(this.userData.terrainBoundsVersion!==attributes.position.version)this.computeVertexNormals();
  },
  dispose(){this.attributes=null;this.index=null;}
 };
 surface.computeVertexNormals();
 return surface;
}

export function reachBox(){
 const min={x:Infinity,y:Infinity,z:Infinity},max={x:-Infinity,y:-Infinity,z:-Infinity};
 return {min,max,
  include(p,i){
   min.x=Math.min(min.x,p.getX(i));max.x=Math.max(max.x,p.getX(i));
   min.y=Math.min(min.y,p.getY(i));max.y=Math.max(max.y,p.getY(i));
   min.z=Math.min(min.z,p.getZ(i));max.z=Math.max(max.z,p.getZ(i));
  },
  distanceToPoint:eye=>distanceToReach({min,max},eye)
 };
}
export function distanceToReach({min,max},p){
 return Math.hypot(Math.max(0,min.x-p.x,p.x-max.x),Math.max(0,min.y-p.y,p.y-max.y),Math.max(0,min.z-p.z,p.z-max.z));
}
export function releaseRiverPart(mesh){
 mesh.removeFromParent();
 mesh.onRelease?.();
 mesh.geometry.dispose();
}
export function riverEye(camera,eye){
 camera.updateWorldMatrix(true,false);
 const m=camera.matrixWorld.elements;
 eye.set(m[12],m[13],m[14]);
}
