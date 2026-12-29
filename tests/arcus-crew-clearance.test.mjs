import {Ray} from '@babylonjs/core/Culling/ray.js';
import {readPoint} from '../src/aircraft/arcus/arcus-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {loadArcus} from '../src/aircraft/arcus/arcus-s-aircraft.js';import {fitArcusCrew} from '../src/aircraft/arcus/arcus-crew.js';
test('front lower clothing stays within the nose below the wordmark without moving upper body, hands or rear pilot',async()=>{
 const loader={loadAsync:async url=>{const b=fs.readFileSync(new URL('../public'+url,import.meta.url));return fixture.parse(b);}};
 const aircraft=await loadArcus(fixture.world,{loadAsset:(_,url)=>loader.loadAsync(url)}),source=(await loader.loadAsync('/models/sailplane/ask21-crew.glb')).scene,originals=new Map();source.traverse(o=>{if(o.isMesh)originals.set(o,{geometry:o.geometry,position:o.geometry.attributes.position.array.slice(),normal:o.geometry.attributes.normal.array.slice(),uv:o.geometry.attributes.uv.array.slice()});});
 const crew=fitArcusCrew(source,[aircraft.levels.get(0).getPilotEye(0),aircraft.levels.get(0).getPilotEye(1)],{getStickGrip:(...a)=>aircraft.getStickGrip(...a)});aircraft.model.attach(crew.root);aircraft.model.updateMatrixWorld(true);crew.update(0,{bank:0});
 const fuselage=[];aircraft.model.traverse(o=>{if(o.isMesh&&/^FUSELAGE/.test(o.userData.simulator_node_name??o.parent?.userData.simulator_node_name??o.name))fuselage.push(o);});
 const triangles=[];
 for(const mesh of fuselage){
  const {index,attributes:{position:p}}=mesh.geometry;
  const points=Array.from({length:p.count},(_,i)=>Vector3.TransformCoordinates(readPoint(p,i,new Vector3()),mesh.node.getWorldMatrix()));
  for(let j=0;j<(index?.count??p.count);j+=3)triangles.push([0,1,2].map(i=>points[index?index.getX(i+j):i+j]));
 }
 const ray=new Ray(new Vector3(),new Vector3()),point=new Vector3(),before=new Vector3();let oldExcess=-Infinity,clearance=Infinity,checked=0;
 crew.occupants[0].traverse(mesh=>{if(!mesh.isMesh)return;const old=originals.get(mesh),g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal,w=g.attributes.crewArmWeights;
  assert.deepEqual(old.geometry.attributes.position.array,old.position,'donor geometry retained');assert.equal(g.index?.count,old.geometry.index?.count);assert.deepEqual(g.attributes.uv.array,old.uv,'authored UVs retained');
  for(let i=0;i<p.count;i++){
   assert.equal(p.getY(i),old.position[i*3+1]);assert.equal(p.getZ(i),old.position[i*3+2]);
   if(old.position[i*3+1]>=.56){assert.equal(p.getX(i),old.position[i*3]);assert.deepEqual([n.getX(i),n.getY(i),n.getZ(i)],Array.from(old.normal.subarray(i*3,i*3+3)));}
   assert([n.getX(i),n.getY(i),n.getZ(i)].every(Number.isFinite));
   if(w&&w.getX(i)+w.getY(i)+w.getZ(i)>0)continue;
   Vector3.TransformCoordinatesToRef(readPoint(p,i,point),mesh.node.getWorldMatrix(),point);if(point.y>.05||point.z<1||point.z>2.6)continue;
   Vector3.TransformCoordinatesToRef(Vector3.FromArray(old.position,i*3),mesh.node.getWorldMatrix(),before);const side=point.x>0?1:-1;ray.origin.set(side*2,point.y,point.z);ray.direction.set(-side,0,0);
   let distance=Infinity;
   for(const [a,b,c] of triangles){
    if(point.z<Math.min(a.z,b.z,c.z)||point.z>Math.max(a.z,b.z,c.z))continue;
    const hit=ray.intersectsTriangle(a,b,c);if(hit&&hit.distance>=0)distance=Math.min(distance,hit.distance);
   }
   if(!Number.isFinite(distance))continue;
   const hitX=side*(2-distance);
   checked++;oldExcess=Math.max(oldExcess,side*(before.x-hitX));clearance=Math.min(clearance,side*(hitX-point.x));
  }
 });
 assert(checked>100);assert(oldExcess>.005,'reproduce the original visible protrusion');assert(clearance>.001,'corrected clothing is behind the opaque shell');
 crew.occupants[1].traverse(o=>{if(o.isMesh)assert.deepEqual(o.geometry.attributes.position.array,originals.get(o).position,'rear pilot fit unchanged');});
 assert.equal(crew.arms.length,1);assert(crew.arms[0].reachError<.025);crew.dispose();aircraft.dispose();
});
