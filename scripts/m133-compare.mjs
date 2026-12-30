// Use saved runs only. Keep normal RAF timing separate from GPU profiling.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=process.env.FLIGHT_REPORT_DIR??'tmp/m133';
const load=async file=>JSON.parse(await readFile(root+'/'+file+'.json','utf8'));
function pacing(gaps){
 const sorted=gaps.slice().sort((a,b)=>a-b);
 const q=p=>+sorted[Math.ceil(sorted.length*p)-1].toFixed(2);
 return {frames:gaps.length,fps:+(1000*gaps.length/gaps.reduce((a,b)=>a+b)).toFixed(2),
  median:q(.5),p95:q(.95),p99:q(.99),over25:gaps.filter(x=>x>25).length,over50:gaps.filter(x=>x>50).length};
}
const rows=[],gpu=[],flights=new Map();
for(const id of process.argv.slice(2)){
 assert.match(id,/^[a-z0-9_-]+$/i);
 if(id.endsWith('gpu')){
  for(const route of ['bjorli','molde','thermal','runway']){
   const r=await load(id+'/'+route+'-shared');
   assert.deepEqual(r.errors,[]);
   const w=r.windows.at(-1);
   assert.equal(w.omit,null);
   assert.equal(w.resolution,'1280x800 / 1280x800');
   const pair=name=>{
    const p=w.passes[name];
    return p?[p.medianMs,p.p95Ms].map(x=>x.toFixed(3)).join('/'):'—';
   };
   gpu.push({id,route,land:pair('landscape/Me landscape and clouds'),water:pair('water/ENLB lake reflection'),
    depth:pair('compute/Scenery depth minima'),billboards:pair('compute/Forest billboard depth'),held:w.mirror?.filterDeferrals});
  }
 }else if(id.endsWith('motion')){
  for(const route of ['forest','turn']){
   const r=await load(id+'/'+route);
   assert.deepEqual(r.errors,[]);
   rows.push({id,route,...pacing(r.frames.map(f=>f[0])),resolution:r.frames.at(-1)[2],trees:r.trees.visible});
  }
 }else{
  const r=await load(id+'/flight');
  assert.deepEqual(r.errors,[]);
  const key=id.replace(/^m(\d+)[a-z]-/,'m$1-');
  if(!flights.has(key))flights.set(key,[]);
  flights.get(key).push(r.gaps);
  rows.push({id,...pacing(r.gaps),resolution:r.resolution,trees:r.samples.at(-1).visible});
 }
}
for(const [id,flightsForBuild] of flights){
 if(flightsForBuild.length>1)rows.push({id:id+' pooled',...pacing(flightsForBuild.flat())});
}
if(rows.length)console.table(rows);
if(gpu.length)console.table(gpu);
