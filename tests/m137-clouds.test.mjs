import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';
import {atmosphereSource} from '../src/rendering/babylon/atmosphere-wgsl.js';

test('a range beyond every first entry cannot have a reachable second interval',()=>{
 const limit=45000;
 // Ordered spherical crossings include an eye inside a deck, a tangent
 // inner shell, a ray going away, and both crossings behind the limit.
 for(const enabled of [true,false]){
  for(const t0 of [-1e6,-1,0,1,limit-1,limit,limit+1]){
   for(const width of [0,5,limit,1e6]){
    for(const gap of [0,3,limit,1e6]){
     const b0=t0+width,b1=b0+gap,t1=b1+width;
     const down=enabled&&b0>Math.max(0,t0);
     const up=enabled&&t1>Math.max(0,b1);
     const next=up?Math.max(0,b1):limit;
     const first=down?Math.max(0,t0):next;
     const exit=Math.min(limit,down?b0:t1);
     const entry=exit<=0?next:first;
     if(first>=limit)assert.ok(entry>=limit);
    }
   }
  }
 }
});

test('clear rays preserve aircraft light, derivatives, gap shafts and temporal range',()=>{
 for(const tier of [0,1,2,3])for(const scatter of [true,false]){
  const {cloudMarchWGSL:eye,reflectedMarchWGSL:mirror}=cloudMarchSources(tier,{regional:true,scatter});
  for(const source of [eye,mirror]){
   const main=source.slice(source.indexOf('@fragment'));
   const cut=main.indexOf('if(first>=limit');
   assert.ok(cut>main.lastIndexOf('dpdy(')&&cut<main.indexOf('let phases='));
   const early=main.slice(cut,main.indexOf('return fragmentOutputs;'));
   if(source===eye){
    assert.ok(main.indexOf('textureStore(aircraftSun')>=0&&main.indexOf('textureStore(aircraftSun')<cut);
    assert.equal(early.includes('uniforms.shafts<=0. || cone<=0.'),scatter);
    assert.ok(early.includes('eye+dir*limit'));
    assert.ok(early.includes('fragData1=vec4f(limit,velocity,0.)'));
   }else assert.ok(early.includes('fragmentOutputs.color=vec4f(0.)'));
  }
 }
});

test('atmosphere resolves the solar footprint before skipping zero-weight scattering',()=>{
 for(const solar of [true,false]){
  const main=atmosphereSource(solar).split('@fragment')[1];
  assert.ok(main.indexOf('sunFootprint(dir)')<main.indexOf('if(dir.y<=-.14)'));
  assert.ok(main.indexOf('if(band==1.)')<main.indexOf('skyRadiance(dir)'));
  assert.equal(main.match(/\+diskLight/g).length,3);
 }
});
