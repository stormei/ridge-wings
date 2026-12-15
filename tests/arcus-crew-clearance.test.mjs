import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadArcus} from '../src/aircraft/arcus/arcus-s-aircraft.js';import {fitArcusCrew} from '../src/aircraft/arcus/arcus-crew.js';
test('front lower clothing stays within the nose below the wordmark without moving upper body, hands or rear pilot',async()=>{
 const loader={loadAsync:async url=>{const b=fs.readFileSync(new URL('../public'+url,import.meta.url)),l=new GLTFLoader();l.register(()=>({name:'TEST_TEXTURE',loadTexture:async()=>new T.Texture()}));return l.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');}};
 const aircraft=await loadArcus(loader),source=(await loader.loadAsync('/models/sailplane/ask21-crew.glb')).scene,originals=new Map();source.traverse(o=>{if(o.isMesh)originals.set(o,{geometry:o.geometry,position:o.geometry.attributes.position.array.slice(),normal:o.geometry.attributes.normal.array.slice(),uv:o.geometry.attributes.uv.array.slice()});});
 const crew=fitArcusCrew(source,[aircraft.levels.get(0).getPilotEye(0),aircraft.levels.get(0).getPilotEye(1)],{getStickGrip:(...a)=>aircraft.getStickGrip(...a)});aircraft.model.add(crew.root);aircraft.model.updateMatrixWorld(true);crew.update(0,{bank:0});
 const fuselage=[];aircraft.model.traverse(o=>{if(o.isMesh&&/^FUSELAGE/.test(o.userData.simulator_node_name??o.parent?.userData.simulator_node_name??o.name))fuselage.push(o);});
 const ray=new T.Raycaster(),point=new T.Vector3(),before=new T.Vector3();let oldExcess=-Infinity,clearance=Infinity,checked=0;
 crew.occupants[0].traverse(mesh=>{if(!mesh.isMesh)return;const old=originals.get(mesh),g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal,w=g.attributes.crewArmWeights;
  assert.deepEqual(old.geometry.attributes.position.array,old.position,'donor geometry retained');assert.equal(g.index?.count,old.geometry.index?.count);assert.deepEqual(g.attributes.uv.array,old.uv,'authored UVs retained');
  for(let i=0;i<p.count;i++){
   assert.equal(p.getY(i),old.position[i*3+1]);assert.equal(p.getZ(i),old.position[i*3+2]);
   if(old.position[i*3+1]>=.56){assert.equal(p.getX(i),old.position[i*3]);assert.deepEqual([n.getX(i),n.getY(i),n.getZ(i)],Array.from(old.normal.subarray(i*3,i*3+3)));}
   assert([n.getX(i),n.getY(i),n.getZ(i)].every(Number.isFinite));
   if(w&&w.getX(i)+w.getY(i)+w.getZ(i)>0)continue;
   point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);if(point.y>.05||point.z<1||point.z>2.6)continue;
   before.fromArray(old.position,i*3).applyMatrix4(mesh.matrixWorld);const side=point.x>0?1:-1;ray.set(new T.Vector3(side*2,point.y,point.z),new T.Vector3(-side,0,0));const hit=ray.intersectObjects(fuselage,false)[0];if(!hit)continue;
   checked++;oldExcess=Math.max(oldExcess,side*(before.x-hit.point.x));clearance=Math.min(clearance,side*(hit.point.x-point.x));
  }
 });
 assert(checked>100);assert(oldExcess>.005,'reproduce the original visible protrusion');assert(clearance>.001,'corrected clothing is behind the opaque shell');
 crew.occupants[1].traverse(o=>{if(o.isMesh)assert.deepEqual(o.geometry.attributes.position.array,originals.get(o).position,'rear pilot fit unchanged');});
 assert.equal(crew.arms.length,1);assert(crew.arms[0].reachError<.025);crew.dispose();aircraft.dispose();
});
