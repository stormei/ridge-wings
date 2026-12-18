import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {Float32BufferAttribute,DetachedBindMode,MathUtils,Matrix4} from 'three';

// Revision 15 retains alternate fitting studies in the file. Each flight
// draws exactly one outfit and the same stick and resting hands.
const outfits={Rest:['Indigo'],Nordic:['NordicJeans'],Euroglide:['FlightBlue','Stitches']};
export async function loadPilot(loader,{batch=true,pose=new URLSearchParams(globalThis.location?.search).get('pose')}={}){
 if(!Object.hasOwn(outfits,pose))pose='Rest';
 const glb=await loader.loadAsync(new URL('./AS33-Me-pilot-fit.glb',import.meta.url).href);
 const selected=new Set(['RightGrip','LeftRest','Footwear',...outfits[pose]].map(name=>'PF_'+name));
 glb.scene.userData.flightSetup=pose;
 for(const part of [...glb.scene.children]){
  if(!part.isSkinnedMesh)continue;
  if(!selected.delete(part.name)){
   part.removeFromParent();
   part.geometry.dispose();
   continue;
  }
  // The source viewer applies these colour and finish adjustments before
  // merging parts. Keep the same normalized vertex formats for WebGPU.
  const {color,_surface}=part.geometry.attributes;
  if(part.name==='PF_Footwear'){
   for(let i=0;i<color.count;i++)color.setXYZ(i,.46*color.getX(i),.49*color.getY(i),.55*color.getZ(i));
  }else if(part.name==='PF_FlightBlue'){
   for(let i=0;i<_surface.count;i++)_surface.setY(i,13/16);
  }
 }
 if(selected.size)throw new Error('Missing Revision 15 pilot parts: '+[...selected].join(', '));
 const {micro,tailoring,wear}=glb.scene.userData.surfaceMaps;
 // These packed channels describe independent physical surfaces. Reading
 // them as plain linear textures preserves the height and thread masks.
 const [grain,seams,detail]=await Promise.all([micro,tailoring,wear].map(i=>glb.parser.getDependency('texture',i)));
 if(!grain||!seams||!detail)throw new Error('Could not decode the pilot fabric maps');
 glb.scene.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  // The existing aircraft material tracker owns filtering and disposal.
  // Pack only the two active influences. Index zero is the rest pose.
  const geom=mesh.geometry;
  const {position,skinIndex,skinWeight,uv,uv1}=geom.attributes;
  const control=new Float32BufferAttribute(new Float32Array(position.count*2),2);
  const atlas=new Float32BufferAttribute(new Float32Array(position.count*4),4);
  for(let i=0;i<position.count;i++){
   control.setXY(i,skinIndex.getX(i),skinWeight.getX(i));
   atlas.setXYZW(i,uv.getX(i),uv.getY(i),uv1.getX(i),uv1.getY(i));
  }
  // Only the gripping hand has a curl target in the master. Give the
  // other parts zero displacement to preserve a single skinned draw.
  if(!geom.attributes._flex)geom.setAttribute('_flex',new Float32BufferAttribute(new Float32Array(position.count*3),3));
  geom.setAttribute('pfControl',control);
  geom.setAttribute('pfAtlas',atlas);
  mesh.material.pilotGrain=grain;
  mesh.material.pilotSeams=seams;
  mesh.material.pilotWear=detail;
 });
 if(batch)batchPilot(glb.scene);
 return glb.scene;
}

// Every fitted piece was authored in aircraft coordinates. Submit hands,
// legs and shoes together, preserving that front-to-back ordering.
export function batchPilot(root){
 const parts=root.children.filter(o=>o.isSkinnedMesh);
 const first=parts[0];
 if(parts.length<2||parts.some(o=>o.material!==first.material||
    o.skeleton!==first.skeleton||!o.matrix.equals(first.matrix)))return;
 const merged=mergeGeometries(parts.map(o=>o.geometry));
 if(!merged)return;
 for(const part of parts)part.geometry.dispose();
 first.geometry=merged;
 first.name='PF_Fitted_pilot';
 root.remove(...parts.slice(1));
}

// The WebGPU renderer binds the linear maps and the shared palette in
// src/rendering/babylon/as33-pilot.js before the PBR lighting pass.
// Compose the sampled local transforms, stopping before the aircraft's world
// transform. A detached skeleton keeps submillimetre grip contact even when the
// simulator is many kilometres from the world origin.
function aircraftSpace(object,model,out){
 out.identity();
 for(let part=object;part!==model;part=part.parent){
  if(part.matrixAutoUpdate)part.updateMatrix();
  out.premultiply(part.matrix);
 }
 return out;
}

export function bindPilot(model,root,node){
 const rig=root.getObjectByName('PF_Rig');
 const {restraints,heelLift}=root.userData;
 const belts=restraints.map(name=>node(name)).map(mesh=>[mesh,mesh.visible]);
 const materials=new Set();
 rig.removeFromParent();
 root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  mesh.bindMode=DetachedBindMode;
  mesh.receiveShadow=true;
  mesh.userData.foregroundCastsShadow=true;
  // The hand and shoe covers must not intercept the real stick or pedal hits.
  mesh.raycast=()=>{};
  mesh.geometry.computeBoundingSphere();
  mesh.boundingSphere=mesh.geometry.boundingSphere.clone();
  mesh.boundingSphere.radius+=.10; // pitch + roll, or pedal travel and heel lift
  materials.add(mesh.material);
 });
 for(const material of materials)material.envMapIntensity=.63;
 const lift=new Matrix4();
 const links=[['Grip','Pitch'],['Left','Pedal L'],['Right','Pedal R']].map(([name,target])=>{
  const joint=rig.getObjectByName('PF_'+name),control=node(target);
  joint.matrixAutoUpdate=false;
  const inverse=aircraftSpace(control,model,new Matrix4()).invert();
  return {joint,control,inverse,foot:name!=='Grip'};
 });
 model.add(root);
 let occupied;
 function show(visible){
  if(visible===occupied)return;
  occupied=root.visible=visible;
  for(const [belt,original] of belts)belt.visible=original&&!visible;
 }
 function update(){
  if(!occupied)return;
  for(const {joint,control,inverse,foot} of links){
   const m=aircraftSpace(control,model,joint.matrix);
   if(foot){
    // The Blender Transform constraint raises a returning heel along the
    // rotated pedal, with no extra lift on the advancing foot.
    const t=MathUtils.clamp(control.rotation.x/heelLift.angle,0,1);
    m.multiply(lift.makeTranslation(0,heelLift.distance*t,0));
   }
   m.multiply(inverse);
  }
  rig.updateMatrixWorld(true);
 }
 show(false);
 return {show,update};
}
