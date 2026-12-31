import assert from 'node:assert/strict';
import test from 'node:test';
import {GroundPart} from '../src/scenery/airfield/ground.js';
import {createWaterBoundaryIndex} from '../src/scenery/water/water-boundary-index.js';
import {channelAt,carveRiver} from '../src/scenery/bjorli/m16-channel.js';
import {shorelineCells,buildShore,createShoreDetails} from '../src/scenery/bjorli/shore-details.js';

const outer=[[0,0],[20,0],[20,20],[0,20]];
const hole=[[5,5],[15,5],[15,15],[5,15]];
test('bank normals point onto land for either winding including lake islands',()=>{
 for(const ring of [outer,outer.slice().reverse()]){
  const polygons=[{outer:ring,holes:[hole]}],wet=createWaterBoundaryIndex(polygons);
  const points=[...shorelineCells([],polygons).values()].flatMap(c=>c.points);
  assert.ok(points.length>40);
  for(const {x,z,nx,nz,step} of points){
   assert.ok(step>0&&step<=2.7);
   assert.ok(wet(x-.2*nx,z-.2*nz));
   assert.ok(!wet(x+.2*nx,z+.2*nz));
  }
 }
});

test('both shorelines generate repeatable indexed geometry around the actual mesh intersection',()=>{
 const cells=[...shorelineCells().values()];
 for(const [x,z,lake] of [[-152,-263,false],[6798,774,true]]){
  const cell=cells.find(c=>Math.abs(c.x-x)<=48&&Math.abs(c.z-z)<=48);
  const ground=lake?(x,z)=>28+(774-z)*.22:(x,z)=>carveRiver(x,z,-4,583);
  const output=buildShore(cell,ground,583,611);
  assert.deepEqual(output,buildShore(cell,ground,583,611));
  for(const {positions,colors,uv,indices} of [output.gravel,output.shrubs,output.grass]){
   assert.ok(indices.length>0&&indices.length%3===0);
   assert.equal(positions.length,colors.length);
   assert.equal(positions.length*2,uv.length*3);
   assert.ok(indices.every(i=>i>=0&&i<positions.length/3));
   assert.ok([positions,colors,uv].every(a=>a.every(Number.isFinite)));
  }
  const {alpha,positions}=output.fans;
  assert.equal(alpha.length*3,positions.length);
  assert.equal(output.fans.colors.length,positions.length);
  assert.equal(output.fans.uv.length,alpha.length*2);
  assert.ok(output.fans.indices.every(i=>i>=0&&i<alpha.length));
  if(!lake)assert.ok(output.fans.fanVertices>0);
  if(output.fans.fanVertices){
   assert.ok(alpha.some(a=>a===1));
   assert.ok(alpha.some(a=>a>0&&a<1));
  }
  for(let i=0;i<alpha.length;i++){
   const [x,y,z]=positions.slice(i*3,i*3+3);
   assert.ok(alpha[i]>=0&&alpha[i]<=1);
   if(y<=ground(x,z)+.022)assert.equal(alpha[i],0);
  }
  const grass=output.grass.positions;
  for(let i=0;i<grass.length;i+=12){
   const x=(grass[i]+grass[i+3])/2,z=(grass[i+2]+grass[i+5])/2;
   assert.ok(Math.abs(ground(x,z)-grass[i+1]-.13)<1e-6);
   assert.ok(grass[i+1]+.13>=(lake?28.04:channelAt(x,z).level-583+.06)-.05);
  }
  assert.equal(buildShore(cell,()=>null,583,611).gravel.indices.length,0);
  assert.equal(buildShore(cell,()=>600,583,611).grass.indices.length,0);
 }
});

test('lake deposits fade at their perimeter while the overlying stones stay solid',()=>{
 const points=Array.from({length:32},(_,i)=>({x:i*2.6,z:0,nx:0,nz:1,step:2.6,lake:true,seed:i+1}));
 const {fans,gravel}=buildShore({points},(x,z)=>28+.22*z,583,611);
 assert.ok(gravel.indices.length>0);
 assert.equal(gravel.alpha,undefined);
 assert.ok(fans.alpha.some(a=>a===1));
 assert.ok(fans.alpha.some(a=>a>0&&a<1));
 assert.equal(fans.fanVertices%117,0);
 assert.ok(fans.alpha.length>fans.fanVertices);
 assert.equal((fans.alpha.length-fans.fanVertices)%18,0);
 for(let i=fans.fanVertices;i<fans.alpha.length;i+=2){
  assert.equal(fans.alpha[i+1],0);
  assert.ok(fans.alpha[i]>=0&&fans.alpha[i]<=.63);
 }
 for(let i=0;i<fans.fanVertices;i++){
  const row=Math.floor(i/9)%13,col=i%9;
  if(row===0||row===12||col===0||col===8)assert.equal(fans.alpha[i],0);
 }
});

test('bank tiles refresh on changed terrain and retire after a large camera cut',()=>{
 const root=new GroundPart(),bounds={minX:6600,maxX:7000,minZ:574,maxZ:974};
 const ring={zoom:18,segments:1,bounds,mesh:{visible:true},
  positions:new Float32Array([0,38,0,0,38,0,0,18,0,0,18,0])};
 let revision=0;
 const manager=createShoreDetails({root,origin:583,lakeLevel:611,terrainRings:[ring],getTerrainRevision:()=>revision});
 const eye={x:6798,y:32,z:774};
 for(let i=0;i<100;i++)manager.update(eye);
 assert.ok(root.children.length>0);
 const old=root.children.map(p=>p.geometry);
 manager.update(eye);
 assert.ok(old.every(g=>g.attributes));
 revision++;
 for(let i=1;i<12;i+=3)ring.positions[i]+=.11;
 for(let i=0;i<100;i++)manager.update(eye);
 assert.ok(old.every(g=>!g.attributes));
 assert.ok(root.children.length>0);
 manager.update({x:0,y:0,z:30000});
 assert.equal(root.children.length,0);
 manager.dispose();
});
