// Geographic clipmap holes select resolution. The depth buffer, not a
// screen-space first-writer stencil, must decide which mountain is closest.
export const TERRAIN_DEPTH_STATE={stencilWrite:false,depthTest:true,depthWrite:true};

export function sampleLodSurfaceHeight(lod,x,z){
 const {bounds,mesh,segments}=lod;if(!bounds||!mesh)return null;
 const u=(x-bounds.minX)/(bounds.maxX-bounds.minX),v=(z-bounds.minZ)/(bounds.maxZ-bounds.minZ);
 if(u<0||u>1||v<0||v>1)return null;
 const gx=u*segments,gz=v*segments,ix=Math.min(segments-1,Math.floor(gx)),iz=Math.min(segments-1,Math.floor(gz)),fx=gx-ix,fz=gz-iz,row=segments+1;
 const p=mesh.geometry.attributes.position,a=iz*row+ix,b=a+1,c=a+row,d=c+1;
 if(fx+fz<=1)return p.getY(a)+(p.getY(b)-p.getY(a))*fx+(p.getY(c)-p.getY(a))*fz;
 return p.getY(d)+(p.getY(c)-p.getY(d))*(1-fx)+(p.getY(b)-p.getY(d))*(1-fz);
}
