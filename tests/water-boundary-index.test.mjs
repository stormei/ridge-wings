import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createWaterBoundaryIndex} from '../src/scenery/water/water-boundary-index.js';
import {LESJASKOGSVATNET_WATER as polygons} from '../src/scenery/bjorli/bjorli-water-data.js';
function ring(x,z,r){let hit=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,zi]=r[i],[xj,zj]=r[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)hit=!hit;}return hit;}
const reference=(x,z)=>polygons.some(p=>ring(x,z,p.outer)&&!p.holes.some(h=>ring(x,z,h)));
test('indexed full Bjorli mask matches original crossings, including island edges',()=>{
 const fast=createWaterBoundaryIndex(polygons),points=[];let seed=21;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<20000;i++)points.push([random()*30000-5000,random()*18000-5000]);
 for(const p of polygons)for(const r of [p.outer,...p.holes])for(const [x,z] of r)points.push([x,z],[x+.01,z-.01]);
 const t=performance.now(),expected=points.map(p=>reference(...p)),slowMs=performance.now()-t;
 const start=performance.now(),actual=points.map(p=>fast(...p)),fastMs=performance.now()-start;
 assert.deepEqual(actual,expected);
 console.log(`${points.length} queries: full scan ${slowMs.toFixed(1)} ms; indexed ${fastMs.toFixed(1)} ms (${(slowMs/fastMs).toFixed(1)}x faster)`);
});
