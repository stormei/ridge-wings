import {airframeMask} from './as33-lighting.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {DoubleSide,BackSide,FrontSide,Matrix4,Vector3} from 'three';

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
 for(let i=0;i<e.fields.length;i++){
  const field=e.fields[i],name=field[0],a=field[1],version=field[2];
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
  item.offset=item.packedOffset=count;
  item.base=vertices;
  count+=g.index.count;
  vertices+=item.pos.count;
 }
 const positions=new Float32Array(vertices*3);
 const indices=vertices>65534?new Uint32Array(count):new Uint16Array(count);
 const point=new Vector3();
 for(const {pos,index,offset,base,local} of entries){
  if(local){
   for(let i=0;i<pos.count;i++)point.fromBufferAttribute(pos,i).applyMatrix4(local).toArray(positions,(base+i)*3);
  }else positions.set(pos.array,base*3);
  for(let i=0;i<index.count;i++)indices[offset+i]=base+index.array[i];
 }
 mesh.setVerticesData('position',positions,false,3);
 if(colour)copyColour(mesh,entries,vertices);
 const selected=indices.slice();
 mesh.setIndices(selected,vertices,true);
 if(depth)mesh.receiveShadows=false;
 return {mesh,entries,indices,selected,dispose(){mesh.dispose();if(!colour&&!depth)m.dispose();}};
}

export function createDepthList(scene,objects,depth=null,aircraft=null){
 return createRigidList(scene,objects,depth,false,aircraft);
}
export function createColourList(scene,objects){
 return createRigidList(scene,objects,null,true);
}
// Identical rigid poses reached via different parent chains can differ
// by a few double-precision bits as the glider moves. Round only the
// grouping key. Check every active transform again before drawing.
function samePose(a,b){
 const x=a.elements,y=b.elements;
 for(let i=0;i<16;i++)if(x[i]!==y[i]&&!(Math.abs(x[i]-y[i])<=1e-10))return false;
 return true;
}

function createRigidList(scene,objects,depth,colour,aircraft){
 const relative=new Matrix4(),world=aircraft&&Matrix.Identity();
 const groups=[],result=[],pose=new Matrix4();
 // Pair small colour groups too. A depth group already coalesces
 // different finishes, so retain its larger admission threshold.
 const minimum=colour?2:4;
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
   const key=(colour?colourKey(mesh):depth?'depth':side)+'|'+source.matrixWorld.elements.map(v=>Math.round(v*1e9)).join(',');
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push({mesh,source,side,slot});
  }
  function pack(items){
   groups.push(build(scene,items,items[0].side,depth,colour));
   for(const item of items)item.slot.packed=true;
  }
  // Shadow depth only needs positions. Small fittings with different
  // origins can share a draw in aircraft space. Keep mirrored parts on
  // their original winding and retain exact-pose groups where possible.
  const fittings=new Map();
  for(const items of bins.values()){
   if(items.length>=minimum){pack(items);continue;}
   if(!aircraft)continue;
   for(const item of items){
    const local=new Matrix4().multiplyMatrices(relative,item.source.matrixWorld);
    if(!(local.determinant()>0))continue;
    item.local=local;
    if(!fittings.has(item.side))fittings.set(item.side,[]);
    fittings.get(item.side).push(item);
   }
  }
  for(const items of fittings.values())if(items.length>=minimum)pack(items);
 }
 function collect(list,faceMasks){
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
  if(aircraft){
   relative.copy(aircraft.root.matrixWorld).invert();
   const m=aircraft.root.matrixWorld.elements,o=aircraft.origin;
   Matrix.FromArrayToRef(m,0,world);
   world.setTranslationFromFloats(m[12]-o.x,m[13]-o.y,m[14]-o.z);
  }
  if(added>=minimum)initialise(list);
  if(!groups.length)return list;
  // The renderer retires unseen meshes after 180 frames. Release their
  // packed buffers once no live source remains, including after a view
  // change that recreates a whole set of controls.
  for(let i=0;i<groups.length;i++){
   const {mesh,entries,indices,selected}=groups[i];
   let first=null,begin=Infinity,end=0,n=0,mask=0;
   for(const e of entries){
    const g=e.source.geometry;
    const use=e.slot.active===frame&&objects.get(e.mesh)===e.source&&
     e.pos===g.attributes.position&&e.index===g.index&&e.pv===e.pos.version&&e.iv===e.index.version&&
     !e.mesh.material.shadowDepthWrapper&&rigidDepthSide(e.source)===e.side&&
     (!colour||matchesColour(e,mesh))&&
     // A moving switch or control immediately resumes its own draw.
     (e.local?samePose(e.local,pose.multiplyMatrices(relative,e.source.matrixWorld)):
      !first||samePose(first.source.matrixWorld,e.source.matrixWorld));
    if(!use){e.packedOffset=-1;continue;}
    first??=e;
    if(faceMasks)mask|=faceMasks.get(e.mesh)??63;
    e.slot.batched=frame;
    if(e.packedOffset!==n){
     e.packedOffset=n;
     selected.set(indices.subarray(e.offset,e.offset+e.index.count),n);
     begin=Math.min(begin,n);
     end=n+e.index.count;
    }
    n+=e.index.count;
   }
   if(!first){
    if(entries.every(e=>e.mesh.isDisposed())){
     groups[i].dispose();
     groups.splice(i--,1);
    }
    continue;
   }
   // A disappearing tail needs only a shorter draw. Else upload the
   // moved span once. Geometry.updateIndices on a slice would recreate
   // the global submesh and invalidate the draw wrappers for this pass.
   if(end>begin){
    const engine=scene.getEngine(),bytes=selected.BYTES_PER_ELEMENT;
    if(engine.isWebGPU){
     const alignment=4/bytes;
     const start=Math.floor(begin/alignment)*alignment;
     const stop=Math.ceil(end/alignment)*alignment;
     engine.updateDynamicIndexBuffer(mesh.geometry.getIndexBuffer(),selected.subarray(start,stop),start*bytes);
    }else mesh.geometry.updateIndices(selected,0,true);
   }
   // The cabin cube uses the union of this draw's active sources.
   // Recompute it on every capture, including a shortened tail.
   if(faceMasks)faceMasks.set(mesh,mask);
   mesh.subMeshes[0].indexCount=n;
   mesh.freezeWorldMatrix(first.local?world:first.mesh.getWorldMatrix());
   result.push(mesh);
  }
  for(const mesh of list)if(membership.get(mesh).batched!==frame)result.push(mesh);
  return result;
 }
 return {collect,dispose(){for(const group of groups)group.dispose();}};
}

// Babylon observes renderList assignment. Keep the same observed array
// between frames, including when a camera changes its visible selection.
export function updatePassList(target,...parts){
 const list=target.renderList;
 if(!list||!list.length){target.renderList=parts.flat();return;}
 let n=0;
 for(const part of parts)for(let i=0;i<part.length;i++)list[n++]=part[i];
 if(!n)list.splice(0);
 else list.length=n;
}
