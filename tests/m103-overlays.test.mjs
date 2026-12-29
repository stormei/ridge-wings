import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionCamera,InspectionFrame} from '../src/rendering/babylon/inspection.js';
import {FlightProjection} from '../src/ui/flight-projection.js';
import {makeGhost} from '../src/flight/igc-ghost.js';

test('thermal and IGC labels share the camera projection and detect points behind the eye',()=>{
 const camera=new InspectionCamera(90,2,.2,1000);
 camera.position.set(10000,3000,20000);
 camera.lookAt(10000,3000,19900);
 const view=new FlightProjection().sync(camera),point=new Vector3();
 view.project({x:10100,y:3025,z:19900},point);
 assert.ok(Math.abs(point.x-.5)<1e-6);
 assert.ok(Math.abs(point.y-.25)<1e-6);
 assert.ok(point.z<1&&point.z>0);
 view.project({x:10100,y:3025,z:20100},point);
 assert.ok(point.z>1&&point.x<0);
});

test('IGC marker maintains dimensions, outward winding and YXZ attitude under bank',()=>{
 const scene=new InspectionFrame(),ghost=makeGhost(scene);
 assert.equal(ghost.visible,false);
 assert.equal(ghost.children.length,7);
 assert.equal(ghost.children[0].scale.z,3.5);
 const geometry=ghost.children[0].geometry;
 assert.equal(geometry.index.count,288*3);
 const {normal,position}=geometry.attributes;
 for(let i=16;i<160;i++){
  const n=Vector3.FromArray(normal.array,3*i),p=Vector3.FromArray(position.array,3*i);
  assert.ok(Vector3.Dot(n,p)>.95);
 }
 const pitch=.3,yaw=1.2,roll=-.48;
 ghost.rotation.set(pitch,yaw,roll);ghost.position.set(80,110,20);
 ghost.updateWorld(Matrix.Identity());
 const nose=Vector3.TransformNormal(new Vector3(0,0,1),ghost.world);
 const expected=new Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
 assert.ok(Vector3.Distance(nose,expected)<1e-6);
 assert.deepEqual(ghost.world.getTranslation().asArray(),[80,110,20]);
 ghost.dispose();
 assert.equal(scene.airfieldParts.length,0);
});
