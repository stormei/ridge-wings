import {groundStyle} from '../src/scenery/airfield/ground.js';
import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHabitat,SAMPLES,STRIDE} from '../src/scenery/vegetation/habitat.js';
import {loadSR16,decodeSR16} from '../src/scenery/vegetation/sr16.js';
import {loadWorldCover} from '../src/scenery/vegetation/worldcover.js';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';
import {createForestBatches} from '../src/scenery/vegetation/forest-batches.js';
import {bjorliLandClassAt} from '../src/scenery/bjorli/bjorli-scenery.js';
import {SITE as location} from '../src/scenery/vegetation/viewer-terrain.js';
import {VIEWS} from '../src/scenery/vegetation/viewer-camera.js';

const fetchTile=async url=>new Response(await readFile(new URL('../public'+url,import.meta.url)));
const sr16=await loadSR16(location,{fetchTile}),worldCover=await loadWorldCover(location,{fetchTile});
const options={location,sr16,worldCover,sampleLandClass:bjorliLandClassAt,sampleHeight:()=>0,settings:{}};

function tile(habitat,tx,tz,split=false){
 const t={tx,tz,mappedRejected:0,classifierRejected:0};
 if(split)Array.from(habitat.generate(t,413));
 Array.from(habitat.generate(t,SAMPLES));
 return t;
}

for(const cinematicTrees of [false,true])test('layered ENLB masks, ranks and incremental prefixes, cinematic='+cinematicTrees,()=>{
 const control=createHabitat({...options,cinematicTrees});
 const current=createHabitat({...options,cinematicTrees,forestRealism:true});
 let count=0,lower=0,taller=0;
 for(let x=-4;x<=-2;x++)for(let z=1;z<=3;z++){
  const old=tile(control,x,z),now=tile(current,x,z);
  assert.deepEqual(now,tile(current,x,z,true));
  assert.equal(old.mappedRejected,now.mappedRejected);
  assert.equal(old.classifierRejected,now.classifierRejected);
  const a=old.data,b=now.data;
  assert.equal(a.length,b.length);
  for(let i=0;i<b.length;i+=STRIDE){
   for(const field of [0,1,2,5,6,8,9,10,11])assert.equal(a[i+field],b[i+field]);
   assert.ok(Number.isFinite(b[i+7])&&b[i+7]>0);
   if(b[i+3]<a[i+3]*.74)lower++;
   if(b[i+3]>a[i+3])taller++;
   count++;
  }
 }
 assert.ok(count>1000&&lower>count*.03&&taller>lower);
});

test('stand mean, dominant groups and harvest veto survive crown layering',()=>{
 const {plant}=createHabitat({...options,forestRealism:true});
 const d=new Float32Array(STRIDE);
 for(const id of ['spruce','pine','broadleaf','harvest']){
  const [x,z]=VIEWS[id][1],stock=decodeSR16(sr16(x,z));
  let height=0,count=0,matching=0;
  for(let seed=0;seed<2500;seed++){
   if(plant(d,0,x,z,seed,.2))continue;
   count++;height+=d[3];
   if(stock.group===3?d[6]>=2&&d[6]<=4:d[6]===stock.group-1)matching++;
  }
  if(id==='harvest')assert.equal(count,0);
  else{
   assert.ok(count>400&&matching>count*.8);
   assert.ok(Math.abs(height/count-stock.height)<stock.height*.07);
  }
 }
});

test('forest fringe uses elevation only for inferred silhouettes and respects the local ceiling',()=>{
 const [x,z]=VIEWS.broadleaf[1];
 let y=490;
 const d=new Float32Array(STRIDE);
 const {plant}=createHabitat({...options,forestRealism:true,sampleHeight:()=>y,sr16:()=>0});
 let n=0;
 for(let seed=0;seed<1000;seed++){
  if(plant(d,0,x,z,seed,.2))continue;
  n++;
  assert.ok([3,5].includes(d[6])&&d[3]<7);
 }
 assert.ok(n>0);
 for(y of [497,null,NaN])for(let i=0;i<100;i++)assert.notEqual(plant(d,0,x,z,i,.2),0);
});

test('explicit trees, forced species, ground and non-flight layers stay unchanged',()=>{
 for(const extra of [{studioOnly:true},{location:{...location,icao:'ENML'}},{settings:{species:'spruce'}}]){
  const prev=tile(createHabitat({...options,...extra}),-3,2);
  assert.deepEqual(tile(createHabitat({...options,...extra,forestRealism:true}),-3,2),prev);
 }
 for(const ground of [false,true]){
  const sample=forestRealism=>{
   const h=createHabitat({...options,forestRealism,cinematicTrees:true});
   const d=new Float32Array(STRIDE*100);
   for(let n=0;n<100;n++)h.plant(d,n*STRIDE,-617,671,n,0,ground,ground?null:{species:'pine',height:8,shade:1});
   return d;
  };
  assert.deepEqual(sample(true),sample(false));
 }
});

test('standard branched crowns keep the same batch count and distant impostor budget',()=>{
 function sample(enabled){
  const root=new FlightWorld(0,0),materials=Array.from({length:5},()=>groundStyle({unlit:true}));
  const batches=createForestBatches(root,materials,enabled),d=new Float32Array(STRIDE);
  batches.a.begin();
  for(let l=0;l<4;l++)batches.a.add(l,d,0);
  batches.a.display(true,{batches:0,treeTriangles:0});
  const counts=root.children.map(m=>m.geometry.index.count/3);
  batches.dispose();
  assert.equal(root.children.length,0);
  materials.forEach(m=>m.dispose());
  return counts;
 }
 const a=sample(false),b=sample(true);
 assert.equal(b.length,4);
 assert.ok(b[0]>a[0]&&b[1]<=a[1]);
 assert.deepEqual(a.slice(2),b.slice(2));
});

test('the streamed flight path alone opts into the new crowns',()=>{
 for(const [extra,enabled] of [[{},false],[{terrainRings:[]},true],[{terrainRings:[],studioOnly:true},false]]){
  const forest=createVegetation({...options,...extra,scene:new FlightWorld(0,0),camera:new PilotCamera()});
  assert.equal(forest.stats.forestRealism,enabled);
  forest.dispose();
 }
});

test('the flight A/B switch restores old visuals without changing tree quality',t=>{
 globalThis.location={search:'?forestRealism=0'};
 t.after(()=>{delete globalThis.location;});
 const forest=createVegetation({...options,terrainRings:[],scene:new FlightWorld(0,0),camera:new PilotCamera()});
 assert.equal(forest.stats.forestRealism,false);
 forest.dispose();
});

test('Kartverket DTM10 sample roots survive along a cross-valley transect',async t=>{
 const {decodeRgbPng}=await import('../scripts/decode-rgb-png.mjs');
 const {sampleDtm10Grid}=await import('../src/scenery/bjorli/bjorli-dtm10.js');
 const {width,height,channels,out}=decodeRgbPng(await readFile(new URL('../public/terrain/bjorli-dtm10.png',import.meta.url)));
 const rgba=new Uint8Array(width*height*4);
 for(let i=0;i<width*height;i++){
  rgba[i*4]=out[i*channels];rgba[i*4+1]=out[i*channels+1];
 }
 const sampleHeight=(x,z)=>sampleDtm10Grid(rgba,width,height,x,z)-location.elevationM;
 const a=createHabitat({...options,sampleHeight});
 const b=createHabitat({...options,sampleHeight,forestRealism:true});
 let stems=0,upper=0,shorter=0;
 for(let z=-16;z<16;z++){
  const old=tile(a,-3,z).data,now=tile(b,-3,z).data;
  assert.equal(old.length,now.length);
  for(let i=0;i<now.length;i+=STRIDE){
   for(const j of [0,1,2,8,9,11])assert.equal(now[i+j],old[i+j]);
   const altitude=now[i+1]+location.elevationM;
   assert.ok(altitude<location.treelineM);
   if(altitude>900)upper++;
   if(now[i+3]<old[i+3]*.74)shorter++;
   stems++;
  }
 }
 t.diagnostic(JSON.stringify({stems,upper,shorter}));
 assert.ok(stems>1000&&upper>0&&shorter>0);
});
