import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionCamera} from '../src/rendering/babylon/inspection.js';
import {FlightProjection} from '../src/ui/flight-projection.js';
const project=(camera,p)=>new FlightProjection().sync(camera).project(p,new Vector3());
import test from 'node:test';
import assert from 'node:assert/strict';
import {frameRidgeCredits} from '../src/showcase/showcase-credits.js';
import {creditScrollOffset,creditFrame} from '../src/showcase/showcase-credits.js';
import {creditChapterIndex,creditHeadingOffset,creditShot} from '../src/showcase/showcase-credits.js';
test('third credits reuse opening chapter with a modest westward camera turn',()=>{
 assert.equal(creditChapterIndex(3),0);
 assert.ok(Math.abs(creditHeadingOffset(3)-12*Math.PI/180)<1e-10);
});
test('first credits stay unchanged and second reuse third showcase shot',()=>{
 assert.equal(creditChapterIndex(1),5);assert.equal(creditChapterIndex(2),1);
 assert.equal(creditHeadingOffset(1),0);assert.equal(creditHeadingOffset(2),0);
});
test('ridge credits stretch the shot without extending its flight corridor',()=>{
 assert.deepEqual(creditShot(2,60,120),{index:1,local:15,duration:30,fade:0});
 assert.equal(creditShot(2,120,120).local,30);
 assert.equal(creditShot(1,60,120).local,60);
 assert.equal(creditShot(3,60,120).local,60);
});
test('ridge credits frame aircraft lower-right from above at multiple aspect ratios',()=>{
 for(const aspect of [1,16/9,21/9]){
  const camera=new InspectionCamera(50,aspect,1,1000),plane=new Vector3();
  camera.position.set(8,6,25);camera.lookAt(plane);
  frameRidgeCredits(camera,plane);camera.updateMatrixWorld();
  const projected=project(camera,plane);
  assert.ok(projected.x>.2&&projected.x<.75);
  assert.ok(projected.y<0&&projected.y>-.65);
  assert.ok(camera.position.y>plane.y);
 }
});
test('scroll moves continuously upward and clears before the final title',()=>{
 const d=120,h=600,content=1900;
 assert.equal(creditScrollOffset(0,d,h,content),h);
 assert.ok(creditScrollOffset(60,d,h,content)<creditScrollOffset(59,d,h,content));
 assert.equal(creditScrollOffset(d-8,d,h,content),-content);
 assert.equal(creditFrame(d-8,d).finalOpacity,0);
 assert.equal(creditScrollOffset(d+30,d,h,content),-content);
});
