import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {path,levelCm} from '../src/scenery/bjorli/m16-spine.js';
import {riverProfile,riverLength} from '../src/scenery/bjorli/m16-profile.js';

test('Rauma spine exactly regenerates from the bundled ELVIS and Kartverket data',()=>{
 const script=fileURLToPath(new URL('../scripts/m16-profile.mjs',import.meta.url));
 execFileSync(process.execPath,[script,'--check']);
 assert.equal(levelCm[0],61100);
 assert.equal(levelCm.at(-1),31436);
 for(let i=1;i<levelCm.length;i++)assert(levelCm[i]<=levelCm[i-1]);
});

test('every Rauma reach has continuous downstream station, level and unit tangent',()=>{
 let station=0,previous=Infinity;
 for(let i=1;i<path.length;i++){
  const [x,z]=path[i-1],[u,v]=path[i],span=Math.hypot(u-x,v-z);
  const count=Math.ceil(span/2);
  for(let j=0;j<=count;j++){
   const t=j/count,p=riverProfile(x+(u-x)*t,z+(v-z)*t);
   assert(p);
   assert(p.distance<1e-6);
   assert(Math.abs(station+span*t-p.station)<1e-6);
   assert(p.level<=previous+1e-7);
   assert(Number.isFinite(p.grade)&&p.grade>=0);
   assert(Math.abs(Math.hypot(p.dx,p.dz)-1)<1e-7);
   previous=p.level;
  }
  station+=span;
 }
 assert(Math.abs(station-riverLength)<1e-6);
});

test('Rauma cross sections share water levels and reject distant terrain',()=>{
 const station=riverProfile(-155,-258);
 assert(station.dx<0&&station.dz<0);
 assert(station.level>573&&station.level<576);
 const [x,z]=path[0],[u,v]=path[1];
 const span=Math.hypot(u-x,v-z);
 for(const offset of [-4,4]){
  const p=riverProfile((x+u)/2+(v-z)*offset/span,(z+v)/2-(u-x)*offset/span);
  assert(Math.abs(p.distance-4)<1e-6);
  assert(Math.abs(p.station-span/2)<1e-6);
  assert.equal(p.level,riverProfile((x+u)/2,(z+v)/2).level);
 }
 for(const pair of [[0,0],[7000,400],[NaN,0],[0,Infinity]])assert.equal(riverProfile(...pair),null);
});
