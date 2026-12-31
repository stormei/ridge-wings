import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {GroundPart,GroundMap,groundGeometry,groundStyle,floats} from '../airfield/ground.js';

// The authored glTF UVs start at the top of the embedded image. Preserve
// the native row order, including the separate lightmap on TEXCOORD_1.
class FacilityMap extends GroundMap {
 constructor(bitmap,srgb,channel){
  super(bitmap,bitmap.width,bitmap.height);
  this.srgb=srgb;
  this.channel=channel;
 }
 create(scene){
  const {width,height,data}=this.image;
  const map=new RawTexture(null,width,height,this.format,scene,true,false,
   Texture.TRILINEAR_SAMPLINGMODE,this.type,0,this.srgb);
  scene.getEngine().updateDynamicTexture(map.getInternalTexture(),data,false);
  map.gammaSpace=this.srgb;
  map.coordinatesIndex=this.channel;
  map.wrapU=map.wrapV=Texture.WRAP_ADDRESSMODE;
  map.anisotropicFilteringLevel=1;
  return map;
 }
 dispose(){
  if(!this.image.data)return;
  super.dispose();
  this.image.data.close();
  this.image.data=null;
 }
}

const decodeImage=blob=>createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'});

// The club exports are static, uncompressed Blender meshes, already in
// engineering metres. Reject unsupported exports instead of silently
// dropping a transform, a material layer or a compressed attribute.
export async function facilityModel(bytes,decode=decodeImage){
 const header=new DataView(bytes);
 if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||
    header.getUint32(8,true)!==bytes.byteLength||header.getUint32(16,true)!==0x4e4f534a)
  throw Error('Expected a GLB 2 facility');
 const length=header.getUint32(12,true),start=28+length;
 const asset=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)));
 if(header.getUint32(start-4,true)!==0x004e4942||asset.extensionsRequired?.length)
  throw Error('Expected embedded, uncompressed facility data');
 function view(index){
  const v=asset.bufferViews[index];
  if(v.buffer!==0||v.byteStride||v.byteOffset+v.byteLength>bytes.byteLength-start)
   throw Error('Expected packed, embedded facility streams');
  return v;
 }
 function stream(index,width){
  const a=asset.accessors[index],v=view(a.bufferView);
  const ArrayType=width===1?{5123:Uint16Array,5125:Uint32Array}[a.componentType]:
   a.componentType===5126?Float32Array:null;
  if(!ArrayType||a.sparse||a.normalized||a.type!==['','SCALAR','VEC2','VEC3'][width]||
     (a.byteOffset??0)+a.count*width*ArrayType.BYTES_PER_ELEMENT>v.byteLength)
   throw Error('Invalid facility stream');
  return new ArrayType(bytes,start+(v.byteOffset??0)+(a.byteOffset??0),a.count*width);
 }
 // Blender exports linear corner colours (including baked visibility)
 // as normalized unsigned shorts. Babylon consumes three linear floats.
 function bakedColour(id,count){
  const a=asset.accessors[id],v=view(a.bufferView);
  if(a.type!=='VEC4'||!a.normalized||a.componentType!==5123||a.count!==count||
   a.sparse||(a.byteOffset??0)+8*count>v.byteLength)throw Error('Invalid baked colour stream');
  const data=new Uint16Array(bytes,start+v.byteOffset+(a.byteOffset??0),4*count);
  const rgb=new Float32Array(count*3);
  for(let i=0;i<count;i++)for(let j=0;j<3;j++)rgb[i*3+j]=data[i*4+j]/65535;
  return rgb;
 }
 const root=new GroundPart(),requests=new Map();
 function texture(ref,srgb){
  if(!ref)return null;
  const id=asset.textures[ref.index].source;
  const image=asset.images[id],v=view(image.bufferView);
  const key=[id,srgb,ref.texCoord??0].join('/');
  if(!requests.has(key)){
   const data=new Uint8Array(bytes,start+(v.byteOffset??0),v.byteLength);
   requests.set(key,{blob:new Blob([data],{type:image.mimeType}),srgb,channel:ref.texCoord??0});
  }
  return requests.get(key);
 }
 const materials=asset.materials.map(m=>{
  if(m.alphaMode&&m.alphaMode!=='OPAQUE'||m.normalTexture||m.emissiveTexture||m.pbrMetallicRoughness.metallicRoughnessTexture)
   throw Error('Unsupported facility material '+m.name);
  const p=m.pbrMetallicRoughness;
  const style=groundStyle({name:m.name,roughness:p.roughnessFactor??1,metalness:p.metallicFactor??1,
   side:m.doubleSided?2:0,emissive:Color3.FromArray(m.emissiveFactor??[0,0,0]),
   aoMapIntensity:m.occlusionTexture?.strength??1,userData:{...m.extras}});
  if(p.baseColorFactor)style.color.set(...p.baseColorFactor.slice(0,3));
  // Blender appends numeric suffixes when combining facility libraries.
  if(/^(Folded zinc and slate|Standing seam graphite zinc)(\.\d+)?$/.test(m.name))style.userData.roofSurface=true;
  return {style,map:texture(p.baseColorTexture,true),ao:texture(m.occlusionTexture,false)};
 });
 for(const id of asset.scenes[asset.scene??0].nodes){
  const node=asset.nodes[id];
  if(node.translation||node.rotation||node.scale||node.matrix||node.children||node.skin)
   throw Error('Expected baked facility nodes');
  for(const primitive of asset.meshes[node.mesh].primitives){
   if((primitive.mode??4)!==4||primitive.targets)throw Error('Expected static triangles');
   const a=primitive.attributes;
   const geometry=groundGeometry(stream(a.POSITION,3),{
    indices:stream(primitive.indices,1),normals:stream(a.NORMAL,3),uv:a.TEXCOORD_0==null?null:stream(a.TEXCOORD_0,2)
   });
   if(a.TEXCOORD_1!=null)geometry.attributes.uv2=floats(stream(a.TEXCOORD_1,2),2);
   const {style,ao,map}=materials[primitive.material];
   if((map||ao)&&a.TEXCOORD_0==null)throw Error('Missing facility UVs');
   if(a.COLOR_0!=null){
    geometry.attributes.color=floats(bakedColour(a.COLOR_0,geometry.attributes.position.count),3);
    style.vertexColors=true;
   }
   if(ao?.channel===1&&!geometry.attributes.uv2)throw Error('Missing facility occlusion UVs');
   const part=new GroundPart(geometry,style);
   part.name=node.name;
   part.castShadow=part.receiveShadow=true;
   root.add(part);
  }
 }
 const results=await Promise.allSettled([...requests.values()].map(async request=>{
  const bitmap=await decode(request.blob);
  request.map=new FacilityMap(bitmap,request.srgb,request.channel);
 }));
 const failed=results.find(r=>r.status==='rejected');
 if(failed){
  for(const request of requests.values())request.map?.dispose();
  throw failed.reason;
 }
 for(const {style,map,ao} of materials){
  style.map=map?.map;
  style.aoMap=ao?.map;
  if(style.aoMap)style.addEventListener('dispose',()=>style.aoMap.dispose(),{once:true});
 }
 return root;
}

export async function loadFacility(url,signal){
 const response=await fetch(url,{signal});
 if(!response.ok)throw Error(url+' HTTP '+response.status);
 return facilityModel(await response.arrayBuffer());
}
