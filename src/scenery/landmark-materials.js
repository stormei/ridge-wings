import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {PixelField} from '../rendering/babylon/pixel-field.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {groundStyle} from './airfield/ground.js';

class LandmarkMap extends PixelField {
 create(scene){
  const {width,height,data}=this.image;
  const t=new RawTexture(data,width,height,this.format,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE,this.type,0,true);
  t.gammaSpace=true;
  t.anisotropicFilteringLevel=4;
  t.wrapU=t.wrapV=Texture.WRAP_ADDRESSMODE;
  return t;
 }
}

export function metricTextureUV(geometry){
 const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv;
 for(let i=0;i<p.count;i++){
  const x=Math.abs(n.getX(i)),y=Math.abs(n.getY(i)),z=Math.abs(n.getZ(i));
  uv.array[2*i]=y>x&&y>z?p.getX(i):x>z?p.getZ(i):p.getX(i);
  uv.array[2*i+1]=y>x&&y>z?p.getZ(i):p.getY(i);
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
 const map=new LandmarkMap(bytes,size,size,Constants.TEXTUREFORMAT_RGBA);
 const material=groundStyle({color,map,bumpMap:map,bumpScale:kind==='tile'?.035:.012,roughness:kind==='metal'?.65:.88,metalness:kind==='metal'?.18:0});
 material.userData.ownedTexture=map;
 return material;
}
