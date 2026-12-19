// Run in its own Node process. The simulated Cache Storage and network below
// exercise the production decoder without provider access or persistent data.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setImmediate as yieldTurn} from 'node:timers/promises';

const root=fileURLToPath(new URL('../',import.meta.url));
const revisions=['6643ec5','ff52a29','dbe41e0','0cf061e','working'];
mkdirSync(root+'tmp',{recursive:true});

function archive(rev){
 if(rev==='working')return root;
 const dir=mkdtempSync(root+'tmp/m4-qa-');
 // BSD tar can stop reading a pipe at the end marker before git's padding.
 try{
  const archive=dir+'/source.tar';
  execFileSync('git',['archive','--output='+archive,rev,'src/atmosphere','src/scenery/terrain'],{cwd:root});
  execFileSync('tar',['-xf',archive,'-C',dir]);
 }catch(error){
  rmSync(dir,{recursive:true});
  throw error;
 }
 return dir;
}

async function tiles(load,current){
 const stores=new Map();
 const key=req=>typeof req==='string'?new URL(req,globalThis.location).href:req.url;
 let requests=0,writes=0,quota=false;
 globalThis.location=new URL('http://127.0.0.1:4196/');
 globalThis.caches={async open(name){
  if(!stores.has(name))stores.set(name,new Map());
  const rows=stores.get(name);
  return {
   async keys(){return Array.from(rows.values(),r=>r.request);},
   async match(req){
    const hit=rows.get(key(req));
    if(hit)return new Response(hit.body,{headers:hit.headers});
   },
   async put(req,response){
    if(quota)throw new DOMException('quota exhausted','QuotaExceededError');
    const body=await response.blob();
    rows.delete(key(req));
    const request=typeof req==='string'?new Request(key(req)):req;
    rows.set(key(req),{request,body,headers:response.headers});
    writes++;
   },
   async delete(req){return rows.delete(key(req));}
  };
 }};
 const url=i=>{
  const group=Math.floor(Math.max(0,i)/256)%12;
  const z=group<8?group+11:group+2;
  const x=Math.floor(.523*2**z)+i%16+16*Math.floor(i/3072);
  const y=Math.floor(.277*2**z)+Math.floor(i/16)%16;
  return group<8
   ?'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+z+'/'+y+'/'+x+'?blankTile=false'
   :'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+z+'/'+x+'/'+y+'.png';
 };
 const legacy='flightline-map-tiles-v1';
 const cache=await caches.open(legacy);
 await cache.put(url(-1),new Response(url(-1)));
 await cache.put('https://example.org/unrelated',new Response('preserve'));
 globalThis.fetch=async address=>{
  requests++;
  return new Response(address===url(-2)?address.padEnd(131073,' '):address,{headers:{'content-type':'image/png'}});
 };
 // Each payload names its own address so a wrong collision hit fails.
 globalThis.createImageBitmap=async blob=>{
  const address=(await blob.text()).trim();
  if(address==='damaged')throw Error('undecodable image');
  return {address};
 };
 const {decodeTile}=await load('src/scenery/terrain/terrain-tile-decode.js');
 async function read(i,predict=false){
  const result=await decodeTile(url(i),new AbortController().signal,predict);
  assert.equal(result.address,url(i));
 }
 const size=()=>Array.from(stores.values()).reduce((n,rows)=>n+rows.size,0)-2;
 await read(-1);
 assert.equal(requests,0);
 const before=writes;
 for(let i=0;i<64;i++)await read(i,true);
 await yieldTurn();
 assert.equal(writes,before);
 const samples=[];
 for(let i=0;i<8192;i+=16){
  await Promise.all(Array.from({length:16},(_,j)=>read(i+j)));
  await yieldTurn();
  if((i+16)%1024===0)samples.push(size());
 }
 const repeat=requests;
 await read(8191);
 assert.equal(requests,repeat,'last requested image was not cached');
 // Revisit old addresses after enough pressure to force collisions.
 for(let i=0;i<8192;i+=17)await read(i);
 await yieldTurn();
 const oversize=writes;
 await read(-2);
 await yieldTurn();
 const savedOversize=writes>oversize;
 quota=true;
 await read(-3);
 await yieldTurn();
 assert.equal(await (await cache.match('https://example.org/unrelated')).text(),'preserve');
 const summary={samples,legacyAdded:stores.get(legacy).size-2,savedOversize,requests};
 if(!current)return summary;
 quota=false;
 const {createTileCache}=await load('src/scenery/terrain/terrain-tile-cache.js');
 const rows=Array.from(stores.values()).find(r=>r!==stores.get(legacy));
 const tag='X-Flightline-Tile';
 // Simulate a fresh tab reading the persisted directory without the
 // original in-memory index. Every current key must survive reopening.
 const cold=createTileCache();
 const addresses=Array.from(rows.values(),r=>r.request.headers.get(tag));
 assert.equal(new Set(addresses).size,4096);
 for(const address of addresses){
  const hit=await cold.match(address);
  assert.equal(await hit?.text(),address);
 }
 // A mismatched response tag and an undecodable body both require new
 // downloads. The next read must hit a repaired entry in each case.
 const rowFor=i=>Array.from(rows.values()).find(r=>r.request.headers.get(tag)===url(i));
 const initial=requests;
 for(const [i,tamper] of [[8191,r=>r.headers.set(tag,url(0))],[8177,r=>r.body=new Blob(['damaged'])]]){
  tamper(rowFor(i));
  const before=requests;
  await read(i);
  await yieldTurn();
  await read(i);
  assert.equal(requests,before+1);
 }
 // Two independent tabs both index the full cache before either writes.
 // Simultaneous replacement can stale their local indices. It may miss,
 // but neither a stale read nor a fresh one may yield the wrong address.
 const a=createTileCache(),b=createTileCache();
 await Promise.all([a.match(url(8191)),b.match(url(8191))]);
 await Promise.all([a.save(url(8192),new Blob([url(8192)])),b.save(url(8193),new Blob([url(8193)]))]);
 const reopened=createTileCache();
 let winners=0;
 for(const tab of [a,b,cold,reopened])for(const address of [addresses[0],url(8192),url(8193)]){
  const hit=await tab.match(address);
  if(!hit)continue;
  assert.equal(await hit.text(),address);
  if(tab===reopened&&address!==addresses[0])winners++;
 }
 assert.ok(winners>0);
 assert.equal(size(),4096);
 return {...summary,reopened:addresses.length,repairs:requests-initial,winners};
}

// NOAA IGRA NOM00001241, 2026-01-01 00 UTC, decoded from
// https://www.ncei.noaa.gov/pub/data/igra/data/data-y2d/NOM00001241-data-beg2026.txt.zip
// Synthetic Open-Meteo input at station elevation (10 m). Use the lowest reported
// wind as a 10 m proxy. The repeated profile at +25 km is a dropout test,
// not a second observational site or validation of a weather forecast.
async function winds(load,current){
 const {decodeWeather,fetchRegionalWeather,weatherProfileAt}=await load('src/atmosphere/weather-import.js');
 const {setImportedAtmosphere}=await load('src/atmosphere/atmosphere-profile.js');
 const {createSoaringWeather}=await load('src/atmosphere/soaring-weather.js');
 const levels=[[850,1164,160,9],[700,2666,175,2],[500,5120,250,3]];
 const knots=3600/1852;
 function profile(count){
  const hourly={
   time:[Date.UTC(2026,0,1)/1000],temperature_2m:[1.4],dew_point_2m:[-.8],
   cloud_cover:[0],cloud_cover_low:[0],cloud_cover_mid:[0],cloud_cover_high:[0],
   visibility:[10000],wind_speed_10m:[10*knots],wind_direction_10m:[125]
  };
  for(const [p,h,dir,speed] of levels){
   hourly['geopotential_height_'+p+'hPa']=[h];
   hourly['wind_direction_'+p+'hPa']=[dir];
   hourly['wind_speed_'+p+'hPa']=[speed*knots];
  }
  // Identical wind at the next hour, when the regional report recovers.
  for(const values of Object.values(hourly))values.push(values[0]);
  hourly.time[1]+=3600;
  for(const [p] of levels.slice(count))hourly['wind_speed_'+p+'hPa'][0]=null;
  return {hourly};
 }
 const input={mode:'historical',date:'2026-01-01',hour:0,elevation:10};
 const base=decodeWeather(profile(3),input);
 const result=[];
 for(const available of [0,1,3]){
  const regions=await fetchRegionalWeather({lat:63.7045,lon:9.6105,elevationM:input.elevation},input.mode,input.date,0,
   {fetcher:async()=>Response.json([profile(available),null,null,null])});
  for(const seconds of [0,15,1800,3600]){
   // Reproduce each game's assembly order. M0–3 combined columns after
   // interpolation. The M4 timeline receives all regional snapshots.
   const column=current?weatherProfileAt({...base,regions},seconds):{
    ...weatherProfileAt(base,seconds),
    regions:regions.map(({x,z,snapshot})=>({x,z,windLayers:weatherProfileAt(snapshot,seconds).windLayers}))
   };
   if(current)assert.equal(column.regions.length,1);
   setImportedAtmosphere(column);
   const model=createSoaringWeather({height:()=>0});
   model.configure({atmosphere:'imported',windMps:10,windFrom:125,turbulence:0,terrainFlow:false});
   const errors=levels.map(([,y,dir,speed])=>{
    const {x,z}=model.ridgeAt({x:25000,y:y-input.elevation,z:0}).w;
    const angle=dir*Math.PI/180;
    return Math.hypot(x+speed*Math.sin(angle),z-speed*Math.cos(angle));
   });
   result.push({available,seconds,regions:regions.length,errors});
  }
 }
 return result;
}

// An arriving child ring needs valid parent imagery across its entire
// footprint. Count uncovered 1 m cell centres, including after a recenter.
async function transitions(load){
 const {createTerrainTransitions}=await load('src/scenery/terrain/terrain-transition.js');
 const box=(lo,hi)=>({minX:lo,minZ:lo,maxX:hi,maxZ:hi});
 const ring=(zoom,bounds)=>({zoom,bounds,fade:.04,mesh:{visible:true,material:{map:{userData:{}},userData:{}}}});
 function measure(move){
  const api=createTerrainTransitions(true,()=>0,360);
  const child=ring(18),near=ring(17,move?box(-100,200):box(-50,50)),far=ring(16,box(-100,200));
  api.start(child,child.mesh,box(0,100),[child,near,far],false);
  const t=child.mesh.material.userData.terrainBlend;
  if(move){
   assert.equal(t.parent,near);
   near.bounds=box(-50,50);
   api.update(180);
   assert.equal(t.mix,.5);
  }else assert.equal(t.mix,0);
  const {minX,maxX,minZ,maxZ}=t.parent.bounds;
  const zoom=t.parent.zoom;
  let uncovered=0;
  for(let x=.5;x<100;x++)for(let z=.5;z<100;z++){
   if(x<minX||x>maxX||z<minZ||z>maxZ)uncovered++;
  }
  api.update(360);
  assert.equal(t.mix,1);
  assert.equal(t.parent,null);
  assert.equal(api.stats.active,0);
  return {zoom,uncovered};
 }
 return {partial:measure(false),moving:measure(true)};
}

const results=[];
for(const rev of revisions){
 const dir=archive(rev);
 const load=file=>import(pathToFileURL(dir+'/'+file));
 try{
  const result={rev,tiles:await tiles(load,rev==='working'),winds:await winds(load,rev==='working'),transitions:await transitions(load)};
  console.log(JSON.stringify(result));
  results.push(result);
 }finally{
  if(rev!=='working')rmSync(dir,{recursive:true});
 }
}
for(const {tiles} of results.slice(0,-1))assert.equal(tiles.samples.at(-1),8192);
const current=results.at(-1).tiles;
assert.equal(current.legacyAdded,0);
assert.equal(current.savedOversize,false);
assert.deepEqual(current.samples,[1024,2048,3072,...Array(5).fill(4096)]);
for(const {available,regions,errors} of results.at(-1).winds){
 assert.equal(regions,1,'discarded station '+available);
 assert.ok(errors.every(v=>v<.00002),'regional wind dropout at '+available+' retained levels');
}
for(const row of results){
 for(const scenario of Object.values(row.transitions))assert.equal(scenario.uncovered,row.rev==='working'?0:7500);
}
