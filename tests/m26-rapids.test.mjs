import {GroundPart} from '../src/scenery/airfield/ground.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {riverGeometry,fitWideChannel} from '../src/scenery/water/river-water.js';
import {rapidBounds,trimChannel} from '../src/scenery/water/regional-hydro.js';
import {regionalRapids} from '../src/scenery/water/regional-rapids.js';

function channel(width=12,slope=.055,x=90000,height=650,exclude=()=>false){
 const ground=u=>height-583-(u-x)*slope;
 const g=riverGeometry({width,points:[[x,0],[x+240,0]]},ground,{elvis:true,fitBanks:true});
 trimChannel(g,exclude,true);
 return fitWideChannel(g,ground,width);
}
test('no admission on still, uphill, sea, cut, out-of-region or sub-channel strips',()=>{
 for(const g of [channel(8,0),channel(32,-.04),channel(8,.03,80000,0),
  channel(4,.06,82000,600,()=>true),channel(4,.06,106000),channel(1)]){
  assert.equal(rapidBounds(g,583),null);
 }
});
test('all regional width classes preserve the fitted surface with repeatable rock wakes',()=>{
 for(const w of [2,4,8,12,16,32,64]){
  const g=channel(w);
  assert.ok(rapidBounds(g,583));
  const {water,stones}=regionalRapids(g,'test',583);
  const a=water.attributes;
  assert.ok(water.index.count>g.index.count);
  assert.ok(stones?.index.count>0);
  assert.deepEqual(stones.attributes.position.array,regionalRapids(g,'test',583).stones.attributes.position.array);
  assert.ok(a.color.array.some((v,i)=>i%4===3&&v>.1));
  for(let k=0;k<a.position.count;k++){
   assert.ok(Math.abs(a.position.getY(k)-(67.18-.055*a.uv.getY(k)))<.001);
   assert.ok(a.flowDirection.getX(k)>.99);
  }
 }
});
test('regional refinement keeps lake cuts open and fades at the 105 km edge',()=>{
 for(const w of [4,32]){
  const g=channel(w,.05,104800,650,x=>x>104850&&x<104900);
  const {water,stones}=regionalRapids(g,'edge',583);
  const {position,waterClearance}=water.attributes;
  for(let k=0;k<water.index.count;k+=3){
   const x=[0,1,2].map(i=>position.getX(water.index.getX(k+i)));
   assert.ok(Math.max(...x)-Math.min(...x)<6);
   assert.ok(x.every(v=>v<=104853||v>=104897));
  }
  for(let k=0;k<position.count;k++)if(position.getX(k)>=105000)assert.equal(waterClearance.getX(k),0);
  for(let k=0;k<stones.attributes.position.count;k++){
   const x=stones.attributes.position.getX(k);
   assert.ok(x<105000&&(x<104855||x>104895));
  }
 }
});

test('moving refinement preserves distant water and the same stones in the overlap',()=>{
 const ground=x=>350-.052*x;
 const g=riverGeometry({width:8,points:[[0,0],[3000,0]]},ground,{elvis:true,fitBanks:true});
 const build=x=>regionalRapids(g,'long',583,{x,z:0});
 const a=build(800),b=build(920);
 for(const {water,partial} of [a,b]){
  assert.equal(partial,true);

  assert.equal(water.boundingBox.min.x,0);
  assert.equal(water.boundingBox.max.x,3000);
  assert.ok(water.index.count<regionalRapids(g,'long',583).water.index.count*.5);
 }
 function crowns({stones}){
  const p=stones.attributes.position,result=[];
  for(let i=24;i<p.count;i+=25)if(p.getX(i)>600&&p.getX(i)<1100)result.push(p.getX(i),p.getZ(i));
  return result;
 }
 assert.ok(crowns(a).length>12);
 assert.deepEqual(crowns(a),crowns(b));
});

test('a pending job follows an identical ring refresh and cannot resurrect a retired river',async t=>{
 const {Vector3}=await import('@babylonjs/core/Maths/math.vector.js');
 const {createRapids}=await import('../src/scenery/bjorli/rapids-stream.js');
 const original=globalThis.Worker;
 let worker,jobs=0;
 globalThis.Worker=class {
  constructor(){worker=this;}
  postMessage(data){this.data=data;jobs++;}
  terminate(){}
 };
 t.after(()=>{if(original)globalThis.Worker=original;else delete globalThis.Worker;});
 const root=new GroundPart(),state={eye:new Vector3(90050,70,0)};
 const stream=createRapids(root,state,583,true);
 t.after(()=>stream.dispose());
 const make=()=>{
  const mesh=new GroundPart(channel());
  mesh.userData.rapidReach=rapidBounds(mesh.geometry,583);
  return mesh;
 };
 const first=make(),second=make(),resident=new Map([['a',first]]);
 stream.update(null,resident);
 assert.equal(worker.data.regional,true);
 resident.set('a',second);stream.replace('a',second);
 const reply=()=>worker.onmessage({data:{id:'a',water:{index:new Uint16Array([0,1,2]),
  position:{size:3,array:new Float32Array(9)}}}});
 reply();
 assert.equal(second.visible,false);
 assert.equal(root.children.length,1);
 state.eye.y=400;stream.update(null,resident);
 assert.equal(second.visible,true);
 assert.equal(root.children[0].visible,false);
 state.eye.y=70;stream.update(null,resident);
 assert.equal(jobs,1);
 stream.release('a');stream.update(null,resident);
 assert.equal(jobs,2);
 stream.release('a');reply();
 assert.equal(root.children.length,0);
 assert.equal(second.visible,true);
});
