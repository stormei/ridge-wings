// node scripts/m2-verify-terrain.mjs [--fetch]
// Comparisons use the unmodified atmosphere modules from the M0–M9 baseline commits.
// Cache provider bytes locally only, then verify a digest over the complete set.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync,mkdtempSync,existsSync,writeFileSync,rmSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
import {createBjorliTerrain} from '../src/simulation/bjorli-terrain.js';
import {sampleDtm10Grid} from '../src/scenery/bjorli/bjorli-dtm10.js';
import {sampleDtm1Grid} from '../src/scenery/bjorli/bjorli-dtm1.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {bjorliLandClassAt} from '../src/scenery/bjorli/bjorli-land-cover.js';
import {LESJASKOGSVATNET_WATER} from '../src/scenery/bjorli/bjorli-water-data.js';
import {createWaterBoundaryIndex} from '../src/scenery/water/water-boundary-index.js';
import {sampleElevationTiles} from '../src/scenery/terrain/terrain-grid-source.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const cache=root+'tmp/m2-qa/';
mkdirSync(cache,{recursive:true});
const digest=createHash('sha256');
function decode(path){
 const bytes=readFileSync(path);
 digest.update(bytes);
 const {width,height,channels,out}=decodeRgbPng(bytes);
 const rgba=new Uint8Array(width*height*4);
 for(let i=0;i<width*height;i++)for(let j=0;j<3;j++)rgba[4*i+j]=out[channels*i+j];
 return {width,height,rgba};
}
const base=decode(root+'public/terrain/bjorli-dtm10.png');
const detail=decode(root+'public/terrain/bjorli-dtm1.png');
const tiles=new Map();
for(const [zoom,x0,x1,y0,y1] of [[11,1069,1071,567,569],[13,4280,4287,2270,2277]]){
 for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
  const key=[zoom,x,y].join('/'),path=cache+key.replaceAll('/','-')+'.png';
  if(!existsSync(path)&&process.argv.includes('--fetch')){
   const response=await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key+'.png');
   if(!response.ok)throw Error(key+' '+response.status);
   writeFileSync(path,new Uint8Array(await response.arrayBuffer()),{flag:'wx'});
  }
  assert(existsSync(path),'Missing '+path+' (use --fetch to populate the audit cache)');
  const tile=decode(path);
  assert.equal(tile.width,256);assert.equal(tile.height,256);
  tiles.set(key,tile.rgba);
 }
}
assert.equal(digest.digest('hex'),'2162f695b437f14109364ae143d2d889288932bff412ccfe5ff5e8f683050433',
 'DEM fixture content changed. Review the provider data before comparing results.');
const airport={lat:62.235,lon:8.245278,elevationM:583,headingDeg:BJORLI_RUNWAY.headingDeg,
 runwayM:850,widthM:12,waterElevationM:611,waterPolygons:LESJASKOGSVATNET_WATER};
const dtm10=(x,z)=>sampleDtm10Grid(base.rgba,base.width,base.height,x,z);
const terrain=createBjorliTerrain(airport,tiles,{dtm10,dtm1:()=>detail.rgba});
// M0 and M1 terrainAtWorld weather callback. The contact mesh is intentionally excluded.
function height(x,z){
 const {lat,lon}=terrain.frame.toGeographic(x,z);
 const {x:e,z:s}=terrain.frame.toLocal(lat,lon);
 return sampleDtm1Grid(detail.rgba,e,s,dtm10(e,s)??sampleElevationTiles(tiles,lat,lon,11,583))-583;
}
const opts={height,isWater:createWaterBoundaryIndex(airport.waterPolygons),landClass:bjorliLandClassAt};
async function baseline(rev){
 const folder=mkdtempSync(cache+rev+'-');
 try{
  const archive=execFileSync('git',['archive',rev,'src/atmosphere'],{cwd:root,maxBuffer:16*1024**2});
  execFileSync('tar',['-xf','-','-C',folder],{input:archive});
  return (await import(pathToFileURL(folder+'/src/atmosphere/soaring-weather.js'))).createSoaringWeather(['dbe41e0','0cf061e','2dca4e0','47449b1','83494d8','f1b2437','5279051','051ea82'].includes(rev)?{...opts,terrain}:opts);
 }finally{rmSync(folder,{recursive:true});}
}
function summarize(values){
 assert(values.every(Number.isFinite));
 const sorted=values.map(Math.abs).sort((a,b)=>a-b);
 return {n:sorted.length,p95:sorted[Math.ceil(.95*sorted.length)-1],max:sorted.at(-1)};
}
function audit(weather){
 weather.configure({atmosphere:'fair',windMps:6,windFrom:270,turbulence:0,terrainFlow:true,hourOfDay:14});
 weather.setTime(900);
 const ground=[],ridge=[],incomplete=[];
 for(const alongX of [true,false])for(const sign of [-1,1])for(let i=-7200;i<=7200;i+=100){
  const point=d=>alongX?{x:d*sign,z:i}:{x:i,z:d*sign};
  const {x,z}=point(8000),y=dtm10(x,z)-583+300;
  const [a,b]=[7999.5,8000.5].map(d=>weather.ridgeAt({...point(d),y}));
  if(a.incomplete||b.incomplete){incomplete.push({x,z});continue;}
  ground.push(b.ground-a.ground);
  ridge.push(b.ridge-a.ridge);
 }
 const sample=weather.sample({x:22000,z:22000,y:900});
 // Missing terrain should not produce plausible thermal trigger sites.
 const anchors=weather.ridgeCloudJob({x:40000,y:900,z:40000}).anchors;
 const missingSites=anchors.filter(([,a])=>Number.isFinite(a.h)&&!a.water).length;
 const validSites=weather.ridgeCloudJob({x:0,y:900,z:0}).anchors.filter(([,a])=>
  Math.abs(a.x)<7500&&Math.abs(a.z)<7500&&Number.isFinite(a.h)&&!a.water).length;
 return {missingSites,validSites,seamM:summarize(ground),ridgeMps:summarize(ridge),incomplete:incomplete.length,missingAgl:sample.agl,missingRidge:sample.ridge};
}
const m0=audit(await baseline('6643ec5')),m1=audit(await baseline('ff52a29'));
assert.deepEqual(m0,m1);
console.log({m0,m1});
const m2=audit(await baseline('dbe41e0'));
assert.deepEqual(m2,audit(await baseline('0cf061e')));
assert.deepEqual(m2,audit(await baseline('2dca4e0')));
assert.deepEqual(m2,audit(await baseline('47449b1')));
assert.deepEqual(m2,audit(await baseline('83494d8')));
assert.deepEqual(m2,audit(await baseline('f1b2437')));
assert.deepEqual(m2,audit(await baseline('5279051')));
assert.deepEqual(m2,audit(await baseline('051ea82')));
assert.deepEqual(m2,audit(createSoaringWeather({...opts,terrain})));
console.log({m2});
assert.equal(m2.incomplete,0);
assert.equal(m2.seamM.n,580);
assert(m2.seamM.p95<m1.seamM.p95&&m2.seamM.max<m1.seamM.max);
assert(m2.ridgeMps.p95<m1.ridgeMps.p95&&m2.ridgeMps.max<m1.ridgeMps.max);
assert.equal(m2.missingAgl,null);
assert.equal(m2.missingRidge,0);
assert.equal(m2.missingSites,0);
assert(m2.validSites>0);

// Prescribed weather probes only. No aircraft state or control law. Follow
// the same horizontal corridor as regional-endurance at 850 m above ENLB.
function traverse(weather){
 const route=JSON.parse(readFileSync(root+'benchmarks/regional.json'));
 if(process.argv.includes('--hour'))route.laps=6;
 const [x0,,z0]=route.start,[x1,,z1]=route.turn;
 const ticksPerLeg=300*120,step=12;
 const fingerprint=createHash('sha256'),ridge=[],thermal=[],visits=[];
 weather.configure({atmosphere:'fair',terrainFlow:true,windMps:6,windFrom:270,turbulence:0,hourOfDay:14});
 let minAgl=Infinity;
 for(let tick=0;tick<=ticksPerLeg*2*route.laps;tick+=step){
  const t=1-Math.abs(tick%(ticksPerLeg*2)/ticksPerLeg-1);
  weather.setTime(900+tick/120);
  const air=weather.sample({x:x0+(x1-x0)*t,y:850,z:z0+(z1-z0)*t});
  assert(Object.values(air).every(Number.isFinite),'invalid air sample at tick '+tick);
  minAgl=Math.min(minAgl,air.agl);
  fingerprint.update(JSON.stringify(air));
  ridge.push(air.ridge);
  thermal.push(air.thermal);
  if(tick%1200===0){
   const {cachedTerrainCells,thermalSites,parcels}=weather.stats();
   assert(cachedTerrainCells<=1024&&thermalSites<=1024&&parcels<=24*thermalSites);
   if(tick%ticksPerLeg===0)visits.push({cachedTerrainCells,thermalSites,parcels});
  }
 }
 assert(minAgl>0&&thermal.some(v=>v>0)&&ridge.some(v=>v>0));
 for(const k of ['cachedTerrainCells','thermalSites'])assert.equal(visits.at(-1)[k],visits.at(-3)[k]);
 return {distanceKm:Math.hypot(x1-x0,z1-z0)*route.laps*2/1000,minAgl,
  ridge:summarize(ridge),thermal:summarize(thermal),visits,digest:fingerprint.digest('hex')};
}
const original=traverse(await baseline('6643ec5')),foundation=traverse(await baseline('ff52a29'));
assert.deepEqual(original,foundation);
const candidate=traverse(createSoaringWeather({...opts,terrain}));
assert.deepEqual(candidate,traverse(createSoaringWeather({...opts,terrain})));
const regional=traverse(await baseline('dbe41e0'));
const m3=traverse(await baseline('0cf061e'));
const m4=traverse(await baseline('2dca4e0'));
const m5=traverse(await baseline('47449b1'));
const m6=traverse(await baseline('83494d8'));
const m7=traverse(await baseline('f1b2437'));
const m8=traverse(await baseline('5279051'));
const m9=traverse(await baseline('051ea82'));
assert.deepEqual(candidate,m9);
assert.deepEqual(candidate,m8);
assert.deepEqual(candidate,m7);
assert.deepEqual(candidate,m6);
assert.deepEqual(candidate,m5);
assert.deepEqual(candidate,m4);
assert.deepEqual(candidate,m3);
assert.deepEqual(candidate,regional);
console.log(JSON.stringify({m0AndM1:foundation,m2:regional,m3,m4,m5,m6,m7,m8,m9,current:candidate},null,2));

if(process.argv.includes('--flight')){
 const {glide}=await import('./regional-jsbsim.mjs');
 const m0Flight=await glide(terrain,await baseline('6643ec5'),60);
 const m1Flight=await glide(terrain,await baseline('ff52a29'),60);
 assert.deepEqual(m0Flight,m1Flight);
 const run=fps=>glide(terrain,createSoaringWeather({...opts,terrain}),fps);
 const m2Flight=await glide(terrain,await baseline('dbe41e0'),60);
 const m3Flight=await glide(terrain,await baseline('0cf061e'),60);
 const m4Flight=await glide(terrain,await baseline('2dca4e0'),60);
 const m5Flight=await glide(terrain,await baseline('47449b1'),60);
 const m6Flight=await glide(terrain,await baseline('83494d8'),60);
 const m7Flight=await glide(terrain,await baseline('f1b2437'),60);
 const m8Flight=await glide(terrain,await baseline('5279051'),60);
 const m9Flight=await glide(terrain,await baseline('051ea82'),60);
 assert.deepEqual(m2Flight,m9Flight);
 assert.deepEqual(m2Flight,m8Flight);
 assert.deepEqual(m2Flight,m7Flight);
 assert.deepEqual(m2Flight,m6Flight);
 assert.deepEqual(m2Flight,m5Flight);
 assert.deepEqual(m2Flight,m4Flight);
 assert.deepEqual(m2Flight,m3Flight);
 assert.deepEqual(m2Flight,await run(30));
 assert.deepEqual(m2Flight,await run(144));
 console.log({m0Flight,m1Flight,m2Flight,m3Flight,m4Flight,m5Flight,m6Flight,m7Flight,m8Flight,m9Flight});
}
