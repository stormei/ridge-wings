import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {createAlpineDetail} from '../src/scenery/terrain/alpine-detail.js';

const read=file=>readFileSync(new URL('../public/terrain/alpine/'+file,import.meta.url));
const manifest=JSON.parse(read('manifest.json'));
const east=111320*Math.cos(62.235*Math.PI/180);
// Independent of the pack generator. M18 route as far as Molde airport.
const stops=[[62.235,8.245278],[62.34,8.025],[62.42,7.79],[62.49,7.73],[62.567,7.69],
 [62.583,7.646],[62.626,7.51],[62.68,7.395],[62.72,7.25],[62.745594,7.267617]]
 .map(([lat,lon])=>[(lon-8.245278)*east,(62.235-lat)*111320]);

test('M21/M22/M25 real alpine sheets share every edge node and stream along the M18 Molde route',async t=>{
 const data=new Map();
 assert.deepEqual([manifest.lat,manifest.lon,manifest.step,manifest.span,manifest.size],[62.235,8.245278,10,8000,801]);
 for(const tile of manifest.tiles){
  const file=read(tile.file);
  assert.equal(file.length,tile.bytes);
  assert.equal(createHash('sha256').update(file).digest('hex'),tile.sha256);
  const {width,height,channels,out}=decodeRgbPng(file);
  assert.deepEqual([width,height],[801,801]);
  const h=new Uint16Array(width*height);
  let min=Infinity,max=-Infinity;
  for(let i=0;i<h.length;i++){
   const v=h[i]=out.readUInt16BE(i*channels);
   min=Math.min(min,v);max=Math.max(max,v);
  }
  assert.ok(max<=31000,'Void or invalid elevation '+tile.file);
  assert.deepEqual([(min-1000)/10,(max-1000)/10],[tile.minM,tile.maxM]);
  data.set(tile.ix+','+tile.iz,h);
 }
 assert.equal(data.size,manifest.tiles.length);
 // Every square touching the disk or the edge blend must exist, including
 // partial intersections between the sampled radial flight paths.
 for(let i=-14;i<=13;i++)for(let j=-14;j<=13;j++){
  const closest=k=>Math.max(0,k*8000,-(k+1)*8000);
  if(Math.hypot(closest(i),closest(j))<=106000)assert.ok(data.has(i+','+j),'Missing sheet '+i+','+j);
 }
 // Off-centre row 237, column 590, read independently from source float TIFFs.
 for(const [key,m] of [['-1,-1',1002.7],['-2,-2',322],['-4,-4',283],['-7,-8',301.9],['-1,-6',831.7],
  ['0,-7',820.2],['6,0',1375.3],['0,6',1272.4],['-7,0',920.5]])
  assert.equal((data.get(key)[237*801+590]-1000)/10,m);
 let edges=0;
 for(const {ix,iz} of manifest.tiles){
  const h=data.get(ix+','+iz),left=data.get((ix-1)+','+iz),north=data.get(ix+','+(iz-1));
  if(left)edges++;
  if(north)edges++;
  for(let i=0;i<=800;i++){
   if(left)assert.equal(h[i*801],left[i*801+800]);
   if(north)assert.equal(h[i],north[800*801+i]);
  }
 }
 const stream=createAlpineDetail({manifest,load:async tile=>data.get(tile.ix+','+tile.iz)});
 const lod={zoom:14};
 let distance=0,count=0,active=0;
 for(let s=1;s<stops.length;s++){
  const [a,b]=stops[s-1],dx=stops[s][0]-a,dz=stops[s][1]-b;
  const len=Math.hypot(dx,dz),steps=Math.ceil(len/50);
  distance+=len;
  for(let j=0;j<steps+(s===stops.length-1?1:0);j++){
   const x=a+j*dx/steps,z=b+j*dz/steps;
   if(j%20===0)await stream.ensure(lod,8.245278+(x-6800)/east,8.245278+(x+6800)/east,
    62.235-(z-6800)/111320,62.235-(z+6800)/111320);
   const ix=Math.floor(x/8000),iz=Math.floor(z/8000),h=data.get(ix+','+iz);
   assert.ok(h,'Route gap '+x+' '+z);
   const u=x/10-ix*800,v=z/10-iz*800;
   const at=(i,j)=>h[(Math.floor(v)+j)*801+Math.floor(u)+i];
   const mix=(p,q,f)=>p+(q-p)*(f%1);
   const expected=(mix(mix(at(0,0),at(1,0),u),mix(at(0,1),at(1,1),u),v)-1000)/10;
   const actual=stream.sample(x,z,-123,lod);
   if(Math.max(Math.abs(x),Math.abs(z))>=8240){
    assert.ok(Math.abs(expected-actual)<1e-6,JSON.stringify({x,z,expected,actual}));active++;
   }
   count++;
  }
 }
 assert.equal(stream.stats.failed,0);
 assert.ok(stream.stats.evicted>0);
 t.diagnostic(JSON.stringify({edges,distance,count,active,...stream.stats}));
 // Move out from ENLB on 16 bearings. Use a sentinel fallback far below
 // the valid range so even a partially faded sample fails the comparison.
 for(let bearing=0;bearing<360;bearing+=22.5){
  const theta=bearing*Math.PI/180;
  for(let r=9000;r<=105000;r+=1000){
   const x=Math.round(r*Math.sin(theta)/10)*10,z=-Math.round(r*Math.cos(theta)/10)*10;
   if(Math.max(Math.abs(x),Math.abs(z))<8240)continue;
   await stream.ensure(lod,8.245278+(x-6800)/east,8.245278+(x+6800)/east,
    62.235-(z-6800)/111320,62.235-(z+6800)/111320);
   const ix=Math.floor(x/8000),iz=Math.floor(z/8000);
   const field=data.get(ix+','+iz);
   const value=field[(z/10-iz*800)*801+x/10-ix*800];
   assert.ok(Math.abs(stream.sample(x,z,-9999,lod)-(value-1000)/10)<1e-6,
    'M25 sample mismatch at '+x+','+z);
   assert.ok(stream.stats.resident<=12);
  }
 }
 assert.equal(stream.stats.failed,0);
 stream.dispose();
});
