import assert from 'node:assert/strict';
import test from 'node:test';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {riverBanks} from '../src/scenery/bjorli/m16-banks.js';
import {createWaterBoundaryIndex} from '../src/scenery/water/water-boundary-index.js';

test('N50 preserves the connected Rauma component, clipped extent and hole area',()=>{
 assert.equal(riverBanks.length,1);
 const [{outer,holes}]=riverBanks;
 assert.equal(outer.length,6864);
 assert.equal(holes.length,38);
 function area(points){
  let sum=0,previous=points.at(-1);
  for(const p of points){
   assert(p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=8000));
   assert.notDeepEqual(p,previous);
   sum+=previous[0]*p[1]-previous[1]*p[0];
   previous=p;
  }
  return Math.abs(sum)/2;
 }
 const areaM2=area(outer)-holes.reduce((sum,h)=>sum+area(h),0);
 assert.ok(Math.abs(areaM2-1112861.93615)<.01);
});

test('the NVE segment passing ENLB stays within the independently mapped N50 banks',()=>{
 const mask=createWaterBoundaryIndex(riverBanks);
 const file=new URL('../public/scenery/m14/-1_-1.json.gz',import.meta.url);
 const {rivers}=JSON.parse(gunzipSync(readFileSync(file)));
 const r=rivers.find(r=>r.id==='R103004001-11606119-0');
 let count=0;
 for(let i=1;i<r.points.length;i++){
  const [x,z]=r.points[i-1],[u,v]=r.points[i];
  const n=Math.ceil(Math.hypot(x-u,z-v));
  for(let j=0;j<=n;j++){
   assert(mask(x+(u-x)*j/n,z+(v-z)*j/n));count++;
  }
 }
 assert(count>=969);
 assert(!mask(-488.84,-80.32));
 assert(!mask(0,0));
});
