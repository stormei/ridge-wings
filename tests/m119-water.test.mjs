import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {regionalShore,shoreWindow,nearWindow} from '../src/scenery/water/regional-shore.js';
import {prepareHydroTile} from '../src/scenery/water/hydro-tile.js';
import {waterKernel} from '../src/scenery/water/water-wasm.js';

function scene(){
 const ring=(x,r,n)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(2*Math.PI*i/n),1024+r*Math.sin(2*Math.PI*i/n)]);
 const polygons=[{outer:ring(625,55,6)},{outer:ring(950,240,90),holes:[ring(950,30,12)]},
  {outer:ring(1280,55,6)},{outer:ring(1400,50,80)}];
 const tile=prepareHydroTile({lakes:[{id:'lake',elevation:580.2,polygons}],rivers:[]},'0_0');
 const window=shoreWindow({x:1024,z:1024},new Map([['0_0',tile.mask]]));
 window.near=nearWindow(window,new Map(tile.meshes.map(b=>[b.key,b])),(x,z)=>x*.04+z*.11);
 return {tile,shore:regionalShore(window)};
}
test('M119 mixed batch order, winding, islands and coarse and detailed shore bytes match',async()=>{
 const reference=scene();
 assert.ok(reference.shore.data.some(Boolean));
 await waterKernel.load(await readFile(new URL('../src/wasm/water.wasm',import.meta.url)));
 const result=scene();
 assert.deepEqual(result.tile,reference.tile);
 for(const key of ['data','detail'])assert.ok(Buffer.from(result.shore[key]).equals(reference.shore[key]),key);
 assert.equal(waterKernel.stats.calls,4);
});
