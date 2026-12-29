import {fixtureWind} from '../tests/m118-profile.mjs';
// Paired, deterministic CPU workloads. Run with no other tests active.
// Each round starts a fresh process to isolate module state.
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';
import {localSampler} from '../src/scenery/terrain/grid-wasm.js';
import {createHabitat} from '../src/scenery/vegetation/habitat.js';
import {rasterCrownTile} from '../src/scenery/vegetation/canopy-field.js';
import {vegetationKernel} from '../src/scenery/vegetation/vegetation-wasm.js';
import {weatherKernel} from '../src/atmosphere/weather-wasm.js';
import {advanceThermalSite} from '../src/atmosphere/thermal-parcels.js';
import {waterKernel} from '../src/scenery/water/water-wasm.js';
import {regionalShore,shoreWindow,nearWindow} from '../src/scenery/water/regional-shore.js';
import {terrainFaceRanges} from '../src/rendering/babylon/as33-pass.js';
import {visibilityKernel} from '../src/scenery/terrain/visibility-wasm.js';

const mode=process.argv[2];
if(!mode){
 const results=[];
 for(const name of ['js','wasm','wasm','js']){
  const run=spawnSync(process.execPath,[process.argv[1],name],{encoding:'utf8'});
  if(run.status!==0)throw Error(run.stderr);
  results.push(JSON.parse(run.stdout));
 }
 console.table(Object.fromEntries(Object.keys(results[0]).map(k=>[k,results.map(r=>r[k])])));
 process.exit(0);
}
const bytes=name=>readFile(new URL('../src/wasm/'+name+'.wasm',import.meta.url));
const options={airport:{lat:62.235,lon:8.245278,elevationM:583,waterPolygons:[],runwayM:850,icao:'ENLB'},
 dtm10:{width:1601,height:1601,data:new Uint8Array(1601*1601*4)},dtm1:new Uint8Array(16000000)};
for(const a of [options.dtm1,options.dtm10.data])for(let i=0;i<a.length;i+=4){a[i]=24;a[i+1]=i%251;}
const modules={water:waterKernel,visibility:visibilityKernel,weather:weatherKernel,vegetation:vegetationKernel};
if(mode==='wasm'){
 for(const [name,k] of Object.entries(modules))assert.ok(await k.load(await bytes(name)));
 options.sampler=await localSampler(options,await bytes('grid'));
 assert.ok(options.sampler);
}
const results={};
async function time(name,fn){
 const runs=[];
 for(let i=-20;i<31;i++){
  const start=performance.now();await fn(i);
  if(i>=0)runs.push(performance.now()-start);
 }
 results[name]=+runs.sort((a,b)=>a-b)[15].toFixed(3);
}
const build=createTerrainGridBuilder(options);
await time('grid320',i=>build({name:'near',segments:320,lon0:8.23,lon1:8.26,lat0:62.242,lat1:62.228,
 heightZoom:13,heading:2,lift:.04+i*.00001,tiles:new Map(),needLayout:false}));
const h=createHabitat({location:options.airport,settings:{},cinematicTrees:true,sampleHeight:()=>0,worldCover:()=>10});
await time('forest4',()=>{
 for(let tx=8;tx<12;tx++){
  const tile={tx,tz:9,classifierRejected:0,mappedRejected:0};
  for(const _ of h.generate(tile,4096)){}
  rasterCrownTile(tile.data,64);
 }
});
await time('thermal64',()=>{
 for(let i=0;i<64;i++)advanceThermalSite(null,900,{target:.6+i*.01,ground:200,top:1800,base:1200,
  ...fixtureWind({x:.53,z:-.32})});
});
const shore=shoreWindow({x:6800,z:839},new Map());
shore.near=nearWindow(shore,new Map(),()=>650);
await time('shore',()=>regionalShore(shore));
const width=14,data=new Float64Array(width*width*6);
const boxes=Array.from({length:width*width},(_,i)=>{
 const x=(i%width-7)*170,z=(Math.floor(i/width)-7)*170;
 data.set([x,0,z,x+175,300,z+175],6*i);
 return {min:new Vector3(x,0,z),max:new Vector3(x+175,300,z+175)};
});
const packed={data,boxes,width,visible:new Int8Array(width*width).fill(1),bands:Uint32Array.from({length:15},(_,i)=>i*10000)};
const world=Matrix.RotationY(.38),eye=new Vector3(0,500,0);
await time('probe100',()=>{for(let i=0;i<100;i++){eye.x=i*7;terrainFaceRanges(packed,eye,world);}});
if(mode==='wasm')for(const kernel of Object.values(modules))assert.ok(kernel.stats.calls>0&&!kernel.stats.failed);
console.log(JSON.stringify(results));
