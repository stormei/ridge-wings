import assert from 'node:assert/strict';
import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createSceneryShadows,sceneryShadowWGSL} from '../src/rendering/babylon/scenery-shadows.js';

test('four bilinear near-shadow comparisons preserve energy, centre and variance at every texel phase',()=>{
 assert.equal(sceneryShadowWGSL.match(/textureSampleCompareLevel\(sceneryNearDepth/g).length,4);
 assert.ok(sceneryShadowWGSL.includes('let lo=(base-first/left)/1024.'));
 assert.ok(sceneryShadowWGSL.includes('let hi=(base+1.+last/right)/1024.'));
 for(let i=0;i<=256;i++){
  const t=i/256;
  const first=(1-t)**3/6,last=t**3/6;
  const left=first+(4+t*t*(3*t-6))/6,right=1-left;
  const lo=-first/left,hi=1+last/right;
  const weights=[-lo*left,(1+lo)*left,(2-hi)*right,(hi-1)*right];
  assert.ok(weights.every(x=>x>=0&&x<=1));
  const moment=order=>weights.reduce((sum,w,j)=>sum+w*(j-1-t)**order,0);
  assert.ok(Math.abs(moment(0)-1)<1e-12);
  assert.ok(Math.abs(moment(1))<1e-12);
  assert.ok(Math.abs(moment(2)-1/3)<1e-12);
 }
});

test('changing growth and density refreshes stationary shadows even with an unchanged forest upload',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 engine.createDepthStencilTexture=()=>({dispose(){}});
 const shadows=createSceneryShadows(scene,{dataset:{}});
 t.after(()=>{shadows.dispose();engine.dispose();});
 let now=0;
 t.mock.method(performance,'now',()=>now);
 const values={growth:{value:1},density:{value:1}};
 const data={array:new Float32Array([1,2,3,10,2,.5,1,1,0,0,0,.75,0]),version:1,stride:13};
 const page={geometry:{id:1,instanceCount:1,attributes:{baseHeight:{data}}},material:{uniforms:values}};
 const camera={position:Vector3.Zero()},direction=new Vector3(0,-1,0);
 const update=()=>shadows.update({children:[]},camera,direction,{shadowPages:()=>[page]});
 const {near,far}=scene.sceneryShadows;
 update();
 const first=near.target.renderList[0],farProjection=far.projection;
 assert.equal(first.getVerticesData('position')[4],12);
 values.growth.value=1.5;
 now=100;update();
 assert.equal(near.target.renderList[0],first);
 now=500;update();
 assert.ok(first.isDisposed());
 const second=near.target.renderList[0];
 assert.equal(second.getVerticesData('position')[4],17);
 now=1000;update();
 assert.equal(near.target.renderList[0],second);
 values.density.value=.5;
 now=1500;update();
 assert.equal(near.target.renderList.length,0);
 assert.ok(second.isDisposed());
 assert.equal(scene.sceneryShadows.power,0);
 values.density.value=1;
 now=2000;update();
 assert.equal(near.target.renderList.length,1);
 assert.equal(far.projection,farProjection);
});
