import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareArcus} from '../src/aircraft/arcus/arcus-s-aircraft.js';import {fitArcusCrew} from '../src/aircraft/arcus/arcus-crew.js';
async function load(path){const b=fs.readFileSync(new URL(path,import.meta.url)),loader=new GLTFLoader();loader.register(()=>({name:'TEST_TEXTURE',loadTexture:async()=>new THREE.Texture()}));return(await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')).scene;}
test('front hand follows the stick while the rear arm retains its original pose',async()=>{
 const aircraft=prepareArcus(await load('../public/models/arcus-s/arcus-s-lod0.glb'));
 const crew=fitArcusCrew(await load('../public/models/sailplane/ask21-crew.glb'),[aircraft.getPilotEye(0),aircraft.getPilotEye(1)],{getStickGrip:(...args)=>aircraft.getStickGrip(...args)});
 const root=new THREE.Group();root.add(aircraft.model,crew.root);root.position.set(120,900,-80);root.rotation.set(.2,.8,-.3);root.updateMatrixWorld(true);
 assert.equal(crew.arms.length,1);
 crew.occupants[1].traverse(mesh=>{if(mesh.isMesh)assert.equal(mesh.geometry.attributes.crewArmWeights,undefined,'Rear pilot has no arm deformation');});
 const before=crew.arms.map(a=>a.meshes.map(m=>Array.from(m.geometry.attributes.position.array)));
 crew.update(0);let maxReachError=0;
 for(const roll of [-1,0,1])for(const pitch of [-1,0,1]){
  aircraft.setSticks(roll,pitch);crew.update(1/60);
  crew.arms.forEach((arm,i)=>{
   const target=new THREE.Vector3(),q=new THREE.Quaternion();aircraft.getStickGrip(i,target,q);
   const hand=arm.palm.clone().applyMatrix4(arm.matrices[2]);crew.occupants[i].children[0].localToWorld(hand);assert(hand.distanceTo(target)<1e-6);
   assert(arm.matrices.every(m=>m.elements.every(Number.isFinite)));maxReachError=Math.max(maxReachError,arm.reachError);
   const palmVertices=new THREE.Vector3();let count=0,crossingFingers=0,restingHand=0;
   arm.meshes.forEach(mesh=>{const p=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv,w=mesh.geometry.attributes.crewArmWeights;for(let k=0;k<p.count;k++){
    if(!(uv.getX(k)>.212&&uv.getX(k)<.40&&uv.getY(k)>.104&&uv.getY(k)<.35))continue;
    if(p.getX(k)<-.055){assert.equal(w.getX(k)+w.getY(k)+w.getZ(k),0,'Resting hand remains in its original pose');restingHand++;continue;}
    if(p.getZ(k)>-3)continue; // Small equipment UV overlap, not skin geometry.
    assert.equal(w.getZ(k),1,'Every gripping finger follows the hand, including vertices across X=0');
    assert.equal(w.getX(k)+w.getY(k),0);crossingFingers+=p.getX(k)<-.028?1:0;
    const point=new THREE.Vector3().fromBufferAttribute(p,k),sum=w.getX(k)+w.getY(k)+w.getZ(k),deformed=point.clone().multiplyScalar(1-sum);
    for(let j=0;j<3;j++)deformed.addScaledVector(point.clone().applyMatrix4(arm.matrices[j]),w.array[k*3+j]);
    assert(deformed.distanceTo(point.clone().applyMatrix4(arm.matrices[2]))<1e-7,'Whole hand deforms rigidly without pinned fingers');
    mesh.localToWorld(deformed);palmVertices.add(deformed);count++;
   }});
   assert.equal(count,236);assert(crossingFingers>0);assert.equal(restingHand,238);
   assert(palmVertices.divideScalar(count).distanceTo(target)<.065,'Actual hand vertices stay near the grip');
   for(const mesh of arm.meshes){const p=mesh.geometry.attributes.position,w=mesh.geometry.attributes.crewArmWeights,seams=new Map();for(let k=0;k<p.count;k++){
    const key=[p.getX(k),p.getY(k),p.getZ(k)].map(v=>Math.round(v*1e6)).join(','),weight=[w.getX(k),w.getY(k),w.getZ(k)];
    if(seams.has(key))assert.deepEqual(weight,seams.get(key),'Split UV vertices cannot tear apart');else seams.set(key,weight);
   }}
   arm.meshes.forEach((mesh,j)=>{assert.deepEqual(Array.from(mesh.geometry.attributes.position.array),before[i][j]);const p=mesh.geometry.attributes.position,w=mesh.geometry.attributes.crewArmWeights;let affected=0;for(let k=0;k<w.count;k++){const sum=w.getX(k)+w.getY(k)+w.getZ(k);assert(sum<=1.000001);affected+=sum>.1?1:0;if(p.getY(k)>(i?.06355:0)+.90||p.getY(k)<.4)assert.equal(sum,0,'Head and legs remain fixed');}if(p.count>1000)assert(affected>20);});
  });
 }
 assert(maxReachError<.02,`Arm reach error ${maxReachError}m`);crew.dispose();aircraft.dispose();
});
