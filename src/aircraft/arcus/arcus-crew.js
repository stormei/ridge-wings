import {FlightPart} from '../flight-part.js';
import {Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {AircraftMap} from '../gltf-materials.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

import {finishArcusCrewMaterial} from './arcus-crew-finish.js';
import {bindArcusCrewHead} from './arcus-crew-motion.js';
import {bindArcusCrewArm} from './arcus-crew-arms.js';
import {createArcusCrewDetail} from './arcus-crew-detail.js';
import {fitArcusFrontPilotLowerBody} from './arcus-crew-clearance.js';

// Visual fit estimates for the existing ASK21 seated poses, not new occupants
// in the flight model. Arcus already includes both scalar occupant masses.
export function fitArcusCrew(source,eyes,{reflection=null,getStickGrip=null,faceTexture=null}={}){
 const root=new FlightPart(source.node.getScene(),'Crew');root.name='ARCUS_ASK21_CREW';
 const resources={geometry:new Set(),material:new Set(),texture:new Set()};
 const detail=createArcusCrewDetail();resources.texture.add(detail);
 if(faceTexture)resources.texture.add(faceTexture);
 source.traverse(o=>{if(!o.isMesh)return;resources.geometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){
  resources.material.add(m);for(const t of Object.values(m))if(t instanceof AircraftMap)resources.texture.add(t);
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
  const seat=new FlightPart(source.node.getScene(),'Crew');seat.name=`ARCUS_CREW_${index?'REAR':'FRONT'}`;Quaternion.RotationAxisToRef(Vector3.Up(),Math.PI,seat.quaternion);
  // Preserve ASK21's metre scale. The prior 90% / eye-centred placement put
  // the pelvis below the Arcus cushion. Locate the seated pelvis on the pan;
  // the upper-head reference is ~10cm above the authored camera marker.
  const head=Vector3.FromArray(references[index]).applyRotationQuaternionInPlace(seat.quaternion);
  seat.position.copyFrom(eyes[index]).addInPlace(new Vector3(0,.10,-.055)).subtractInPlace(head);
  seat.attach(body);root.attach(seat);return seat;
 });
 source.dispose();
 root.traverse(o=>{if(o.isMesh){resources.geometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])resources.material.add(m);}});
 let cockpit=false,seat=0,distant=false,disposed=false;
 const sync=()=>occupants.forEach((o,i)=>o.visible=!distant&&(!cockpit||i!==seat));
 return {root,occupants,heads,arms,update(dt,state){if(!distant){for(const [i,head] of heads.entries()){
   let gaze={};if(state?.cameraPosition){const local=Vector3.TransformCoordinates(state.cameraPosition,occupants[i].node.computeWorldMatrix(true).clone().invert()).subtractInPlace(head.pivot),distance=local.length();
    gaze={lookYaw:Math.atan2(-local.x,-local.z),lookPitch:Math.atan2(-local.y,Math.hypot(local.x,local.z)),lookWeight:distance<16&&local.z<0?(state.lookWeight??.8):0};}
   head.update(dt,{...state,...gaze});}for(const arm of arms)arm.update();}},setView(interior,index){cockpit=!!interior;seat=index;sync();},setDistance(metres){distant=metres>180;sync();},
  dispose(){if(disposed)return;disposed=true;root.dispose();for(const arm of arms)arm.dispose();for(const head of heads)head.dispose();for(const g of resources.geometry)g.dispose();for(const m of resources.material)m.dispose();for(const t of resources.texture)t.dispose();}
 };
}
