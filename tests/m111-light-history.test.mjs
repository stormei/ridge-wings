import assert from 'node:assert/strict';
import test from 'node:test';
import {Matrix,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {compatibleCloudLight} from '../src/rendering/babylon/cloud-resolve.js';
import {reflectionViewMatches} from '../src/rendering/babylon/lake-mirror.js';

test('daylight history tolerates continuous drift and resets after time or lighting cuts',()=>{
 const previous=new Vector4(0,1,0,1);
 assert.equal(compatibleCloudLight(previous,new Vector3(.001,1,0).normalize(),true),true);
 assert.equal(compatibleCloudLight(previous,Vector3.Up(),false),false);
 assert.equal(compatibleCloudLight(previous,new Vector3(.1,1,0).normalize(),true),false);
});

test('reflection reuse detects roll, zoom and off-axis changes even with constant forward direction',()=>{
 const previous={world:Matrix.Identity(),xScale:1,yScale:1,shiftX:0,shiftY:0};
 const current={world:Matrix.Identity(),projection:Matrix.Identity()};
 const match=()=>reflectionViewMatches(previous,current,.99996);
 assert.ok(match());
 current.world=Matrix.RotationZ(.25);
 assert.ok(!match());
 current.world=Matrix.Identity();
 for(const i of [0,5,8,9]){
  current.projection.m[i]+=.001;
  assert.ok(reflectionViewMatches(previous,current,.94,.05));
  assert.ok(!match());
  current.projection.m[i]+=.1;
  assert.ok(!reflectionViewMatches(previous,current,.94,.05));
  assert.ok(!match());
  current.projection=Matrix.Identity();
 }
});
