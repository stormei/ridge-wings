import {Constants} from '@babylonjs/core/Engines/constants.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {PixelField} from '../rendering/babylon/pixel-field.js';

// Packed linear channels or an sRGB cockpit display. The texture library owns a single GPU allocation
// for each tile in each scene, shared across all materials using that tile.
export class CockpitTile extends PixelField {
 gammaSpace=false;
 generateMipmaps=true;
 samplingMode=Constants.TEXTURE_TRILINEAR_SAMPLINGMODE;
 constructor(data,size,name,{repeat=true,anisotropy=1,canvas=false,scale=1}={}){
  super(data,size,canvas?data.height:size,Constants.TEXTUREFORMAT_RGBA);
  this.canvas=this.gammaSpace=canvas;
  this.flipY=false;
  this.name=name;
  this.wrapU=this.wrapV=repeat?Constants.TEXTURE_WRAP_ADDRESSMODE:Constants.TEXTURE_CLAMP_ADDRESSMODE;
  this.anisotropicFilteringLevel=anisotropy;
  this.scale=scale;
 }
 create(scene){
  const {data,width,height}=this.image;
  const texture=new RawTexture(this.canvas?null:data,width,height,this.format,scene,this.generateMipmaps,this.flipY,this.samplingMode,this.type,0,this.gammaSpace);
  if(this.canvas)scene.getEngine().updateDynamicTexture(texture.getInternalTexture(),data,this.flipY);
  texture.name=this.name;
  texture.uScale=texture.vScale=this.scale;
  texture.gammaSpace=this.gammaSpace;
  texture.wrapU=this.wrapU;
  texture.wrapV=this.wrapV;
  texture.anisotropicFilteringLevel=this.anisotropicFilteringLevel;
  return texture;
 }
}
