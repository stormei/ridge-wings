import test from 'node:test';
import assert from 'node:assert/strict';
import {InstancedBufferGeometry,InstancedInterleavedBuffer,InterleavedBufferAttribute,Float32BufferAttribute,Group,Mesh,BoxGeometry,MeshStandardMaterial,Texture} from 'three';
import {createArrivalPreparation} from '../src/rendering/babylon/arrival-preparation.js';
import {arrivalWear,createRunwayWearTexture,createApronWearTexture} from '../src/scenery/bjorli/bjorli-apron-wear.js';

test('sliced ENLB wear matches every synchronous texel',()=>{
 const job=arrivalWear();
 let n=0,t=0;
 while(!job.pixels.apron&&n++<500)job.step(()=>t+=2);
 assert.ok(n>100&&n<500);
 for(const [key,create] of [['runway',createRunwayWearTexture],['apron',createApronWearTexture]]){
  const a=create(),b=create(job.pixels[key]);
  assert.equal(b.image.data,job.pixels[key]);
  assert.deepEqual(b.image.data,a.image.data);
  assert.equal(b.image.width,a.image.width);
  assert.equal(b.image.height,a.image.height);
  a.dispose();b.dispose();
 }
});

test('arrival admission shares textures, handles late assets and cancels detached work',()=>{
 const root=new Group(),scene=new Group(),map=new Texture({width:1,height:1});
 scene.add(root);
 const calls=[],renderer={materials:{texture:t=>calls.push(t)},prepareArrivalMesh(o,owner,retry){
  calls.push(retry?'retry':o);return true;
 }};
 const q=renderer.arrivalPreparation=createArrivalPreparation(root,renderer);
 const a=new Mesh(new BoxGeometry(),new MeshStandardMaterial({map})),b=a.clone();
 root.visible=false;
 root.add(a);
 q.enqueue(root);
 root.add(b);q.enqueue(root);
 assert.deepEqual(calls,[]);
 q.step();assert.deepEqual(calls,[map]);
 q.step();assert.deepEqual(calls,[map,a]);
 root.remove(b);q.step();q.step();q.step();
 assert.deepEqual(calls,[map,a,'retry']);
 assert.equal(root.visible,false);
 root.add(b.clone());q.enqueue(root);
 root.removeFromParent();assert.equal(q.active,false);q.step();
 q.dispose();scene.add(root);q.enqueue(root);q.step();
 assert.equal(q.active,false);
 assert.equal(renderer.arrivalPreparation,null);
 assert.equal(calls.length,3);
});

test('a superseded queue cannot remove the next arrival',()=>{
 const r={materials:{texture:()=>{}}};
 const old=createArrivalPreparation(new Group(),r);
 const next=r.arrivalPreparation=createArrivalPreparation(new Group(),r);
 old.dispose();
 assert.equal(r.arrivalPreparation,next);
});

test('unresolved arrival work yields to other draws and retries only once',()=>{
 const scene=new Group(),root=new Group();
 scene.add(root);
 const a=new Mesh(new BoxGeometry(),new MeshStandardMaterial()),b=a.clone();
 root.add(a,b);
 const seen=[];
 const q=createArrivalPreparation(root,{prepareArrivalMesh(mesh){seen.push(mesh);return true;}});
 q.enqueue(root);
 for(let i=0;i<10;i++)q.step();
 assert.deepEqual(seen,[a,b,a,b]);
 q.dispose();
});
import {forestPageBytes,forestRetention} from '../src/rendering/babylon/forest-residency.js';

test('hidden forest residency charges per page, stops on detach and honours both limits',()=>{
 const root=new Group(),group=new Group();
 root.add(group);
 const g=new InstancedBufferGeometry();
 g.setIndex([0,1,2]);
 g.setAttribute('position',new Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));
 const buffer=new InstancedInterleavedBuffer(new Float32Array(32),16);
 g.setAttribute('baseHeight',new InterleavedBufferAttribute(buffer,4,0));
 g.setAttribute('shape',new InterleavedBufferAttribute(buffer,4,4));
 const object=new Mesh(g);
 group.add(object);
 assert.equal(forestPageBytes(object),0);
 object.name='Forest LOD 1';
 const bytes=forestPageBytes(object);
 assert.equal(bytes,128+12+36+36);
 const entry={mesh:{isDisposed:()=>false},pageBytes:bytes,pageGeometry:g};
 for(const pool of [forestRetention(bytes,3),forestRetention(3*bytes,1)]){
  pool.begin();
  assert.ok(pool.retain(object,entry,root,181));
  assert.equal(pool.retain(object,entry,root,181),false);
  pool.begin();
  assert.equal(pool.retain(object,entry,root,3601),false);
  assert.equal(pool.retain(object,{...entry,pageGeometry:null},root,200),false);
  group.removeFromParent();
  assert.equal(pool.retain(object,entry,root,200),false);
  root.add(group);
  assert.ok(pool.retain(object,entry,root,2500));
 }
});
