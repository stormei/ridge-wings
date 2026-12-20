// Offline route audit from the repository root. Input pixels are decoded directly,
// bypassing the browser, its color space and its network cache.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {inflateSync,gunzipSync} from 'node:zlib';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {createRegionalElevation} from '../src/scenery/terrain/regional-elevation.js';
import {createHydroStream} from '../src/scenery/water/hydro-stream.js';
import {createGameplayCoastMask,regionalTileAt} from '../src/scenery/water/gameplay-coast-mask.js';
import {TextureLoader} from 'three';

const airport={lat:62.235,lon:8.245278,elevationM:583};
const east=111320*Math.cos(airport.lat*Math.PI/180);
const location=([lat,lon])=>({x:(lon-airport.lon)*east,z:(airport.lat-lat)*111320});
const stops=[[62.235,8.245278],[62.34,8.025],[62.42,7.79],[62.49,7.73],[62.567,7.69],
 [62.583,7.646],[62.626,7.51],[62.68,7.395],[62.72,7.25],[62.745594,7.267617],
 [62.707,7.08],[62.695,6.87],[62.80,6.50],[62.88,6.25],[62.90,5.80]].map(location);
const samples=[];
let distance=0;
for(let i=1;i<stops.length;i++){
 const start=stops[i-1],dx=stops[i].x-start.x,dz=stops[i].z-start.z;
 const length=Math.hypot(dx,dz),steps=Math.ceil(length/50);
 distance+=length;
 for(let j=0;j<steps;j++)samples.push({x:start.x+dx*j/steps,z:start.z+dz*j/steps,vx:50*dx/length,vz:50*dz/length});
}
samples.push(stops.at(-1));

function gray(path){
 const png=readFileSync('public'+path),width=png.readUInt32BE(16),height=png.readUInt32BE(20);
 assert.deepEqual([png[24],png[25],png[28]],[8,0,0]);
 const chunks=[];
 for(let i=8;i<png.length;){
  const size=png.readUInt32BE(i);
  if(png.toString('ascii',i+4,i+8)==='IDAT')chunks.push(png.subarray(i+8,i+8+size));
  i+=size+12;
 }
 const raw=inflateSync(Buffer.concat(chunks)),out=Buffer.alloc(width*height);
 assert.equal(raw.length,(width+1)*height);
 for(let y=0;y<height;y++){
  const filter=raw[y*(width+1)];
  assert(filter<=4);
  for(let x=0;x<width;x++){
   const i=y*width+x,a=x?out[i-1]:0,b=y?out[i-width]:0,c=x&&y?out[i-width-1]:0;
   const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c);
   const p=filter===0?0:filter===1?a:filter===2?b:filter===3?(a+b)>>1:pa<=pb&&pa<=pc?a:pb<=pc?b:c;
   out[i]=raw[i+y+1]+p;
  }
 }
 return {width,height,out};
}

const cache=new Map(),decoded=new Map();
async function imageData(url){
 if(!url.startsWith('/terrain/'))throw Error('offline test');
 if(decoded.has(url))return decoded.get(url);
 const {width,height,channels,out}=decodeRgbPng(readFileSync('public'+url));
 assert.equal(width,256);assert.equal(height,256);
 const pixels=new Uint8Array(4*width*height);
 for(let i=0;i<width*height;i++){
  assert.notEqual(out[i*channels],255);
  for(let c=0;c<3;c++)pixels[i*4+c]=out[i*channels+c];
 }
 decoded.set(url,pixels);return pixels;
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:4e6}).trim();
const baselines=['cd98bd7','1e615d8','476a792','5acfb67','b37528a'];
const elevation='src/scenery/terrain/regional-elevation.js';
const aircraft=source=>source.split('\n').filter(line=>/^ as33:|^AIRCRAFTS.as33me=/.test(line));
for(const ref of baselines){
 const old=git('show',ref+':src/app/game.js');
 assert.match(old,/const gameplayCoast=selectedLocation==='molde'\?/);
 assert.deepEqual(aircraft(old),aircraft(readFileSync('src/app/game.js','utf8')));
 assert.equal(git('diff','--name-only',ref,'--','aircraft/as33','aircraft/as33-me','public/jsbsim-data',
  'public/terrain/bjorli-regional','public/scenery/m14','public/scenery/molde-longflight',
  'src/scenery/terrain/terrain-grid-source.js','src/scenery/water/hydro-stream.js'),'');
 assert.equal(git('rev-parse',ref+':'+elevation),git('rev-parse',baselines[0]+':'+elevation));
}
// The same scheduler blob shipped in all five revisions. Replay once.
const archived=git('show',baselines[0]+':'+elevation).replace('./terrain-grid-source.js',
 new URL('../src/scenery/terrain/terrain-grid-source.js',import.meta.url).href);
const historical=await import('data:text/javascript;base64,'+Buffer.from(archived).toString('base64'));
async function replay(createElevation){
 const heights=[];
 let forecastPeak=0;
 const terrain=createElevation({airport,cache,imageData,async loadTerrainTile(tx,ty,z){
  cache.set([z,tx,ty].join('/'),await terrain.read(z,tx,ty));
  return {removeFromParent(){},geometry:{dispose(){}}};
 }});
 const m14='public/scenery/m14/';
 const hydro=createHydroStream({manifest:JSON.parse(readFileSync(m14+'manifest.json')),
  load:id=>JSON.parse(gunzipSync(readFileSync(m14+id+'.json.gz')))});
 terrain.start();
 let peak=0,low=Infinity,high=-Infinity;
 for(const p of samples){
  const {x,z}=p;
  await terrain.update(x,z,p.vx,p.vz);hydro.update(p);
  if(hydro.stats.inFlight)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(hydro.stats.waiting+hydro.stats.missing+hydro.stats.failed,0);
  const lat=(airport.lat-z/111320)*Math.PI/180,lon=airport.lon+x/east;
  const u=(lon+180)/360*2048,v=1024*(1-Math.asinh(Math.tan(lat))/Math.PI);
  const key='11/'+Math.floor(u)+'/'+Math.floor(v);
  const data=cache.get(key);assert(data,key);
  const index=4*(Math.round((v%1)*255)*256+Math.round((u%1)*255));
  const height=data[index]*256+data[index+1]+data[index+2]/256-32768;
  assert(height>=-100&&height<=2600);
  heights.push(height);forecastPeak=Math.max(forecastPeak,terrain.stats.forecast??0);
  low=Math.min(low,height);high=Math.max(high,height);peak=Math.max(peak,cache.size);
 }
 console.log({forecastPeak,distance,samples:samples.length,peak,low,high,terrain:terrain.stats,hydro:hydro.stats});
 assert.equal(terrain.stats.failed+terrain.stats.packMisses,0);assert(hydro.stats.peak<=18);
 if(createElevation===createRegionalElevation){
  assert(terrain.stats.forecastHits>0);
  assert.equal(terrain.stats.forecastFailures,0);
 }
 terrain.dispose();hydro.dispose();assert.equal(cache.size,0);
 assert(peak<=146&&forecastPeak<=21);
 return heights;
}
assert.deepEqual(await replay(historical.createRegionalElevation),await replay(createRegionalElevation));

const original=TextureLoader.prototype.loadAsync;
let reads=0,live=0,peakTiles=0,sea=0,transitions=0,last=null;
TextureLoader.prototype.loadAsync=async path=>{
 const image=gray(path);
 reads++;
 return {image,dispose(){}};
};
globalThis.document={createElement(){
 let image;
 return {getContext(){return {
  drawImage(src){image=src;},
  getImageData(){
   const data=new Uint8Array(image.out.length*4);
   for(let i=0;i<image.out.length;i++)data[i*4]=image.out[i];
   return {data};
  }
 };}};
}};
const coast=createGameplayCoastMask(airport);
assert(await coast.ready);
const meta=JSON.parse(readFileSync('public/scenery/molde-longflight/manifest.json'));
let current='',count=0,wrong=0;
const anchors=[];
for(const p of samples){
 const {x,z}=p;
 const lon=airport.lon+x/east,lat=airport.lat-z/111320;
 const u=meta.cols*(lon-meta.west)/(meta.east-meta.west),v=meta.rows*(meta.north-lat)/(meta.north-meta.south);
 const {col,row}=regionalTileAt(airport,x,z);
 assert(Math.abs(u-col-.5)<=.500000001&&Math.abs(v-row-.5)<=.500000001);
 const id=col+'-'+row;
 if(id!==current){
  current=id;count++;coast.update(p);
  await new Promise(resolve=>setImmediate(resolve));
  live=coast.slots.filter(s=>s.loaded.value).length;
  peakTiles=Math.max(live,peakTiles);
  for(let r=row-1;r<=row+1;r++)for(let c=col-1;c<=col+1;c++){
   if(c<0||r<0||c>=meta.cols||r>=meta.rows)continue;
   assert(coast.slots.some(s=>s.loaded.value&&s.key===c+'-'+r),c+'-'+r);
  }
 }
 const tile=coast.slots.find(s=>s.key===id);
 const {width,height,data}=tile.texture.value.image;
 assert.equal(width,2050);assert.equal(height,2050);
 const ix=(u-col)*meta.size+.5,iy=(v-row)*meta.size+.5;
 const a=Math.floor(ix),b=Math.floor(iy),r=ix-a,t=iy-b;
 const n=b*width+a;
 const level=(data[n]*(1-r)+data[n+1]*r)*(1-t)+(data[n+width]*(1-r)+data[n+width+1]*r)*t;
 const water=level>127.5;
 if(water!==coast.isSea(x,z))wrong++;
 if(water)sea++;
 if(last!==null&&last!==water)transitions++;
 last=water;
 if(stops.some(s=>s.x===x&&s.z===z))anchors.push(+water);
}
console.log({count,reads,peakTiles,anchors,sea,transitions,wrong});
coast.dispose();TextureLoader.prototype.loadAsync=original;delete globalThis.document;
assert.deepEqual(anchors,[0,0,0,0,0,0,1,1,1,0,1,0,0,1,1]);
assert.equal(peakTiles,9);
assert.equal(wrong,0);
assert.equal(sea,1851);
assert.equal(transitions,37);
