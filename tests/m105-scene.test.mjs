import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createFlightRoot} from '../src/aircraft/flight-part.js';
import {syncAircraftPose} from '../src/rendering/babylon/me-submission.js';
import {updatePassList} from '../src/rendering/babylon/as33-depth.js';

function fixture(t){
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>engine.dispose());
 return new Scene(engine);
}

test('moving aircraft updates each node once and isolates same-frame control edits',t=>{
 const scene=fixture(t);
 const [root,stick,grip,seat]=['root','stick','grip','seat'].map(name=>createFlightRoot(scene,name));
 root.attach(stick);root.attach(seat);stick.attach(grip);
 grip.bindSkin({});
 grip.matrixAutoUpdate=false;
 grip.position.set(.012,.025,-.016);
 stick.scale.set(-1,1.25,.8);
 seat.position.set(.1,.2,.3);
 root.updateMatrixWorld();
 const updates=[0,0,0,0];
 const parts=[root,stick,grip,seat];
 parts.forEach((p,i)=>p.node.onAfterWorldMatrixUpdateObservable.add(()=>updates[i]++));
 for(let i=1;i<=12;i++){
  scene.incrementRenderId();
  root.position.set(62342+i*.1,1000,-45678);
  Quaternion.RotationYawPitchRollToRef(.7,i*.01,-.8,root.quaternion);
  root.updateMatrixWorld();
  root.updateMatrixWorld();
  assert.deepEqual(updates,[i,i,i,i]);
 }
 stick.position.y=.01;
 stick.updateMatrix();
 stick.position.y=0;
 root.updateMatrixWorld();
 assert.equal(stick.local.m[13],0);
 stick.position.y+=.002;
 grip.updateWorldMatrix(true,false);
 assert.deepEqual(updates,[12,13,13,12]);
 seat.attach(grip);
 root.updateMatrixWorld();
 assert.deepEqual(updates,[12,13,14,12]);
 seat.remove(grip);
 grip.updateMatrixWorld();
 assert.deepEqual(updates,[12,13,15,12]);
 for(const part of parts){
  const world=Array.from(part.matrixWorld.elements);
  const reference=part.node.computeWorldMatrix(true);
  assert.deepEqual(world,Array.from(reference.m));
  if(part===grip)assert.deepEqual(grip.unbind.m,Matrix.Invert(reference).m);
 }
});

test('a frozen draw follows cockpit origin, rotation and exterior transitions without altering picking coordinates',t=>{
 const scene=fixture(t),mesh=new Mesh('panel',scene),matrix=Matrix.Identity();
 const entry={mesh,matrix},origin=new Vector3(62342,1000,-45678);
 const world=Matrix.Translation(origin.x+.001,origin.y,origin.z);
 const source=world.clone();
 syncAircraftPose(entry,world.m,origin);
 assert.equal(matrix.m[12],world.m[12]-origin.x);
 const revision=matrix.updateFlag;
 syncAircraftPose(entry,world.m,origin);
 assert.equal(matrix.updateFlag,revision);
 origin.y++;
 syncAircraftPose(entry,world.m,origin);
 assert.equal(matrix.m[13],-1);
 syncAircraftPose(entry,world.m,null);
 assert.deepEqual(matrix.m,source.m);
 assert.deepEqual(world.m,source.m);
 const rotated=Matrix.RotationY(.4).setTranslation(world.getTranslation());
 syncAircraftPose(entry,rotated.m,null);
 assert.deepEqual(mesh.getWorldMatrix().m,rotated.m);
});

test('stable pass lists avoid writes and still handle reordering, empty and resumed passes',()=>{
 let writes=0;
 const target={renderList:new Proxy([1,2,3],{set(a,k,v){writes++;a[k]=v;return true;}})};
 updatePassList(target,[1],[2,3]);
 assert.equal(writes,0);
 updatePassList(target,[3,2,1]);
 assert.deepEqual(target.renderList,[3,2,1]);
 updatePassList(target,[]);
 assert.deepEqual(target.renderList,[]);
 updatePassList(target,[4]);
 assert.deepEqual(target.renderList,[4]);
});
