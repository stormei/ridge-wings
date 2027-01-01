// Offline evidence only. Never contact a provider or modify a tile.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {sources,layers} from './regional-manifest-sources.mjs';
import {flightStartConfig} from '../src/flight/flight-start.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {createBjorliTerrain} from '../src/simulation/bjorli-terrain.js';
import {BJORLI_RUNWAY as runway} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {LESJASKOGSVATNET_WATER as waterPolygons} from '../src/scenery/bjorli/bjorli-water-data.js';
import {levelCm} from '../src/scenery/bjorli/m16-spine.js';
import {sampleDtm10Grid} from '../src/scenery/bjorli/bjorli-dtm10.js';
import {bjorliAirSurface} from '../src/atmosphere/bjorli-air-surface.js';
import {BJORLI_VEGETATION_EXCLUSIONS as enlb} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
import {fractionalTile} from '../src/scenery/terrain/terrain-grid-source.js';
import {sampleAlpineDetail} from '../src/scenery/terrain/alpine-detail.js';
import {createWorldCoverSampler,WORLD_COVER_CLASSES} from '../src/scenery/vegetation/worldcover.js';
import {createSR16Sampler,createSR16Tile} from '../src/scenery/vegetation/sr16.js';
import {BJORLI_COAST_BOUNDS,regionalTileAt} from '../src/scenery/water/coast-bounds.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=path=>readFileSync(resolve(root,path));
const json=path=>JSON.parse(read(path));
const digest=b=>createHash('sha256').update(b).digest('hex');
const site={lat:62.235,lon:8.245278,elevationM:583};
const frame=createLocalFrame(site);
const areas={bjorli:[-5000,-5000,5000,5000],fjord:[-35000,-43000,-25000,-33000]};
const round=v=>Math.round(v*1e7)/1e7;
const latLon=(x,z)=>{
 const {lat,lon}=frame.toGeographic(x,z);
 return [round(lat),round(lon)];
};

function rgba(bytes,side){
 const {width,height,out,channels}=decodeRgbPng(bytes);
 assert.equal(width,side);
 assert.equal(height,side);
 if(channels===4)return out;
 const pixels=Buffer.alloc(side*side*4,255);
 for(let i=0,j=0;i<out.length;i+=3,j+=4){
  pixels[j]=out[i];pixels[j+1]=out[i+1];pixels[j+2]=out[i+2];
 }
 return pixels;
}

// Both grids include endpoint samples. Compare all paired nodes, not
// quantised elevations interpolated a few metres to either side.
export function edgeReport(tiles,side){
 let pairs=0,nodes=0,mismatches=0;
 for(const [id,a] of tiles){
  const [x,z]=id.split('_').map(Number);
  const east=tiles.get([x+1,z].join('_')),south=tiles.get([x,z+1].join('_'));
  if(east)pairs++;
  if(south)pairs++;
  for(let i=0;i<side;i++){
   if(east){nodes++;if(a[i*side+side-1]!==east[i*side])mismatches++;}
   if(south){nodes++;if(a[(side-1)*side+i]!==south[i])mismatches++;}
  }
 }
 return {pairs,nodes,mismatches};
}

export function omissions(layer,providers=sources){
 const reasons=[];
 if(!layer.edition)reasons.push('Unpinned source edition');
 if(layer.hold)reasons.push(layer.hold);
 if(!layer.inputs.length)reasons.push('No source');
 for(const key of layer.inputs){
  const src=providers[key];
  if(!src?.grant||!src.terms||!src.product||!src.credit||src.hold)
   reasons.push(key+' '+(src?.hold??'Incomplete rights record'));
 }
 return reasons;
}

function tileRange([x0,z0,x1,z1],project){
 const a=project(x0,z0),b=project(x1,z1),out=[];
 for(let x=a[0];x<=b[0];x++)for(let z=a[1];z<=b[1];z++)out.push([x,z]);
 return out;
}
const local=span=>(x,z)=>[Math.floor(x/span),Math.floor(z/span)];
function baseAt(x,z){
 const {lat,lon}=frame.toGeographic(x,z),t=fractionalTile(lat,lon,10);
 return [Math.floor(t.x),Math.floor(t.y)];
}
// Negate the south-origin ESA row index to enumerate tiles north to south.
function coverAt(x,z){
 const {lat,lon}=frame.toGeographic(x,z);
 return [Math.floor(lon*2),1-Math.ceil(lat*4)];
}
function coastAt(x,z){
 const {col,row}=regionalTileAt(site,x,z,BJORLI_COAST_BOUNDS);
 return [col,row];
}

function datums(){
 const dtm10=rgba(read('public/terrain/bjorli-dtm10.png'),1601);
 const dtm1=rgba(read('public/terrain/bjorli-dtm1.png'),2000);
 const cache=new Map();
 const terrain=createBjorliTerrain({...site,waterPolygons,waterElevationM:611,headingDeg:flightStartConfig('bjorli').headingDeg,
  runwayM:runway.lengthM,widthM:runway.widthM},cache,{
   dtm10:(x,z)=>sampleDtm10Grid(dtm10,1601,1601,x,z),dtm1:()=>dtm1});
 const theta=runway.headingDeg*Math.PI/180;
 const strip=[-424,-210,0,210,424].map(d=>{
  const x=runway.centerX+Math.sin(theta)*d,z=runway.centerZ-Math.cos(theta)*d,info={};
  const height=terrain.elevationMsl(x,z,info);
  return {offsetM:d,surface:info.surface,contactM:height,airM:terrain.atmosphereMsl(x,z)};
 });
 const lake={};
 const contactM=terrain.elevationMsl(7000,1000,lake);
 return {terrain,cache,checks:{strip,maskBounds:enlb.coverage,lake:{east:7000,south:1000,contactM,airM:terrain.atmosphereMsl(7000,1000),surface:lake.surface},
  riverCm:{head:levelCm[0],outlet:levelCm.at(-1),nodes:levelCm.length,
   rises:levelCm.filter((v,i)=>i>0&&v>levelCm[i-1]).length}}};
}

export function buildManifest(){
 const records={},paths=new Map(),indexes={};
 for(const [name,{files,...layer}] of Object.entries(layers)){
  records[name]={...layer,excluded:omissions(layer),assets:[]};
  paths.set(name,new Set(files));
 }
 function include(name,path,pin){
  const bytes=read(path);
  if(pin)assert.equal(digest(bytes),pin,'Upstream checksum mismatch '+path);
  paths.get(name).add(path);
  return bytes;
 }
 const {terrain,cache,checks}=datums();
 const atmosphere=bjorliAirSurface(terrain,inflateSync(read('public/terrain/bjorli-air.bin')));
 const town=json('public/vegetation/osm/ANDALSNES.json');
 assert.equal(town.snapshot,layers.townMask.edition);
 include('townMask','public/vegetation/osm/ANDALSNES.bin',town.sha256);
 const meta=json('public/vegetation/worldcover/bjorli.json');
 const localData=inflateSync(include('localCover','public/vegetation/worldcover/bjorli.bin',meta.sha256));
 assert.equal(localData.length,meta.grid.width*meta.grid.height/2);
 const localCover=createWorldCoverSampler(site,[{...meta.grid,id:meta.id,data:localData}]);
 const localSR=json('public/vegetation/sr16/bjorli.json');
 const localForest=createSR16Sampler(site,[createSR16Tile(localSR,
  inflateSync(include('localForest','public/vegetation/sr16/bjorli.bin',localSR.compressedSHA256)))]);
 for(const name of ['alpine','cover','coast','forest','settlement','legacySettlement','hydro'])
  indexes[name]=json(layers[name].files[0]);

 const coverage={};
 for(const [area,box] of Object.entries(areas)){
  const [west,north,east,south]=box;
  const base=new Map(),alpine=new Map(),heights=new Map(),cover=new Map(),forest=[];
  const slots={},uniformCoast={},empty={};
  // Keep references to every in-scope tile, including uniform and unlisted slots.
  function track(name,id){(slots[name]??=[]).push(id);}
  for(const [ix,iz] of tileRange(box,baseAt)){
   const id=ix+'-'+iz;
   const pixels=rgba(include('base','public/terrain/bjorli-regional/'+id+'.png'),256);
   cache.set('10/'+ix+'/'+iz,pixels);
   const nodes=new Uint32Array(256**2);
   for(let i=0;i<nodes.length;i++){
    const k=4*i;
    assert.notEqual(pixels[k],255,'Void in regional elevation '+id);
    nodes[i]=pixels[k]*65536+pixels[k+1]*256+pixels[k+2];
   }
   base.set(ix+'_'+iz,nodes);
   track('base',id);
  }
  for(const [ix,iz] of tileRange(box,local(indexes.alpine.span))){
   const tile=indexes.alpine.tiles.find(t=>ix===t.ix&&iz===t.iz);
   assert.ok(tile,'Missing alpine tile '+[ix,iz]);
   assert.equal(tile.retrieved,'2026-12-20');
   const pixels=rgba(include('alpine','public/terrain/alpine/'+tile.file,tile.sha256),801);
   const nodes=new Uint16Array(801**2);
   for(let i=0;i<nodes.length;i++)nodes[i]=pixels.readUInt16BE(i*4);
   alpine.set(ix+'_'+iz,nodes);
   heights.set(ix+iz*65536,nodes);
   track('alpine',tile.file);
  }
  for(const [u,v] of tileRange(box,coverAt)){
   const id=u+'_'+(-v);
   assert.ok(indexes.cover.tiles[id],id);
   const data=inflateSync(include('cover','public/vegetation/region/'+id+'.bin',indexes.cover.tiles[id]));
   assert.equal(data.length,1500**2/2);
   cover.set(id,data);
   track('cover',id);
  }
  const nw=frame.toGeographic(west,north),se=frame.toGeographic(east,south);
  for(const {id,projection:p} of indexes.forest.tiles){
   const [w,s,e,n]=p.bounds;
   if(p.lon+w>se.lon||p.lon+e<nw.lon||p.lat+s>nw.lat||p.lat+n<se.lat)continue;
   const prefix='public/scenery/m26/forest/'+id;
   const t=JSON.parse(include('forest',prefix+'.json'));
   assert.deepEqual(t.projection,p);
   forest.push(createSR16Tile(t,inflateSync(include('forest',prefix+'.bin',t.compressedSHA256))));
   track('forest',id);
  }
  assert.ok(forest.length,'No matching forest inventory');
  const stock=createSR16Sampler(site,forest);
  for(const tile of tileRange(box,coastAt)){
   const id=tile.join('-'),value=indexes.coast.uniform[id];
   if(value===undefined)include('coast','public/scenery/m26/coast/'+id+'.png');
   else uniformCoast[id]=value;
   track('coast',id);
  }
  for(const name of ['hydro','legacySettlement','settlement']){
   const {span,tiles}=indexes[name];
   for(const tile of tileRange(box,local(span))){
    const id=tile.join('_');
    if(name==='hydro')assert.ok(tiles.includes(id),'Missing hydro bin '+id);
    else if(!Object.hasOwn(tiles,id)){(empty[name]??=[]).push(id);continue;}
    include(name,layers[name].files[0].replace('manifest.json',id+'.json.gz'),tiles[id]?.sha256);
    track(name,id);
   }
  }
  const samples=[];
  for(let z=north;z<=south;z+=1250)for(let x=west;x<=east;x+=1250){
   const {lat,lon}=frame.toGeographic(x,z);
   const col=Math.floor(lon*3000),row=Math.ceil(lat*6000)-1;
   const [u,v]=coverAt(x,z),i=(1499-row-v*1500)*1500+col-u*1500;
   const data=cover.get(u+'_'+(-v)),klass=WORLD_COVER_CLASSES[(data[i>>1]>>((i&1)*4))&15];
   const detail=localCover(x,z),stand=localForest(x,z)||stock(x,z);
   assert.ok(Number.isInteger(klass),'Invalid cover class');
   const info={},weather={};
   const contact=terrain.elevationMsl(x,z,info);
   const visual=sampleAlpineDetail(heights,x,z,contact);
   const air=atmosphere.atmosphereMsl(x,z,weather);
   samples.push({x,z,latLon:latLon(x,z),source:info.terrariumWeight?'NHM z10 offline fallback':info.source,
    contactM:Number.isFinite(contact)?round(contact):null,visualInputM:Number.isFinite(visual)?round(visual):null,
    airM:Number.isFinite(air)?round(air):null,airSource:weather.source,
    regionalCover:klass||null,cover:detail||klass||null,coverSource:detail?'native':klass?'regional':'unknown',forestEvidence:Boolean(stand)});
  }
  const seams={base:edgeReport(base,256),alpine:edgeReport(alpine,801)};
  const count=test=>samples.filter(test).length;
  coverage[area]={bounds:box,slots,uniformCoast,unlistedBins:empty,seams,
   confidence:{probes:samples.length,contact:count(p=>p.contactM!=null),fallback:count(p=>p.source==='NHM z10 offline fallback'),
    visual:count(p=>p.visualInputM!=null),weather:count(p=>p.airM!=null),
    nativeCover:count(p=>p.coverSource==='native'),classified:count(p=>p.cover!=null),stock:count(p=>p.forestEvidence)},samples};
 }
 for(const [name,files] of paths){
  const entry=records[name];
  for(const path of [...files].sort()){
   const data=read(path);
   entry.assets.push({path,bytes:data.length,sha256:digest(data)});
  }
  entry.version=digest(JSON.stringify([entry,entry.inputs.map(id=>sources[id])]));
 }
 return {schema:1,site,sources,records,coverage,checks};
}

export const fingerprint=manifest=>digest(JSON.stringify(manifest));

// The audited digest is deliberately separate from the generator. Require
// review of content, source terms and sample changes before accepting a revision.
export function verify(manifest){
 const pins=json('docs/engineering/regional/review.json');
 for(const [key,record] of Object.entries(manifest.records)){
  assert.equal(record.version,pins.layers[key],'Review layer '+key);
 }
 for(const [name,area] of Object.entries(manifest.coverage)){
  for(const edge of Object.values(area.seams)){
   assert.ok(edge.nodes>0,'Missing shared edge '+name);
   assert.equal(edge.mismatches,0,'Mismatched edge '+name);
  }
 }
 assert.equal(fingerprint(manifest),pins.sha256,'Review new regional manifest or changed coverage');
}

export function candidates(manifest){
 verify(manifest);
 return Object.fromEntries(Object.entries(manifest.records)
  .filter(([,r])=>!r.excluded.length&&r.assets.length)
  .map(([id,r])=>[id,{...r,providers:r.inputs.map(key=>manifest.sources[key])}]));
}

if(resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)){
 const manifest=buildManifest();
 const mode=process.argv[2]??'--check';
 assert.ok(['--json','--check','--candidates'].includes(mode),'Expected --check, --json or --candidates');
 if(mode==='--json')console.log(JSON.stringify(manifest,null,2));
 else if(mode==='--candidates')console.log(JSON.stringify(candidates(manifest),null,2));
 else{
  for(const [name,region] of Object.entries(manifest.coverage))
   console.log(name,region.confidence,region.seams);
  console.log('Excluded',Object.keys(manifest.records).filter(k=>manifest.records[k].excluded.length));
  console.log(manifest.checks,'SHA-256',fingerprint(manifest));
  verify(manifest);
 }
}
