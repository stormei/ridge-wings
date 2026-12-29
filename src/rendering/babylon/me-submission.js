import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MultiMaterial} from '@babylonjs/core/Materials/multiMaterial.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {updateSurface} from './materials.js';

// A draw record owns its frozen matrix. Compare the actual rebased pose so
// camera switches invalidate it even when the aircraft itself is stationary.
export function syncAircraftPose({mesh,matrix},world,origin){
 const x=world[12]-(origin?.x??0),y=world[13]-(origin?.y??0),z=world[14]-(origin?.z??0);
 const m=matrix.m;
 if(mesh.isWorldMatrixFrozen&&m[12]===x&&m[13]===y&&m[14]===z&&m[15]===world[15]){
  let i=0;
  while(i<12&&m[i]===world[i])i++;
  if(i===12)return;
 }
 Matrix.FromArrayToRef(world,0,matrix);
 if(origin)matrix.setTranslationFromFloats(x,y,z);
 mesh.freezeWorldMatrix(matrix);
}

// The aircraft owns its Babylon material instances. Texture storage, image
// processing and shader plugins stay shared with the rest of the scene.
export function createMeSubmission(scene,library,geometry,overrides,registry=new Map(),optimized=false){
 const surfaces=new Map();
 const stats={imports:0,bindings:0,refreshes:0,submissions:0,rigid:0,textureReuses:0,colourReuses:0};
 let pass=0;
 function release({target}){
  target.removeEventListener('dispose',release);
  const slot=surfaces.get(target);
  surfaces.delete(target);
  slot.material.dispose();
 }
 // Compare against the live Babylon texture so an external change or
 // disposal cannot leave a stale handle, even without a source revision.
 function texture(slot,key,map,current){
  if(!optimized||!map.image||!current)return library.texture(map);
  const stamp=slot[key]??={};
  if(stamp.map===map&&stamp.version===map.version&&stamp.image===map.image&&
     stamp.width===map.image.width&&stamp.height===map.image.height&&
     stamp.texture===current&&current.getInternalTexture()&&
     stamp.wrapS===map.wrapS&&stamp.wrapT===map.wrapT&&stamp.rotation===map.rotation&&
     stamp.x===map.offset.x&&stamp.y===map.offset.y&&stamp.cx===map.center.x&&stamp.cy===map.center.y&&
     stamp.sx===map.repeat.x&&stamp.sy===map.repeat.y){
   stats.textureReuses++;
   return current;
  }
  stamp.map=map;stamp.version=map.version;stamp.image=map.image;
  stamp.width=map.image.width;stamp.height=map.image.height;
  stamp.wrapS=map.wrapS;stamp.wrapT=map.wrapT;stamp.rotation=map.rotation;
  stamp.x=map.offset.x;stamp.y=map.offset.y;stamp.cx=map.center.x;stamp.cy=map.center.y;
  stamp.sx=map.repeat.x;stamp.sy=map.repeat.y;
  return stamp.texture=library.texture(map);
 }
 function materialFor(source,object){
  if(!source||source.visible===false)return null;
  const override=overrides.get(source);
  if(override)return override;
  let slot=surfaces.get(source);
  if(!slot){
   slot=library.importSurface(source,object);
   if(!slot)return null;
   source.addEventListener('dispose',release);
   surfaces.set(source,slot);
   stats.imports++;
  }
  stats.bindings++;
  const {material}=slot;
  if(slot.pass===pass&&slot.version===source.version)return material;
  slot.pass=pass;
  // Reimport render state only on explicit invalidation. Never freeze the
  // PBR material: the eye, canopy, daylight and pilot uniforms are per draw.
  if(slot.version!==source.version||slot.environment!==scene.environmentTexture||
     slot.map!==source.map||slot.emissiveMap!==source.emissiveMap||source.isShaderMaterial||
     slot.opacity!==source.opacity||slot.depthWrite!==source.depthWrite||slot.transparent!==source.transparent){
   updateSurface(slot,source,object);
   slot.opacity=source.opacity;
   slot.depthWrite=source.depthWrite;
   slot.transparent=source.transparent;
   slot.version=source.version;
   slot.environment=scene.environmentTexture;
   slot.map=source.map;
   slot.emissiveMap=source.emissiveMap;
   stats.refreshes++;
  }else{
   // Lamp and valve colours change without a material revision. Texture
   // lookup tracks live canvas versions and scrolling compass UVs.
   const c=source.color,e=source.emissive;
   if(c&&!material.useLinearAlphaFresnel){
    if(optimized&&material.albedoColor.equalsFloats(c.r,c.g,c.b))stats.colourReuses++;
    else material.albedoColor.set(c.r,c.g,c.b);
   }
   if(e){
    if(optimized&&material.emissiveColor.equalsFloats(e.r,e.g,e.b))stats.colourReuses++;
    else material.emissiveColor.set(e.r,e.g,e.b);
    if(material.emissiveIntensity!==source.emissiveIntensity)material.emissiveIntensity=source.emissiveIntensity;
   }
   if(slot.map){
    const next=texture(slot,'albedo',slot.map,material.albedoTexture);
    if(next!==material.albedoTexture)material.albedoTexture=next;
   }
   if(slot.emissiveMap){
    const next=texture(slot,'emission',slot.emissiveMap,material.emissiveTexture);
    if(next!==material.emissiveTexture)material.emissiveTexture=next;
   }
  }
  return material;
 }
 function begin(){
  pass++;
 }

 function prepare(object,frame){
  let entry=registry.get(object);
  if(!entry){
   const mesh=new Mesh(object.name||object.geometry.name||object.type,scene);
   mesh.isPickable=false;
   mesh.alwaysSelectAsActiveMesh=true;
   mesh.isVisible=false;
   entry={mesh,matrix:Matrix.Identity(),me:true,lastSeen:frame};
   registry.set(object,entry);
  }
  // One render registry preserves M78 pass preparation and retirement.
  // A skipped or empty draw must not keep last frame’s visibility.
  entry.lastSeen=frame;
  const source=object.material;
  let material;
  if(Array.isArray(source)){
   material=entry.multi??=new MultiMaterial(object.name,scene);
   const list=material.subMaterials;
   for(let i=0;i<source.length;i++){
    const sub=materialFor(source[i],object);
    if(list[i]!==sub)list[i]=sub;
   }
   list.length=source.length;
  }else material=materialFor(source,object);
  if(!material){entry.mesh.isVisible=false;return;}
  const rigid=object.isMesh&&!Array.isArray(source)&&!object.isSkinnedMesh&&!object.morphTargetInfluences&&!object.isInstancedMesh&&
   !object.geometry.isInstancedBufferGeometry&&!!object.geometry.index;
  if(!geometry.sync(entry.mesh,object,rigid)){entry.mesh.isVisible=false;return;}
  if(entry.mesh.material!==material)entry.mesh.material=material;
  stats.submissions++;
  if(rigid)stats.rigid++;
  return entry;
 }
 function dispose(){
  for(const [object,{mesh,multi,me}] of registry){
   if(!me)continue;
   registry.delete(object);
   mesh.dispose();
   multi?.dispose();
  }
  for(const target of surfaces.keys())release({target});
 }
 return {begin,prepare,materialFor,dispose,surfaces,stats};
}
