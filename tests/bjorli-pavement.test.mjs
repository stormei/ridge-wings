import {SceneryMap} from '../src/rendering/babylon/scenery-textures.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {groundStyle} from '../src/scenery/airfield/ground.js';
import {calibrateBjorliPavement} from '../src/scenery/bjorli/bjorli-pavement.js';

test('apron and strip select separate native wear transforms and receive scenery shadows',()=>{
 for(const apron of [true,false]){
  const wear={},material=calibrateBjorliPavement(groundStyle(),{apron,wear});
  assert.equal(material.userData.bjorliApron,apron);
  assert.equal(material.userData.bjorliPavementWear,wear);
  assert.ok(material.userData.sceneryReceiver);
 }
});

import {createBjorliRunwayMaterial} from '../src/scenery/runway-surface.js';
import {runwayPaint} from '../src/flight/runway-pavement.js';
import {weatherRunwayPaint} from '../src/scenery/bjorli/bjorli-pavement.js';

test('Bjorli rubber wear is concentrated near both ends and released with the strip',()=>{
 const material=createBjorliRunwayMaterial(12,850,8,{load:()=>new SceneryMap()});
 const mask=material.userData.bjorliPavementWear;
 const {width,height,data}=mask.image;
 assert.ok(mask.generateMipmaps);
 function mean(start,x){
  let sum=0;
  for(let j=start;j<start+170;j++)sum+=data[(j*width+x)*4];
  return sum/170;
 }
 for(const x of [107,149]){
  const middle=mean(height/2,x);
  for(const start of [300,height-470]){
   assert.ok(mean(start,x)<middle-15);
   assert.ok(mean(start,x)<mean(start,183)-15);
  }
 }
 let disposed=false;
 mask.onDisposeObservable.add(()=>{disposed=true;});
 material.dispose();
 assert.ok(disposed);
});

test('paint wears at both edges without changing runway marking geometry',()=>{
 const geometry=runwayPaint(12,850),material=groundStyle();
 const positions=geometry.attributes.position.array.slice();
 weatherRunwayPaint(geometry,material);
 assert.deepEqual(geometry.attributes.position.array,positions);
 assert.equal(geometry.attributes.uv.count,positions.length/3);
 const {width,height,data}=material.map.image;
 function opacity(x){
  let sum=0;
  for(let y=0;y<height;y++)sum+=data[(y*width+x)*4+3];
  return sum/height;
 }
 const centre=opacity(width/2);
 assert.ok(centre>110&&centre<190);
 assert.ok(opacity(0)<centre*.6&&opacity(width-1)<centre*.6);
 assert.ok(material.transparent&&!material.depthWrite);
 geometry.dispose();material.dispose();
});
