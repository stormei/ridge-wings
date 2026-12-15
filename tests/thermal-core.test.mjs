import test from 'node:test';
import assert from 'node:assert/strict';
import {thermalCore} from '../src/atmosphere/thermal-core.js';

test('thermal-core gradient matches finite differences at the core shoulder and in return flow',()=>{
 const step=1e-5;
 for(const [x,z,phase] of [[0,0,0],[1,-.6,6],[2.7,1.6,2]]){
  const gradient={};thermalCore(x,z,phase,gradient);
  const dx=(thermalCore(x+step,z,phase)-thermalCore(x-step,z,phase))/(2*step);
  const dz=(thermalCore(x,z+step,phase)-thermalCore(x,z-step,phase))/(2*step);
  assert.ok(Math.abs(dx-gradient.along)<1e-8);
  assert.ok(Math.abs(dz-gradient.cross)<1e-8);
 }
});
import {advanceThermalSite,parcelSlice} from '../src/atmosphere/thermal-parcels.js';

test('core lifts and surrounding air sinks at every lifecycle phase',()=>{
 for(const phase of [0,1,4,9,20]){
  assert.ok(thermalCore(0,0,phase)>.75);
  assert.ok(thermalCore(3,0,phase)<0);
  assert.ok(Math.abs(thermalCore(15,0,phase))<1e-6);
 }
});
test('asymmetric core retains balanced integrated lift and return flow',()=>{
 for(const phase of [0,2,7]){
  let sum=0,positive=0;
  for(let x=-14;x<=14;x+=.14)for(let z=-14;z<=14;z+=.14){
   const w=thermalCore(x,z,phase);sum+=w;positive+=Math.max(0,w);
  }
  assert.ok(Math.abs(sum)/positive<.001);
 }
});
test('core is asymmetric, deterministic and temporally continuous',()=>{
 assert.notEqual(thermalCore(.7,.3,2),thermalCore(-.7,-.3,2));
 assert.equal(thermalCore(.7,.3,2),thermalCore(.7,.3,2));
 assert.ok(Math.abs(thermalCore(.7,.3,2.001)-thermalCore(.7,.3,2))<.001);
});
test('existing packets dilute and slow near their own ceiling',()=>{
 const make=y=>({time:0,heat:0,charge:0,serial:1,cloud:{amount:0,x:0,z:0,top:1800},
  parcels:[{id:0,x:0,z:0,y,ground:0,age:200,strength:3,top:1800}]});
 const opts={target:0,ground:0,top:1800,wind:()=>({x:0,z:0})};
 const low=advanceThermalSite(make(500),10,opts).parcels[0];
 const high=advanceThermalSite(make(1700),10,opts).parcels[0];
 assert.ok(high.vy<low.vy*.6);
 assert.ok(high.dilution<low.dilution);
});
test('released lift fades after ground heat is removed rather than vanishing instantly',()=>{
 const opts={target:1,ground:0,top:1800,wind:()=>({x:0,z:0})};
 const s=advanceThermalSite(null,900,opts);
 assert.ok(parcelSlice(s,600)?.strength>0);
 advanceThermalSite(s,910,{...opts,target:0});
 assert.ok(parcelSlice(s,600)?.strength>0);
 advanceThermalSite(s,2110,{...opts,target:0});
 assert.ok((parcelSlice(s,600)?.strength??0)<.01);
});
