import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sampleMoldeGrid,moldeTileDistance,MOLDE_DTM_BOUNDS as b} from '../src/scenery/molde/molde-terrain-detail.js';
test('Molde DTM uses pixel centres, north-up and nodata fallback',()=>{
 const data=new Uint8Array(16);
 [1100,1200,1300,1400].forEach((n,i)=>{data[i*4]=n>>8;data[i*4+1]=n&255;});
 const grid={data,width:2,height:2};
 assert.equal(sampleMoldeGrid(grid,(b.south+b.north)/2,(b.west+b.east)/2,0),25);
 assert.equal(sampleMoldeGrid(grid,b.north-(b.north-b.south)*.25,b.west+(b.east-b.west)*.25,0),10);
 assert.equal(sampleMoldeGrid(grid,0,0,123),123);
 data.fill(255);assert.equal(sampleMoldeGrid(grid,62.68,7.2,123),123);
});
test('Molde imagery prioritizes both shots shared flight corridor',()=>{
 assert.equal(moldeTileDistance(7.14,7.24,62.70,62.74),0);
 assert.ok(moldeTileDistance(7.5,7.6,62.55,62.6)>10000);
});
test('bundled elevation export is 4096 square',()=>{
 const png=readFileSync(new URL('../public/scenery/molde/dtm.png',import.meta.url));
 assert.equal(png.readUInt32BE(16),4096);assert.equal(png.readUInt32BE(20),4096);
});
