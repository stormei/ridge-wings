import test from 'node:test';
import assert from 'node:assert/strict';
import {createAlpineDetail} from '../src/scenery/terrain/alpine-detail.js';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';

const lat=62.235,lon=8.245278,scale=111320*Math.cos(lat*Math.PI/180);
const airport={lat,lon,elevationM:583,runwayM:850,waterPolygons:[]};
const sheet=()=>new Uint16Array(801*801).fill(11000);
const pack=(...coords)=>({tiles:coords.map(([ix,iz])=>({ix,iz,file:ix+'_'+iz+'.png'}))});
const rect=(x,z,w=1000)=>[lon+x/scale,lon+(x+w)/scale,lat-z/111320,lat-(z+w)/111320];
const near={zoom:16},outer={zoom:14};
const close=(a,b)=>assert.ok(Math.abs(a-b)<.001,a+' vs '+b);

test('adjacent sheets, negative coordinates, missing corners and void taps are continuous',async()=>{
 const west=sheet();
 west[400*801+400]=65535;
 const detail=createAlpineDetail({manifest:pack([-3,-2],[-2,-2],[-3,-1]),load:async tile=>tile.ix===-3&&tile.iz===-2?west:sheet()});
 await detail.ensure(near,...rect(-21000,-13000,6000));
 const sample=(x,z)=>detail.sample(x,z,200,near);
 close(sample(-20000,-12000),200);
 close(sample(-19995,-12000),600);
 for(const x of [-16000.001,-16000,-15999.999])close(sample(x,-11000),1000);
 close(sample(-16000,-8120),600);
 close(sample(-16000.0001,-8120),600);
 close(sample(-16000,-8000),200);
 close(sample(-23880,-13000),600);
 close(sample(-24000,-13000),200);
 close(sample(-15000,-11000),1000);
 close(detail.sample(-15000,-11000,200,{zoom:13}),200);
 detail.dispose();
});

test('z14 taper and worker delta match main thread, local Bjorli heights stay unchanged',async()=>{
 const detail=createAlpineDetail({manifest:pack([-2,-1],[-1,-1]),load:async()=>sheet()});
 const [lon0,lon1,lat0,lat1]=rect(-10000,-4000,3200);
 await detail.ensure(outer,lon0,lon1,lat0,lat1);
 const alpine=detail.delta(outer);
 assert.equal(alpine.add.size,1);
 assert.equal(detail.delta(outer).add.size,0);
 assert.equal(detail.delta({zoom:13}),undefined);
 const build=createTerrainGridBuilder({airport,dtm1:null,dtm10:null});
 const job={name:'outer',segments:8,lon0,lon1,lat0,lat1,heightZoom:12,heading:0,lift:0,tiles:new Map()};
 for(const update of [alpine,detail.delta(outer)]){
  const {baseHeights}=await build({...job,alpine:update});
  for(let i=0;i<9;i++){
   const value=detail.sample(-10000+i*400,-2400,583,outer);
   close(value,baseHeights[36+i]+583);
   if(i===1)close(value,791.5);
   if(i>=5||i===0)close(value,583);
  }
 }
 assert.equal(detail.stats.workerBytes,801*801*2);
 detail.dispose();
});

test('two concurrent decoders, de-duplication and LRU eviction on long traversals',async()=>{
 const manifest=pack(...Array.from({length:16},(_,i)=>[-i-2,-3]));
 let active=0,peak=0;
 const detail=createAlpineDetail({manifest,load:async()=>{
  peak=Math.max(peak,++active);
  await new Promise(resolve=>setImmediate(resolve));
  active--;return sheet();
 }});
 const first=rect(-28000,-22000,16000);
 await Promise.all([detail.ensure(near,...first),detail.ensure(near,...first)]);
 assert.equal(detail.stats.loads,3);
 assert.equal(peak,2);
 assert.equal(detail.delta(near).add.size,3);
 for(let i=5;i<=17;i++)await detail.ensure(near,...rect(-i*8000+2000,-22000));
 assert.equal(detail.stats.loads,16);
 assert.equal(detail.stats.resident,12);
 assert.equal(detail.stats.bytes,12*801*801*2);
 assert.equal(detail.stats.evicted,4);
 const update=detail.delta(near);
 assert.equal(update.remove.length,3);
 assert.equal(update.add.size,12);
 close(detail.sample(-12000,-21000,250),250);
 detail.dispose();
 assert.equal(detail.stats.bytes,0);
});

test('missing sheet falls back and shutdown ignores delayed completions and cancels waiting work',async t=>{
 const manifest=pack([-4,-3],[-3,-3],[-2,-3]);
 t.mock.method(console,'warn',()=>{});
 const missing=createAlpineDetail({manifest,load:async()=>{throw Error('offline');}});
 await missing.ensure(near,...rect(-20000,-20000));
 assert.equal(missing.stats.failed,1);
 close(missing.sample(-20000,-20000,300),300);
 missing.dispose();
 const signals=[];
 const detail=createAlpineDetail({manifest,load:async(tile,signal)=>{
  signals.push(signal);
  await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
  return sheet();
 }});
 const waiting=detail.ensure(near,...rect(-28000,-22000,16000));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(signals.length,2);
 detail.dispose();
 await waiting;
 assert.ok(signals.every(s=>s.aborted));
 assert.equal(detail.stats.loads,2);
 assert.equal(detail.stats.bytes,0);
});
