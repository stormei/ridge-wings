import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudBandsFor,cloudEdgesFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {temporalShader} from '../src/rendering/babylon/cloud-temporal.js';

test('Bjorli cockpit and Explorer enable wisp reconstruction with the M39 edge pass',()=>{
 for(const mode of ['','&sceneryreview=explorer']){
  const site='?location=bjorli'+mode;
  assert.ok(cloudBandsFor(site));
  assert.ok(cloudEdgesFor(site+'&cloudBands=0'));
  for(const flag of ['cloudBands=0','cloudEdges=0','scenery39=0','scenery38=0','vegetationeditor=1','watereditor=1']){
   assert.ok(!cloudBandsFor(site+'&'+flag));
  }
 }
 assert.ok(!cloudBandsFor('?location=molde&cloudBands=1'));
});

test('wisp reconstruction reuses the same four rays and only changes regional interleaved colour',()=>{
 for(let tier=0;tier<4;tier++){
  for(const [shadow,regional,edges] of [[true,true,true],[false,false,true],[false,true,false]]){
   const shader=enabled=>temporalShader(shadow,tier,regional,edges,enabled);
   assert.equal(shader(true),shader(false));
  }
  const before=temporalShader(false,tier,true,true,false);
  const after=temporalShader(false,tier,true,true,true);
  const reads=s=>s.match(/texture(?:Load|SampleLevel)\([^;]+;/g);
  assert.deepEqual(reads(after),reads(before));
  const direct=s=>s.slice(s.indexOf('let current='));
  assert.equal(direct(after),direct(before));
  assert.match(after,/vertical\+=side.y\*rgba.a/);
  assert.match(after,/smoothstep\([^)]*abs\(vertical\)/);
  assert.match(after,/resolved=mix\(bounded,sharpened,response\)/);
 }
});

// For a static pixel with valid, unclipped history, check how much of
// the old frame remains after one complete interleaved sampling cycle.
test('adjacent rows share wisp updates without extending history by a whole cycle',()=>{
 const source=temporalShader(false,0,true,true,true);
 const [,xScale,ySoft,ySharp]=source.match(/1\.-([\d.]+)\*d\.x\*d\.x-mix\(([\d.]+),([\d.]+),rim\)\*d\.y\*d\.y/).map(Number);
 const [,floor,soft,sharp]=source.match(/response=([\d.]+)\+mix\(([\d.]+),([\d.]+),rim\)\*confidence\*confidence/).map(Number);
 function response(x,y,rim){
  const confidence=Math.max(0,1-xScale*x*x-(ySoft+(ySharp-ySoft)*rim)*y*y);
  return floor+(soft+(sharp-soft)*rim)*confidence**2;
 }
 assert.ok(response(0,.25,0)>response(0,.25,1));
 assert.equal(response(.5,0,0),floor);
 assert.equal(response(0,.5,1),floor);
 for(let rim=0;rim<=1;rim+=.125){
  let remaining=1;
  for(const x of [0,.25,.5,.25])for(const y of [0,.25,.5,.25]){
   const blend=response(x,y,rim);
   assert.ok(blend>0&&blend<.5);
   remaining*=1-blend;
  }
  assert.ok(remaining>.30&&remaining<.40);
 }
});
