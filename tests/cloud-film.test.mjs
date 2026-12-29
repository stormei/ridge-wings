import test from 'node:test';
import assert from 'node:assert/strict';
import {InspectionFrame,InspectionCamera} from '../src/rendering/babylon/inspection.js';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {cloudFilmSeconds,cloudFilmStart,cloudFilmWeather,cloudGust,cloudPilot,cloudCockpit,frameCloudFilm} from '../src/flight/cloud-film.js';
import {soaringCloudSettings} from '../src/atmosphere/atmosphere-profile.js';
import {flightStepSeconds} from '../src/simulation/flight-clock.js';

test('twenty seconds at 120 Hz includes three finite gusts inside the cockpit cut',()=>{
 assert.equal(cloudFilmSeconds/flightStepSeconds,2400);
 const base=Number(soaringCloudSettings(cloudFilmWeather['atmosphere-model'])['cloud-base']);
 assert.ok(Math.abs(cloudFilmStart.y-base)<150);
 const signs=[];
 for(let tick=0;tick<=2400;tick++){
  const t=tick*flightStepSeconds,{east,up}=cloudGust(t);
  if(east||up)assert.ok(cloudCockpit(t));
  if(up&&Math.sign(up)!==signs.at(-1))signs.push(Math.sign(up));
  assert.ok(Math.abs(east)<=1.7&&Math.abs(up)<=3.2);
 }
 assert.deepEqual(signs,[1,-1,1]);
});

test('bank feedback reverses during recovery and control demands remain bounded',()=>{
 const get=k=>k==='velocities/vc-kts'?58:0;
 assert.ok(cloudPilot(6,get,0,58).aileron>0);
 assert.ok(cloudPilot(19,get,0,58).aileron<0);
 for(const input of [-2,2]){
  const {aileron,elevator,rudder}=cloudPilot(7,()=>input,0,58);
  assert.ok(Math.abs(aileron)<=.35&&Math.abs(elevator)<=.55&&Math.abs(rudder)<=.2);
 }
});

test('exterior cameras track the live aircraft and reduced motion leaves the cockpit view alone',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>engine.dispose());
 const plane=new InspectionFrame(),camera=new InspectionCamera();
 for(const [axis,v] of [['X',Vector3.Right()],['Y',Vector3.Up()],['Z',new Vector3(0,0,1)]])
  camera['rotate'+axis]=a=>camera.quaternion.multiplyInPlace(Quaternion.RotationAxis(v,a));
 plane.position.set(-620,1855,-265);plane.quaternion=Quaternion.FromEulerAngles(-.05,1.1,.32);
 for(const t of [0,3.49,16,20]){
  frameCloudFilm(t,camera,plane,false);camera.updateMatrixWorld();
  const p=Vector3.TransformCoordinates(plane.position,camera.view.multiply(camera.projection));
  assert.ok(Math.abs(p.x)<1e-6&&Math.abs(p.y)<1e-6&&Math.abs(p.z)<1);
 }
 const before=camera.quaternion.clone();
 frameCloudFilm(9,camera,plane,true);assert.ok(before.equals(camera.quaternion));
 frameCloudFilm(9,camera,plane,false);assert.ok(!before.equals(camera.quaternion));
});
