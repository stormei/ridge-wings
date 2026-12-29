import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';

function floatStream(count,itemSize){
 return {array:new Float32Array(count*itemSize),itemSize,count,normalized:false,version:0};
}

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
   part.parent?.remove(part);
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
 const [grain,seams,detail]=await Promise.all([micro,tailoring,wear].map(i=>glb.texture?glb.texture(i):glb.parser.getDependency('texture',i)));
 if(!grain||!seams||!detail)throw new Error('Could not decode the pilot fabric maps');
 glb.scene.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  // The existing aircraft material tracker owns filtering and disposal.
  // Pack only the two active influences. Index zero is the rest pose.
  const geom=mesh.geometry;
  const {position,skinIndex,skinWeight,uv,uv1}=geom.attributes;
  const control=floatStream(position.count,2);
  const atlas=floatStream(position.count,4);
  for(let i=0;i<position.count;i++){
   control.array[2*i]=skinIndex.getX(i);
   control.array[2*i+1]=skinWeight.getX(i);
   atlas.array[4*i]=uv.getX(i);atlas.array[4*i+1]=uv.getY(i);
   atlas.array[4*i+2]=uv1.getX(i);atlas.array[4*i+3]=uv1.getY(i);
  }
  // Only the gripping hand has a curl target in the master. Give the
  // other parts zero displacement to preserve a single skinned draw.
  if(!geom.attributes._flex)geom.setAttribute('_flex',floatStream(position.count,3));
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
    o.skeleton!==first.skeleton||!(o.node?o.local.equals(first.local):o.matrix.equals(first.matrix))))return;
 // Keep normalized bytes and words exact. Validate all streams before
 // replacing the bind geometry, so incompatible exports stay independent.
 const base=first.geometry,fields=Object.keys(base.attributes);
 const geometries=parts.map(o=>o.geometry);
 if(geometries.some(g=>!g.index||Object.keys(g.attributes).length!==fields.length||
   fields.some(key=>{
    const a=g.attributes[key],b=base.attributes[key];
    return !a||a.isInterleavedBufferAttribute||a.itemSize!==b.itemSize||
     a.normalized!==b.normalized||a.array.constructor!==b.array.constructor;
   })))return;
 const count=geometries.reduce((n,g)=>n+g.attributes.position.count,0);
 const Index=count>65535?Uint32Array:Uint16Array;
 const index=new Index(geometries.reduce((n,g)=>n+g.index.count,0));
 let vertex=0,cursor=0;
 for(const g of geometries){
  for(const i of g.index.array)index[cursor++]=vertex+i;
  vertex+=g.attributes.position.count;
 }
 for(const key of fields){
  const stream=base.attributes[key],array=new stream.array.constructor(count*stream.itemSize);
  let offset=0;
  for(const g of geometries){
   const data=g.attributes[key].array;
   array.set(data,offset);offset+=data.length;
  }
  stream.array=array;stream.count=count;
 }
 base.index.array=index;base.index.count=index.length;
 base.boundingBox=base.boundingSphere=null;
 for(const g of geometries.slice(1))g.dispose();
 first.name='PF_Fitted_pilot';
 root.remove(...parts.slice(1));
}

// The WebGPU renderer binds the linear maps and the shared palette in
// src/rendering/babylon/as33-pilot.js before the PBR lighting pass.
// Compose the sampled local transforms, stopping before the aircraft's world
// transform. A detached skeleton keeps submillimetre grip contact even when the
// simulator is many kilometres from the world origin.
function aircraftSpace(object,model,out,local){
 Matrix.IdentityToRef(out);
 for(let part=object;part!==model;part=part.parent){
  if(part.matrixAutoUpdate)part.updateMatrix();
  Matrix.FromArrayToRef(part.matrix.elements,0,local);
  out.multiplyToRef(local,out);
 }
 return out;
}

export function bindPilot(model,root,node){
 const rig=root.getObjectByName('PF_Rig');
 const {restraints,heelLift}=root.userData;
 const belts=restraints.map(name=>node(name)).map(mesh=>[mesh,mesh.visible]);
 const materials=new Set();
 rig.parent?.remove(rig);
 root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  mesh.bindMode='detached'; // Imported joints remain in aircraft coordinates.
  mesh.receiveShadow=true;
  mesh.userData.foregroundCastsShadow=true;
  // The hand and shoe covers must not intercept the real stick or pedal hits.
  mesh.raycast=()=>{};
  mesh.geometry.computeBoundingSphere();
  const bounds=mesh.geometry.boundingSphere;
  mesh.boundingSphere={center:bounds.center.clone(),radius:bounds.radius};
  mesh.boundingSphere.radius+=.10; // pitch + roll, or pedal travel and heel lift
  materials.add(mesh.material);
 });
 for(const material of materials)material.envMapIntensity=.63;
 const lift=Matrix.Identity(),local=Matrix.Identity(),pose=Matrix.Identity();
 const links=[['Grip','Pitch'],['Left','Pedal L'],['Right','Pedal R']].map(([name,target])=>{
  const joint=rig.getObjectByName('PF_'+name),control=node(target);
  joint.matrixAutoUpdate=false;
  const inverse=aircraftSpace(control,model,new Matrix(),local).invert();
  return {joint,control,inverse,foot:name!=='Grip'};
 });
 if(model.node)model.attach(root);else model.add(root);
 let occupied;
 function show(visible){
  if(visible===occupied)return;
  occupied=root.visible=visible;
  for(const [belt,original] of belts)belt.visible=original&&!visible;
 }
 function update(){
  if(!occupied)return;
  for(const {joint,control,inverse,foot} of links){
   const m=aircraftSpace(control,model,pose,local);
   if(foot){
    // The Blender Transform constraint raises a returning heel along the
    // rotated pedal, with no extra lift on the advancing foot.
    const pitch=control.node?control.quaternion.toEulerAngles().x:control.rotation.x;
    const t=Clamp(pitch/heelLift.angle,0,1);
    Matrix.TranslationToRef(0,heelLift.distance*t,0,lift);
    lift.multiplyToRef(m,m);
   }
   inverse.multiplyToRef(m,m);
   if(joint.node)m.decompose(joint.scale,joint.quaternion,joint.position);
   else joint.matrix.fromArray(m.m);
  }
  rig.updateMatrixWorld(true);
 }
 show(false);
 return {show,update};
}
