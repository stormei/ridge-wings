// Revision 41 visuals preserve the supplied joint conventions. Flight dynamics are
// explicitly borrowed for preview until a Discus polar/mass/contacts are validated.
import {createYawStringResponse} from '../../flight/yaw-string-dynamics.js';
import {Vector3,Quaternion,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {loadFlightGLTF} from '../flight-gltf.js';
import {bindNativeDiscusControls} from './discus2b-controls.js';
import {DISCUS_2B} from '../../../aircraft/discus-2b/discus2b-aircraft.mjs';
export const DISCUS2B={...DISCUS_2B,name:'Discus-2b',intro:'DISCUS-2B R41 · VISUAL PREVIEW · LS8 PHYSICS',modelUrl:'/models/discus-2b/discus-2b-lod0.glb?v=41',wingspanM:15,modelRotationY:Math.PI,marker:'DISCUS_2B_AUTHORED',cockpitFov:78,cockpitPitchDeg:-5,initialGear:1,retractableGear:true,limits:'VISUAL PREVIEW: LS8 PHYSICS · LIVE GAUGES · RETRACTABLE GEAR'};
export async function loadAuthoredDiscus(scene,options={}){
 const asset=await loadFlightGLTF(scene,options.modelUrl??DISCUS2B.modelUrl,{...options,anisotropy:Math.min(8,options.anisotropy??1)});
 try{return prepare(asset);}catch(error){asset.dispose();throw error;}
}
function prepare(asset){
 const model=asset.scene,meshes=[];
 const cg=model.getObjectByName('PHYSICS_CG'),eye=model.getObjectByName('COCKPIT_CAMERA'),glass=model.getObjectByName('GLASS');
 Quaternion.RotationAxisToRef(Vector3.Up(),Math.PI,model.quaternion);
 model.updateMatrixWorld(true);
 model.position.copyFrom(cg.node.getAbsolutePosition()).negateInPlace();
 model.updateMatrixWorld(true);
 let triangles=0;
 model.traverse(o=>{
  if(!o.isMesh)return;
  meshes.push(o);
  const m=o.material,clear=o===glass||m.transmission>.9,decal=m.name.startsWith('Decal |');
  o.userData.discus2bAuthored=true;
  o.userData.foregroundCastsShadow=!clear&&!decal;o.receiveShadow=!clear;
  if(clear){o.userData.glass=true;o.renderOrder=3;}
  if(decal)o.renderOrder=2;
  triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
 });
 if(triangles>=50000)throw Error('Discus close model exceeds triangle budget');
 const visual={model,meshes,triangles,glass:[glass],dispose:asset.dispose,...bindNativeDiscusControls(model),
  getPilotEye(target=new Vector3()){
   model.updateWorldMatrix(true,true);
   const point=eye.node.getAbsolutePosition();
   const local=model.parent?Vector3.TransformCoordinates(point,Matrix.Invert(model.parent.node.getWorldMatrix())):point;
   return target.set(local.x,local.y,local.z);
  }};

 const mesh=visual.model.getObjectByName('Yaw_string')??visual.model.getObjectByName('Yaw string');
 if(mesh){
  const positions=mesh.geometry.attributes.position,rest=positions.array.slice();
  mesh.geometry.computeBoundingBox();
  const bounds=mesh.geometry.boundingBox,length=bounds.max.z-bounds.min.z;
  const response=createYawStringResponse(1.3,.3);
  visual.yawString={update(input){
   response.update(input);
   for(let i=0;i<positions.count;i++){
    const z=rest[i*3+2],t=(bounds.max.z-z)/length;
    positions.setXYZ(i,rest[i*3]+response.leftAt(t)*length/.18,rest[i*3+1],bounds.max.z-response.aftAt(t)*length/.18);
   }
   positions.needsUpdate=true;
   const {index,attributes:{normal}}=mesh.geometry;
   VertexData.ComputeNormals(positions.array,index.array,normal.array,{useRightHandedSystem:true});
   normal.needsUpdate=true;
  }};
 }
 return visual;
}
// Host legacy aircraft use +Z forward; the supplied adapter uses -Z forward.
// Bridge at the aircraft parent, never by modifying the authored model.
const forwardCorrection=Quaternion.RotationAxis(Vector3.Up(),Math.PI);
export function alignDiscusFlightFrame(aircraft){
 aircraft.quaternion.multiplyInPlace(forwardCorrection);
}
export function discusControlState(input,get){return {aileron:input.aileron,elevator:-get('fcs/elevator-pos-norm'),rudder:input.rudder,airbrake:get('fcs/speedbrake-pos-norm'),canopyOpen:0,wheelBrake:Math.max(get('fcs/left-brake-cmd-norm'),get('fcs/right-brake-cmd-norm'))};}
