import {airframeMask} from './as33-lighting.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {DoubleSide,BackSide,FrontSide} from 'three';

// A rigid cockpit has hundreds of finishes but only three shadow windings.
// Pack positions once per pass. Keep the exact source indices and an
// independent selection for each frustum. Never bake a world transform.
export function rigidDepthSide(source){
 const g=source.geometry,m=source.material;
 if(!source.isMesh||source.isSkinnedMesh||source.isInstancedMesh||source.morphTargetInfluences||
    !m.isMeshStandardMaterial||m.transparent||m.alphaTest||m.displacementMap||m.wireframe||
    m.userData.wingFlex||source.customDepthMaterial||source.customDistanceMaterial||
    !g.index||g.drawRange.start||g.drawRange.count!==Infinity||g.attributes.position.itemSize!==3||
    g.attributes.position.isInterleavedBufferAttribute||!(g.attributes.position.array instanceof Float32Array))return;
 return m.shadowSide??(m.side===DoubleSide?DoubleSide:m.side===BackSide?FrontSide:BackSide);
}

// Colour batches require identical vertex layouts and a shared Babylon
// material. Copy the decoded attributes, including the baked daylight field.
// Keep the individual meshes for picking, mirror and reflection views.
function colourKey(mesh){
 const layout=mesh.getVerticesDataKinds().sort().map(k=>k+':'+mesh.getVertexBuffer(k).getSize());
 return [mesh.material.uniqueId,mesh.receiveShadows,mesh.useVertexColors,mesh.hasVertexAlpha,
  mesh.sideOrientation,mesh.alphaIndex,layout].join('|');
}

function copyColour(mesh,entries,vertices){
 const first=entries[0].mesh;
 mesh.receiveShadows=first.receiveShadows;
 mesh.useVertexColors=first.useVertexColors;
 mesh.hasVertexAlpha=first.hasVertexAlpha;
 mesh.sideOrientation=first.sideOrientation;
 mesh.alphaIndex=first.alphaIndex;
 // The draw list is explicit. Exclude this proxy from the world pass
 // while retaining the original aircraft light mask.
 mesh.layerMask=0x10000000|(first.layerMask&airframeMask);
 for(const e of entries){
  e.original=e.mesh.geometry;
  e.fields=Object.entries(e.source.geometry.attributes).map(([name,a])=>[name,a,(a.data??a).version]);
 }
 for(const kind of first.getVerticesDataKinds()){
  if(kind==='position')continue;
  const size=first.getVertexBuffer(kind).getSize();
  const data=new Float32Array(vertices*size);
  for(const e of entries)data.set(e.mesh.getVerticesData(kind),e.base*size);
  mesh.setVerticesData(kind,data,false,size);
 }
}
function matchesColour(e,mesh){
 const m=e.mesh;
 if(m.subMeshes.length!==1||m.geometry!==e.original||m.material!==mesh.material||m.receiveShadows!==mesh.receiveShadows||
    m.useVertexColors!==mesh.useVertexColors||m.hasVertexAlpha!==mesh.hasVertexAlpha||
    m.sideOrientation!==mesh.sideOrientation||m.alphaIndex!==mesh.alphaIndex)return false;
 for(const [name,a,version] of e.fields){
  if(e.source.geometry.attributes[name]!==a||(a.data??a).version!==version)return false;
 }
 return true;
}
function build(scene,entries,side,depth,colour){
 const mesh=new Mesh(colour?'Me rigid colour':'Me rigid depth',scene);
 mesh.layerMask=0x10000000;
 mesh.alwaysSelectAsActiveMesh=true;
 mesh.isPickable=false;
 mesh.sideOrientation=Material.CounterClockWiseSideOrientation;
 const m=mesh.material=colour?entries[0].mesh.material:depth??new Material('Me rigid shadow',scene);
 if(!colour&&!depth){
  m.backFaceCulling=side!==DoubleSide;
  m.cullBackFaces=side!==BackSide;
 }
 let vertices=0,count=0;
 for(const item of entries){
  const g=item.source.geometry;
  item.pos=g.attributes.position;
  item.index=g.index;
  item.pv=item.pos.version;
  item.iv=g.index.version;
  item.offset=count;
  item.base=vertices;
  count+=g.index.count;
  vertices+=item.pos.count;
 }
 const positions=new Float32Array(vertices*3);
 const indices=vertices>65534?new Uint32Array(count):new Uint16Array(count);
 for(const {pos,index,offset,base} of entries){
  positions.set(pos.array,base*3);
  for(let i=0;i<index.count;i++)indices[offset+i]=base+index.array[i];
 }
 mesh.setVerticesData('position',positions,false,3);
 if(colour)copyColour(mesh,entries,vertices);
 const selected=indices.slice();
 mesh.setIndices(selected,vertices,true);
 if(depth)mesh.receiveShadows=false;
 return {mesh,entries,indices,selected,dispose(){mesh.dispose();if(!colour&&!depth)m.dispose();}};
}

export function createDepthList(scene,objects,depth=null){
 return createRigidList(scene,objects,depth,false);
}
export function createColourList(scene,objects){
 return createRigidList(scene,objects,null,true);
}
function createRigidList(scene,objects,depth,colour){
 const groups=[],result=[];
 // Record membership once per mesh and pass. Frame stamps avoid rebuilding
 // two hash sets of fittings for every camera on every frame.
 const membership=new WeakMap();
 let frame=0;
 // A first pass in chase view can miss most of the instruments. Admit
 // newly visible rigid groups without rebuilding existing GPU buffers.
 function initialise(list){
  const bins=new Map();
  for(const mesh of list){
   const slot=membership.get(mesh);
   if(slot.packed)continue;
   const source=objects.get(mesh);
   if(!source||mesh.material.shadowDepthWrapper)continue;
   const side=rigidDepthSide(source);
   if(side===undefined)continue;
   if(colour&&(mesh.subMeshes.length!==1||!mesh.isVerticesDataPresent('normal')||
      mesh.material.needAlphaBlendingForMesh(mesh)||mesh.material.needAlphaTestingForMesh(mesh)))continue;
   const key=(colour?colourKey(mesh):depth?'depth':side)+'|'+source.matrixWorld.elements.join(',');
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push({mesh,source,side,slot,used:true});
  }
  for(const items of bins.values())if(items.length>=4){
   groups.push(build(scene,items,items[0].side,depth,colour));
   for(const item of items)item.slot.packed=true;
  }
 }
 function collect(list){
  ++frame;result.length=0;
  let added=0;
  for(const mesh of list){
   const slot=membership.get(mesh);
   if(slot)slot.active=frame;
   else{
    membership.set(mesh,{active:frame,batched:0,packed:false});
    added++;
   }
  }
  if(added>=4)initialise(list);
  if(!groups.length)return list;
  // The renderer retires unseen meshes after 180 frames. Release their
  // packed buffers once no live source remains, including after a view
  // change that recreates a whole set of controls.
  for(let i=0;i<groups.length;i++){
   const {mesh,entries,indices,selected}=groups[i];
   let first=null,changed=false,n=0;
   for(const e of entries){
    const g=e.source.geometry;
    const use=e.slot.active===frame&&objects.get(e.mesh)===e.source&&
     e.pos===g.attributes.position&&e.index===g.index&&e.pv===e.pos.version&&e.iv===e.index.version&&
     !e.mesh.material.shadowDepthWrapper&&rigidDepthSide(e.source)===e.side&&
     (!colour||matchesColour(e,mesh))&&
     (!first||first.source.matrixWorld.equals(e.source.matrixWorld));
    if(use!==e.used)changed=true;
    e.used=use;
    if(!use)continue;
    first??=e;
    e.slot.batched=frame;
    if(changed)selected.set(indices.subarray(e.offset,e.offset+e.index.count),n);
    n+=e.index.count;
   }
   if(!first){
    if(entries.every(e=>e.mesh.isDisposed())){
     groups[i].dispose();
     groups.splice(i--,1);
    }
    continue;
   }
   if(changed){
    mesh.geometry.updateIndices(selected,0,true);
    mesh.subMeshes[0].indexCount=n;
   }
   mesh.freezeWorldMatrix(first.mesh.getWorldMatrix());
   result.push(mesh);
  }
  for(const mesh of list)if(membership.get(mesh).batched!==frame)result.push(mesh);
  return result;
 }
 return {collect,dispose(){for(const group of groups)group.dispose();}};
}
