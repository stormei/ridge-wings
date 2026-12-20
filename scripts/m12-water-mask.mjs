// Emit only the mapped water runs in a 3.2 km square around ENLB.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {loadWorldCover} from '../src/scenery/vegetation/worldcover.js';
const sample=await loadWorldCover({lat:62.235,lon:8.245278},{
 fetchTile:async path=>new Response(readFileSync('public'+path))
});
assert.deepEqual(sample.tiles,['bjorli']);
const runs=[];
for(let row=0;row<800;row++){
 let start=-1;
 for(let col=0;col<=800;col++){
  const wet=col<800&&sample(4*col-1598,4*row-1598)===80;
  if(wet&&start<0)start=col;
  if(!wet&&start>=0){runs.push([row,start,col]);start=-1;}
 }
}
assert.ok(runs.length>0);
console.log('// ESA WorldCover 2021 class 80. See ATTRIBUTION.md and scripts/m12-water-mask.mjs.');
console.log('export const waterRuns=[\n'+runs.map(r=>r.join(',')).join(',\n')+'\n];');
