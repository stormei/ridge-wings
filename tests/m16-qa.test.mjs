import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {riverProfile} from '../src/scenery/bjorli/m16-profile.js';
import {riverBanks} from '../src/scenery/bjorli/m16-banks.js';
import {path} from '../src/scenery/bjorli/m16-spine.js';
import {riverPanel} from '../src/scenery/bjorli/m16-surface.js';
import {carveRiver,channelAt} from '../src/scenery/bjorli/m16-channel.js';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';
import {createBjorliTerrain} from '../src/simulation/bjorli-terrain.js';
import {sampleDtm10Grid} from '../src/scenery/bjorli/bjorli-dtm10.js';
import {LESJASKOGSVATNET_WATER} from '../src/scenery/bjorli/bjorli-water-data.js';

const asset=path=>readFileSync(new URL('../public/'+path,import.meta.url));
const airport={icao:'ENLB',lat:62.235,lon:8.245278,elevationM:583,runwayM:850,
 headingDeg:120,waterElevationM:611,waterPolygons:LESJASKOGSVATNET_WATER};
function raster(name){
 const {width,height,channels,out}=decodeRgbPng(asset('terrain/'+name+'.png'));
 const data=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<width*height;i++){
  data[4*i]=out[channels*i];
  data[4*i+1]=out[channels*i+1];
 }
 return {width,height,data};
}
const dtm1=raster('bjorli-dtm1').data,dtm10=raster('bjorli-dtm10');
const low=(x,z)=>sampleDtm10Grid(dtm10.data,dtm10.width,dtm10.height,x,z);
const tiles=JSON.parse(gunzipSync(asset('scenery/m14/0_0.json.gz')));
const reach=tiles.rivers.find(r=>r.id==='R103004001-11606119-0');
const samples=[];
let chainage=0;
for(let i=1;i<reach.points.length;i++){
 const [x,z]=reach.points[i-1],[a,b]=reach.points[i],length=Math.hypot(a-x,b-z);
 const dx=(a-x)/length,dz=(b-z)/length;
 for(let s=.5;s<length;s++)samples.push({x:x+s*dx,z:z+s*dz,dx,dz,station:chainage+s});
 chainage+=length;
}

test('M16 follows the packed downstream ELVIS reach in local metres and MSL',t=>{
 let station0,minDot=1,maxRise=0,maxError=0,previous;
 for(const {x,z,dx,dz,station} of samples){
  const p=riverProfile(x,z);
  assert.ok(p&&Number.isFinite(p.level)&&p.grade>=0);
  assert.ok(p.level>570&&p.level<580);
  station0??=p.station-station;
  maxError=Math.max(maxError,Math.abs(p.station-station-station0));
  minDot=Math.min(minDot,dx*p.dx+dz*p.dz);
  if(previous)maxRise=Math.max(maxRise,p.level-previous.level);
  previous=p;
 }
 const drop=riverProfile(samples[0].x,samples[0].z).level-previous.level;
 t.diagnostic(JSON.stringify({samples:samples.length,drop,maxError,minDot,maxRise}));
 assert.ok(drop>1&&maxRise<.01&&maxError<1&&minDot>.5);
});

// Use an independent parity test against the published rings, including islands.
function inside(ring,x,z){
 let odd=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i],[u,v]=ring[j];
  if((b>z)!==(v>z)&&x<a+(u-a)*(z-b)/(v-b))odd=!odd;
 }
 return odd;
}

test('N50 islands and side channels west of the runway retain their bank signs',t=>{
 const {outer,holes}=riverBanks[0];
 let water=0,island=0,missed=0,extra=0;
 for(let x=-560.25;x<-440;x+=2)for(let z=-155.25;z<-20;z+=2){
  const enclosed=inside(outer,x,z),hole=enclosed&&holes.some(h=>inside(h,x,z));
  const bank=channelAt(x,z)?.bank??-Infinity;
  if(enclosed&&!hole){
   water++;
   if(bank<=0)missed++;
  }else{
   if(hole)island++;
   if(bank>0)extra++;
  }
 }
 t.diagnostic(JSON.stringify({water,island,missed,extra}));
 assert.ok(water>100&&island>100);
 assert.equal(extra,0);
 assert.equal(missed,0);
});

function grid(zoom,count,segments){
 const n=2**zoom;
 const ix=Math.round((airport.lon+180)/360*n);
 const iy=Math.round((1-Math.asinh(Math.tan(airport.lat*Math.PI/180))/Math.PI)/2*n);
 const lon=v=>(ix+v)/n*360-180;
 const lat=v=>Math.atan(Math.sinh(Math.PI*(1-2*(iy+v)/n)))*180/Math.PI;
 return {name:'qa',segments,lon0:lon(-count/2),lon1:lon(count/2),lat0:lat(-count/2),lat1:lat(count/2),
  heightZoom:13,heading:airport.headingDeg*Math.PI/180,lift:.04,tiles:new Map(),normalSize:64};
}

// Compare triangle interiors, not just the vertices modified by the worker.
function triangleHeight(result,n,x,z){
 const {positions:p,baseHeights:y}=result;
 const u=(x-p[0])/(p[3*n]-p[0])*n,v=(z-p[2])/(p[p.length-1]-p[2])*n;
 if(u<0||u>=n||v<0||v>=n)return null;
 const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j;
 const a=j*(n+1)+i,b=a+1,c=a+n+1,d=c+1;
 return s+t<=1?y[a]*(1-s-t)+y[b]*s+y[c]*t:y[d]*(s+t-1)+y[c]*(1-s)+y[b]*(1-t);
}

test('northwest tributary profile boundary avoids a vertical step',t=>{
 const z=-6348;
 let last,maxStep=0;
 for(let x=-6390;x<=-6370;x++){
  const h=carveRiver(x,z,low(x,z)-583,583);
  if(last!==undefined)maxStep=Math.max(maxStep,Math.abs(h-last));
  last=h;
 }
 t.diagnostic(JSON.stringify({maxStep}));
 assert.ok(maxStep<2);
});

test('each Rauma cross section finds mapped water even where the ELVIS line crosses land',t=>{
 let sections=0,offset=0,empty=0;
 for(let i=1;i<path.length;i++){
  const [x,z]=path[i-1],[a,b]=path[i],d=Math.hypot(a-x,b-z);
  for(let j=0;j<d;j++){
   const u=x+(a-x)*j/d,v=z+(b-z)*j/d;
   sections++;
   if(channelAt(u,v)?.bank>0)continue;
   offset++;
   let wet=false;
   for(let q=-90;q<=90&&!wet;q+=2)wet=channelAt(u+(b-z)*q/d,v-(a-x)*q/d)?.bank>0;
   if(!wet)empty++;
  }
 }
 t.diagnostic(JSON.stringify({sections,offset,empty}));
 assert.ok(sections>20000);
 assert.equal(empty,0);
});

test('neighbouring Rauma panels share matching water levels, UVs and flow',t=>{
 const edges=new Map();
 let shared=0;
 for(let x=-768;x<=256;x+=256)for(let z=-512;z<=0;z+=256){
  const g=riverPanel(x,z,583);
  if(!g)continue;
  const {position:p,uv,flowDirection:f,riverSlope:s}=g.attributes;
  for(let i=0;i<p.count;i++){
   const a=p.getX(i),b=p.getZ(i);
   if(a%256&&b%256)continue;
   const key=[a,b].join(','),values=[p.getY(i),uv.getX(i),uv.getY(i),f.getX(i),f.getY(i),s.getX(i)];
   if(edges.has(key)){
    assert.deepEqual(values,edges.get(key));
    shared++;
   }else edges.set(key,values);
  }
  g.dispose();
 }
 t.diagnostic(JSON.stringify({shared}));
 assert.ok(shared>50);
});

test('visual excavation clears the channel but preserves ENLB contact and atmospheric heights',async t=>{
 const setup={airport,dtm1,dtm10};
 const terrain=createBjorliTerrain(airport,new Map(),{dtm1:()=>dtm1,dtm10:low});
 const physics=()=>samples.map(({x,z})=>[terrain.elevationMsl(x,z),terrain.atmosphereMsl(x,z)]);
 const before=physics();
 for(const [zoom,count,n] of [[18,8,320],[17,8,128],[16,10,160]]){
  const input=grid(zoom,count,n);
  const old=await createTerrainGridBuilder({...setup,carve:false})(input);
  const now=await createTerrainGridBuilder({...setup,carve:true})(input);
  let changed=0,total=0,occluded=0,priorOccluded=0;
  for(let i=0;i<now.baseHeights.length;i++){
   if(now.baseHeights[i]===old.baseHeights[i])continue;
   changed++;
   const x=now.positions[3*i],z=now.positions[3*i+2];
   const along=x*Math.sin(input.heading)-z*Math.cos(input.heading);
   const across=x*Math.cos(input.heading)+z*Math.sin(input.heading);
   assert.ok(Math.abs(along)>425||Math.abs(across)>15);
   assert.equal(now.positions[3*i+1],now.baseHeights[i]);
   assert.ok(Math.abs(carveRiver(x,z,old.baseHeights[i],583)-now.baseHeights[i])<.005);
  }
  for(const {x,z} of samples){
   const p=channelAt(x,z);
   if(!p||p.bank<5)continue;
   const h=triangleHeight(now,n,x,z);
   if(h===null)continue;
   total++;
   if(h+583>=p.level)occluded++;
   if(triangleHeight(old,n,x,z)+583>=p.level)priorOccluded++;
  }
  t.diagnostic(JSON.stringify({zoom,changed,total,priorOccluded,occluded}));
  assert.ok(changed>0&&total>100);
  assert.ok(occluded<priorOccluded);
  assert.notDeepEqual(now.elevationNormals.data,old.elevationNormals.data);
 }
 assert.deepEqual(physics(),before);
});
