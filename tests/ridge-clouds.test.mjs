import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
const p={x:0,y:900,z:0};
const terrain=x=>600+450*Math.tanh(x/1400);
function field(height=terrain,extra={}){
 const f=createSoaringWeather({height});
 f.configure({windFrom:270,windMps:10,cloudBase:850,cover:.5,sun:{x:0,y:-1,z:0},...extra});
 return f;
}
test('moist windward ascent creates clouds without solar thermals',()=>{
 const f=field(),clouds=f.cloudSources(p).filter(c=>c.kind==='ridge');
 assert.ok(clouds.length>0);
 assert.ok(clouds.every(c=>c.cloud>0&&c.base===850));
 assert.ok(clouds.every(c=>f.sample({x:c.x,y:c.base,z:c.z}).ridge>0));
});
test('flat terrain, reversed wind, calm and high condensation do not create ridge caps',()=>{
 for(const f of [field(()=>600),field(terrain,{windFrom:90}),field(terrain,{windMps:0}),field(terrain,{cloudBase:3000}),field(terrain,{cover:0})]){
  assert.equal(f.cloudSources(p).filter(c=>c.kind==='ridge').length,0);
 }
});
test('ridge source positions are stable between fixed weather updates',()=>{
 const f=field(),a=f.cloudSources(p);f.setTime(1);
 assert.deepEqual(f.cloudSources(p),a);
});
