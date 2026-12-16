import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector4,Matrix4} from 'three';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {reverseProjection} from '../src/rendering/babylon/camera.js';
import {createSceneryResolve,sceneryOffsets,scenerySampleWGSL} from '../src/rendering/babylon/scenery-resolve.js';

function fixture(t){
 const dataset={},engine={isWebGPU:true,getRenderingCanvas:()=>({dataset})};
 const shaders=new Map(),targets=[];
 function material(){
  return {options:{samplers:[]},onBindObservable:{add(){}},isReady:()=>true,
   setMatrix(k,v){this[k]=v;return this;},setTexture(k,v){this[k]=v;return this;},
   setVector4(k,v){this[k]=v;return this;},dispose(){this.disposed=true;}};
 }
 function screen(name,code){
  const mesh={name,code,material:material(),dispose(){this.disposed=true;}};
  shaders.set(name,mesh);
  return mesh;
 }
 function target(name){
  let size={width:1,height:1};
  const rt={name,getRenderWidth:()=>size.width,getRenderHeight:()=>size.height,resize(s){size=s;},dispose(){this.disposed=true;}};
  targets.push(rt);
  return rt;
 }
 const source=new PerspectiveCamera(62,1.618,.035,80000);
 source.position.set(42000,1200,-10500);
 const camera={projection:Matrix.Identity(),elements:new Float64Array(16)};
 const display=material();
 const pass=createSceneryResolve({getEngine:()=>engine},{},screen,target);
 t.after(()=>{
  pass.dispose();
  for(const m of shaders.values())assert.ok(m.disposed&&m.material.disposed);
  for(const rt of targets)assert.ok(rt.disposed);
 });
 function draw(w=1650,h=1020,outW=2200,outH=1360){
  source.updateMatrixWorld();
  source.updateProjectionMatrix();
  reverseProjection(source.projectionMatrix.elements,camera.elements);
  return pass.begin(source,camera,w,h,outW,outH,display);
 }
 return {pass,shaders,dataset,camera,source,draw,display};
}

test('world TAA uses two distinct targets and an unbiased raster without altering the flight camera',t=>{
 const {pass,shaders,dataset,source,draw,camera,display}=fixture(t);
 const original=source.projectionMatrix.clone();
 const filter=shaders.get('Landscape temporal resolve').material;
 let previous,dx=0,dy=0;
 for(const [x,y] of sceneryOffsets){
  assert.ok(draw());
  assert.equal(pass.passes.length,2);
  const [history,upscale]=pass.passes;
  assert.notEqual(history,filter.lastLandscape);
  if(previous)assert.equal(previous,filter.lastLandscape);
  assert.equal(dataset.sceneryTaa,previous?'reproject':'reset');
  assert.equal(upscale.renderList[0].material.textureSampler,history);
  assert.equal(display.textureSampler,upscale);
  assert.equal(upscale.getRenderWidth(),2200);
  assert.ok(Math.abs(camera.projection.m[8]*825-x)<1e-6);
  assert.ok(Math.abs(camera.projection.m[9]*510-y)<1e-6);
  dx+=x;dy+=y;
  previous=history;
 }
 assert.deepEqual([dx,dy],[0,0]);
 assert.deepEqual(source.projectionMatrix,original);
});

test('the inverse reverse-Z transform follows a static terrain point as the pilot banks',t=>{
 const {source,draw,camera,shaders}=fixture(t);
 const point=new Vector4(42080,980,-12500,1);
 function project(){
  const e=reverseProjection(source.projectionMatrix.elements,new Float64Array(16));
  const clip=point.clone().applyMatrix4(source.matrixWorldInverse).applyMatrix4(new Matrix4().fromArray(e));
  return clip.divideScalar(clip.w);
 }
 draw();
 const previous=project();
 source.position.x+=4;
 source.rotateZ(.03);
 source.rotateY(.02);
 draw();
 const effect=shaders.get('Landscape temporal resolve').material;
 assert.equal(effect.rangeParams.z,1);
 const clip=project();
 const metres=camera.elements[14]/(clip.z+camera.elements[10]);
 assert.ok(Math.abs(metres+point.clone().applyMatrix4(source.matrixWorldInverse).z)<1e-4);
 clip.applyMatrix4(new Matrix4().fromArray(effect.reprojection.m));
 clip.divideScalar(clip.w);
 assert.ok(Math.abs(clip.x-previous.x)<1e-5&&Math.abs(clip.y-previous.y)<1e-5);
});

test('camera cuts, scale switches and hidden frames reset history, native scenery bypasses FSR',t=>{
 const {pass,source,draw,dataset,display,shaders}=fixture(t);
 draw();draw();
 assert.equal(dataset.sceneryTaa,'reproject');
 source.position.x+=120;draw();
 assert.equal(dataset.sceneryTaa,'reset');
 source.rotateY(1);draw();
 assert.equal(dataset.sceneryTaa,'reset');
 assert.equal(draw(1100,680,1100,680),false);
 assert.equal(dataset.sceneryTaa,'reset');
 assert.equal(display.con.x,0);
 assert.equal(pass.passes.length,1);
 pass.reset();
 draw(1100,680,1100,680);
 assert.equal(dataset.sceneryTaa,'reset');
 draw();
 const easu=shaders.get('Landscape FSR 1 EASU');
 assert.equal(display.textureSampler,pass.passes[1]);
 assert.equal(easu.material.con0.x,.75);
 assert.equal(easu.material.con0.z,-.125);
 assert.match(easu.code,/FsrEasuF\(&pix/);
 assert.match(easu.code,/textureLoad\(textureSampler,src,0\).a<0/);
 assert.equal(shaders.get('Landscape temporal resolve').material.rangeParams.w,1);
 assert.match(scenerySampleWGSL,/fn FsrRcasF/);
 assert.match(scenerySampleWGSL,/FsrRcasF\(&r,&g,&b/);
 assert.doesNotMatch(scenerySampleWGSL,/@fragment/);
});
