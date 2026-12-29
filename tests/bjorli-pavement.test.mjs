import test from 'node:test';import assert from 'node:assert/strict';
import {MeshStandardMaterial,ShaderLib} from 'three';import {calibrateBjorliPavement} from '../src/scenery/bjorli/bjorli-pavement.js';
test('worn apron is lighter than runway and keeps texture variation bounded',()=>{
 const compile=apron=>{const m=calibrateBjorliPavement(new MeshStandardMaterial(),{apron}),s={uniforms:{},fragmentShader:ShaderLib.standard.fragmentShader};m.onBeforeCompile(s);return s;};
 const a=compile(true),r=compile(false);
 assert.ok(a.uniforms.bjorliPavementAlbedo.value.r>r.uniforms.bjorliPavementAlbedo.value.r);
 assert.ok(a.uniforms.bjorliPavementAlbedo.value.r>.3);
 assert.match(a.fragmentShader,/aggregate=clamp/);assert.match(a.fragmentShader,/bjorliPavementAlbedo\*aggregate/);
});

import {Texture} from 'three';
import {createBjorliRunwayMaterial} from '../src/scenery/runway-surface.js';
import {runwayPaint} from '../src/flight/runway-pavement.js';
import {weatherRunwayPaint} from '../src/scenery/bjorli/bjorli-pavement.js';

test('Bjorli rubber wear is concentrated near both ends and released with the strip',()=>{
 const material=createBjorliRunwayMaterial(12,850,8,{load:()=>new Texture()});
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
 mask.addEventListener('dispose',()=>{disposed=true;});
 material.dispose();
 assert.ok(disposed);
});

test('paint wears at both edges without changing runway marking geometry',()=>{
 const geometry=runwayPaint(12,850),material=new MeshStandardMaterial();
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
