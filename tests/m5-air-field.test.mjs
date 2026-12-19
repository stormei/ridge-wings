import test from 'node:test';
import assert from 'node:assert/strict';
import {regionalWinds,interpolateLayer} from '../src/atmosphere/atmosphere-profile.js';
import {weatherProfileAt} from '../src/atmosphere/weather-import.js';

// NOAA IGRA 2. Station, latitude, longitude and three consecutive reports
// beginning 2026-01-04 00 UTC, 12 h apart. Each row records height MSL,
// wind from degrees and m/s at 850, 700 and 500 hPa. See docs/m5-air.md.
const reports=[
 [1241,63.7045,9.6105,[
  [1291,110,15,2750,60,11,5110,75,3],
  [1312,140,18,2768,120,13,5130,180,6],
  [1339,165,13,2799,165,11,5160,215,5]]],
 [1415,58.8725,5.6645,[
  [1269,341,8.6,2727,345,10.5,5107,358,5.3],
  [1287,317,3.7,2746,331,9.6,5124,321,12.9],
  [1324,345,7.5,2779,304,9,5148,289,12.3]]],
 [1400,56.5422,3.2236,[
  [1370,340,6,2839,320,13,5230,305,13],
  [1372,310,7,2846,290,4,5240,305,8],
  [1373,15,4,2851,345,4,5240,330,3]]],
 [1010,69.3073,16.1312,[
  [1301,89,8.5,2747,89,11.1,5095,255,1.3],
  [1327,37,12.5,2784,31,9.5,5141,36,9.6],
  [1328,1,12.2,2775,4,7.1,5123,6,7.8]]]
];
function layers(report){
 return [850,700,500].map((pressure,i)=>{
  const [height,from,speed]=report.slice(i*3);
  const angle=from*Math.PI/180;
  return {pressure,height,x:-Math.sin(angle)*speed,z:Math.cos(angle)*speed};
 });
}
function loss(layers,observed){
 const x=interpolateLayer(layers,observed.height,'x');
 const z=interpolateLayer(layers,observed.height,'z');
 return (x-observed.x)**2+(z-observed.z)**2;
}
function snapshot(rows,sparse){
 const timeline=rows.map((row,i)=>({
  timestamp:Date.UTC(2026,0,4,12*i),
  profile:{windLayers:layers(row).slice(0,sparse?1:3)}
 }));
 return {...timeline[0],timeline};
}

test('simultaneous Norwegian wind field and midpoint holdout at actual observed heights',t=>{
 let spatial=0,temporal=0;
 for(const [id,lat,lon,rows] of reports){
  const regions=reports.filter(([other])=>other!==id).map(([,a,b,r])=>({
   x:(b-lon)*111320*Math.cos((a+lat)*Math.PI/360),z:(lat-a)*111320,
   snapshot:snapshot(r,false)
  }));
  const sparse={...snapshot(rows,true),regions};
  for(let i=0;i<3;i++){
   const {windLayers}=weatherProfileAt(sparse,i*43200);
   const measured=layers(rows[i]);
   assert.deepEqual(windLayers[0],measured[0]);
   for(const p of measured.slice(1))spatial+=loss(windLayers,p);
  }
  // Exercise interpolation between two supplied reports by omitting
  // midday in every column. The production decoder rejects 12 h gaps.
  for(const column of [sparse,...regions.map(p=>p.snapshot)])column.timeline.splice(1,1);
  const {windLayers}=weatherProfileAt(sparse,43200);
  for(const p of layers(rows[1]).slice(1))temporal+=loss(windLayers,p);
 }
 t.diagnostic('24 upper vectors, spatial RMSE '+Math.sqrt(spatial/24)+' m/s');
 t.diagnostic('8 withheld midday upper vectors, space/time RMSE '+Math.sqrt(temporal/8)+' m/s');
 assert.ok(Math.abs(Math.sqrt(spatial/24)-6.604039)<1e-6);
 assert.ok(Math.abs(Math.sqrt(temporal/8)-5.323355)<1e-6);
});

test('equidistant donors transfer shear symmetrically, independent of arrival order',()=>{
 const local=[{pressure:850,height:1500,x:2,z:3}];
 const donor=(x,v)=>({x,z:0,windLayers:[
  {pressure:850,height:1510,x:0,z:5},
  {pressure:700,height:3000,x:v,z:10}
 ]});
 const west=donor(-25000,-6),east=donor(25000,6);
 for(const regions of [[west,east],[east,west]]){
  const result=regionalWinds({windLayers:local,regions});
  assert.ok(Math.abs(result.windLayers[1].x-1)<1e-10);
  assert.equal(result.windLayers[1].z,9);
  assert.equal(result.windLayers[0],local[0]);
 }
 assert.equal(local.length,1);
});

test('a nearby 500 hPa wind leaves room for a farther 700 hPa report and its time knots',()=>{
 const local=[{pressure:850,height:1400,x:1,z:0}];
 const close={x:25000,z:0,windLayers:[...local,{pressure:500,height:5100,x:6,z:0}]};
 const far={x:50000,z:0,windLayers:[...local,
  {pressure:700,height:2700,x:3,z:1},{pressure:700,height:2703,x:4,z:2},
  {pressure:500,height:5120,x:11,z:0}]};
 const {windLayers}=regionalWinds({windLayers:local,regions:[far,close]});
 assert.deepEqual(windLayers.map(p=>p.height),[1400,2700,2703,5100]);
 assert.ok(Math.abs(windLayers[1].x-3)<1e-10);
 assert.ok(Math.abs(windLayers[2].x-4)<1e-10);
 assert.ok(Math.abs(windLayers[3].x-7)<1e-10);
});
