import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Matrix as PoseMatrix} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {selectWater} from '../src/rendering/babylon/lake-mirror.js';
import {createImageryAvailability} from '../src/scenery/terrain/imagery-availability.js';
import {imageryUrl,moldeImageryTile} from '../src/scenery/swiss-scenery.js';

const tile=(x,y,z=19)=>imageryUrl('molde',z,x,y)+'?blankTile=false';
const response=change=>({ok:true,json:async()=>{
 const mask={valid:true,location:{width:16,height:16,left:160,top:32},data:Array(256).fill(1)};
 mask.data[35]=0;
 change?.(mask);
 return mask;
}});

test('aligned tilemap shares simultaneous requests, preserves native tiles and parent quadrants',async()=>{
 const requests=[];
 const a=createImageryAvailability(async path=>{requests.push(path);return response();});
 assert.deepEqual(await Promise.all([a.missing(tile(163,34)),a.missing(tile(162,35)),a.missing(tile(163,34,18))]),[true,false,false]);
 assert.equal(requests.length,1);
 assert.match(requests[0],/tilemap\/19\/32\/160\/16\/16\?f=json$/);
 const result=await moldeImageryTile(async url=>{
  if(await a.missing(url))throw Object.assign(Error(),{status:404});
  return url;
 },19,163,34);
 assert.deepEqual(result,{image:tile(81,17,18),column:1,row:0,scale:2});
});

test('unknown coverage always attempts imagery and the block directory stays bounded',async()=>{
 for(const request of [()=>{throw Error();},()=>({ok:false}),()=>response(m=>m.valid=false),
   ()=>response(m=>m.location.left++),()=>response(m=>m.data.pop()),()=>response(m=>m.data[35]=null)]){
  assert.equal(await createImageryAvailability(request).missing(tile(163,34)),false);
 }
 const a=createImageryAvailability(()=>response());
 for(let i=0;i<65;i++)await a.missing(tile(163+16*i,34));
 await a.missing(tile(163,34));
 assert.equal(a.stats.blocks,66);
});

test('reflection screening retains every visible column through steep turns, banks and off-axis projections',()=>{
 const camera=new PilotCamera(65,1.6,.1,80000);
 const point=new Vector3(),clip=PoseMatrix.Identity();
 let tested=0,queries=0,visible=0;
 for(let i=0;i<60;i++){
  camera.position.set(70000,10+i*22,-51000);
  sample.Quaternion.RotationYawPitchRollToRef(i*.7,Math.sin(i)*1.5,i*.43,camera.quaternion);
  sample.viewOffset(camera,1600,900,i%3*100,i%4*50,1200,720);
  camera.updateMatrixWorld();
  camera.view.multiplyToRef(camera.projection,clip);
  const sampled=new Set();
  selectWater(camera,(x,z)=>{sampled.add(x+','+z);return null;});
  queries+=sampled.size;
  for(let r=12;r<3800;r*=1.36)for(let j=0;j<48;j++){
   const a=j*Math.PI/24,x=camera.position.x+r*Math.sin(a),z=camera.position.z+r*Math.cos(a);
   tested++;
   for(const h of [.35,1,50,500,1500,4800]){
    Vector3.TransformCoordinatesFromFloatsToRef(x,camera.position.y-h,z,clip,point);
    if(Math.abs(point.x)>1.08||Math.abs(point.y)>1.08||Math.abs(point.z)>1)continue;
    visible++;
    assert.ok(sampled.has(x+','+z));
   }
  }
 }
 assert.ok(visible>1000&&queries<tested*.75);
 console.log({tested,queries,visible});
});
