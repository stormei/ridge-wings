import test from 'node:test';
import assert from 'node:assert/strict';
import {showcasePath,showcaseHeading,showcaseMotionTime,tileLatitude,tileLongitude,SHOWCASE_SITE,piperTileDistance,ridgeTileDistance} from '../src/showcase/showcase-terrain.js';
test('high-resolution imagery follows the active ridge route',()=>{
 const lon=SHOWCASE_SITE.lon-4600/(111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180));
 const lat=SHOWCASE_SITE.lat+4200/111320;
 assert.equal(ridgeTileDistance(lon-.02,lon+.02,lat-.02,lat+.02),0);
 assert.ok(ridgeTileDistance(8.4,8.5,62.1,62.2)>10000);
});
test('Romsdalen imagery is selected from tile bounds along the Piper corridor',()=>{
 assert.equal(piperTileDistance(7.90,8.0,62.42,62.46),0);
 assert.ok(piperTileDistance(8.2,8.3,62.2,62.3)>10000);
});

test('showcase motion runs at one third speed without changing the path',()=>{
 assert.equal(showcaseMotionTime(90),30);
 assert.deepEqual(showcasePath(showcaseMotionTime(90)),showcasePath(30));
 assert.equal(showcaseMotionTime(0),0);
});

test('showcase route stays within the Bjorli / Romsdalen region during long playback',()=>{
 for(let t=0;t<36000;t+=13){const p=showcasePath(t);assert.ok(Math.abs(p.x)<=14600);assert.ok(Math.abs(p.z)<=14000);assert.ok(p.y>=2100&&p.y<=3000);}
 const start=showcasePath(0);assert.ok(Math.abs(SHOWCASE_SITE.lat-start.z/111320-62.322)<.005);
});
test('valley composition stays independent of sun direction with smooth travel',()=>{
 const sun={x:-1,z:-.2};
 for(let t=0;t<1800;t+=1){
  const heading=showcaseHeading(sun,t);assert.ok(heading>2.11&&heading<2.19);
  // Evening light from the west strikes the camera-facing balloon hemisphere.
  assert.ok(-Math.sin(heading)*sun.x-Math.cos(heading)*-sun.z>0);
  assert.equal(heading,showcaseHeading({x:1,z:1},t));
  const a=showcasePath(t),b=showcasePath(t+.01);
  assert.ok(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)<1);
 }
 assert.ok(showcasePath(1).x>showcasePath(0).x&&showcasePath(1).z>showcasePath(0).z);
});
test('imagery coordinates surround the Norwegian site with correct north/south orientation',()=>{
 const z=11,n=2**z,x=Math.floor((SHOWCASE_SITE.lon+180)/360*n),y=Math.floor((1-Math.asinh(Math.tan(SHOWCASE_SITE.lat*Math.PI/180))/Math.PI)/2*n);
 assert.ok(tileLatitude(y,z)>SHOWCASE_SITE.lat&&tileLatitude(y+1,z)<SHOWCASE_SITE.lat);
 assert.ok(tileLongitude(x,z)<SHOWCASE_SITE.lon&&tileLongitude(x+1,z)>SHOWCASE_SITE.lon);
});
