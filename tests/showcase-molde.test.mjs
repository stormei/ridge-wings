import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionCamera,InspectionFrame} from '../src/rendering/babylon/inspection.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {moldeFlybyFrame,moldeShotFade,moldeFlightOrigin,MOLDE_FLIGHT_START,applyMoldeWaterPanorama,applyMoldeFlyby} from '../src/showcase/showcase-molde.js';
test('Molde starts at 2550 ft west of airport and cranes smoothly above glider',()=>{
 assert.equal(MOLDE_FLIGHT_START.altitude,2550*.3048);
 assert.ok(MOLDE_FLIGHT_START.lon<7.267617);
 for(const duration of [34,64,84]){
  const p=moldeFlightOrigin(),first=moldeFlybyFrame(0,duration,p),last=moldeFlybyFrame(duration,duration,p);
  assert.ok(first.camera.y<p.y);assert.ok(last.camera.y>p.y+60);
  assert.ok(Vector3.Distance(first.camera,p)<25);assert.ok(Vector3.Distance(last.camera,p)>85);
  let previous=first;
  for(let t=.01;t<=duration;t+=.01){
   const frame=moldeFlybyFrame(t,duration,p);
   assert.ok(Vector3.Distance(frame.camera,previous.camera)<.1);
   assert.equal(moldeShotFade(t,duration),0);previous=frame;
  }
 }
});
test('camera framing never overrides flight dynamics pose',()=>{
 const hero=new InspectionFrame();hero.position.copyFrom(moldeFlightOrigin());hero.quaternion=Quaternion.RotationYawPitchRoll(1.2,.05,.2);
 const position=hero.position.clone(),rotation=hero.quaternion.clone();
 const camera=new InspectionCamera();
 applyMoldeFlyby(20,camera,hero,60);
 assert.ok(hero.position.equals(position));assert.ok(hero.quaternion.equals(rotation));
 assert.ok(camera.up.equals(new Vector3(0,1,0)));
});

test('landing panorama tracks over the fjord facing the southern mountains',()=>{
 const camera=new InspectionCamera(),direction=new Vector3();
 applyMoldeWaterPanorama(0,camera);
 const start=camera.position.clone();
 for(let second=0;second<=20;second++){
  applyMoldeWaterPanorama(second,camera);
  camera.getWorldDirection(direction);
  assert.ok(direction.z>.95 && direction.y<0 && direction.y>-.08);
  assert.ok(camera.position.y>=60 && camera.position.y<80);
 }
 assert.ok(Vector3.Distance(camera.position,start)>300);
});
