import test from 'node:test';
import assert from 'node:assert/strict';
import {aircraftWeather} from '../src/aircraft/aircraft-weather.js';
const sample=(cover,altitude=1000,sunHeight=.6,highCover=0)=>aircraftWeather({cover,altitude,sunHeight,highCover,base:1600,depth:1000});
test('overcast suppresses direct glints and increases diffuse fill',()=>{
 const clear=sample(0),cloudy=sample(1);
 assert.equal(clear.direct,1);assert.ok(cloudy.direct<.1);
 assert.ok(cloudy.diffuse>clear.diffuse);
});
test('above cloud tops sunlight returns smoothly',()=>{
 assert.equal(sample(1,2700).direct,1);
 assert.ok(sample(1,2200).direct>sample(1,1000).direct);
});
test('night and high clouds remain accounted for',()=>{
 assert.ok(sample(1,1000,-.1).diffuse<sample(1).diffuse);
 assert.ok(sample(0,1000,.6,1).direct<1);
});
test('flight light follows each layer independently, including a middle-only deck',()=>{
 const layers={cover:1,midCover:1,highCover:1,base:1600,depth:0,highBase:7000,sunHeight:.6};
 const light=altitude=>aircraftWeather({...layers,altitude});
 assert.equal(light(500).coverage,0);
 assert.ok(light(3500).direct<light(3850).direct);
 assert.equal(light(4200).direct,.8);
 assert.equal(light(7600).direct,1);
});
