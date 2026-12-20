import test from 'node:test';
import assert from 'node:assert/strict';
import {aerialShader,aerosolPerKm,scenery19} from '../src/rendering/babylon/aerial-perspective.js';
import {atmosphere} from '../src/rendering/babylon/takram.js';
import {fjordFragment} from '../src/rendering/babylon/moldefjord.js';
import {waterFragment} from '../src/rendering/babylon/water.js';

const m19=aerialShader(true,true);
const scales=m19.match(/let slopes=vec3f\(([^)]+)\)/)[1].split(',').map(Number);

test('M19 integrates the same visibility profile over marine and inland surfaces',()=>{
 assert.ok(scenery19());
 assert.equal(scenery19('?scenery19=0'),false);
 assert.equal(scenery19('?scenery19=1'),true);
 assert.equal(aerialShader(false,true),m19);
 assert.ok(fjordFragment.includes(m19));
 assert.ok(waterFragment(true,true,true,true,true).includes(m19));
 assert.match(fjordFragment,/sceneryAir\(seaRGB,uniforms.eye,point,.04-uniforms.seaLevel/);
 assert.doesNotMatch(m19,/texture|sampler|uniform /);
 for(const cinematic of [false,true]){
  const prior=aerialShader(cinematic,false);
  assert.match(prior,/let aerosol=paths.y\*air.w/);
  assert.doesNotMatch(prior,/pool|sunset/);
 }
});

test('straight ray columns are symmetric, continuous at horizontal and match numerical quadrature',()=>{
 assert.deepEqual(scales,[atmosphere.rayleighDensity[1].expScale,atmosphere.mieDensity[1].expScale,-1/.38]);
 for(const [a,b] of [[0,0],[.022,.0220001],[.583,1.6],[2.3,.01],[4.8,6]]){
  for(const scale of scales){
   const column=(start,end)=>{
    const d=-Math.abs(end-start)*scale;
    return Math.exp(Math.min(start,end)*scale)*(d<.001?1-.5*d:(1-Math.exp(-d))/d);
   };
   const n=4096;
   let sum=0;
   for(let j=0;j<n;j++)sum+=Math.exp(scale*(a+(j+.5)*(b-a)/n));
   assert.equal(column(a,b),column(b,a));
   assert.ok(Math.abs(column(a,b)-sum/n)<2e-7);
  }
 }
});

test('sea level visibility is conserved as the sun lowers and haze concentrates below the peaks',()=>{
 const budget=m19.match(/let pool=([.\d]+)\+([.\d]+)\*lowSun/);
 const [day,extra]=budget.slice(1).map(Number);
 for(const km of [10,45,95]){
  const aerosol=aerosolPerKm(.0014/km);
  const contrast=(height,pool)=>Math.exp(-km*(atmosphere.rayleighScattering.y*Math.exp(scales[0]*height)+
    aerosol*((1-pool)*Math.exp(scales[1]*height)+pool*Math.exp(scales[2]*height))));
  for(const pool of [day,day+extra]){
   assert.ok(Math.abs(contrast(0,pool)-.05)<1e-8);
   assert.ok(contrast(0,pool)<contrast(.58,pool));
   assert.ok(contrast(.58,pool)<contrast(1.5,pool));
  }
  assert.ok(contrast(1.5,day)<contrast(1.5,day+extra));
 }
});
