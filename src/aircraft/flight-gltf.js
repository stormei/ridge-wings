import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FlightPart} from './flight-part.js';
import {FlightGeometry,FlightStream} from './flight-geometry.js';
import {loadGltfMaterials} from './gltf-materials.js';
export {createFlightRoot} from './flight-part.js';

const arrayTypes={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const sizes={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const fields={POSITION:'position',NORMAL:'normal',TANGENT:'tangent',COLOR_0:'color',TEXCOORD_0:'uv',TEXCOORD_1:'uv1',
 TEXCOORD_2:'uv2',TEXCOORD_3:'uv3',JOINTS_0:'skinIndex',WEIGHTS_0:'skinWeight'};
const safeName=name=>name.replace(/\s/g,'_').replace(/[\[\].:/]/g,'');

async function source(baseUrl,bytes,signal){
 async function download(url){
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('Aircraft file '+response.status+' '+url);
  return new Uint8Array(await response.arrayBuffer());
 }
 let data=bytes??await download(baseUrl);
 if(data instanceof ArrayBuffer)data=new Uint8Array(data);
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
 const word=i=>view.getUint32(i,true);
 const binary=word(0)===0x46546c67;
 if(binary&&(word(4)!==2||word(8)!==data.byteLength||word(16)!==0x4e4f534a))throw Error('Invalid aircraft GLB');
 const end=binary?20+word(12):data.length;
 const json=JSON.parse(new TextDecoder().decode(data.subarray(binary?20:0,end)));
 const buffers=await Promise.all((json.buffers??[]).map((b,i)=>{
  if(b.uri)return download(new URL(b.uri,baseUrl));
  if(!binary||i!==0||word(end+4)!==0x004e4942||word(end)<b.byteLength)throw Error('Missing glTF binary chunk');
  return data.subarray(end+8,end+8+b.byteLength);
 }));
 function readView(id){
  const {buffer,byteOffset=0,byteLength}=json.bufferViews[id],bin=buffers[buffer];
  if(byteOffset+byteLength>bin.length)throw Error('Aircraft buffer out of range');
  return bin.subarray(byteOffset,byteOffset+byteLength);
 }
 function unpack(ref,Type,size,count){
  const data=readView(ref.bufferView),offset=ref.byteOffset??0,row=size*Type.BYTES_PER_ELEMENT;
  const stride=json.bufferViews[ref.bufferView].byteStride??row;
  if(offset+(count-1)*stride+row>data.byteLength)throw Error('Aircraft accessor out of range');
  const start=data.byteOffset+offset;
  if(stride===row&&start%Type.BYTES_PER_ELEMENT===0)return new Type(data.buffer,start,size*count);
  const packed=new Uint8Array(count*row);
  for(let i=0;i<count;i++)packed.set(data.subarray(offset+i*stride,offset+i*stride+row),i*row);
  return new Type(packed.buffer);
 }
 const streams=new Map();
 function stream(id){
  if(streams.has(id))return streams.get(id);
  const a=json.accessors[id],Type=arrayTypes[a.componentType],size=sizes[a.type];
  if(!Type||!size)throw Error('Unsupported aircraft accessor '+id);
  let array=a.bufferView==null?new Type(a.count*size):unpack(a,Type,size,a.count);
  if(a.sparse){
   const {indices,values,count}=a.sparse;
   const ids=unpack(indices,arrayTypes[indices.componentType],1,count),replacements=unpack(values,Type,size,count);
   if(a.bufferView!=null)array=array.slice();
   for(let i=0;i<count;i++)array.set(replacements.subarray(i*size,i*size+size),ids[i]*size);
  }
  const result=new FlightStream(array,size,a.normalized);
  streams.set(id,result);return result;
 }
 return {json,readView,stream};
}

function geometryFor(p,stream){
 if((p.mode??4)!==4)throw Error('Flight assets require triangle primitives');
 const attrs={};
 for(const [key,id] of Object.entries(p.attributes))attrs[fields[key]??key.toLowerCase()]=stream(id);
 const g=new FlightGeometry(attrs,p.indices==null?null:stream(p.indices),{...p.extras});
 for(const semantic of ['POSITION','NORMAL','TANGENT']){
  if(!p.targets?.some(t=>semantic in t))continue;
  g.morphAttributes[fields[semantic]]=p.targets.map(t=>t[semantic]==null?
   new FlightStream(new Float32Array(3*attrs.position.count),3):stream(t[semantic]));
 }
 return g;
}

function clipsFor(json,nodes,stream){
 const property={rotation:'quaternion',scale:'scale',translation:'position',weights:'morphTargetInfluences'};
 return (json.animations??[]).map(({name,channels,samplers})=>{
  let duration=0;
  const tracks=[];
  for(const {target,sampler} of channels){
   const s=samplers[sampler],times=stream(s.input).array,values=stream(s.output).array;
   const part=nodes[target.node],field=property[target.path];
   if(!part||!field)throw Error('Unknown aircraft animation target');
   duration=Math.max(duration,times[times.length-1]);
   const targets=target.path==='weights'&&!part.isMesh?part.children.filter(p=>p.morphTargetInfluences):[part];
   for(const row of targets)tracks.push({target:row,name:row.name+'.'+field,times,values,interpolation:s.interpolation??'LINEAR'});
  }
  return {name,duration,tracks};
 });
}

// Preserve the original packed streams, right-handed axes and named aircraft
// controls while binding the authoring hierarchy to Babylon TransformNodes.
export async function loadFlightGLTF(scene,url,{bytes,imageDecoder,anisotropy,signal}={}){
 if(!scene.useRightHandedSystem)throw Error('Aircraft require a right-handed flight scene');
 const baseUrl=new URL(url,globalThis.document?.baseURI??import.meta.url).href;
 const {json,readView,stream}=await source(baseUrl,bytes,signal);
 const materials=await loadGltfMaterials({json,readView,baseUrl,imageDecoder,anisotropy});
 const parts=[],surfaces=new Map();
 function dispose(){
  for(const part of parts)if(!part.node.isDisposed())part.dispose();
  for(const m of surfaces.values())m.dispose();
  materials.dispose();
 }
 function make(name,i,p){
  const g=p?geometryFor(p,stream):null;
  let m=null;
  if(g){
   const colored=!!g.attributes.color,derive=!g.attributes.tangent;
   const key=[p.material,colored,derive,!g.attributes.normal].join('/');
   if(!surfaces.has(key)){
    const material=materials.material(p.material).clone();
    material.vertexColors=colored;
    if(derive){material.normalScale.y*=-1;material.clearcoatNormalScale.y*=-1;}
    surfaces.set(key,material);
   }
   m=surfaces.get(key);
  }
  const part=new FlightPart(scene,name,g,m);
  parts.push(part);
  if(i!=null)part.gltfNode=i;
  return part;
 }
 try{
  signal?.throwIfAborted();
  const definition=json.scenes[json.scene??0],root=make(definition.name??'Aircraft');
  root.userData={...definition.extras};
  const nodes=json.nodes.map((n,i)=>{
   const mesh=json.meshes?.[n.mesh],primitives=mesh?.primitives;
   const name=safeName(n.name??mesh?.name??'node_'+i);
   const part=make(name,i,primitives?.length===1?primitives[0]:null);
   part.userData={...mesh?.extras,...n.extras,name:n.name};
   if(n.matrix)Matrix.FromArray(n.matrix).decompose(part.scale,part.quaternion,part.position);
   else{
    if(n.translation)Vector3.FromArrayToRef(n.translation,0,part.position);
    if(n.rotation)Quaternion.FromArrayToRef(n.rotation,0,part.quaternion);
    if(n.scale)Vector3.FromArrayToRef(n.scale,0,part.scale);
   }
   for(const [j,p] of (primitives??[]).entries()){
    const child=primitives.length===1?part:make(name+'_'+j,i,p);
    if(child!==part)part.attach(child);
    if(p.targets)child.morphTargetInfluences=Array.from(n.weights??mesh.weights??new Float32Array(p.targets.length));
   }
   return part;
  });
  const skins=(json.skins??[]).map(s=>({bones:s.joints.map(i=>nodes[i]),inverseBindMatrices:s.inverseBindMatrices==null?null:stream(s.inverseBindMatrices).array}));
  for(const skin of skins){
   skin.boneInverses=skin.bones.map((bone,i)=>{
    bone.isBone=true;
    return {elements:skin.inverseBindMatrices?.subarray(i*16,i*16+16)??Matrix.Identity().m};
   });
  }
  json.nodes.forEach((n,i)=>{
   const part=nodes[i];
   if(n.skin!=null)for(const row of part.isMesh?[part]:part.children){
    row.bindSkin(skins[n.skin]);
   }
   for(const child of n.children??[])part.attach(nodes[child]);
  });
  for(const i of definition.nodes??[])root.attach(nodes[i]);
  root.updateMatrixWorld(true);
  return {scene:root,json,asset:json.asset,nodes,skins,readView,stream,animations:clipsFor(json,nodes,stream),
   material:materials.material,texture:materials.texture,dispose};
 }catch(error){dispose();throw error;}
}
