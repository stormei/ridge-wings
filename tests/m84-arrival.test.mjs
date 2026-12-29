import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightWorld} from '../src/rendering/babylon/flight-world.js';
import {GroundPart,GroundMap,groundStyle,groundGeometry,plane} from '../src/scenery/airfield/ground.js';
const draw=map=>new GroundPart(plane(1,1),groundStyle({map}));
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
 const root=new FlightWorld(0,0),scene=new FlightWorld(0,0),map=new GroundMap(new Uint8Array(4),1,1);
 scene.add(root);
 const calls=[],renderer={materials:{texture:t=>calls.push(t)},prepareArrivalMesh(o,owner,retry){
  calls.push(retry?'retry':o);return true;
 }};
 const q=renderer.arrivalPreparation=createArrivalPreparation(root,renderer);
 const a=draw(map),b=draw(map);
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
 root.add(draw(map));q.enqueue(root);
 scene.remove(root);assert.equal(q.active,false);q.step();
 q.dispose();scene.add(root);q.enqueue(root);q.step();
 assert.equal(q.active,false);
 assert.equal(renderer.arrivalPreparation,null);
 assert.equal(calls.length,3);
});

test('a superseded queue cannot remove the next arrival',()=>{
 const r={materials:{texture:()=>{}}};
 const old=createArrivalPreparation(new FlightWorld(0,0),r);
 const next=r.arrivalPreparation=createArrivalPreparation(new FlightWorld(0,0),r);
 old.dispose();
 assert.equal(r.arrivalPreparation,next);
});

test('unresolved arrival work yields to other draws and retries only once',()=>{
 const scene=new FlightWorld(0,0),root=new FlightWorld(0,0);
 scene.add(root);
 const a=draw(),b=draw();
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
 const root=new FlightWorld(0,0),group=new FlightWorld(0,0);
 root.add(group);
 const g=groundGeometry([0,0,0,1,0,0,0,1,0],{deferSurface:true});
 const data={array:new Float32Array(32),stride:16};
 g.attributes.baseHeight={data,itemSize:4,offset:0};
 g.attributes.shape={data,itemSize:4,offset:4};
 const object=new GroundPart(g);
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
  root.remove(group);
  assert.equal(pool.retain(object,entry,root,200),false);
  root.add(group);
  assert.ok(pool.retain(object,entry,root,2500));
 }
});
