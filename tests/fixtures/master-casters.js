import {BufferGeometry,Mesh,MeshBasicMaterial,Object3D,PCFShadowMap,StaticDrawUsage} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// For PCF depth only, colour, UVs, the daylight atlas and surface normals play
// no part. Keep the exact position buffers, triangle order and face selection.
// Never substitute a wing-flex shader, cutout, moving vertex or custom caster.
function canMerge(o){
 const m=o.material,g=o.geometry;
 return o.isMesh&&o.castShadow&&o.frustumCulled&&!o.isSkinnedMesh&&!o.isInstancedMesh&&!o.isBatchedMesh&&
  !o.children.length&&!o.morphTargetInfluences&&!o.customDepthMaterial&&!o.customDistanceMaterial&&
  o.onBeforeShadow===Object3D.prototype.onBeforeShadow&&o.onAfterShadow===Object3D.prototype.onAfterShadow&&
  m.isMeshStandardMaterial&&m.visible&&!m.transparent&&!m.transmission&&!m.wireframe&&!m.alphaTest&&
  !m.alphaToCoverage&&!m.displacementMap&&!m.clipShadows&&g.index&&g.drawRange.start===0&&g.drawRange.count===Infinity&&
  g.attributes.position.isBufferAttribute&&g.attributes.position.usage===StaticDrawUsage&&g.index.usage===StaticDrawUsage;
}
function makeGroups(root){
 const groups=new Map(),result=[];
 root.traverseVisible(part=>{
  if(!canMerge(part))return;
  const m=part.material,p=part.geometry.attributes.position;
  const key=[part.parent.id,part.layers.mask,part.matrix.elements,m.side,m.shadowSide,p.array.constructor.name,p.normalized].join('|');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(part);
 });
 for(const parts of groups.values()){
  if(parts.length<2)continue;
  const first=parts[0],parent=first.parent;
  const geo=mergeGeometries(parts.map(p=>new BufferGeometry().setAttribute('position',p.geometry.attributes.position).setIndex(p.geometry.index)));
  if(!geo)continue;
  geo.computeBoundingSphere();
  const material=new MeshBasicMaterial({side:first.material.side});
  material.shadowSide=first.material.shadowSide;
  const depth=new Mesh(geo,material);
  depth.name='Me shadow batch';depth.castShadow=true;depth.matrixAutoUpdate=false;
  depth.layers.mask=first.layers.mask;
  const members=parts.map(part=>({part,geometry:part.geometry,positions:part.geometry.attributes.position,index:part.geometry.index,
   version:part.geometry.attributes.position.version,indexVersion:part.geometry.index.version}));
  result.push({members,parent,first,depth});
 }
 return result;
}

function compatible({members,parent,first,depth}){
 for(const {part,geometry,positions,index,version,indexVersion} of members){
  if(part.parent!==parent||!part.visible||part.layers.mask!==depth.layers.mask||
    part.geometry!==geometry||geometry.attributes.position!==positions||geometry.index!==index||
    positions.version!==version||index.version!==indexVersion||!canMerge(part)||
    part.material.side!==depth.material.side||part.material.shadowSide!==depth.material.shadowSide||
    !part.matrixWorld.equals(first.matrixWorld))return false;
 }
 return true;
}

export function createMeCasters(root){
 let groups;
 const active=[];
 function shadows(draw){
  groups??=makeGroups(root);
  try{
   for(const group of groups){
    if(!compatible(group))continue;
    const {members,parent,first,depth}=group;
    depth.matrixWorld.copy(first.matrixWorld);
    active.push(group);
    for(const {part} of members)part.castShadow=false;
    parent.add(depth);
   }
   return draw();
  }finally{
   while(active.length){
    const {parent,depth,members}=active.pop();
    parent.remove(depth);
    for(const {part} of members)part.castShadow=true;
   }
  }
 }
 return {
  // Three's WebGL renderer builds the colour list before invoking the
  // shadow map. Scope this substitution to that one synchronous call.
  draw(renderer,scene,camera,render){
   const map=renderer.shadowMap;
   if(!map.enabled||map.type!==PCFShadowMap||!map.autoUpdate||!map.render)return render();
   const previous=map.render;
   map.render=function(lights,world,eye){
    if(world!==scene||eye!==camera||!lights.length)return previous.apply(this,arguments);
    return shadows(()=>previous.apply(this,arguments));
   };
   try{return render();}finally{map.render=previous;}
  },
  dispose(){
   for(const {depth} of groups??[]){depth.geometry.dispose();depth.material.dispose();}
   groups=null;
  }
 };
}
