import * as THREE from 'three';

// Shared numeric material detail, not replacement facial artwork. R: cotton
// relief, G: pores, B: roughness variation, A: restrained colour mottling.
// 128² RGBA + mip chain ~85KiB; allocated once, never updated per frame.
export function createArcusCrewDetail(){
 const size=128,data=new Uint8Array(size*size*4);
 let seed=41721;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4,n=random(),m=random();
  data[i]=Math.round(128+42*Math.sin(x*Math.PI/2)*Math.sin(y*Math.PI/2)+16*(n-.5));
  data[i+1]=Math.round(128+58*(n-.5)+18*(m-.5));
  data[i+2]=Math.round(128+50*(m-.5));
  data[i+3]=Math.round(128+32*(n-.5));
 }
 const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
 texture.name='Arcus crew shared cloth and skin detail';texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
 texture.generateMipmaps=true;texture.anisotropy=2;texture.colorSpace=THREE.NoColorSpace;texture.needsUpdate=true;
 return texture;
}
