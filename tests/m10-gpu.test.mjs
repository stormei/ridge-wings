import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BufferAttribute,BufferGeometry,Mesh,MeshStandardMaterial,PerspectiveCamera,Vector3} from 'three';
import {airfieldClusters,airfieldSample} from '../src/rendering/babylon/airfield-sample.js';

function view(size=1000,fov=90){
 const camera=new PerspectiveCamera(fov,1,.1,30000);
 const e=camera.projectionMatrix.elements;
 const target={samples:1,activeCamera:{elements:e},getRenderWidth:()=>size,getRenderHeight:()=>size};
 return {camera,e,target};
}

function separated(){
 const g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(new Float32Array([
  -2,-2,0,-2.1,-2,0,-2,-2.1,0, 2,2,0,2.1,2,0,2,2.1,0
 ]),3));
 g.setIndex(Array.from({length:3000},(_,i)=>i%6));
 const object=new Mesh(g,new MeshStandardMaterial());
 object.position.z=-1000;
 object.updateMatrixWorld();
 return object;
}

test('a gap between two occupied cells is safe only at the current jitter and transform',()=>{
 const {camera,target,e}=view();
 const object=separated(),stats={tested:0,skipped:0,indices:0};
 const cache=airfieldClusters([object],stats);
 const draw=()=>airfieldSample(object,camera,target,cache);
 assert.equal(airfieldSample(object,camera,target),true);
 assert.equal(draw(),false);
 assert.deepEqual(stats,{tested:1,skipped:1,indices:3000});
 e[8]=e[9]=.001;
 assert.equal(draw(),true);
 e[8]=e[9]=0;
 object.position.set(1,1,-1000);
 object.updateMatrixWorld();
 assert.equal(draw(),true);
 object.position.set(0,0,-450);
 object.updateMatrixWorld();
 assert.equal(draw(),true);
});

test('modified buffers, partial draws, animated, displaced and multisampled views use ordinary path',()=>{
 for(const mutate of [
  o=>o.geometry.index.needsUpdate=true,
  o=>o.geometry.attributes.position.needsUpdate=true,
  o=>o.geometry.setAttribute('position',o.geometry.attributes.position.clone()),
  o=>o.geometry.setIndex(o.geometry.index.clone()),
  o=>o.geometry.setDrawRange(0,1500),
  o=>o.morphTargetInfluences=[1],
  o=>o.material.wireframe=true,
  o=>o.material.displacementMap={},
  (_,target)=>target.samples=4
 ]){
  const {camera,target}=view(),object=separated(),cache=airfieldClusters([object]);
  mutate(object,target);
  assert.equal(airfieldSample(object,camera,target,cache),true,String(mutate));
 }
});

// Read the largest indexed primitive from the parked aircraft asset. Avoid
// image decoding, material conversion and any dependence on a GPU device.
function parkedPrimitive(){
 const file=readFileSync(new URL('../public/models/eurofox-2k/eurofox-2k.glb',import.meta.url));
 const end=20+file.readUInt32LE(12),gltf=JSON.parse(file.toString('utf8',20,end));
 const p=gltf.meshes.flatMap(mesh=>mesh.primitives)
  .sort((a,b)=>gltf.accessors[b.indices].count-gltf.accessors[a.indices].count)[0];
 function attribute(id,components){
  const a=gltf.accessors[id],v=gltf.bufferViews[a.bufferView];
  assert.equal(v.byteStride,undefined);
  const Typed=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType];
  const start=file.byteOffset+end+8+(v.byteOffset??0)+(a.byteOffset??0);
  return new BufferAttribute(new Typed(file.buffer,start,a.count*components),components);
 }
 const g=new BufferGeometry();
 g.setAttribute('position',attribute(p.attributes.POSITION,3));
 g.setIndex(attribute(p.indices,1));
 return new Mesh(g,new MeshStandardMaterial());
}

test('every rejected parked draw misses every sample using direct independent triangle projections',t=>{
 const size=900,{camera,target,e}=view(size,47),object=parkedPrimitive();
 const stats={tested:0,skipped:0,indices:0},cache=airfieldClusters([object],stats);
 const {index,attributes:{position}}=object.geometry;
 const point=new Vector3(),x=new Float64Array(position.count),y=new Float64Array(position.count);
 const misses=(v,a,b,c)=>Math.ceil(Math.min(v[a],v[b],v[c])-.5)>Math.max(v[a],v[b],v[c])-.5;
 camera.position.set(234,16,-81);
 camera.rotation.set(.12,-.34,.08);
 camera.updateMatrixWorld();
 for(let i=0;i<256;i++){
  e[8]=((i%4)-1.5)*.5/size;
  e[9]=((i*3%4)-1.5)*.5/size;
  object.rotation.set(i*.23,i*.14,i*.37);
  object.scale.set(i%2?1:-1,1,1);
  object.position.set(Math.sin(i)*92,Math.cos(i*.13)*60,-1000-13*i).applyMatrix4(camera.matrixWorld);
  object.updateMatrixWorld();
  if(!airfieldSample(object,camera,target)||airfieldSample(object,camera,target,cache))continue;
  for(let j=0;j<position.count;j++){
   point.fromBufferAttribute(position,j).applyMatrix4(object.matrixWorld).project(camera);
   x[j]=(1+point.x)*size*.5;
   y[j]=(1+point.y)*size*.5;
  }
  for(let j=0;j<index.count;j+=3){
   const a=index.array[j],b=index.array[j+1],c=index.array[j+2];
   if(!misses(x,a,b,c)&&!misses(y,a,b,c))assert.fail('possible sample at pose '+i+' index '+j);
  }
 }
 t.diagnostic(JSON.stringify(stats));
 assert.ok(stats.skipped>0);
 assert.equal(stats.indices,stats.skipped*index.count);
});
