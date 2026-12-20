// Independent headless M14 audit. Run from repository root. --fetch only populates ignored DEM fixtures.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {createBjorliTerrain} from '../src/simulation/bjorli-terrain.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {LESJASKOGSVATNET_WATER} from '../src/scenery/bjorli/bjorli-water-data.js';
import {sampleDtm10Grid} from '../src/scenery/bjorli/bjorli-dtm10.js';
import {createRegionalElevation} from '../src/scenery/terrain/regional-elevation.js';
import {createRegionalCover} from '../src/scenery/vegetation/regional-cover.js';
import {loadWorldCover} from '../src/scenery/vegetation/worldcover.js';
import {createHydroStream} from '../src/scenery/water/hydro-stream.js';
import {prepareHydroTile,lakeLevel} from '../src/scenery/water/hydro-tile.js';

const airport={lat:62.235,lon:8.245278,elevationM:583,headingDeg:BJORLI_RUNWAY.headingDeg,
 runwayM:850,widthM:12,waterElevationM:611,waterPolygons:LESJASKOGSVATNET_WATER};
const cacheDir='tmp/m14-audit/';
const routeKeys=new Set();
function demKey(x,z){
 const lat=(airport.lat-z/111320)*Math.PI/180,lon=airport.lon+x/(111320*Math.cos(airport.lat*Math.PI/180));
 return '11/'+Math.floor((lon+180)/360*2048)+'/'+Math.floor(1024*(1-Math.asinh(Math.tan(lat))/Math.PI));
}
const routes=Array.from({length:8},(_,i)=>{
 const component=angle=>Math.round(Math.sin(angle)*1e12)/1e12*200000;
 const dx=component(i*Math.PI/4),dz=-component(i*Math.PI/4+Math.PI/2);
 return Array.from({length:3601},(_,second)=>{
  const x=dx*second/3600,z=dz*second/3600;
  routeKeys.add(demKey(x,z));
  return {x,z,vx:dx/3600,vz:dz/3600};
 });
});
const fixture=key=>cacheDir+key.replaceAll('/','-')+'.png';
if(process.argv.includes('--fetch')){
 mkdirSync(cacheDir,{recursive:true});
 const queue=[...routeKeys].filter(key=>!existsSync(fixture(key)));
 console.log('Fetching',queue.length,'route DEM tiles');
 await Promise.all(Array.from({length:4},async()=>{
  while(queue.length){
   const key=queue.shift();
   const response=await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key+'.png');
   assert(response.ok,key+' '+response.status);
   const bytes=Buffer.from(await response.arrayBuffer());
   assert.equal(decodeRgbPng(bytes).width,256);
   writeFileSync(fixture(key),bytes,{flag:'wx'});
  }
 }));
}
const digest=createHash('sha256');
for(const key of routeKeys)digest.update(readFileSync(fixture(key)));
assert.equal(digest.digest('hex'),'30ce7d14f62af9f5cd13cbf7223d9e8a6464b86a07585e46b29693902ef6c0f9','Review new source tiles before changing the pinned DEM digest');

const git=(...args)=>execFileSync('git',args,{encoding:'utf8'});
const baseline='38805fc6680343afde8eb017d5ab4bf12627bcdf';
assert.equal(git('diff','--name-only',baseline,'--','aircraft/as33','aircraft/as33-me','public/jsbsim-data'),'');
const mePresets=s=>s.split('\n').filter(line=>/^ as33:|^AIRCRAFTS.as33me=/.test(line));
assert.deepEqual(mePresets(readFileSync('src/app/game.js','utf8')),mePresets(git('show',baseline+':src/app/game.js')));

function rgba(path){
 const {width,height,channels,out}=decodeRgbPng(readFileSync(path));
 const data=new Uint8Array(width*height*4);
 for(let i=0;i<width*height;i++)for(let j=0;j<3;j++)data[4*i+j]=out[i*channels+j];
 return {width,height,data};
}
const base=rgba('public/terrain/bjorli-dtm10.png');
const detail=rgba('public/terrain/bjorli-dtm1.png');
const dtm10=(x,z)=>sampleDtm10Grid(base.data,base.width,base.height,x,z);
const z11=new Map([...routeKeys].map(key=>[key,rgba(fixture(key)).data]));
const terrain=createBjorliTerrain(airport,z11,{dtm10,dtm1:()=>detail.data});
for(const route of routes){
 let low=Infinity,high=-Infinity;
 for(const {x,z} of route){
  const contact=terrain.elevationMsl(x,z);
  assert(Number.isFinite(contact)&&contact>=-1000&&contact<=2700,JSON.stringify({x,z,contact}));
  assert(Number.isFinite(terrain.atmosphereMsl(x,z)));
  low=Math.min(low,contact);high=Math.max(high,contact);
 }
 console.log('Bearing',routes.indexOf(route)*45,'sampled MSL range',low.toFixed(1),high.toFixed(1));
}

const fetchTile=async url=>new Response(readFileSync('public'+url));
const local=await loadWorldCover(airport,{fetchTile});
const pack=new Map();
const imageData=async url=>{
 if(!url.startsWith('/')){
  const tile=z11.get(url.split('terrarium/')[1].replace('.png',''));
  if(!tile)throw Error('offline outside route');
  return tile;
 }
 if(!pack.has(url)){
  const tile=rgba('public'+url);
  assert.equal(tile.width,256);
  assert.equal(tile.height,256);
  pack.set(url,tile.data);
 }
 return pack.get(url);
};
let meshCount=0,peak=0,samples=0,unclassified=0,coverPeak=0,expanded=0;
const until=async predicate=>{
 for(let i=0;!predicate();i++){
  assert(i<30000,'unfinished tile work');
  await new Promise(r=>setTimeout(r,1));
 }
};
for(const route of routes){
 const cache=new Map();
 const loadTerrainTile=async(tx,ty,zoom)=>{
  const data=await stream.read(zoom,tx,ty);
  cache.set([zoom,tx,ty].join('/'),data);meshCount++;
  return {removeFromParent(){},geometry:{dispose(){meshCount--;}}};
 };
 const stream=createRegionalElevation({airport,cache,imageData,loadTerrainTile});
 const live=createBjorliTerrain(airport,cache,{dtm10,dtm1:()=>detail.data});
 const cover=createRegionalCover(airport,local,{fetchTile});
 stream.start();
 for(const {x,z} of route){
  await stream.update(x,z);
  cover.update(x,z);
  if(cover.stats.pending)await until(()=>cover.stats.pending===0);
  if(!cover.stats.inBounds)assert(x< -110000&&z< -84000);
  if(!cover.sample(x,z)){
   unclassified++;
   assert(live.elevationMsl(x,z)<=1,'no cover on upland');
  }
  assert.equal(cache.get(demKey(x,z)),z11.get(demKey(x,z)));
  assert.equal(live.elevationMsl(x,z),terrain.elevationMsl(x,z));
  assert(Number.isFinite(live.atmosphereMsl(x,z)));
  assert.equal(meshCount,121);
  peak=Math.max(peak,cache.size);
  coverPeak=Math.max(coverPeak,cover.stats.tiles);
  samples++;
 }
 assert.equal(stream.stats.failed,0);
 assert.equal(cover.stats.failed,0);
 expanded+=stream.stats.expanded;
 stream.dispose();cover.dispose();
 assert.equal(cache.size,0);assert.equal(meshCount,0);
}
assert(peak<=146&&coverPeak<=9);
console.log({samples,peak,coverPeak,expanded,unclassified,packTiles:pack.size});
pack.clear();

const dir='public/scenery/m14/';
const manifest=JSON.parse(readFileSync(dir+'manifest.json'));
assert.equal(manifest.span,20000);
for(let i=-12;i<12;i++)for(let j=-12;j<12;j++)assert(manifest.tiles.includes(i+'_'+j));
const features={lakes:new Map(),rivers:new Map()};
const tilePath=id=>dir+id+'.json.gz';
const decode=id=>JSON.parse(gunzipSync(readFileSync(tilePath(id))));
for(const id of manifest.tiles){
 const tile=decode(id);
 for(const [kind,map] of Object.entries(features)){
  for(const feature of tile[kind]){
   const existing=map.get(feature.id);
   const hash=createHash('sha256').update(JSON.stringify(feature)).digest('hex');
   if(existing)assert.equal(hash,existing,feature.id);
   else map.set(feature.id,hash);
  }
 }
}
for(const [kind,map] of Object.entries(features)){
 assert(map.size>0);
 assert.equal(map.size,manifest.counts[kind],kind+' inventory mismatch');
 console.log(kind,map.size);
}
const probes=new Map(),masks=new Map(),visited=new Set(),unique=new Set();
let empty=0,waits=0,skipped=0,peaks=0;
let comparisons=0,wet=0;
function contains(path,x,z){
 let inside=false,prev=path.at(-1);
 for(const next of path){
  if((prev[1]>z)!==(next[1]>z)&&x<prev[0]+(next[0]-prev[0])*(z-prev[1])/(next[1]-prev[1]))inside=!inside;
  prev=next;
 }
 return inside;
}
for(const route of routes){
 const stream=createHydroStream({manifest,
  load(id){
   visited.add(id);
   const data=decode(id);
   if(!probes.has(id)){
    const points=[];
    for(const lake of data.lakes){
     if(points.length>=5)break;
     if(!Number.isFinite(lake.elevation))continue;
     for(const {outer,holes=[]} of lake.polygons){
      const [cx,cz]=outer.reduce(([x,z],[u,v])=>[x+u/outer.length,z+v/outer.length],[0,0]);
      const x=Math.floor(cx/4)*4+2,z=Math.floor(cz/4)*4+2;
      if(Math.floor(x/20000)+'_'+Math.floor(z/20000)!==id)continue;
      if(contains(outer,x,z)&&!holes.some(h=>contains(h,x,z)))points.push({x,z,h:lake.elevation});
     }
    }
    probes.set(id,points);
   }
   for(const lake of data.lakes)unique.add(lake.id);
   return data;
  },
  prepare:prepareHydroTile,
  onAdd({mask,meshes,skipped:n},id){
   assert(!masks.has(id));
   for(const {positions,indices} of meshes){
    for(const i of indices)assert(i*3<positions.length);
    for(const v of positions)assert(Number.isFinite(v));
   }
   masks.set(id,mask);skipped+=n;
   for(const {x,z,h} of probes.get(id)){
    const level=lakeLevel(masks,x,z);
    assert(level!==null&&Math.abs(level-h)<.01,id+' '+[x,z,level,h]);
    comparisons++;
   }
  },
  onRemove(tile,id){assert(masks.delete(id));}
 });
 for(const position of route){
  const {x,z}=position;
  const id=Math.floor(x/manifest.span)+'_'+Math.floor(z/manifest.span);
  stream.update(position);
  if(stream.stats.inFlight)await until(()=>stream.stats.inFlight===0);
  if(!manifest.tiles.includes(id)){empty++;continue;}
  if(!masks.has(id))waits++;
  const h=lakeLevel(masks,x,z);
  assert(h===null||Number.isFinite(h));
  if(h!==null)wet++;
 }
 assert.equal(stream.stats.failed,0,stream.stats.error);
 peaks=Math.max(peaks,stream.stats.peak);
 stream.dispose();assert.equal(masks.size,0);
}
console.log({comparisons,wet,visited:visited.size,lakeIds:unique.size,skipped,empty,waits,peaks});
assert(comparisons>0&&wet>0&&peaks<=18&&waits===0&&empty===0);

// Independent seam oracle. A lake and its island cross the prime tile edge.
const square=r=>[[-r,-r],[r,-r],[r,r],[-r,r]];
const lake={id:'test',elevation:912.5,polygons:[{outer:square(300),holes:[square(50)]}]};
let now=0;
const test=createHydroStream({manifest:{span:20000,tiles:['-1_-1','-1_0','0_-1','0_0']},now:()=>now,
 load(id){
  if(id==='-1_-1'&&!now)throw Error('controlled outage');
  return {lakes:[lake],rivers:[]};
 },
 prepare:prepareHydroTile,onAdd(tile,id){masks.set(id,tile.mask);},onRemove(tile,id){masks.delete(id);}
});
test.update({x:1,z:1});
await until(()=>!test.stats.inFlight);
assert.equal(test.stats.failed,1);
assert.equal(masks.size,3);
now=20000;
test.update({x:1,z:1});
await until(()=>!test.stats.inFlight);
assert.equal(masks.size,4);
for(let x=-350;x<=350;x+=5)for(let z=-350;z<=350;z+=5){
 const edge=Math.max(Math.abs(x),Math.abs(z));
 if(edge===50||edge===300)continue;
 assert.equal(lakeLevel(masks,x,z),edge>50&&edge<300?912.5:null);
}
test.dispose();
assert.equal(masks.size,0);
console.log('Seam, island, outage recovery and cleanup passed');
