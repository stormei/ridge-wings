import {GroundPart} from '../src/scenery/airfield/ground.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {rapidPanel,rapidRocks,obstacleField} from '../src/scenery/bjorli/rapids.js';
import {riverPanel} from '../src/scenery/bjorli/m16-surface.js';
import {channelAt} from '../src/scenery/bjorli/m16-channel.js';

test('current separates around a boulder and leaves a slower trailing wake',()=>{
 const at=(x,z)=>{const sample=[];obstacleField(x,z,sample);return sample;};
 const left=at(-.5,-1),right=at(-.5,1);
 assert.ok(left[0]<0&&right[0]>0&&right[0]===-left[0]);
 assert.ok(right[1]<0&&at(1.1,0)[1]>.5);
 assert.ok(at(-1.12,0)[2]>.25&&at(1.1,0)[2]<0);
 assert.ok(at(2,1.26)[3]>.5&&at(-2,1.26)[3]<.1);
 assert.ok(at(7,0).every(v=>v===0));
});

test('only steep wet channel sites get stones and the obstacle halo has one owner',()=>{
 const sites=rapidRocks(-6912,-7680);
 assert.deepEqual(sites,rapidRocks(-6912,-7680));
 assert.ok(sites.filter(s=>s.own).length>10);
 for(const r of sites){
  const p=channelAt(r.x,r.z);
  assert.ok(p.grade>=.012&&p.bank>r.radius&&p.distance<=58);
 }
 const next=rapidRocks(-6912,-7424);
 const shared=sites.filter(s=>next.some(r=>s.x===r.x&&s.z===r.z));
 assert.ok(shared.length);
 for(const s of shared){
  if(s.x>=-6912&&s.x<-6656)assert.notEqual(s.own,next.find(r=>s.x===r.x&&s.z===r.z).own);
 }
});

test('one metre refinement preserves the original lattice and matches waves across panel edges',()=>{
 const border=new Map();
 let matches=0;
 for(const z of [-7680,-7424]){
  const base=riverPanel(-6912,z,583);
  const {water,stones}=rapidPanel(structuredClone({index:base.index,attributes:base.attributes}),-6912,z,583);
  assert.equal(water.index.count,base.index.count*16);
  const {position:p,uv,color}=water.attributes;
  for(const g of [water,stones]){
   for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite));
   assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  }
  const original=new Map();
  const q=base.attributes.position;
  for(let i=0;i<q.count;i++)original.set(q.getX(i)+','+q.getZ(i),q.getY(i));
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),s=p.getZ(i);
   if(x%4===0&&s%4===0){assert.equal(y,original.get(x+','+s));original.delete(x+','+s);}
   if(s!==-7424)continue;
   const data=[y,uv.getX(i),uv.getY(i),...color.array.slice(4*i,4*i+4)];
   if(border.has(x)){assert.deepEqual(data,border.get(x));matches++;}
   border.set(x,data);
  }
  assert.equal(original.size,0);
  base.dispose();water.dispose();stones.dispose();
 }
 assert.ok(matches>10);
});

test('worker responses cannot resurrect retired water and distant panels draw the coarse mesh',async t=>{
 const {createRapids}=await import('../src/scenery/bjorli/rapids-stream.js');
 const {Vector3}=await import('@babylonjs/core/Maths/math.vector.js');
 let worker;
 const old=globalThis.Worker;
 globalThis.Worker=class {
  constructor(){worker=this;}
  postMessage(data){this.job=structuredClone(data);}
  terminate(){this.done=true;}
  deliver(){
   const {base,x,z,origin,id}=this.job;
   const {water,stones}=rapidPanel(base,x,z,origin);
   const pack=g=>({index:g.index.array,...Object.fromEntries(Object.entries(g.attributes).map(([k,v])=>[k,{array:v.array,size:v.itemSize}]))});
   this.onmessage({data:{id,water:pack(water),stones:pack(stones)}});
  }
 };
 t.after(()=>{if(old===undefined)delete globalThis.Worker;else globalThis.Worker=old;});
 const x=-6912,z=-7680,mesh=new GroundPart(riverPanel(x,z,583)),root=new GroundPart();
 const sphere=mesh.geometry.boundingSphere,eye=new Vector3();
 const stream=createRapids(root,{eye},583);
 const update=d=>{
  eye.set(sphere.center.x,mesh.geometry.boundingBox.max.y+d,sphere.center.z);
  stream.update(new Map([[1,{x,z}]]),new Map([[1,mesh]]));
 };

 const {distanceToReach}=await import('../src/scenery/water/river-streams.js');
 mesh.userData.rapidReach={distanceToPoint:p=>distanceToReach(mesh.geometry.boundingBox,p)};
 const [warm]=root.children;
 assert.equal(warm.userData.pipelineOnly,true);
 assert.equal(warm.visible,false);
 const pieces=()=>root.children.filter(part=>part!==warm);
 update(30);stream.release(1);worker.deliver();
 assert.equal(pieces().length,0);
 assert.ok(mesh.visible);
 update(375);assert.ok(mesh.visible&&pieces().length===0);
 update(325);worker.deliver();
 assert.ok(mesh.visible&&pieces().every(m=>!m.visible));
 update(125);
 assert.equal(pieces().length,2);
 assert.ok(!mesh.visible&&pieces().every(m=>m.visible));
 assert.equal(warm.visible,false);
 assert.equal(warm.material,pieces()[0].material);
 const layout=m=>Object.entries(m.geometry.attributes).map(([name,a])=>[name,a.itemSize]);
 assert.deepEqual(layout(warm),layout(pieces()[0]));
 update(350);
 assert.ok(mesh.visible&&pieces().every(m=>!m.visible));
 update(600);
 assert.equal(pieces().length,0);
 stream.dispose();mesh.geometry.dispose();
 assert.equal(root.children.length,0);
 assert.ok(worker.done);
});
