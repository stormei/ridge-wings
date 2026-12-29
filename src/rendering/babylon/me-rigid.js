import {isFlightPBR} from './flight-surface.js';
import {reflectsInMeCockpit} from '../../../aircraft/as33-me/reflection-surface.js';
import {createDeckMesh} from './me-deck.js';
import {combine,compatible} from './me-panel.js';

const hooks=['onBeforeRender','onAfterRender','onBeforeShadow','onAfterShadow'];
export function meBatchKey(part){
 const {material:m,geometry:g}=part;
 if(!part.isMesh||part.isSkinnedMesh||part.isInstancedMesh||part.isBatchedMesh||
    part.children.length||part.morphTargetInfluences||part.customDepthMaterial||part.customDistanceMaterial||
    !part.matrixAutoUpdate||!part.matrixWorldAutoUpdate||!part.frustumCulled||hooks.some(name=>Object.hasOwn(part,name))||
    !isFlightPBR(m)||m.transparent||m.transmission||m.displacementMap||m.alphaTest||
    !g.index||g.drawRange.start!==0||g.drawRange.count!==Infinity)return;
 const keys=[];
 for(const [name,a] of Object.entries(g.attributes)){
  if(!ArrayBuffer.isView(a.array)||a.isInterleavedBufferAttribute||a.isFloat16BufferAttribute||
     (a.normalized&&!(a.array instanceof Uint8Array||a.array instanceof Uint16Array)))return;
  keys.push([name,a.itemSize,a.normalized,a.array.constructor.name,a.gpuType].join(':'));
 }
 return [part.parent.id,m.id,part.position.toArray([]),part.quaternion.toArray([]),part.scale.toArray([]),
  part.renderOrder,part.receiveShadow,part.userData.foregroundCastsShadow,reflectsInMeCockpit(part),keys.sort()].join('|');
}

// Keep the imported graph unchanged for picking, animation and reflections.
// The renderer replaces compatible leaves at submission, never during traversal.
export function createRigidFittings(scene,model,panel){
 const bins=new Map(),groups=new Map(),entries=[];
 model.traverse(part=>{
  if(panel?.has(part)||part.material?.userData?.wingFlex)return;
  const key=meBatchKey(part);
  if(!key)return;
  const {attributes:fields,index}=part.geometry;
  if(!bins.has(key))bins.set(key,[]);
  const streams=Object.entries(fields).concat([['index',index]]).map(([name,field])=>({name,field,version:field.version}));
  bins.get(key).push({part,fields,indices:index.array,parent:part.parent,streams});
 });
 function dispose(){
  for(const group of entries)group.mesh.dispose();
  entries.length=0;
  groups.clear();
 }
 try{
  for(const members of bins.values()){
   if(members.length<2)continue;
   const group=combine(members);
   group.mesh=createDeckMesh(scene,group);
   entries.push(group);
   for(const row of members)groups.set(row.part,group);
  }
 }catch(error){dispose();throw error;}
 function unchanged({part,parent,streams}){
  if(part.parent!==parent)return false;
  for(const {name,field,version} of streams){
   if(field.version!==version||field!==(name==='index'?part.geometry.index:part.geometry.attributes[name]))return false;
  }
  return true;
 }
 return {groups,size:entries.length,dispose,begin(){
  for(const group of entries){
   group.mesh.isVisible=false;
   group.joined=compatible(group)&&group.members.every(unchanged);
   group.draw.renderOrder=group.part.renderOrder;
   group.draw.receiveShadow=group.part.receiveShadow;
  }
 }};
}
