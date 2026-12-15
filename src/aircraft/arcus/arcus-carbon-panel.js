import * as THREE from 'three';
// Original 2x2 twill carbon appearance, interpreted from the user's reference.
// Four 2.4 mm tows per 9.6 mm repeat. R relief, G tow direction, B roughness,
// A fibre reflectance; shared non-colour data, not copied screenshot artwork.
export function createArcusCarbonPanel(){
 const size=256,data=new Uint8Array(size*size*4),at=(x,y)=>(y*size+x)*4;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size*4,v=(y+.5)/size*4,ix=Math.floor(u),iy=Math.floor(v),warp=((ix-iy+8)%4)<2;
  const cross=warp?u-ix:v-iy,along=warp?v:u,arch=Math.pow(Math.max(0,Math.sin(Math.PI*cross)),.55);
  const filaments=.5+.5*Math.cos(cross*Math.PI*2*14),end=.5+.5*Math.cos(along*Math.PI);
  const relief=.22+.49*arch+.018*filaments,reflectance=.30+.30*arch+(warp?.045:-.045)+.025*(filaments-.5)+.018*(end-.5);
  const i=at(x,y);data[i]=Math.round(relief*255);data[i+1]=warp?255:0;data[i+2]=Math.round((.52-.10*arch+.035*(warp?1:0))*255);data[i+3]=Math.round(reflectance*255);
 }
 const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.name='Arcus satin carbon · 2x2 twill · 6.4mm';texture.userData.arcusCarbon=true;
 texture.colorSpace=THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;return texture;
}
