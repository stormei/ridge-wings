import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTrack} from '../scripts/bjorli10-track.mjs';
import manifest from '../scripts/bjorli10-routes.json' with {type:'json'};
import {presets} from '../src/ui/scenery-review/presets.js';
test('36 unique views have in-square camera positions',()=>{
 assert.equal(new Set(manifest.views).size*Object.keys(manifest.lights).length,36);
 for(const id of manifest.views){
  const {x,z}=presets[id];
  assert.ok(Math.max(Math.abs(x),Math.abs(z))<=5000);
 }
});
for(const name of Object.keys(manifest.routes))test(name+' track has finite, continuous positions and rotations',()=>{
 const {poses,seconds}=makeTrack(name);
 assert.equal(poses.length,seconds*10+1);
 for(const [i,row] of poses.entries()){
  assert.ok(row.length===14&&row.every(Number.isFinite));
  if(!i)continue;
  const old=poses[i-1];
  assert.ok(Math.hypot(...row.slice(7,10).map((v,j)=>v-old[j+7]))<15);
  for(const j of [3,10])assert.ok(row.slice(j,j+4).reduce((sum,v,k)=>sum+v*old[j+k],0)>.99);
 }
});
