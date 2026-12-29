import {readPoint} from '../src/aircraft/arcus/arcus-geometry.js';
import {FlightPart} from './flight-part-fixture.mjs';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';

import {prepareArcus} from '../src/aircraft/arcus/arcus-s-aircraft.js';import {fitArcusCrew} from '../src/aircraft/arcus/arcus-crew.js';
async function load(path){return (await fixture.parse(fs.readFileSync(new URL(path,import.meta.url)))).scene;}
test('front hand follows the stick while the rear arm retains its original pose',async()=>{
 const aircraft=prepareArcus(await load('../public/models/arcus-s/arcus-s-lod0.glb'));
 const crew=fitArcusCrew(await load('../public/models/sailplane/ask21-crew.glb'),[aircraft.getPilotEye(0),aircraft.getPilotEye(1)],{getStickGrip:(...args)=>aircraft.getStickGrip(...args)});
 const root=new FlightPart(fixture.world,'Group');root.attach(aircraft.model);root.attach(crew.root);root.position.set(120,900,-80);Quaternion.RotationYawPitchRollToRef(.8,.2,-.3,root.quaternion);root.updateMatrixWorld(true);
 assert.equal(crew.arms.length,1);
 crew.occupants[1].traverse(mesh=>{if(mesh.isMesh)assert.equal(mesh.geometry.attributes.crewArmWeights,undefined,'Rear pilot has no arm deformation');});
 const before=crew.arms.map(a=>a.meshes.map(m=>Array.from(m.geometry.attributes.position.array)));
 crew.update(0);let maxReachError=0;
 for(const roll of [-1,0,1])for(const pitch of [-1,0,1]){
  aircraft.setSticks(roll,pitch);crew.update(1/60);
  crew.arms.forEach((arm,i)=>{
   const target=new Vector3(),q=new Quaternion();aircraft.getStickGrip(i,target,q);
   const hand=Vector3.TransformCoordinates(arm.palm.clone(),arm.matrices[2]);Vector3.TransformCoordinatesToRef(hand,crew.occupants[i].children[0].node.computeWorldMatrix(true),hand);assert(Vector3.Distance(hand,target)<1e-6);
   assert(arm.matrices.every(m=>m.m.every(Number.isFinite)));maxReachError=Math.max(maxReachError,arm.reachError);
   const palmVertices=new Vector3();let count=0,crossingFingers=0,restingHand=0;
   arm.meshes.forEach(mesh=>{const p=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv,w=mesh.geometry.attributes.crewArmWeights;for(let k=0;k<p.count;k++){
    if(!(uv.getX(k)>.212&&uv.getX(k)<.40&&uv.getY(k)>.104&&uv.getY(k)<.35))continue;
    if(p.getX(k)<-.055){assert.equal(w.getX(k)+w.getY(k)+w.getZ(k),0,'Resting hand remains in its original pose');restingHand++;continue;}
    if(p.getZ(k)>-3)continue; // Small equipment UV overlap, not skin geometry.
    assert.equal(w.getZ(k),1,'Every gripping finger follows the hand, including vertices across X=0');
    assert.equal(w.getX(k)+w.getY(k),0);crossingFingers+=p.getX(k)<-.028?1:0;
    const point=readPoint(p,k,new Vector3()),sum=w.getX(k)+w.getY(k)+w.getZ(k),deformed=point.clone().scaleInPlace(1-sum);
    for(let j=0;j<3;j++)deformed.addInPlace(Vector3.TransformCoordinates(point.clone(),arm.matrices[j]).scale(w.array[k*3+j]));
    assert(Vector3.Distance(deformed,Vector3.TransformCoordinates(point.clone(),arm.matrices[2]))<1e-7,'Whole hand deforms rigidly without pinned fingers');
    Vector3.TransformCoordinatesToRef(deformed,mesh.node.computeWorldMatrix(true),deformed);palmVertices.addInPlace(deformed);count++;
   }});
   assert.equal(count,236);assert(crossingFingers>0);assert.equal(restingHand,238);
   assert(Vector3.Distance(palmVertices.scale(1/count),target)<.065,'Actual hand vertices stay near the grip');
   for(const mesh of arm.meshes){const p=mesh.geometry.attributes.position,w=mesh.geometry.attributes.crewArmWeights,seams=new Map();for(let k=0;k<p.count;k++){
    const key=[p.getX(k),p.getY(k),p.getZ(k)].map(v=>Math.round(v*1e6)).join(','),weight=[w.getX(k),w.getY(k),w.getZ(k)];
    if(seams.has(key))assert.deepEqual(weight,seams.get(key),'Split UV vertices cannot tear apart');else seams.set(key,weight);
   }}
   arm.meshes.forEach((mesh,j)=>{assert.deepEqual(Array.from(mesh.geometry.attributes.position.array),before[i][j]);const p=mesh.geometry.attributes.position,w=mesh.geometry.attributes.crewArmWeights;let affected=0;for(let k=0;k<w.count;k++){const sum=w.getX(k)+w.getY(k)+w.getZ(k);assert(sum<=1.000001);affected+=sum>.1?1:0;if(p.getY(k)>(i?.06355:0)+.90||p.getY(k)<.4)assert.equal(sum,0,'Head and legs remain fixed');}if(p.count>1000)assert(affected>20);});
  });
 }
 assert(maxReachError<.02,`Arm reach error ${maxReachError}m`);crew.dispose();aircraft.dispose();
});
