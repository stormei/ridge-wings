import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {loadAuthoredDiscus} from '../src/aircraft/discus/discus2b-aircraft.js';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {bindDiscusSystems,discusGaugeAngles} from '../src/aircraft/discus/discus2b-systems.js';

test('printed Discus scales use km/h, metres and signed m/s',()=>{
 const a=discusGaugeAngles({speedKts:100/1.852,altitudeM:1500,varioMps:3,backupVarioMps:-3});
 assert(Math.abs(a.asi+50)<1e-9);assert.equal(a.alt,540);assert.equal(a.thousands,54);
 assert.equal(a.vario,90);assert.equal(a.backup,-90);
 const safe=discusGaugeAngles({speedKts:NaN,altitudeM:Infinity,varioMps:999});
 assert(Object.values(safe).every(Number.isFinite));assert.equal(safe.vario,150);
});

test('actual asset needles pivot on dial centres and gear returns to the authored down pose',async()=>{
 const bytes=await fs.readFile(new URL('../public/models/discus-2b/discus-2b-lod0.glb',import.meta.url));
 const engine=new NullEngine(),host=new Scene(engine);host.useRightHandedSystem=true;
 const api=await loadAuthoredDiscus(host,{bytes,imageDecoder:()=>({width:512,height:512})});
 const scene=api.model;
 const before=[];
 scene.traverse(o=>{if(o.isMesh)before.push({o,geometry:o.geometry,attributes:Object.fromEntries(Object.entries(o.geometry.attributes).map(([n,a])=>[n,a.array.slice()]))});});
 const doors=['L','R'].map(s=>{const node=scene.getObjectByName(`GEAR_DOOR_${s}`);return {node,q:node.quaternion.clone()};});
 const wheel=scene.getObjectByName('GEAR_WHEEL'),wheelPosition=wheel.position.clone();
 const systems=bindDiscusSystems(scene);const angles=systems.updateGauges({speedKts:100/1.852,altitudeM:1500,varioMps:3,backupVarioMps:-3});
 for(const [key,n] of Object.entries(systems.needles)){
  const a=angles[key]*Math.PI/180,target=n.up.scale(Math.cos(a)).add(n.right.scale(Math.sin(a)));
  assert(Vector3.Distance(n.tip.applyRotationQuaternion(n.pivot.quaternion),target)<2e-6,key);
  assert(n.needle.parent===n.pivot);
 }
 assert(systems.wheelTravel>.3&&systems.wheelTravel<.5);
 for(const position of [1,.5,0,.5,1]){
  systems.setGear(position);scene.updateWorldMatrix(true,true);
  scene.traverse(o=>assert([...o.position.asArray(),...o.quaternion.asArray()].every(Number.isFinite)));
  if(position===0){assert.equal(wheel.visible,false);assert(wheel.position.y>wheelPosition.y+.3);}
 }
 assert(wheel.position.equals(wheelPosition));assert.equal(wheel.visible,true);
 doors.forEach(d=>assert(2*Math.acos(Math.min(1,Math.abs(Quaternion.Dot(d.node.quaternion.normalizeToNew(),d.q.normalizeToNew()))))<1e-7));
 systems.dispose();systems.dispose();
 for(const b of before){assert.equal(b.o.geometry,b.geometry);for(const [name,data]of Object.entries(b.attributes))assert.deepEqual(b.o.geometry.attributes[name].array,data);}
 api.dispose();assert.equal(host.transformNodes.length,0);engine.dispose();
});
