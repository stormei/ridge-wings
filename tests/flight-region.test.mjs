import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {flightWaterRegion} from '../src/scenery/water/flight-region.js';
import {observerAt,regionWeight} from '../src/scenery/terrain/flight-geography.js';
import {daylightLightingTrial} from '../src/rendering/daylight-lighting-trial.js';
import {skyPalette} from '../src/rendering/clouds/sky-colour.js';

const origin={lat:62.745594,lon:7.267617,elevationM:3};
const site={lat:62.235,lon:8.245278,elevationM:583,waterElevationM:611,
 waterPolygons:[{outer:[[0,0],[100,0],[100,100],[0,100]],holes:[[[25,25],[75,25],[75,75],[25,75]]]}]};
const region=flightWaterRegion(origin,site);
const {frame:f}=region;
const world=(x,z)=>({x:f.x+f.sx*x,z:f.z+z,y:680});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);

test('observer and lighting weights follow the aircraft in the departure projection',()=>{
 const observer=observerAt(origin,f.x,f.z);
 close(observer.lat,site.lat);close(observer.lon,site.lon);
 assert.equal(regionWeight(observer,site,10000,10000),1);
 assert.equal(regionWeight(origin,site,10000,10000),0);
 close(regionWeight({...site,lat:site.lat+15000/111320},site,10000,10000),.5);
 const sun=g=>daylightLightingTrial(skyPalette(.8),g).sun;
 close(sun(.5),(sun(0)+sun(1))/2);
});
test('regional lake, island, water datum and terrain samples share a coordinate frame',()=>{
 const scene=new Group();
 let args,prediction,eye,disposed=false;
 const water=region.mount({scene,rings:[],coast:{isSea:(x,z)=>x>f.x&&z>f.z},sampleHeight:()=>608},options=>{
  args=options;
  return {level:()=>null,predict:p=>prediction=p,update:p=>eye=p,footprint:b=>b,dispose(){disposed=true;}};
 });
 const a=world(15,15),i=world(50,50);
 assert.equal(water.level(a.x,a.z),611);
 assert.equal(water.level(i.x,i.z),null);
 close(water.mirrorLevel(a.x,a.z),608.04);
 assert.equal(water.mirrorLevel(i.x,i.z),null);
 assert.equal(region.waterSite.elevationM,3);
 assert.equal(args.sampleHeight(15,15),28);
 assert.equal(args.origin,583);
 assert.ok(args.coast.isSea(15,15));
 assert.equal(scene.children[0].position.y,580);
 water.predict({...a,vx:20*f.sx,vz:5});
 close(prediction.x,15);close(prediction.vx,20);close(prediction.vz,5);
 water.update(i,7);
 close(eye.y,100);close(eye.x,50);close(eye.z,50);
 close(water.footprint({minX:a.x,maxX:i.x,minZ:a.z,maxZ:i.z}).maxX,50);
 water.dispose();assert.ok(disposed);assert.equal(scene.children.length,0);
});
