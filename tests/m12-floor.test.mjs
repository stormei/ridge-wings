import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHabitat,STRIDE,SAMPLES} from '../src/scenery/vegetation/habitat.js';
import {plantGeometry} from '../src/scenery/vegetation/species.js';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';
import {loadSR16,HARVEST} from '../src/scenery/vegetation/sr16.js';
import {loadWorldCover} from '../src/scenery/vegetation/worldcover.js';
import {SITE as location} from '../src/scenery/vegetation/viewer-terrain.js';
import {bjorliLandClassAt} from '../src/scenery/bjorli/bjorli-scenery.js';

const fetchTile=async url=>new Response(await readFile(new URL('../public'+url,import.meta.url)));
const worldCover=await loadWorldCover(location,{fetchTile}),sr16=await loadSR16(location,{fetchTile});
const base={location,sr16,worldCover,sampleLandClass:bjorliLandClassAt,sampleHeight:()=>0,settings:{},forestRealism:true};
function tile(habitat,tx,tz,split=false,ground=true){
 const t={tx,tz,mappedRejected:0,classifierRejected:0};
 if(split)Array.from(habitat.generate(t,533,ground));
 Array.from(habitat.generate(t,SAMPLES,ground));
 return t.data;
}

test('adjacent Bjorli floor tiles preserve M11 positions, exclusions and ranks in any generation order',t=>{
 const old=createHabitat(base),current=createHabitat({...base,understory:true});
 let count=0,brush=0,oldBrush=0;
 for(const x of [-24,-23,-22])for(const z of [-2,-1,0,1]){
  const a=tile(old,x,z),b=tile(current,x,z);
  assert.deepEqual(b,tile(current,x,z,true));
  assert.equal(a.length,b.length);
  for(let i=0;i<a.length;i+=STRIDE){
   for(const f of [0,1,2,5,8,9,10,11])assert.equal(a[i+f],b[i+f]);
   assert.ok(b[i+6]===7||b[i+6]===6);
   assert.ok(b[i+3]>0&&b[i+3]<=(b[i+6]===6?1.05:.52));
   if(b[i+6]===6)brush++;
   if(a[i+6]===6)oldBrush++;
   count++;
  }
 }
 t.diagnostic(JSON.stringify({count,brush,oldBrush}));
 assert.ok(count>1000&&brush>oldBrush);
 assert.deepEqual(tile(old,-6,-1,false,false),tile(current,-6,-1,false,false));
});

test('harvest and pasture keep grass only, and the floor honours water and exclusion vetoes',()=>{
 for(const extra of [{sr16:()=>HARVEST},{worldCover:()=>30},{isWater:()=>true},{isExcluded:()=>true}]){
  const h=createHabitat({...base,worldCover:()=>10,...extra,understory:true});
  const data=tile(h,-24,-2);
  if(extra.isWater||extra.isExcluded)assert.equal(data.length,0);
  else{
   assert.ok(data.length>0);
   for(let i=6;i<data.length;i+=STRIDE)assert.equal(data[i],7);
  }
 }
});

test('three compact shrub meshes use centrally rooted leaf sprays',()=>{
 for(let variant=0;variant<3;variant++){
  const mesh=plantGeometry(6,0,variant,false,true);
  const old=plantGeometry(6,0,variant);
  assert.equal(mesh.index.count/3,48);
  assert.ok(mesh.index.count<old.index.count);
  assert.ok(mesh.boundingBox.min.y<0&&mesh.boundingBox.max.y<=1);
  assert.ok(mesh.attributes.part.array.every(v=>v===1));
  mesh.dispose();old.dispose();
 }
});

test('understory only activates on streamed standard Bjorli with both visual switches enabled',t=>{
 const saved=globalThis.location;
 t.after(()=>{if(saved===undefined)delete globalThis.location;else globalThis.location=saved;});
 for(const [search,options,enabled] of [['',{},true],['?scenery12=0',{},false],['?forestRealism=0',{},false],
  ['',{cinematicTrees:true},false],['',{studioOnly:true},false],['',{terrainRings:null},false],
  ['',{location:{...location,icao:'ENML'}},false]]){
  globalThis.location={search};
  const scene=new FlightWorld(0,0);
  const forest=createVegetation({...base,scene,camera:new PilotCamera(),terrainRings:[],...options});
  assert.equal(forest.stats.understory,enabled);
  forest.dispose();
  assert.equal(scene.children.length,0);
 }
});

test('missing inventory falls back to local patch density without accepting missing terrain',()=>{
 const options={...base,sr16:undefined,understory:true};
 const a=tile(createHabitat(options),-24,-2);
 assert.ok(a.length>0&&a.every(Number.isFinite));
 assert.deepEqual(a,tile(createHabitat({...options,sr16:()=>0}),-24,-2));
 assert.equal(tile(createHabitat({...options,sampleHeight:()=>null}),-24,-2).length,0);
});
