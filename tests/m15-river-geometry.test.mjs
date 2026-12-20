import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {riverGeometry} from '../src/scenery/water/river-water.js';
import {trimChannel} from '../src/scenery/water/regional-hydro.js';

const build=(points,sample=()=>0,width=8)=>riverGeometry({points,width},sample,{elvis:true});
test('short ELVIS segments render with repeated points and preserve pairwise trimming',()=>{
 const g=build([[0,0],[0,0],[10,0],[10,0]]);
 assert.equal(g.index.count,12);
 assert.equal(trimChannel(g,x=>x<5),6);
 assert.equal(g.attributes.uv.getY(4),10);
 g.dispose();
 assert.equal(build([[0,0],[4,0]],()=>null),null);
 assert.equal(build([[0,0],[0,0]]),null);
});

test('an unequal right-angle join preserves perpendicular width and downstream chainage grade',()=>{
 const g=build([[0,0],[30,0],[30,60]],(x,z)=>100-(x+z)*.02);
 const {flowDirection,riverSlope,position,uv}=g.attributes;
 const row=10;
 assert.equal(uv.getY(row),30);
 assert(Math.abs(flowDirection.getX(row)-Math.SQRT1_2)<1e-6);
 assert(Math.abs(flowDirection.getY(row)-Math.SQRT1_2)<1e-6);
 assert.equal(Math.abs(position.getZ(row)-position.getZ(row+1)),8);
 assert.equal(Math.abs(position.getX(row)-position.getX(row+1)),8);
 assert(riverSlope.array.every(y=>Math.abs(y-.02)<1e-6));
 g.dispose();
});

test('a single noisy height spike is damped in the downstream grade',()=>{
 const g=build([[0,0],[60,0]],x=>x===30?1:0);
 assert(Math.max(...g.attributes.riverSlope.array)<=.042);
 g.dispose();
});

test('ELVIS bends keep positive winding and pair layout in Bjorli and Upland',t=>{
 let reaches=0,triangles=0;
 for(const id of ['-1_-1','0_-1','0_0','9_0']){
  const {rivers}=JSON.parse(gunzipSync(readFileSync(new URL('../public/scenery/m14/'+id+'.json.gz',import.meta.url))));
  for(const r of rivers){
   const g=riverGeometry(r,()=>0,{elvis:true});
   assert.ok(g,r.id);
   const p=g.attributes.position,index=g.index.array;
   for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(i%6===0)assert(b===a+1&&c===a+2);
    assert((p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))>(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a)),r.id);
    triangles++;
   }
   reaches++;g.dispose();
  }
 }
 t.diagnostic(JSON.stringify({reaches,triangles}));
});

test('ELVIS strips feather only cut edges and preserve connected reach ends',async t=>{
 const {trimChannel}=await import('../src/scenery/water/regional-hydro.js');
 const g=riverGeometry({points:[[0,0],[30,0]],width:6},()=>0,{elvis:true});
 t.after(()=>g.dispose());
 assert.equal(trimChannel(g,x=>x>12&&x<18,true),24);
 assert.deepEqual([...g.attributes.reachEnd.array],[1,1,1,1,0,0,0,0,1,1,1,1]);
});
