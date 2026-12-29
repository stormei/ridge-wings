import {plane} from '../src/scenery/airfield/ground.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
let serial=0;
const tile=()=>({visible:true,id:++serial,geometry:plane(1,1)});
const find=(scene,name)=>scene.airfieldParts[0].children.find(part=>part.name===name);
import {secondarySites,secondaryObjects,replacementIds} from '../src/scenery/bjorli/secondary-landmarks.js';
import {buildSecondary} from '../src/scenery/bjorli/secondary-models.js';
import {createPriorityLandmarks,clearCorridors} from '../src/scenery/bjorli/priority-landmarks.js';
import {sampleTrollDetail,createTrollDetail} from '../src/scenery/terrain/troll-detail.js';
import sheets from '../src/scenery/terrain/secondary-surveys.json' with {type:'json'};

const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const bytes=read('public/terrain/bjorli-secondary.u16');
const secondary=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2);
const sample=(x,z)=>sampleTrollDetail({secondary},62.235-z/111320,8.245278+x/(111320*Math.cos(62.235*Math.PI/180)),580)-583;

test('each P2 inventory feature has a unique mapped model or elevation sheet',()=>{
 const expected=JSON.parse(read('docs/bjorli-landmarks.geojson')).features.filter(f=>f.properties.priority===2);
 assert.equal(expected.length,87);
 assert.deepEqual(Object.values(secondarySites).map(s=>s.name),expected.map(f=>f.properties.name));
 assert.equal(secondaryObjects.length,71);
 for(const [id,s] of Object.entries(secondarySites)){
  assert.ok(Math.hypot(s.x,s.z)<51000,id);
  if(s.kind==='terrain')assert.ok(sheets[id],id);
 }
 const ids=Object.values(secondarySites).flatMap(s=>s.buildings??[]).map(b=>b.id);
 assert.equal(ids.length,replacementIds.size);
});

test('all 27 DTM sheets are addressable, with the original ground outside coverage',async()=>{
 let offset=0;
 for(const [id,s] of Object.entries(sheets)){
  assert.equal(s.offset,offset);
  const h=sampleTrollDetail({secondary},(s.north+s.south)/2,(s.east+s.west)/2,-100);
  assert.ok(h>0&&h<2400,id);
  offset+=s.width*s.height;
 }
 assert.equal(Object.keys(sheets).length,27);
 assert.equal(offset,secondary.length);
 assert.equal(sample(0,0),-3);
 const enabled=createTrollDetail(async name=>name==='secondary'?secondary:null,true);
 const off=createTrollDetail(async()=>secondary,false);
 for(const layer of [enabled,off])await layer.ensure(62.243,8.253,62.242,8.254);
 assert.equal(enabled.detail.secondary,secondary);
 assert.equal(off.detail,null);
 enabled.dispose();off.dispose();
});

test('all object groups have finite attributes, bounded geometry and complete flow UVs',()=>{
 for(const [id,x,z,r] of secondaryObjects){
  const site=secondarySites[id],g=buildSecondary(id,site,sample);
  const pos=g.attributes.position;
  assert.ok(pos.count>0&&pos.count%3===0,id);
  for(const a of Object.values(g.attributes)){
   assert.equal(a.count,pos.count,id);
   assert.ok(a.array.every(Number.isFinite),id);
  }
  for(let i=0;i<pos.count;i++)assert.ok(Math.hypot(pos.getX(i)-x,pos.getZ(i)-z)<r,id);
  if(site.kind==='cascade'){
   assert.ok(g.attributes.uv.getY(pos.count-1)>50,id);
   assert.ok(g.attributes.riverSlope);
  }
  g.dispose();
 }
});

test('bridge stations and deck endpoints match the existing M25 road records',()=>{
 for(const s of Object.values(secondarySites))for(const {deck,path,width} of s.spans??[]){
  assert.deepEqual(path[0].slice(0,2),deck.slice(0,2));
  assert.deepEqual(path.at(-1).slice(0,2),deck.slice(2,4));
  const x=Math.floor(s.x/2000),z=Math.floor(s.z/2000);
  const records=[];
  for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
   try{records.push(...JSON.parse(gunzipSync(read('public/scenery/m25/'+i+'_'+j+'.json.gz'))).roads);}
   catch(e){if(e.code!=='ENOENT')throw e;}
  }
  for(const [u,v,t] of path.slice(0,-1))assert.ok(records.some(r=>r[0]===u&&r[1]===v&&r[4]===width&&r[6]===t&&deck.every((n,i)=>r[11]?.[i]===n)),s.name);
 }
});

test('terrain streaming loads, refits, and evicts P2 meshes without clearing trees inside Vermatunnelen',()=>{
 const excluded=clearCorridors();
 for(const end of secondarySites.p54.ends)assert.ok(excluded(...end[0]));
 assert.ok(!excluded(-10070,-14300));
 const {x,z}=secondarySites.p98;
 const ring={mesh:tile(),segments:1,bounds:{minX:x-500,minZ:z-500,maxX:x+500,maxZ:z+500}};
 const scene={};
 const layer=createPriorityLandmarks(scene,[ring]);
 layer.update({x,z},0);
 const old=find(scene,'ENLB p98');
 assert.ok(old);
 ring.mesh=tile();
 layer.update({x,z},400);
 assert.notEqual(find(scene,'ENLB p98'),old);
 layer.update({x:80000,z:70000},800);
 assert.equal(find(scene,'ENLB p98'),undefined);
 layer.dispose();
 assert.equal(scene.airfieldParts.length,0);
});

test('Dambrue meets the approach across separate tiles on a sloping bank',async()=>{
 const {bridgeEnds}=await import('../src/scenery/bjorli/secondary-landmarks.js');
 const {roadNetwork}=await import('../src/scenery/norwegian-roads.js');
 const {deck,width}=secondarySites.p38.spans[0];
 const span=roadNetwork([[...deck.slice(0,4),width,0,deck[4],10,9508,0,0,deck]],bridgeEnds);
 const bank=roadNetwork([[6254.7,739.1,6252.8,743.7,width,0,260.099,10,9508,0,-.0433]],bridgeEnds);
 const ground=(x,z)=>.4*(x-6255)-.2*(z-739);
 span.align(ground);bank.align(ground);
 assert.deepEqual(span.surface.attributes.position.array.slice(-6),bank.surface.attributes.position.array.slice(0,6));
});

test('each of the 71 object sites becomes resident and follows an in-place terrain update',t=>{
 // The separate P1 asset test parses the Kyllingbrua GLB from disk.
 t.mock.method(globalThis,'fetch',async()=>new Response(read('assets/source/bjorli/kyllingbrua.glb')));
 const ring={mesh:tile(),segments:1};
 const scene={},seen=new Set();
 const layer=createPriorityLandmarks(scene,[ring]);
 let now=0;
 for(const [id,x,z] of secondaryObjects){
  // Publish a small isolated terrain window at each destination.
  ring.bounds={minX:x-12,minZ:z-12,maxX:x+12,maxZ:z+12};
  ring.key=id;
  layer.update({x,z},now+=350);
  const mesh=find(scene,'ENLB '+id);
  assert.ok(mesh,id);
  seen.add(id);
  if(id==='p89')assert.ok(mesh.children.some(c=>c.name==='Valldøla'));
  if(id==='p98'){
   const p=ring.mesh.geometry.attributes.position;
   const before=mesh.geometry.attributes.position.getY(0);
   for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+6);
   p.needsUpdate=true;
   layer.update({x,z},now+=350);
   const replacement=find(scene,'ENLB '+id);
   assert.equal(replacement.geometry.attributes.position.getY(0),before+6);
  }
 }
 assert.equal(seen.size,71);
 layer.dispose();
 assert.equal(scene.airfieldParts.length,0);
});
