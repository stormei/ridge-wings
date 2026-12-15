import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {imageryUrl} from '../src/scenery/swiss-scenery.js';
import {validWasserkuppeTile} from '../src/server/wasserkuppe-imagery-server.js';
import {CONDITION_SITES} from '../src/atmosphere/soaring-condition-data.js';
import {flightStartConfig} from '../src/flight/flight-start.js';
test('Wasserkuppe uses bounded public German imagery and local flight settings',()=>{
 assert.equal(imageryUrl('wasserkuppe',19,276640,176673),'/api/wasserkuppe-imagery/19/276640/176673.png');
 assert.deepEqual(CONDITION_SITES.wasserkuppe,[50.498772,9.954028,902,'Europe/Berlin']);
 assert.equal(flightStartConfig('wasserkuppe').headingDeg,60);
 assert.ok(validWasserkuppeTile(11,1080,690));
 for(const t of [[19,1,1],[20,1,1],[11,-1,690],[11,1080.5,690]])assert.equal(validWasserkuppeTile(...t),false);
});
test('Wasserkuppe is selectable and preserves photographic colours',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(read('index.html'),/data-destination="wasserkuppe"/);
 assert.match(read('src/app/bootstrap.js'),/'wasserkuppe'/);
 assert.match(read('src/app/game.js'),/naturalPhotoTerrain=\['aubenasson','wasserkuppe'\]/);
 assert.match(read('src/app/game.js'),/photographicTerrain=naturalPhotoTerrain\?createPhotographicTerrain/);
});

test('Wasserkuppe admits the 120 km overview and native detail tiles for all six WMS sources',()=>{
 // Bounding rectangle of the z11 circle in wasserkuppe-imagery.py, including
 // padding. Every tile must pass the server bounds check before a cache read.
 function checkRoute(z,x,y){
  assert.ok(validWasserkuppeTile(z,x,y),`Rejected ${z}/${x}/${y}`);
  assert.equal(imageryUrl('wasserkuppe',z,x,y),`/api/wasserkuppe-imagery/${z}/${x}/${y}.png`);
 }
 for(let x=1071;x<=1090;x++)for(let y=680;y<=699;y++)checkRoute(11,x,y);

 // Representative z19 tiles from the state intersections in the WMS audit.
 const samples=[
  ['he','he_dop20_rgb',275479,176527],['th','th_dop',277870,175810],
  ['nw','nw_dop_rgb',274792,175122],['by','by_dop20c',277059,177820],
  ['ni','ni_dop20',276473,174505],['bw','IMAGES_DOP_20_RGB',276068,178700],
 ];
 assert.equal(new Set(samples.map(([code])=>code)).size,6);
 for(const [code,layer,x,y] of samples){
  const xml=readFileSync(new URL(`../source-data/wasserkuppe/${code}-capabilities.xml`,import.meta.url),'utf8');
  assert.ok(xml.includes(`<Name>${layer}</Name>`),layer);
  assert.match(xml,/EPSG:3857/);
  assert.match(xml,/image\/png/);
  checkRoute(19,x,y);
 }
});
