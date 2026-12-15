import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceThermalSite,parcelSlice} from '../src/atmosphere/thermal-parcels.js';
const options={target:1,capacity:240,ground:0,top:1800,wind:()=>({x:5,z:0})};
test('overlapping samples of one plume do not multiply its velocity',()=>{
 const p={x:0,z:0,y:600,age:200,strength:3,top:1800};
 const a={time:0,parcels:[p]},b={time:0,parcels:[p,{...p},{...p}]};
 assert.equal(parcelSlice(a,600).strength,3);
 assert.equal(parcelSlice(a,600).strength,parcelSlice(b,600).strength);
 const faded={time:0,parcels:[{...p,age:890}]};
 assert.ok(parcelSlice(faded,600).strength<parcelSlice(a,600).strength*.1);
});
test('condensed cloud persists and drifts after supply ends, then evaporates',()=>{
 const s=advanceThermalSite(null,900,{...options,base:1000});
 assert.ok(s.cloud.amount>.05);
 s.parcels=[];s.heat=0;s.charge=0;
 const amount=s.cloud.amount,x=s.cloud.x;
 advanceThermalSite(s,910,{...options,target:0,base:1000});
 assert.ok(s.cloud.amount<amount&&s.cloud.amount>amount*.9);
 assert.equal(s.cloud.x,x+50);
 advanceThermalSite(s,1810,{...options,target:0,base:1000});
 assert.ok(s.cloud.amount<.003);
});
test('inversion below condensation produces no cumulus',()=>{
 const s=advanceThermalSite(null,900,{...options,base:2200});
 assert.equal(s.cloud.amount,0);
});
test('heat survives shade briefly then cools; parcels persist independently',()=>{
 let s=advanceThermalSite(null,900,options),heat=s.heat;
 const ids=s.parcels.map(p=>p.id);
 s=advanceThermalSite(s,910,{...options,target:0});
 assert.ok(s.heat<heat&&s.heat>heat*.9);
 assert.ok(s.parcels.some(p=>ids.includes(p.id)));
 s=advanceThermalSite(s,1900,{...options,target:0});assert.ok(s.heat<.03);
});
test('wind reversal moves old parcels without relocating them',()=>{
 let s=advanceThermalSite(null,900,options),p=s.parcels.at(-1),x=p.x,id=p.id;
 s=advanceThermalSite(s,900,{...options,wind:()=>({x:-5,z:0})});
 assert.equal(s.parcels.find(p=>p.id===id).x,x);
 s=advanceThermalSite(s,910,{...options,wind:()=>({x:-5,z:0})});
 assert.equal(s.parcels.find(p=>p.id===id).x,x-50);
});
test('sampling cannot advance parcels, and counts stay bounded',()=>{
 const s=advanceThermalSite(null,900,options),snapshot=JSON.stringify(s);
 for(let i=0;i<100;i++)parcelSlice(s,600+i);
 assert.equal(JSON.stringify(s),snapshot);
 advanceThermalSite(s,1800,options);assert.ok(s.parcels.length<=18);
});
test('fixed-step updates are independent of caller frequency',()=>{
 const a=advanceThermalSite(null,900,options),b=structuredClone(a);
 for(let t=901;t<=1000;t++)advanceThermalSite(a,t,options);
 advanceThermalSite(b,1000,options);assert.deepEqual(a,b);
});
test('isolated bubbles are spaced apart and sustained plumes retain overlapping parcels',()=>{
 const release={...options,target:.82,top:1600,base:720};
 const isolated=advanceThermalSite(null,1200,{...release,regime:'isolated'});
 const pulsed=advanceThermalSite(null,1200,{...release,regime:'pulsed'});
 const sustained=advanceThermalSite(null,1200,{...release,regime:'sustained'});
 assert.ok(isolated.serial<pulsed.serial&&pulsed.serial<sustained.serial);
 assert.ok(isolated.parcels[0].envelope<pulsed.parcels[0].envelope&&pulsed.parcels[0].envelope<sustained.parcels[0].envelope);
 assert.ok(sustained.parcels.length<=24);
});
