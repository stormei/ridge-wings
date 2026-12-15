import * as THREE from 'three';

// Original repair/seal pattern guided by the club's apron photographs.
// Generated once: one small texture, no decals, extra meshes or per-frame work.
export function createApronWearPixels(size=512){
 let seed=57129;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const grid=Array.from({length:81},random),seams=[],repairs=[];
 for(let i=0;i<36;i++){const x=random()*70,z=random()*56;seams.push([x,z,x+(random()-.5)*24,z+(random()-.5)*24]);}
 for(let i=0;i<7;i++)repairs.push([random()*70,random()*56,2+random()*5,1+random()*4]);
 const pixels=new Uint8Array(size*size*4),smooth=t=>t*t*(3-2*t);
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=i/(size-1)*70,z=j/(size-1)*56,gx=x/70*7.999,gz=z/56*7.999,ix=Math.floor(gx),iz=Math.floor(gz),fx=smooth(gx-ix),fz=smooth(gz-iz);
  const a=grid[iz*9+ix]*(1-fx)+grid[iz*9+ix+1]*fx,b=grid[(iz+1)*9+ix]*(1-fx)+grid[(iz+1)*9+ix+1]*fx;
  let tone=.77+(a*(1-fz)+b*fz-.5)*.21;
  for(const [px,pz,rx,rz] of repairs){const d=((x-px)/rx)**2+((z-pz)/rz)**2;if(d<1)tone-=.19*smooth(Math.min(1,(1-d)*8));}
  for(const [x0,z0,x1,z1] of seams){const dx=x1-x0,dz=z1-z0,t=Math.max(0,Math.min(1,((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz))),d=Math.hypot(x-x0-t*dx,z-z0-t*dz);if(d<.20)tone-=.42*(1-d/.20);}
  // Weathered margins collect grit, rather than a uniform grey slab.
  const edge=Math.min(x,70-x,z,56-z);tone-=.12*Math.max(0,1-edge/1.3);
  const grit=(random()-.5)*.10,o=(j*size+i)*4;
  pixels[o]=Math.round(Math.max(.25,Math.min(1,tone+grit))*255);pixels[o+1]=Math.round((.87+random()*.12)*255);pixels[o+2]=128;pixels[o+3]=255;
 }
 return pixels;
}
export function createApronWearTexture(){
 const texture=new THREE.DataTexture(createApronWearPixels(),512,512);
 texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.anisotropy=8;texture.needsUpdate=true;return texture;
}
