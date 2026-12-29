import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {PixelField} from '../../src/rendering/babylon/pixel-field.js';

// Unlike ground paint these canvases use authored glTF UVs. Keep rows in
// source order and let WebGPU filter the sRGB channels in linear space.
export class InstrumentScreen extends PixelField {
 canvas=true;
 flipY=false;
 anisotropy=1;
 repeat=Vector2.One();
 offset=Vector2.Zero();
 center=Vector2.Zero();
 rotation=0;
 constructor(canvas){
  super(canvas,canvas.width,canvas.height,Constants.TEXTUREFORMAT_RGBA);
 }
 create(scene){
  const {data}=this.image;
  const map=new RawTexture(null,data.width,data.height,this.format,scene,true,false,
   Texture.TRILINEAR_SAMPLINGMODE,this.type,0,true);
  scene.getEngine().updateDynamicTexture(map.getInternalTexture(),data,false);
  map.gammaSpace=true;
  map.wrapU=map.wrapV=Texture.CLAMP_ADDRESSMODE;
  map.anisotropicFilteringLevel=this.anisotropy;
  map.homogeneousRotationInUVTransform=true;
  map.uScale=this.repeat.x;map.vScale=this.repeat.y;
  map.uOffset=this.offset.x;map.vOffset=this.offset.y;
  return map;
 }
}

// The renderer owns the PBR material and MeDisplay WGSL plugin per scene.
// Lightmap placements are per surface, while the underlying LCD is shared.
export function cockpitSurface(options){
 return Object.assign(new EventTarget(),{
  color:Color3.White(),specularColor:Color3.White(),userData:{},version:0,opacity:1,alphaTest:0,
  depthTest:true,depthWrite:true,colorWrite:true,fog:true,side:Mesh.FRONTSIDE,...options,
  customProgramCacheKey(){return this.name;},
  clone(){return cockpitSurface({...Object.fromEntries(Object.entries(this)),userData:{...this.userData}});},
  dispose(){this.dispatchEvent(new Event('dispose'));}
 });
}

export function liveDisplay(name,map){
 return cockpitSurface({name,map,unlit:true,side:Mesh.DOUBLESIDE});
}
