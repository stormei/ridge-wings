import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {PixelField} from '../rendering/babylon/pixel-field.js';

// Source-side parameters consumed by the flight renderer's PBR library.
// Cloned finishes share immutable images but own their colours and metadata.
let nextMaterialId=-1;
export class FlightMaterial extends EventTarget {
 #id=nextMaterialId--;
 get id(){return this.#id;}
 name='';
 surface='pbr';
 map=null;
 emissiveMap=null;
 normalMap=null;
 clearcoatNormalMap=null;
 aoMap=null;
 envMap=null;
 specularColor=Color3.White();
 color=Color3.White();
 emissive=Color3.Black();
 emissiveIntensity=1;
 normalScale=Vector2.One();
 clearcoatNormalScale=Vector2.One();
 roughness=1;
 metalness=0;
 clearcoat=0;
 clearcoatRoughness=0;
 specularIntensity=1;
 transmission=0;
 thickness=0;
 ior=1.5;
 envMapIntensity=1;
 opacity=1;
 transparent=false;
 alphaTest=0;
 side=Mesh.FRONTSIDE;
 depthWrite=true;
 depthTest=true;
 colorWrite=true;
 fog=true;
 visible=true;
 userData={};
 version=0;
 #disposed=false;
 constructor(options={}){super();Object.assign(this,options);}
 set needsUpdate(dirty){if(dirty)this.version++;}
 clone(){
  const copy=new FlightMaterial();
  for(const [key,value] of Object.entries(this)){
   if(value instanceof Color3||value instanceof Vector2)copy[key]=value.clone();
   else copy[key]=key==='userData'?{...value}:value;
  }
  return copy;
 }
 onBeforeCompile(){}
 customProgramCacheKey(){return this.surface;}
 dispose(){
  if(this.#disposed)return;
  this.#disposed=true;
  this.dispatchEvent(new Event('dispose'));
 }
}

// glTF sampler codes are the WebGL constants specified by the file format.
// Babylon orders magnification before minification in its sampling modes.
const filters=new Map([[9728,'NEAREST'],[9729,'LINEAR'],[9984,'NEAREST_MIPNEAREST'],
 [9985,'LINEAR_MIPNEAREST'],[9986,'NEAREST_MIPLINEAR'],[9987,'LINEAR_MIPLINEAR']]);
const wrap=code=>code===33071?Constants.TEXTURE_CLAMP_ADDRESSMODE:
 code===33648?Constants.TEXTURE_MIRROR_ADDRESSMODE:Constants.TEXTURE_WRAP_ADDRESSMODE;

export class AircraftMap extends PixelField {
 #released=false;
 dispose(){
  if(this.#released)return;
  this.#released=true;super.dispose();
 }
 flipY=false;
 canvas=true;
 constructor(image,{name='',sampler={},srgb=false,anisotropy=1,channel=0,transform={}}={}){
  super(image,image.width,image.height,Constants.TEXTUREFORMAT_RGBA);
  this.name=name;
  this.gammaSpace=srgb;
  this.anisotropy=anisotropy;
  this.channel=channel;
  this.wrapU=wrap(sampler.wrapS);
  this.wrapV=wrap(sampler.wrapT);
  this.center=Vector2.Zero();
  this.offset=Vector2.FromArray(transform.offset??[0,0]);
  this.repeat=Vector2.FromArray(transform.scale??[1,1]);
  this.rotation=transform.rotation??0;
  const {magFilter=9729,minFilter=9987}=sampler;
  this.generateMipmaps=minFilter>=9984;
  this.samplingMode=Constants['TEXTURE_'+filters.get(magFilter)+'_'+filters.get(minFilter)];
 }
 clone(){
  const map=new AircraftMap(this.image.data);
  for(const [key,value] of Object.entries(this)){
   if(key!=='onDisposeObservable')map[key]=value instanceof Vector2?value.clone():value;
  }
  return map;
 }
 create(scene){
  const {data,width,height}=this.image;
  const map=new RawTexture(null,width,height,this.format,scene,this.generateMipmaps,this.flipY,this.samplingMode,this.type,0,this.gammaSpace);
  scene.getEngine().updateDynamicTexture(map.getInternalTexture(),data,this.flipY);
  map.name=this.name;
  map.gammaSpace=this.gammaSpace;
  map.homogeneousRotationInUVTransform=true;
  this.syncUV(map);
  return map;
 }
 syncUV(map){
  map.anisotropicFilteringLevel=this.anisotropy;
  map.wrapU=this.wrapU;
  map.wrapV=this.wrapV;
  map.coordinatesIndex=this.channel;
  map.uRotationCenter=this.center.x;map.vRotationCenter=this.center.y;
  map.uOffset=this.offset.x+this.center.x*(1-this.repeat.x);
  map.vOffset=this.offset.y+this.center.y*(1-this.repeat.y);
  map.uScale=this.repeat.x;map.vScale=this.repeat.y;
  map.wAng=-this.rotation;
 }
}

async function decodeImage({image,readView,baseUrl}){
 let blob;
 if(image.bufferView!==undefined)blob=new Blob([readView(image.bufferView)],{type:image.mimeType});
 else{
  const response=await fetch(new URL(image.uri,new URL(baseUrl??'.',document.baseURI)));
  if(!response.ok)throw Error('Aircraft texture '+response.status+' '+image.uri);
  blob=await response.blob();
 }
 return createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
}

export async function loadGltfMaterials({json,readView,baseUrl,anisotropy=1,imageDecoder=decodeImage}){
 const results=await Promise.allSettled((json.images??[]).map(async image=>imageDecoder({image,readView,baseUrl})));
 const images=results.map(r=>r.value),maps=new Map(),materials=new Map();
 let disposed=false;
 function dispose(){
  if(disposed)return;
  disposed=true;
  for(const item of materials.values())item.dispose();
  for(const item of maps.values())item.dispose();
  for(const image of images)image?.close?.();
  materials.clear();maps.clear();
 }
 function texture(index,usage='linear',info={}){
  if(disposed)throw Error('Aircraft asset released');
  if(index==null)return null;
  const srgb=usage==='srgb'||usage==='color',transform=info.extensions?.KHR_texture_transform;
  const channel=transform?.texCoord??info.texCoord??0;
  const key=JSON.stringify([index,srgb,channel,transform]);
  if(maps.has(key))return maps.get(key);
  const t=json.textures[index],source=t.extensions?.EXT_texture_webp?.source??t.source,image=images[source];
  if(!image)throw Error('Missing image for aircraft texture '+index);
  const map=new AircraftMap(image,{name:t.name??json.images[source].name,sampler:json.samplers?.[t.sampler],srgb,anisotropy,channel,transform});
  maps.set(key,map);
  return map;
 }
 const bind=(info,usage)=>texture(info?.index,usage,info);
 function material(index){
  if(disposed)throw Error('Aircraft asset released');
  if(materials.has(index))return materials.get(index);
  const def=index==null?{}:json.materials[index],ext=def.extensions??{},pbr=def.pbrMetallicRoughness??{};
  const coat=ext.KHR_materials_clearcoat,spec=ext.KHR_materials_specular;
  const rgba=pbr.baseColorFactor??[1,1,1,1],blend=def.alphaMode==='BLEND';
  const normal=def.normalTexture?.scale??1,coatNormal=coat?.clearcoatNormalTexture?.scale??1;
  const metallic=bind(pbr.metallicRoughnessTexture);
  const m=new FlightMaterial({
   name:def.name??'',userData:{...def.extras},surface:coat||spec||ext.KHR_materials_transmission?'coated':'pbr',
   color:Color3.FromArray(rgba),opacity:rgba[3],transparent:blend,depthWrite:!blend,
   side:def.doubleSided?Mesh.DOUBLESIDE:Mesh.FRONTSIDE,alphaTest:def.alphaMode==='MASK'?def.alphaCutoff??.5:0,
   unlit:!!ext.KHR_materials_unlit,map:bind(pbr.baseColorTexture,'srgb'),
   metalness:pbr.metallicFactor??1,roughness:pbr.roughnessFactor??1,roughnessMap:metallic,metalnessMap:metallic,
   normalMap:bind(def.normalTexture),normalScale:new Vector2(normal,normal),
   aoMap:bind(def.occlusionTexture),aoMapIntensity:def.occlusionTexture?.strength??1,
   emissive:Color3.FromArray(def.emissiveFactor??[0,0,0]),emissiveMap:bind(def.emissiveTexture,'srgb'),
   emissiveIntensity:ext.KHR_materials_emissive_strength?.emissiveStrength??1,
   clearcoat:coat?.clearcoatFactor??0,clearcoatRoughness:coat?.clearcoatRoughnessFactor??0,
   clearcoatMap:bind(coat?.clearcoatTexture),clearcoatRoughnessMap:bind(coat?.clearcoatRoughnessTexture),
   clearcoatNormalMap:bind(coat?.clearcoatNormalTexture),clearcoatNormalScale:new Vector2(coatNormal,coatNormal),
   specularIntensity:spec?.specularFactor??1,specularColor:Color3.FromArray(spec?.specularColorFactor??[1,1,1]),
   transmission:ext.KHR_materials_transmission?.transmissionFactor??0,ior:ext.KHR_materials_ior?.ior??1.5,
  });
  materials.set(index,m);
  return m;
 }
 try{
  const error=results.find(r=>r.status==='rejected');
  if(error)throw error.reason;
  for(const [i] of (json.materials??[]).entries())material(i);
  return {material,texture,dispose};
 }catch(error){dispose();throw error;}
}

// Standalone aircraft normal maps use glTF row orientation and clamp at edges.
export async function loadAircraftMap(url,{anisotropy=1,srgb=false,imageDecoder=decodeImage}={}){
 const image=await imageDecoder({image:{uri:url}});
 const map=new AircraftMap(image,{name:url,anisotropy,srgb,sampler:{wrapS:33071,wrapT:33071}});
 map.onDisposeObservable.addOnce(()=>image.close?.());
 return map;
}
