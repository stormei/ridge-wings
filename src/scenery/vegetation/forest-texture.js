import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {PixelField} from '../../rendering/babylon/pixel-field.js';

// Atlas rows are north-first. Keep coverage and encoded normals linear,
// including the alpha channel updated by the cinematic canopy field.
export class ForestTexture extends PixelField {
 generateMipmaps=true;
 wrapU=Texture.CLAMP_ADDRESSMODE;
 wrapV=Texture.CLAMP_ADDRESSMODE;
 constructor(data,width,height,channels=4){
  const format=channels===1?Constants.TEXTUREFORMAT_RED:
   channels===2?Constants.TEXTUREFORMAT_RG:Constants.TEXTUREFORMAT_RGBA;
  super(data,width,height,format);
 }
 repeat(){
  this.wrapU=this.wrapV=Texture.WRAP_ADDRESSMODE;
  return this;
 }
 create(scene){
  const {data,width,height}=this.image;
  const map=new RawTexture(data,width,height,this.format,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE,this.type);
  map.gammaSpace=false;
  map.anisotropicFilteringLevel=1;
  map.wrapU=this.wrapU;
  map.wrapV=this.wrapV;
  return map;
 }
}

export function loadTreePhoto(scene,name,signal){
 return new Promise((resolve,reject)=>{
  // Keep ownership tied to this forest even if a sibling atlas fails.
  signal.throwIfAborted();
  const url='/textures/m79/'+name+'.jpg';
  const map=new Texture(url,scene,false,false,Texture.TRILINEAR_SAMPLINGMODE,
   ()=>resolve(map),
   message=>{signal.removeEventListener('abort',cancel);map.dispose();reject(Error(message||url));});
  function cancel(){map.dispose();reject(signal.reason);}
  signal.addEventListener('abort',cancel,{once:true});
  map.gammaSpace=false;
  map.wrapU=map.wrapV=Texture.WRAP_ADDRESSMODE;
  map.anisotropicFilteringLevel=1;
 });
}
