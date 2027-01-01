import {adaptiveHeight} from './terrain-adaptive.js';

// Geographic clipmap holes select resolution. The depth buffer, not a
// screen-space first-writer stencil, must decide which mountain is closest.
export const TERRAIN_DEPTH_STATE={stencilWrite:false,depthTest:true,depthWrite:true};

// During a distant replay jump, the outer photograph can still be at the
// previous position. Cut the distant DEM only under a resident photograph,
// preferring the widest one covering the current eye.
export function horizonCover(rings,x,z){
 for(let i=rings.length-1;i>=0;i--){
  const b=rings[i].bounds;
  if(x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ)return b;
 }
 return rings.at(-1)?.bounds;
}

export function sampleLodSurfaceHeight(lod,x,z,contact=false,slope){
 const {bounds,mesh,segments}=lod;if(!bounds||(!mesh&&!lod.positions))return null;
 const u=(x-bounds.minX)/(bounds.maxX-bounds.minX),v=(z-bounds.minZ)/(bounds.maxZ-bounds.minZ);
 if(u<0||u>1||v<0||v>1)return null;
 const gx=u*segments,gz=v*segments,ix=Math.min(segments-1,Math.floor(gx)),iz=Math.min(segments-1,Math.floor(gz)),fx=gx-ix,fz=gz-iz,row=segments+1;
 const offset=lod.heightOffset??0;
 const a=iz*row+ix,b=a+1,c=a+row,d=c+1;
 const h=contact&&mesh?.geometry.userData?.contactHeights;
 if(h){
  if(fx+fz<=1)return h[a]-offset+(h[b]-h[a])*fx+(h[c]-h[a])*fz;
  return h[d]-offset+(h[c]-h[d])*(1-fx)+(h[b]-h[d])*(1-fz);
 }
 const p=lod.positions??mesh.geometry.attributes.position.array;
 const adaptive=!contact&&!lod.positions&&mesh.geometry.userData?.adaptive;
 if(adaptive){
  const height=adaptiveHeight(adaptive.flags,segments,gx,gz,p,slope);
  if(height!==null)return height-offset;
 }
 if(fx+fz<=1)return p[3*a+1]-offset+(p[3*b+1]-p[3*a+1])*fx+(p[3*c+1]-p[3*a+1])*fz;
 return p[3*d+1]-offset+(p[3*c+1]-p[3*d+1])*(1-fx)+(p[3*b+1]-p[3*d+1])*(1-fz);
}
