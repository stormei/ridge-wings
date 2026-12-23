import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {bjorliAirSurface} from '../src/atmosphere/bjorli-air-surface.js';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
import {streetFlow,valleyFlow,channelWind} from '../src/atmosphere/regional-flow.js';

const terrain={frame:{toSceneY:h=>h===null?null:h-583},atmosphereMsl:()=>null};
const bytes=inflateSync(readFileSync(new URL('../public/terrain/bjorli-air.bin',import.meta.url)));
const atlas=bjorliAirSurface(terrain,bytes);
const synthetic=(height,kind='grass')=>({frame:terrain.frame,atmosphereMsl(x,z,info){
 if(info)Object.assign(info,{surface:kind,regionalWeight:1});
 return 583+height(x,z);
}});
function air(regionalTerrain,options={}){
 const w=createSoaringWeather({terrain,isWater:()=>{throw Error('camera-dependent water queried');}});
 w.configure({atmosphere:'fair',windMps:9.26,cover:.62,windFrom:270,terrainFlow:true,
  regionalTerrain,turbulence:0,sun:{x:0,y:1,z:0},...options});
 w.setTime(900);
 return w;
}

test('regional surface covers each kilometre on all 360 bearings with the scenery cache empty',()=>{
 const classes=new Set();
 for(let deg=0;deg<360;deg++){
  const a=deg*Math.PI/180;
  for(let r=0;r<=105000;r+=1000){
   const info={},h=atlas.atmosphereMsl(r*Math.sin(a),r*Math.cos(a),info);
   assert.ok(Number.isFinite(h)&&h>=0&&h<2500);
   assert.equal(info.regionalWeight,1);
   classes.add(info.surface);
  }
 }
 for(const kind of ['snow','water','forest','agriculture','rock','grass'])assert.ok(classes.has(kind),kind);
 assert.ok(!classes.has('unknown'));
 assert.equal(atlas.atmosphereMsl(108000,0),null);
 assert.throws(()=>bjorliAirSurface(terrain,bytes.subarray(2)));
});

test('local survey survives near ENLB and the weather surface blends without changing contact',()=>{
 const base=synthetic(()=>-10);
 const map=bjorliAirSurface(base,bytes);
 assert.equal(map.atmosphereMsl(5500,0),573);
 assert.equal(map.atmosphereMsl(6500,0),(573+atlas.atmosphereMsl(6500,0))/2);
 assert.equal(map.atmosphereMsl(106000,0),(573+atlas.atmosphereMsl(106000,0))/2);
 const w=air(map);
 assert.equal(w.airSurface(),map);
 w.configure({terrainFlow:false});
 assert.equal(w.airSurface(),terrain);
 w.configure({terrainFlow:true,atmosphere:'legacy'});
 assert.equal(w.airSurface(),terrain);
});

test('opposed valley walls channel flow, reverse drainage overnight and release it aloft',()=>{
 const valley=valleyFlow(0,0,0,(x,z)=>x*x/5000+z*.018);
 const breeze=(agl,day)=>channelWind(valley,{x:8,z:0},agl,day?1:0,day?.8:-.2,0,.018);
 assert.ok(breeze(70,true).x<-2&&breeze(70,true).z>2);
 assert.ok(breeze(70,false).z<-1);
 assert.equal(Math.abs(breeze(1500,true).x),0);
 assert.equal(valleyFlow(0,0,0,x=>x*.1),null);
});

test('ridge and wave respond to the wind, rotor stays low in the lee',()=>{
 const w=air(synthetic(x=>750*Math.exp(-((x/700)**2))),{atmosphere:'stable',windMps:13});
 const at=(x,y)=>w.sample({x,y,z:0});
 assert.ok(at(-600,500).ridge>1&&at(600,500).ridge<0);
 assert.ok(at(3600,1400).wave>1&&at(1500,1400).wave<-1);
 assert.ok(at(1200,240).rotor>.3);
 assert.equal(at(3600,1400).rotor,0);
 assert.equal(at(-3600,1400).wave,0);
 w.configure({windFrom:90});
 assert.ok(at(-3600,1400).wave>1&&at(-600,500).ridge<0);
 w.configure({windMps:0});
 assert.equal(at(-3600,1400).wave,0);
});

test('wind-aligned streets concentrate cloud-producing thermals over warm surfaces',()=>{
 const band=(x,z)=>streetFlow(x,z,{x:6,z:0},{x:12,z:0},2000,1).band;
 assert.ok(band(7000,0)>.8&&band(0,2100)<-.9);
 assert.equal(streetFlow(0,0,{x:10,z:0},{x:10,z:0},2000,1),null);
 const p={x:67000,y:1450,z:53000};
 const caps=(kind,options)=>air(synthetic(()=>0,kind),options).cloudSources(p).filter(c=>c.kind!=='ridge');
 const warm=caps('rock');
 assert.ok(warm.length>30&&warm.some(c=>c.cloudAspect>1.6));
 assert.ok(warm.every(c=>c.streetOrganization>.9&&c.cloudTop>=c.base));
 assert.ok(warm.length>caps('forest').length);
 assert.equal(caps('water').length,0);
 assert.equal(caps('snow').length,0);
 assert.equal(caps('rock',{sun:{x:0,y:-.2,z:0}}).length,0);
 assert.equal(caps('rock',{atmosphere:'blue'}).length,0);
 assert.equal(caps('rock',{atmosphere:'stable'}).length,0);
});

test('finite air and bounded caches on regional crossings through the 105 km rim',()=>{
 for(const atmosphere of ['fair','stable']){
  const w=air(atlas,{atmosphere,windMps:11});
  let time=900;
  for(let i=0;i<16;i++)for(const r of [15000,55000,90000,105000]){
   const x=r*Math.cos(i*Math.PI/8),z=r*Math.sin(i*Math.PI/8);
   const p={x,z,y:atlas.atmosphereMsl(x,z)-583+300};
   w.setTime(time+=30);
   w.cloudSources(p);
   const a=w.sample(p);
   for(const key of ['east','north','up','thermal','ridge','wave','rotor','valleyNorth','valleyEast','street']){
    assert.ok(Number.isFinite(a[key]),key);
   }
   assert.ok(Math.abs(a.agl-300)<1e-6);
  }
  const stats=w.stats();
  assert.ok(stats.cachedTerrainCells<=1024&&stats.thermalSites<=1024);
 }
});
