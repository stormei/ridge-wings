import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {GroundPart} from '../src/scenery/airfield/ground.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {path} from '../src/scenery/bjorli/m16-spine.js';
import {createRauma} from '../src/scenery/bjorli/m16-surface.js';
import {selectWater} from '../src/rendering/babylon/lake-mirror.js';
import {bindRiverReflection,shareLandscape} from '../src/rendering/babylon/river-reflection.js';

test('walk the profile, bound cross-bend jumps and release all resident panels',t=>{
 const root=new GroundPart(),camera=new PilotCamera(),seen=new Set();
 const river=createRauma({root,camera,origin:583});
 let time=0,disposed=0,max=0;
 for(let j=0;j<path.length;j+=45){
  const [x,z]=path[j];
  camera.position.set(x,30,z);
  for(let i=0;i<400;i++)river.update(null,time+=.01);
  for(const part of root.children){
   const {geometry:g,name}=part;
   if(seen.has(name))continue;
   seen.add(name);
   part.onRelease=()=>disposed++;
   const {position:p,uv}=g.attributes,idx=g.index.array;
   assert.ok(p.array.every(Number.isFinite));
   for(let i=0;i<idx.length;i++){
    const a=idx[i],b=idx[i-i%3+(i+1)%3];
    if(uv.getX(a)>0&&uv.getX(b)>0)max=Math.max(max,Math.abs(p.getY(a)-p.getY(b)));
   }
  }
 }
 camera.position.set(30000,100,30000);
 river.update(null,time+1);
 assert.equal(root.children.length,0);
 assert.ok(seen.size>=100&&disposed===seen.size);
 assert.ok(max<3.1);
 t.diagnostic(JSON.stringify({disposed,max}));
 river.dispose();
});

test('lake and river select one dominant plane and release shared bindings',()=>{
 const camera=new PilotCamera(65,1.5,.1,10000);
 camera.position.set(0,5,0);camera.lookAt(0,0,-40);camera.updateMatrixWorld();
 const river=(x,z)=>Math.abs(x)<18?z*.001:null;
 assert.equal(selectWater(camera,()=>null,river).river,true);
 assert.deepEqual(selectWater(camera,()=>1,river),{level:1,river:false});
 const scene={},material={setTexture(){return this;},setMatrix(){return this;},setVector4(){return this;}};
 shareLandscape(scene,{});
 assert.equal(bindRiverReflection(scene,material),true);
 shareLandscape(scene,null);
 assert.equal(bindRiverReflection(scene,material),false);
});

test('stone field reuses green without disturbing the lake discard channel',async()=>{
 const {installRaumaBanks}=await import('../src/rendering/babylon/rauma-banks.js');
 const width=2000,height=1200,data=new Uint8Array(width*height*2).fill(123);
 const lake={banks:true,texture:{image:{width,height,data}}};
 installRaumaBanks(lake);
 assert.ok(lake.rauma&&lake.texture.needsUpdate&&!lake.banks);
 let count=0;
 for(let i=0;i<data.length;i+=2){
  if(data[i]!==123)assert.fail('Discard mask changed');
  if(data[i+1])count++;
 }
 assert.ok(count>10000&&count<100000);
});
