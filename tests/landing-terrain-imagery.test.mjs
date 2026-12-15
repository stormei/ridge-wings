import test from 'node:test';
import assert from 'node:assert/strict';
import {landingImageryLayout,summitImageryLayout} from '../src/scenery/terrain/landing-terrain-imagery.js';
import {SHOWCASE_SITE} from '../src/showcase/showcase-terrain.js';
import {ACTION_AIRFIELD} from '../src/showcase/showcase-action.js';

test('landing imagery covers the entire runway and a separate foreground slope at zoom 18',()=>{
 const [overview,airfield,slope]=landingImageryLayout(SHOWCASE_SITE,4096);
 const east=(ACTION_AIRFIELD.lon-SHOWCASE_SITE.lon)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180);
 const south=(SHOWCASE_SITE.lat-ACTION_AIRFIELD.lat)*111320;
 for(const along of [-425,425]){
  const x=east+along*Math.sin(ACTION_AIRFIELD.heading),z=south-along*Math.cos(ACTION_AIRFIELD.heading);
  for(const {bounds:b} of [overview,airfield])assert.ok(x>b.x&&x<b.x+b.z&&z>b.y&&z<b.y+b.w);
 }
 assert.equal(airfield.zoom,18);assert.equal(slope.zoom,18);
 assert.ok(Math.hypot(airfield.bounds.x-slope.bounds.x,airfield.bounds.y-slope.bounds.y)>1500);
 assert.ok(airfield.bounds.z/(airfield.side*256)<.30);
 assert.ok(landingImageryLayout(SHOWCASE_SITE,2048).every(layer=>layer.side*256<=2048));
});

test('the summit pass resolves the north face across both photographic footprints',()=>{
 const lat=62.4913,lon=7.7859;
 const [slope,crown]=summitImageryLayout(SHOWCASE_SITE,4096,lat,lon);
 const summitZ=(SHOWCASE_SITE.lat-lat)*111320;
 assert.equal(crown.zoom,18);
 assert.equal(slope.zoom,17);
 assert.ok(crown.bounds.y<summitZ-650 && crown.bounds.y+crown.bounds.w>summitZ);
 assert.ok(slope.bounds.y<summitZ-1300 && slope.bounds.y+slope.bounds.w>summitZ);
 assert.ok(summitImageryLayout(SHOWCASE_SITE,2048,lat,lon).every(layer=>layer.side*256<=2048));
});
