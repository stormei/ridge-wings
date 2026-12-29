import {GroundPart,groundGeometry,groundStyle} from './airfield/ground.js';

// Kyllingbrua and Molde quays are baked in local site metres, with packed
// triangle primitives, solid PBR materials and optional RGBA8 vertex paint.
// Reject transforms or unsupported layouts instead of silently misplacing them.
export function bakedLandmark(bytes,castShadow){
 const header=new DataView(bytes);
 if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2)throw Error('Expected GLB 2');
 const length=header.getUint32(12,true),start=28+length;
 if(header.getUint32(16,true)!==0x4e4f534a||header.getUint32(start-4,true)!==0x004e4942)throw Error('Expected JSON and BIN chunks');
 const asset=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)));
 function stream(index,type){
  const a=asset.accessors[index],view=asset.bufferViews[a.bufferView];
  const ArrayType={SCALAR:{5123:Uint16Array,5125:Uint32Array},VEC3:{5126:Float32Array},VEC4:{5121:Uint8Array}}[type][a.componentType];
  if(!ArrayType||view.byteStride||a.sparse||a.type!==type||view.buffer!==0)throw Error('Unexpected landmark stream');
  const offset=a.byteOffset??0,count=a.count*({SCALAR:1,VEC3:3,VEC4:4}[type]);
  if(offset+count*ArrayType.BYTES_PER_ELEMENT>view.byteLength)throw Error('Truncated landmark stream');
  return new ArrayType(bytes,start+(view.byteOffset??0)+offset,count);
 }
 const styles=asset.materials.map(({name,pbrMetallicRoughness:p,doubleSided})=>{
  const style=groundStyle({name,roughness:p.roughnessFactor,metalness:p.metallicFactor,side:doubleSided?2:0});
  if(p.baseColorFactor)style.color.set(...p.baseColorFactor.slice(0,3));
  return style;
 });
 const root=new GroundPart();
 for(const id of asset.scenes[asset.scene??0].nodes){
  const node=asset.nodes[id];
  if(node.matrix||node.rotation||node.translation||node.scale||node.children)throw Error('Expected baked landmark nodes');
  for(const {attributes,indices,material,mode=4} of asset.meshes[node.mesh].primitives){
   if(mode!==4)throw Error('Expected landmark triangles');
   const positions=stream(attributes.POSITION,'VEC3');
   const style=styles[material];
   let colors;
   if(attributes.COLOR_0!=null){
    const paint=stream(attributes.COLOR_0,'VEC4');
    if(!asset.accessors[attributes.COLOR_0].normalized||paint.length!==positions.length/3*4)throw Error('Expected packed quay colours');
    colors=new Float32Array(positions.length);
    for(let i=0,j=0;i<paint.length;i+=4){
     colors[j++]=paint[i]/255;colors[j++]=paint[i+1]/255;colors[j++]=paint[i+2]/255;
    }
    style.vertexColors=true;
   }
   const geometry=groundGeometry(positions,{colors,normals:stream(attributes.NORMAL,'VEC3'),indices:stream(indices,'SCALAR')});
   const part=new GroundPart(geometry,style);
   part.name=node.name;
   part.castShadow=castShadow;
   part.receiveShadow=true;
   root.add(part);
  }
 }
 return root;
}
