import * as THREE from 'three';
import {finishArcusCrewMaterial} from './arcus-crew-finish.js';
import {bindArcusCrewHead} from './arcus-crew-motion.js';
import {bindArcusCrewArm} from './arcus-crew-arms.js';
import {createArcusCrewDetail} from './arcus-crew-detail.js';
import {fitArcusFrontPilotLowerBody} from './arcus-crew-clearance.js';

// Visual fit estimates for the existing ASK21 seated poses, not new occupants
// in the flight model. Arcus already includes both scalar occupant masses.
export function fitArcusCrew(source,eyes,{reflection=null,getStickGrip=null,faceTexture=null}={}){
 const root=new THREE.Group();root.name='ARCUS_ASK21_CREW';
 const resources={geometry:new Set(),material:new Set(),texture:new Set()};
 const detail=createArcusCrewDetail();resources.texture.add(detail);
 if(faceTexture)resources.texture.add(faceTexture);
 source.traverse(o=>{if(!o.isMesh)return;resources.geometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){
  resources.material.add(m);for(const t of Object.values(m))if(t?.isTexture)resources.texture.add(t);
  m.envMap=reflection;
 }o.userData.foregroundCastsShadow=true;o.castShadow=false;o.receiveShadow=true;});
 const references=[[.00434,1.04662,-2.49716],[.00472,1.11032,-1.42436]];
 const heads=[],arms=[];
 const occupants=['pilot','copilot'].map((name,index)=>{
  const body=source.getObjectByName(name);if(!body)throw Error(`ASK21 crew missing ${name}`);
  if(index===0)fitArcusFrontPilotLowerBody(body);
  const finished=new Set();body.traverse(o=>{if(o.isMesh)for(const material of Array.isArray(o.material)?o.material:[o.material])if(!finished.has(material)){finished.add(material);finishArcusCrewMaterial(material,index,detail,faceTexture);}});
  heads.push(bindArcusCrewHead(body,index));
  if(getStickGrip&&index===0)arms.push(bindArcusCrewArm(body,index,getStickGrip));
  const seat=new THREE.Group();seat.name=`ARCUS_CREW_${index?'REAR':'FRONT'}`;seat.rotation.y=Math.PI;
  // Preserve ASK21's metre scale. The prior 90% / eye-centred placement put
  // the pelvis below the Arcus cushion. Locate the seated pelvis on the pan;
  // the upper-head reference is ~10cm above the authored camera marker.
  const head=new THREE.Vector3().fromArray(references[index]).applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI);
  seat.position.copy(eyes[index]).add(new THREE.Vector3(0,.10,-.055)).sub(head);
  seat.add(body);root.add(seat);return seat;
 });
 root.traverse(o=>{if(o.isMesh){resources.geometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])resources.material.add(m);}});
 let cockpit=false,seat=0,distant=false,disposed=false;
 const sync=()=>occupants.forEach((o,i)=>o.visible=!distant&&(!cockpit||i!==seat));
 return {root,occupants,heads,arms,update(dt,state){if(!distant){for(const [i,head] of heads.entries()){
   let gaze={};if(state?.cameraPosition){const local=occupants[i].worldToLocal(state.cameraPosition.clone()).sub(head.pivot),distance=local.length();
    gaze={lookYaw:Math.atan2(-local.x,-local.z),lookPitch:Math.atan2(-local.y,Math.hypot(local.x,local.z)),lookWeight:distance<16&&local.z<0?(state.lookWeight??.8):0};}
   head.update(dt,{...state,...gaze});}for(const arm of arms)arm.update();}},setView(interior,index){cockpit=!!interior;seat=index;sync();},setDistance(metres){distant=metres>180;sync();},
  dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const arm of arms)arm.dispose();for(const head of heads)head.dispose();for(const g of resources.geometry)g.dispose();for(const m of resources.material)m.dispose();for(const t of resources.texture)t.dispose();}
 };
}
