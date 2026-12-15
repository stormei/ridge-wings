import * as THREE from 'three';
export function metricTextureUV(geometry){
 const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv;
 for(let i=0;i<p.count;i++){
  const x=Math.abs(n.getX(i)),y=Math.abs(n.getY(i)),z=Math.abs(n.getZ(i));
  uv.setXY(i,y>x&&y>z?p.getX(i):x>z?p.getZ(i):p.getX(i),y>x&&y>z?p.getZ(i):p.getY(i));
 }
 uv.needsUpdate=true;return geometry;
}
// Original deterministic microtexture: no external imagery or baked lighting.
export function landmarkMaterial(color,kind='concrete'){
 const size=128,bytes=new Uint8Array(size*size*4);
 let seed=713;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const seam=kind==='tile'?(y%32<2||((x+(Math.floor(y/32)%2)*16)%32<2)):kind==='metal'?x%32<2:false;
  const value=Math.round((seam?185:240)+(seed/4294967296-.5)*(kind==='concrete'?18:10));
  const i=(y*size+x)*4;bytes[i]=bytes[i+1]=bytes[i+2]=value;bytes[i+3]=255;
 }
 const map=new THREE.DataTexture(bytes,size,size);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;map.generateMipmaps=true;map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;map.needsUpdate=true;
 const material=new THREE.MeshStandardMaterial({color,map,bumpMap:map,bumpScale:kind==='tile'?.035:.012,roughness:kind==='metal'?.65:.88,metalness:kind==='metal'?.18:0});
 material.userData.ownedTexture=map;return material;
}
