import test from 'node:test';
import assert from 'node:assert/strict';
import {imageryUrl,moldeImageryTile,terrainTile,decodeTerrain,sampleTerrain} from '../src/scenery/swiss-scenery.js';
test('Swiss imagery uses XYZ while other locations retain Esri row/column ordering',()=>{
 assert.match(imageryUrl('schanis',20,4,5),/3857\/20\/4\/5.jpeg$/);
 assert.match(imageryUrl('bjorli',20,4,5),/tile\/20\/5\/4$/);
});
test('missing Molde imagery uses the geographically matching parent crop',async()=>{
 const image={width:256,height:256}, requests=[];
 const tile=await moldeImageryTile(async url=>{
  requests.push(url);
  if(requests.length<=2)throw Object.assign(new Error('Missing'),{status:404});
  return image;
 },19,272731,143901);
 assert.deepEqual(requests.map(url=>url.split('/tile/')[1]),[
  '19/143901/272731?blankTile=false',
  '18/71950/136365?blankTile=false',
  '17/35975/68182?blankTile=false',
 ]);
 assert.deepEqual(tile,{image,column:3,row:1,scale:4});
});
test('Molde imagery propagates outages without requesting parent tiles',async()=>{
 const outage=Object.assign(new Error('Service unavailable'),{status:503});
 let attempts=0;
 await assert.rejects(moldeImageryTile(async()=>{attempts++;throw outage;},19,272731,143901),outage);
 assert.equal(attempts,1);
});
test('Swiss geodetic tiles have south-up TMS indexing',()=>{
 assert.deepEqual(terrainTile(0,0,0),{x:1,y:0,span:180});
 const p=terrainTile(47.1717,9.03944,12);assert.equal(p.x,4301);assert.equal(p.y,3121);
});
test('quantized triangle decoder preserves height gradient and tile boundaries',()=>{
 const buffer=new ArrayBuffer(132),d=new DataView(buffer);d.setFloat32(24,100,true);d.setFloat32(28,200,true);d.setUint32(88,4,true);
 const zig=n=>(n<<1)^(n>>31);let o=92;
 for(const values of [[0,32767,0,32767],[0,0,32767,32767],[0,32767,0,32767]]){let prev=0;for(const v of values){d.setUint16(o,zig(v-prev),true);o+=2;prev=v;}}
 d.setUint32(o,2,true);o+=4;for(const i of [0,0,0,2,0,2]){d.setUint16(o,i,true);o+=2;}
 const tile=decodeTerrain(buffer,9);assert.equal(tile.grid.filter(Number.isNaN).length,0);
 assert.equal(sampleTerrain(tile,0,0),100);assert.equal(sampleTerrain(tile,1,1),200);assert.equal(sampleTerrain(tile,.5,.3),150);
 assert.throws(()=>decodeTerrain(new ArrayBuffer(20)),/Truncated/);
});
