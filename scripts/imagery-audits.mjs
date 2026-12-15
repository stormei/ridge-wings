// npm run audit:imagery checks downloaded data. See docs/babylon-webgpu.md
// for the commands that populate the local reports and imagery caches.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {imageryUrl} from '../src/scenery/swiss-scenery.js';

function report(name){
 return JSON.parse(readFileSync(new URL(`../reports/${name}.json`,import.meta.url),'utf8'));
}

test('the complete 120 km Aubenasson circle has public 20 cm RGB department archives',()=>{
 const coverage=report('aubenasson-imagery-coverage');
 assert.equal(coverage.radiusKm,120);
 assert.equal(coverage.outsideFranceKm2,0);
 assert.ok(coverage.nearestFrenchBoundaryKm>120);
 assert.equal(coverage.departments.length,15);
 for(const department of coverage.departments){
  assert.equal(department.pixelM,.2);
  assert.equal(department.directArchiveHeadStatus,200);
  assert.ok(department.files.length>0);
  for(const file of department.files){
   assert.ok(file.url.startsWith('https://data.geopf.fr/telechargement/download/BDORTHO/'));
  }
 }
});

test('Aubenasson overview and 25 detail tiles match the IGN download audit',()=>{
 const audit=report('aubenasson-imagery-tile-audit');
 assert.equal(audit.radiusKm,120);
 assert.equal(audit.highDetailChecks,25);
 assert.deepEqual(audit.flatTiles,[]);
 const {left,right,top,bottom}=audit.rectangle;
 assert.equal(audit.tileCount,(right-left+1)*(bottom-top+1)+25);
 const tiles=new Map(audit.tiles.map(t=>[`${t.z}/${t.x}/${t.y}`,t]));
 assert.equal(tiles.size,audit.tileCount);
 for(let x=left;x<=right;x++)for(let y=top;y<=bottom;y++){
  assert.equal(imageryUrl('aubenasson',12,x,y),`/scenery/aubenasson/imagery/12/${x}/${y}.jpg`);
  assert.ok(tiles.has(`12/${x}/${y}`));
 }
 assert.equal(audit.tiles.filter(t=>t.z===19).length,25);
 for(const [key,tile] of tiles){
  const bytes=readFileSync(new URL(`../public/scenery/aubenasson/imagery/${key}.jpg`,import.meta.url));
  assert.equal(bytes.readUInt16BE(0),0xffd8,key);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),tile.sha256,key);
 }
});

test('Wasserkuppe overview and all six native samples have complete imagery',()=>{
 const audit=report('wasserkuppe-imagery-tile-audit');
 assert.equal(audit.radiusKm,120);
 assert.equal(audit.overviewFullyMissingPixelsInsideCircle,0);
 assert.equal(audit.nativeScaleChecks.length,6);
 assert.deepEqual(audit.failed,[]);
 assert.ok(audit.overviewCount>300);
 assert.equal(audit.tiles.length,audit.overviewCount+6);
 for(const {z,x,y,bytes} of audit.tiles){
  const file=readFileSync(new URL(`../public/scenery/wasserkuppe/imagery/${z}/${x}/${y}.png`,import.meta.url));
  assert.equal(file.length,bytes);
  assert.equal(file.subarray(1,4).toString(),'PNG');
 }
});
