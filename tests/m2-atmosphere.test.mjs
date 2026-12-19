import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
import {createBjorliTerrain} from '../src/simulation/bjorli-terrain.js';

const airport={lat:62.235,lon:8.245278,elevationM:583,headingDeg:122.22,runwayM:850};
const terrainFor=dtm10=>createBjorliTerrain(airport,new Map(),{dtm10});
const p={x:3000,y:600,z:2500};
const settings={windFrom:270,windMps:10,turbulence:0,cover:0,sun:{x:0,y:1,z:0}};

test('atmospheric relief in MSL agrees with the existing scene-height ridge on a known plane',()=>{
 const slope=x=>x*.1;
 const terrain=terrainFor(x=>airport.elevationM+slope(x));
 const legacy=createSoaringWeather({height:slope});
 const field=createSoaringWeather({terrain,height:()=>assert.fail('unexpected visual terrain read')});
 for(const windFrom of [270,90]){
  legacy.configure({...settings,windFrom});
  field.configure({...settings,windFrom});
  assert.deepEqual(field.ridgeAt(p),legacy.ridgeAt(p));
  assert.equal(field.sample(p).agl,300);
  assert.equal(Math.sign(field.ridgeAt(p).ridge),windFrom===270?1:-1);
 }
 assert.ok(field.stats().terrainCoverage.queries>0);
});

test('missing DEM does not invent a cliff, cache unavailable trigger cells or leak NaNs into flight',()=>{
 let resident=false;
 const terrain=terrainFor(x=>resident?583+.1*x:null);
 const field=createSoaringWeather({terrain});
 field.configure({...settings,atmosphere:'fair',terrainFlow:true,cover:.4});
 const missing=field.sample(p);
 assert.equal(missing.agl,null);
 assert.equal(missing.east,10);
 assert.equal(missing.up,0);
 assert.equal(field.convectiveAir(p).up,0);
 assert.deepEqual(field.cloudSources(p),[]);
 assert.equal(field.stats().cachedTerrainCells,0);
 assert.ok(field.stats().terrainCoverage.missing>0);
 resident=true;
 assert.ok(field.sample(p).ridge>0);
 assert.equal(field.sample(p).agl,300);
 assert.ok(field.stats().cachedTerrainCells>0);
});

test('partial coverage suppresses spurious ridge forcing from airfield fallback',()=>{
 const terrain=terrainFor(x=>x>p.x+100?null:883);
 const field=createSoaringWeather({terrain});
 const legacy=createSoaringWeather({height:x=>x>p.x+100?0:300});
 for(const f of [field,legacy])f.configure({...settings,atmosphere:'fair',terrainFlow:true});
 assert.ok(legacy.ridgeAt(p).ridge<0);
 const air=field.sample(p);
 assert.equal(air.agl,300);
 assert.equal(air.ridge,0);
 assert.equal(air.wave,0);
 assert.ok(Object.values(air).every(Number.isFinite));
 assert.ok(field.stats().terrainCoverage.incompleteRidge>0);
});

test('existing surface heat factors are preserved and mapped water cannot spawn thermal sources',()=>{
 const fieldFor=surface=>{
  const terrain=terrainFor(()=>583);
  terrain.atmosphereMsl=(x,z,info)=>{
   if(info)info.surface=surface;
   return 583;
  };
  const weather=createSoaringWeather({terrain});
  weather.configure({...settings,windMps:0});
  return weather.sources(p);
 };
 const reference=createSoaringWeather({height:()=>0,landClass:()=>1});
 reference.configure({...settings,windMps:0});
 assert.ok(reference.sources(p).length>0);
 assert.deepEqual(fieldFor('forest'),reference.sources(p));
 assert.deepEqual(fieldFor('water'),[]);
 assert.notDeepEqual(fieldFor('grass'),fieldFor('forest'));
});
