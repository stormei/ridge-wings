import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {airfieldSample,largeAirfieldMaps,approachingView} from '../src/rendering/babylon/airfield-sample.js';
import * as sample from './fixtures/render-source.mjs';
import {boxOverlapsFace} from '../src/rendering/babylon/as33-pass.js';

test('distant airfield parts only skip gaps between landscape pixel centres, including jitter',()=>{
 const camera=new PilotCamera(45,1,.1,30000);
 const e=camera.projectionMatrix.elements.slice();
 const target={activeCamera:{elements:e},samples:1,getRenderWidth:()=>1000,getRenderHeight:()=>1000};
 const object=sample.part(sample.box(.2,.1,.3),sample.surface());
 object.position.set(0,0,-3000);
 object.updateMatrixWorld();
 assert.equal(airfieldSample(object,camera,target),false);
 e[8]=.001;
 assert.equal(airfieldSample(object,camera,target),false);
 e[9]=-.001;
 assert.equal(airfieldSample(object,camera,target),true);
 e[8]=e[9]=0;
 target.samples=4;
 assert.equal(airfieldSample(object,camera,target),true);
 target.samples=1;
 object.position.z=-120;
 object.updateMatrixWorld();
 assert.equal(airfieldSample(object,camera,target),true);
 object.position.z=-3000;
 object.updateMatrixWorld();
 object.geometry.attributes.position.needsUpdate=true;
 assert.equal(airfieldSample(object,camera,target),true);
});

test('projected airfield bounds keep every pixel centre in a transformed box footprint',()=>{
 const camera=new PilotCamera(47,1467/907,.1,30000);
 const e=camera.projectionMatrix.elements.slice();
 const target={activeCamera:{elements:e},samples:1,getRenderWidth:()=>1467,getRenderHeight:()=>907};
 const object=sample.part(sample.box(.8,.6,.5),sample.surface());
 const point=new Vector3();
 camera.position.set(2000,930,2700);sample.xyz(camera,.23,-.14,.92);
 camera.updateMatrixWorld();
 let skipped=0;
 for(let k=0;k<1000;k++){
  e[8]=(k%4-1.5)*.5/1467;e[9]=((k*3)%4-1.5)*.5/907;
  object.scale.set(.7+k%3,1,1.5);
  sample.xyz(object,k*.23,k*.7,k*.31);
  Vector3.TransformCoordinatesFromFloatsToRef(Math.sin(k)*700,Math.cos(k*.45)*420,-1100-k*3,camera.world,object.position);
  object.updateMatrixWorld();
  if(airfieldSample(object,camera,target))continue;
  skipped++;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  const position=object.geometry.attributes.position;
  for(let i=0;i<position.count;i++){
   Vector3.TransformCoordinatesToRef(Vector3.FromArray(position.array,i*3),object.node.getWorldMatrix().multiply(camera.view).multiply(camera.projection),point);
   const x=(1+point.x-e[8])*1467/2,y=(1+point.y-e[9])*907/2;
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  assert.ok(Math.ceil(left-.5)>right-.5||Math.ceil(top-.5)>bottom-.5);
 }
 assert.ok(skipped>200);
});

test('preparation picks one small carrier per large image and leaves the source untouched',()=>{
 const image={width:8192,height:4096};
 const mesh=(image,segments)=>sample.part(sample.grid(1,segments),sample.surface({map:{image}}));
 const large=mesh(image,4),small=mesh(image,1),other=mesh({...image},2),skip=mesh({width:1024,height:1024},1);
 assert.deepEqual(largeAirfieldMaps([large,other,skip,small]),[small,other]);
 assert.equal(small.material.map.image,image);
 assert.ok(small.geometry.boundingSphere);
 assert.ok(large.visible&&small.visible&&other.visible&&skip.visible);
});

test('the cabin probe keeps all faces at a seam and rejects a long rail on the far side',()=>{
 const p=new Vector3(2,3,4);
 const box=(lo,hi)=>({minimumWorld:p.clone().add(new Vector3(...lo)),maximumWorld:p.clone().add(new Vector3(...hi))});
 const rail=box([-.3,-.1,-2],[-.2,.1,2]);
 assert.equal(boxOverlapsFace(0,p,rail),false);
 for(const i of [1,4,5])assert.equal(boxOverlapsFace(i,p,rail),true);
 for(const i of [0,1,2,3,4,5])assert.ok(boxOverlapsFace(i,p,box([-.1,-.1,-.1],[.1,.1,.1])));
 for(const i of [0,2,5])assert.ok(boxOverlapsFace(i,p,box([.1,-.1,.1],[.1,-.1,.1])));
});

test('preparation stays outside the visible edge and sleeps behind the pilot',()=>{
 const camera=new PilotCamera(90,1,.1,10000);
 const frustum=sample.frustum(camera.projection);
 const at=(x,z)=>approachingView({center:new Vector3(x,0,z),radius:4},frustum,camera.position);
 assert.equal(at(0,2000),false);
 assert.equal(at(0,-2000),false);
 assert.equal(at(2010,-2000),false);
 assert.equal(at(2300,-2000),true);
 assert.equal(at(4000,-20),false);
});
