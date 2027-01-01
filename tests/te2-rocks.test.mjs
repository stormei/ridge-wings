import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {buildShore,shorelineCells} from '../src/scenery/bjorli/shore-details.js';
import {carveRiver} from '../src/scenery/bjorli/m16-channel.js';
import {riverDeposit,useRiverSlabs} from '../src/scenery/bjorli/te2-rocks.js';
import {adaptiveGrid} from '../src/scenery/terrain/terrain-adaptive.js';
import {sampleLodSurfaceHeight} from '../src/scenery/terrain/terrain-clipmap.js';

test('M2 selects whole groups with a deterministic border and leaves the lake alone',()=>{
 const point={x:0,z:0,seed:84734,lake:false};
 assert.ok(useRiverSlabs(point));
 assert.ok(!useRiverSlabs({...point,lake:true}));
 for(const x of [-500,484,500])assert.ok(!useRiverSlabs({...point,x}));
 const selected=Array.from({length:300},(_,seed)=>useRiverSlabs({...point,z:466,seed}));
 assert.ok(selected.includes(true)&&selected.includes(false));
 const cell=[...shorelineCells().values()].find(c=>Math.abs(c.x-6798)<=48&&Math.abs(c.z-774)<=48);
 const ground=(x,z)=>28+(774-z)*.22;
 assert.deepEqual(buildShore(cell,ground,583,611,true),buildShore(cell,ground,583,611,false));
});

test('a submerged fragment cannot reseed later rock clusters',()=>{
 function sample(skip){
  let seed=3,first=true;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const vertices=[],indices=[],contacts=[];
  const batch={indices,vertex(...v){return vertices.push(v)-1;}};
  const ground=()=>{
   if(skip&&first){first=false;return null;}
   return .2;
  };
  riverDeposit(batch,contacts,ground,{nx:0,nz:1,step:2.7,seed:21},
   {station:4,dx:1,dz:0},0,0,0,1,3,random);
  return vertices;
 }
 const all=sample(false),partial=sample(true);
 assert.ok(partial.length>20&&partial.length<all.length);
 assert.deepEqual(all.slice(-partial.length),partial);
});

test('a plate across a cut follows its downhill face while its centre stays seated',()=>{
 function sample(drop){
  const vertices=[],contacts=[],batch={indices:[],vertex(...v){return vertices.push(v)-1;}};
  let first=true;
  // Keep the same centre and force the first stone to be large enough
  // that its cross section has a top, a bevel, a shoulder and a foot.
  riverDeposit(batch,contacts,()=>{if(first){first=false;return 1;}return 1-drop;},
   {nx:0,nz:1,step:2.7,seed:29},{station:4,dx:1,dz:0},0,0,0,1,3,()=>.88);
  assert.ok(contacts[0].r>.68);
  return vertices;
 }
 const flat=sample(0),cut=sample(.8);
 assert.deepEqual(cut[0],flat[0]);
 assert.ok(cut[1][1]<flat[1][1]);
 assert.ok(cut[2][1]<flat[2][1]-.4);
 assert.ok(cut[4][1]<.2);
});

test('Rauma sedge and willow groups remain grounded on the adaptive mesh',()=>{
 const cell=[...shorelineCells().values()].find(c=>c.x===-144&&c.z===-240);
 const n=128,positions=new Float32Array((n+1)**2*3);
 const bounds={minX:-208,minZ:-304,maxX:-80,maxZ:-176};
 for(let j=0,k=0;j<=n;j++)for(let i=0;i<=n;i++){
  const x=bounds.minX+i,z=bounds.minZ+j;
  positions[k++]=x;
  positions[k++]=carveRiver(x,z,-4+.2*Math.sin(x*.38),583);
  positions[k++]=z;
 }
 const adaptive=adaptiveGrid(positions,n);
 const lod={bounds,segments:n,mesh:{geometry:{attributes:{position:{array:positions}},userData:{adaptive}}}};
 const ground=(x,z)=>sampleLodSurfaceHeight(lod,x,z);
 const {grass,shrubs}=buildShore(cell,ground,583,611,true);
 assert.ok(grass.positions.length>0&&shrubs.positions.length>0);
 // Each quad straddles the sampled root at the base of the spray.
 const p=grass.positions;
 for(let i=0;i<p.length;i+=12){
  const x=(p[i]+p[i+3])/2,z=(p[i+2]+p[i+5])/2;
  assert.ok(Math.abs(p[i+1]-ground(x,z)+.13)<1e-6);
 }
 // Every third willow spray is a rooted stem, the others are forks.
 const q=shrubs.positions;
 for(let i=0;i<q.length;i+=54){
  const x=(q[i]+q[i+3])/2,z=(q[i+2]+q[i+5])/2;
  assert.ok(Math.abs((q[i+1]+q[i+4])/2-ground(x,z)+.11)<1e-6);
 }
});

test('ENLB fixture drapes indexed minerals in the same batches with a bounded geometry budget',()=>{
 // Nearest metre DTM1 and the shared channel cut isolate the two rock
 // generators. The flight additionally grades and morphs its surface.
 const {out,width,channels}=decodeRgbPng(readFileSync('public/terrain/bjorli-dtm1.png'));
 function ground(x,z){
  if(Math.max(Math.abs(x),Math.abs(z))>=500)return null;
  const i=channels*(Math.floor(x+1000)+width*Math.floor(z+1000));
  return carveRiver(x,z,(out[i]*256+out[i+1]-1000)/10-583,583);
 }
 const baseline={vertices:0,triangles:0,contacts:0},trial={...baseline};
 for(const cell of shorelineCells().values()){
  if(Math.max(Math.abs(cell.x),Math.abs(cell.z))>548)continue;
  for(const stats of [baseline,trial]){
   const layout=buildShore(cell,ground,583,611,stats===trial);
   assert.deepEqual(Object.keys(layout),['gravel','fans','grass','shrubs']);
   const {gravel,fans}=layout;
   stats.vertices+=(gravel.positions.length+fans.positions.length)/3;
   stats.triangles+=(gravel.indices.length+fans.indices.length)/3;
   stats.contacts+=(fans.alpha.length-fans.fanVertices)/18;
   if(stats===baseline)continue;
   const {positions:p,colors,uv,indices}=gravel;
   assert.equal(p.length,colors.length);
   assert.equal(uv.length*3,p.length*2);
   assert.ok(p.every(Number.isFinite)&&colors.every(Number.isFinite)&&uv.every(Number.isFinite));
   for(let i=0;i<indices.length;i+=3){
    const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
    const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2];
    const x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2];
    assert.ok(Math.hypot(v*z-w*y,w*x-u*z,u*y-v*x)>2e-7);
   }
   for(let i=fans.fanVertices;i<fans.alpha.length;i++){
    const k=i*3,h=ground(fans.positions[k],fans.positions[k+2]);
    if(h!=null)assert.ok(Math.abs(fans.positions[k+1]-h-.043)<1e-6);
   }
  }
 }
 assert.ok(trial.contacts>baseline.contacts&&baseline.contacts>0);
 assert.ok(trial.vertices<baseline.vertices&&trial.triangles<baseline.triangles);
});
