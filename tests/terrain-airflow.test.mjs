import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
import {slopeWind} from '../src/atmosphere/terrain-airflow.js';

test('daylight drives upslope flow, and valley relief channels crosswind',()=>{
 const valley=(x,z)=>Math.min(1000,(x/22)**2)+z*.021;
 const p={x:0,y:90,z:0};
 const args={p,ground:0,agl:90,gx:0,gz:.021,wind:{x:8,z:0},sun:{x:0,y:.8,z:0},height:valley};
 const day=slopeWind({...args,heating:1}),night=slopeWind({...args,heating:0});
 assert.ok(day.x<6&&night.x<6);
 assert.ok(day.z>night.z+.15);
 assert.equal(night.z,0);
 assert.deepEqual(slopeWind({...args,agl:1200,heating:0}),args.wind);
});

test('stable cross-ridge wind produces wave bands and a low lee rotor',()=>{
 const height=x=>750*Math.exp(-((x/700)**2));
 const model=createSoaringWeather({height});
 model.configure({terrainFlow:true,atmosphere:'stable',windMps:13,windFrom:270,sun:{x:1,y:-.1,z:0}});
 const upwind=model.sample({x:-3600,y:1400,z:0});
 const lifting=model.sample({x:3600,y:1400,z:0});
 const sinking=model.sample({x:1500,y:1400,z:0});
 const rotor=model.sample({x:1200,y:240,z:0});
 assert.ok(lifting.wave>1&&sinking.wave<-1);
 assert.equal(upwind.wave,0);
 assert.ok(rotor.rotor>.3);
 assert.equal(lifting.rotor,0);
 model.configure({windFrom:90});
 assert.ok(model.sample({x:-3600,y:1400,z:0}).wave>1);
 assert.equal(model.sample({x:3600,y:1400,z:0}).wave,0);
 model.configure({windMps:0});
 assert.equal(model.sample({x:1200,y:240,z:0}).rotor,0);
});
