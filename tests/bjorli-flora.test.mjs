import test from 'node:test';
import assert from 'node:assert/strict';
import {createForestGroup,createForestBatches} from '../src/scenery/vegetation/forest-batches.js';
import {createHabitat,STRIDE} from '../src/scenery/vegetation/habitat.js';
import {floorWindow,LOCAL_GRASS,LOCAL_MEADOW} from '../src/scenery/vegetation/forest-detail.js';
import {VergeFade} from '../src/rendering/babylon/verge-fade.js';

test('both grass streams preload every corner through the last visible root',()=>{
 for(const [span,band,travel] of [[16,LOCAL_MEADOW,14],[64,LOCAL_GRASS,42]]){
  const {radius,steps}=floorWindow(span,band.end,travel);
  for(const eye of [0,.01,span/2,span-.01]){
   for(let x=-steps-1;x<=steps+1;x++)for(let z=-steps-1;z<=steps+1;z++){
    const dx=(x+.5)*span-eye,dz=(z+.5)*span-eye;
    const closest=Math.hypot(Math.max(0,Math.abs(dx)-span/2),Math.max(0,Math.abs(dz)-span/2));
    if(closest>=band.end+travel)continue;
    assert.ok(Math.abs(x)<=steps&&Math.abs(z)<=steps&&Math.hypot(dx,dz)<radius);
   }
  }
 }
 const shader=VergeFade.prototype.getCustomCode.call({band:[38,196]},'vertex').CUSTOM_VERTEX_UPDATE_WORLDPOS;
 assert.match(shader,/worldPos.xyz-scene.vEyePosition/);
 assert.match(shader,/smoothstep\(startDistance,vergeEnd,vergeDistance\)/);
});

test('middle crowns vary by seed and retain the same shape when repacked',()=>{
 const root=createForestGroup(),materials=Array.from({length:5},()=>({userData:{bjorliForest:true}}));
 const pool=createForestBatches(root,materials,true);
 const row=new Float32Array(STRIDE);
 row[6]=1;
 function pack(bank){
  bank.begin();
  for(const seed of Array.from({length:8},(_,i)=>(i+.5)/8/73.17)){
   row[5]=seed;
   bank.add(1,row,0);
  }
  bank.display(true,{batches:0,treeTriangles:0});
  const forms=root.children.filter(c=>c.visible).map(c=>c.geometry.template.attributes.position.array);
  bank.display(false);
  return forms;
 }
 const first=pack(pool.a);
 assert.equal(first.length,8);
 assert.notDeepEqual(first[0],first[1]);
 assert.notDeepEqual(first[1],first[2]);
 assert.deepEqual(pack(pool.b),first);
 pool.dispose();
});

test('short grass fills natural gaps and respects water, bare ground and mapped exclusions',()=>{
 function sample(extra){
  const h=createHabitat({location:{icao:'ENLB',lat:62.235,elevationM:583,treelineM:1080},
   settings:{},bjorliForest:true,forestRealism:true,worldCover:()=>10,sampleHeight:()=>12,...extra});
  const tile={tx:90,tz:-81,meadow:true,mappedRejected:0,classifierRejected:0};
  Array.from(h.generate(tile,1024,true));
  return tile.data;
 }
 const data=sample({});
 assert.ok(data.length>100*STRIDE);
 for(let i=0;i<data.length;i+=STRIDE){
  assert.equal(data[i+6],7);
  assert.ok(data[i+3]>0&&data[i+3]<.35);
 }
 for(const veto of [{worldCover:()=>60},{worldCover:()=>50},{isWater:()=>true},{isExcluded:()=>true}]){
  assert.equal(sample(veto).length,0);
 }
});

test('verge fans have offset roots and taper into soil without reaching the pavement',async()=>{
 const {meadowClumps}=await import('../src/flight/bjorli-meadow.js');
 const {sward}=await import('../src/flight/bjorli-sward.js');
 for(const geometry of [meadowClumps(73),meadowClumps(178),meadowClumps(357),sward(true)]){
  const p=geometry.attributes.position;
  const root=i=>[p.getX(i)+p.getX(i+1),p.getZ(i)+p.getZ(i+1)];
  const width=i=>Math.hypot(p.getX(i)-p.getX(i+1),p.getZ(i)-p.getZ(i+1));
  assert.ok(geometry.boundingBox.min.x>0);
  for(let i=0;i<p.count;i+=4){
   if(i%8===0)assert.notDeepEqual(root(i),root(i+4));
   assert.ok(width(i)<width(i+2));
   assert.ok(p.getY(i)+.04<0);
  }
  geometry.dispose();
 }
});

test('close Bjorli shoots have raised spines and a single leaf mask per triangle',async()=>{
 const {plantGeometry}=await import('../src/scenery/vegetation/species.js');
 for(let kind=0;kind<5;kind++){
  const g=plantGeometry(kind,0,1,true,true,true,true,true,true,true,true,true,true);
  const {position,uv,part}=g.attributes;
  const masks=new Set();
  for(let i=0;i<g.index.count;i+=3){
   const [a,b,c]=g.index.array.subarray(i,i+3);
   assert.equal(part.getX(a),part.getX(b));
   assert.equal(part.getX(b),part.getX(c));
   if(part.getX(a)>0)masks.add(part.getX(a));
  }
  assert.equal(masks.size,3);
  let ridges=0;
  for(let i=1;i<position.count-1;i++){
   if(!part.getX(i)||uv.getX(i)!==.5||uv.getY(i)!==.5)continue;
   if(position.getY(i)>(position.getY(i-1)+position.getY(i+1))*.5+.001)ridges++;
  }
  assert.ok(ridges>4,'raised ridges for species '+kind);
  g.dispose();
 }
});

test('Bjorli photo conifers retain woody forks and curved lateral shoots without the summer atlas',async()=>{
 const {plantGeometry}=await import('../src/scenery/vegetation/species.js');
 for(const kind of [0,1]){
  const g=plantGeometry(kind,0,1,true,true,true,true,true,true,true,false,true,true);
  const {position,part,uv}=g.attributes;
  assert.ok(g.boundingBox.max.y<=1.036);
  assert.ok(part.array.filter(p=>p===0).length>500);
  let shoots=0;
  for(let i=0;i<position.count;i++){
   if(!part.getX(i))continue;
   assert.equal(uv.getX(i+4),.5);
   assert.equal(uv.getY(i+4),.5);
   assert.ok(position.getY(i+4)>=(position.getY(i+3)+position.getY(i+5))*.5-1e-6);
   shoots++;
   i+=8;
  }
  // One central spray plus two forks per bough, then two leaders.
  assert.ok(shoots>150&&(shoots-2)%3===0);
  g.dispose();
 }
});

test('regional flights add meadow detail without reseeding local trees or planting on excluded land',()=>{
 const site={location:{icao:'LSZX',lat:47.17,elevationM:416,treelineM:1850},
  settings:{},worldCover:()=>10,sampleHeight:()=>12};
 function sample(regionalFlora,meadow,extra={}){
  const h=createHabitat({...site,regionalFlora,...extra});
  const tile={tx:3,tz:-5,meadow,mappedRejected:0,classifierRejected:0};
  Array.from(h.generate(tile,1024,meadow));
  return tile.data;
 }
 const trees=sample(false,false);
 assert.ok(trees.length>STRIDE);
 assert.deepEqual(sample(true,false),trees);
 const grass=sample(true,true);
 assert.ok(grass.length>100*STRIDE);
 for(let i=0;i<grass.length;i+=STRIDE)assert.equal(grass[i+6],7);
 for(const veto of [{worldCover:()=>50},{isWater:()=>true},{isExcluded:()=>true}]){
  assert.equal(sample(true,true,veto).length,0);
 }
});

test('compact sedge blades turn through the knee within the same 12 triangle budget',async()=>{
 const {forestFloorGeometry}=await import('../src/scenery/vegetation/forest-floor.js');
 for(let variant=0;variant<3;variant++){
  const g=forestFloorGeometry(7,variant,true,true,true);
  assert.equal(g.index.count,36);
  const p=g.attributes.position;
  const edge=i=>[p.getX(i+1)-p.getX(i),p.getZ(i+1)-p.getZ(i)];
  for(let i=0;i<18;i+=6){
   const root=edge(i),tip=edge(i+4);
   assert.ok(p.getY(i)<0&&p.getY(i+4)>.4);
   assert.ok(Math.hypot(...root)<Math.hypot(...tip));
   assert.ok(Math.abs(root[0]*tip[1]-root[1]*tip[0])>1e-5);
  }
  g.dispose();
 }
});
