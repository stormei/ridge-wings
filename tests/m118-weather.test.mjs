import {fixtureWind} from './m118-profile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {advanceThermalSite} from '../src/atmosphere/thermal-parcels.js';
import {weatherKernel} from '../src/atmosphere/weather-wasm.js';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
function observations(){
 const output=[];
 for(const atmosphere of ['blue','strong','fair','stable','frya']){
  const field=createSoaringWeather({height:(x,z)=>30*Math.sin(x/450)*Math.cos(z/360)});
  field.configure({atmosphere,windFrom:241,windMps:4.2,sun:{x:.12,y:.9,z:.14},terrainFlow:true});
  for(const t of [123.2,144.8,1630]){
   field.setTime(t);
   const point={x:100,y:500,z:-750};
   output.push(field.sources(point),field.sample(point),field.stats());
  }
 }
 return output;
}
function sites(){
 const results=[];
 for(const regime of ['isolated','pulsed','sustained'])for(const base of [null,455,1234,Infinity])for(const target of [0,.67,1.6]){
  const params={target,base,ground:217,top:1844,variation:.87,velocityScale:1.12,regime,
   ...fixtureWind(target>1?null:{x:.53,z:-.32})};
  const s=advanceThermalSite(null,19.125,params);
  results.push(structuredClone(s),advanceThermalSite(s,119.125,params));
 }
 return results;
}
test('M118 thermal equilibration and subsequent ticks match for dry, cloudy and inactive sites',async()=>{
 const expected=sites(),air=observations();
 await weatherKernel.load(await readFile(new URL('../src/wasm/weather.wasm',import.meta.url)));
 assert.deepEqual(sites(),expected);
 assert.equal(weatherKernel.stats.calls,36);
 assert.deepEqual(observations(),air);
 assert.ok(weatherKernel.stats.calls>36);
});
