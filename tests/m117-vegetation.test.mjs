import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHabitat} from '../src/scenery/vegetation/habitat.js';
import {rasterCrownTile} from '../src/scenery/vegetation/canopy-field.js';
import {vegetationKernel} from '../src/scenery/vegetation/vegetation-wasm.js';

function scene(){
 const habitat=createHabitat({location:{icao:'ENLB',lat:62.235,elevationM:583},settings:{},
  cinematicTrees:true,sampleHeight:()=>0,worldCover:()=>10});
 const tiles=[[9,9],[-10,9],[-3,-4]].map(([tx,tz],i)=>({tx,tz,meadow:i===2,mappedRejected:0,classifierRejected:0}));
 const jobs=tiles.map((t,i)=>habitat.generate(t,835,i>0));
 while(jobs.map(g=>g.next().done).includes(false)){}
 for(const [i,t] of tiles.entries())Array.from(habitat.generate(t,4096,i>0));
 return tiles.map(t=>[t,rasterCrownTile(t.data,32,.75),rasterCrownTile(t.data,64,1,1.25)]);
}

test('M117 interleaved tree and ground candidates, exclusion counts and canopy cells match',async()=>{
 const reference=scene();
 assert.ok(reference[0][1].some(Boolean));
 await vegetationKernel.load(await readFile(new URL('../src/wasm/vegetation.wasm',import.meta.url)));
 assert.deepEqual(scene(),reference);
 assert.equal(vegetationKernel.stats.calls,12);
 assert.equal(vegetationKernel.stats.failed,false);
});
