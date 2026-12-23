import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {seaHorizonRange,fjordFragment} from '../src/rendering/babylon/moldefjord.js';
import {atmosphereSource,horizonTintWGSL,sunSource} from '../src/rendering/babylon/atmosphere-wgsl.js';

test('the sea blend protects local waves and finishes before the ocean is clipped',()=>{
 const range=new Vector2();
 for(const far of [40000,80000,150000]){
  let previous=0;
  for(const height of [-1,0,2,50,100,300,1066,2000,3700,8000]){
   assert.equal(seaHorizonRange(height,far,range),range);
   const start=1/range.y,end=1/range.x;
   assert.ok(start>=2000&&start<end&&end<far);
   assert.ok(start>=previous);
   assert.ok(end<Math.sqrt(2*6371000*Math.max(2,height)));
   if(height>=100)assert.ok(Math.abs(height*(1/start-1/end)-.026)<1e-6);
   previous=start;
  }
 }
});

test('distant ocean and lower sky share the solar lobe and airlight without sampling a second sky',()=>{
 assert.ok(fjordFragment.includes(horizonTintWGSL));
 assert.ok(fjordFragment.includes(sunSource(true)));
 for(const enhanced of [true,false]){
  const sun=sunSource(enhanced);
  assert.ok(atmosphereSource(enhanced).includes(sun));
  assert.doesNotMatch(sun,/texture|sampler/);
 }
 assert.match(fjordFragment,/let aa=sunFootprint\(-view\);[\s\S]*if\(inverseDistance<range.y\)/);
 const blend=fjordFragment.slice(fjordFragment.indexOf('if(inverseDistance'));
 assert.match(blend,/lowerSky\(-view,[\s\S]*sunRadiance\(-view,aa\)/);
 assert.match(blend,/mix\(background,water,smoothstep\(range.x,range.y,inverseDistance\)\)/);
 assert.doesNotMatch(blend,/texture|dpdx|dpdy|discard|fragDepth/);
 assert.match(atmosphereSource(true),/uniforms.marineHorizon\*\(1\.-smoothstep\(0\.,.04,dir.y\)\)/);
});
