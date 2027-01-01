import {Matrix as PoseMatrix} from '@babylonjs/core/Maths/math.vector.js';
import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {FlightView,reverseProjection} from '../src/rendering/babylon/camera.js';
import {bindHorizon,horizonWGSL} from '../src/rendering/babylon/horizon.js';
import {createSceneryResolve,sceneryOffsets,scenerySampleWGSL,sceneryResolveShader} from '../src/rendering/babylon/scenery-resolve.js';

function fixture(t){
 const native=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>native.dispose());
 const view=new FlightView();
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
 const source=new PilotCamera(62,1.618,.035,80000);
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
  return pass.begin(view.sync(source),camera,w,h,outW,outH,display);
 }
 return {pass,shaders,dataset,camera,source,draw,display};
}

test('world TAA uses two distinct targets and an unbiased raster without altering the flight camera',t=>{
 const {pass,shaders,dataset,source,draw,camera,display}=fixture(t);
 const original=source.projection.clone();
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
 assert.deepEqual(source.projection.m,original.m);
});

test('parked scenery holds the centred raster and resumes sampling without losing history',t=>{
 const {source,camera,draw,dataset}=fixture(t);
 for(const scale of [0,0,0,0,.5,1]){
  source.userData.sceneryJitterScale=scale;
  draw();
  assert.ok(Math.abs(Math.hypot(camera.projection.m[8]*825,camera.projection.m[9]*510)
   -scale*Math.hypot(.375,.125))<1e-6);
  assert.ok(Math.abs(camera.sceneryJitter.x-camera.elements[8])<1e-9);
  assert.ok(Math.abs(camera.sceneryJitter.y-camera.elements[9])<1e-9);
 }
 assert.equal(dataset.sceneryTaa,'reproject');
});

test('the horizon cancels only landscape jitter, including on off-axis views and camera switches',t=>{
 const {source,camera,draw,shaders}=fixture(t);
 sample.viewOffset(source,1920,1080,80,30,1600,900);
 const scene={activeCamera:camera};
 let bind,shift;
 bindHorizon({
  options:{uniforms:[]},getScene:()=>scene,onBindObservable:{add(fn){bind=fn;}},
  getEffect:()=>({setFloat2(name,x,y){assert.equal(name,'sceneryJitter');shift=[x,y];}})
 });
 assert.match(horizonWGSL,/uniforms.sceneryJitter\*\(ridgeDepth\*centreWeight\),0\.,0\./);
 const [,start,end]=horizonWGSL.match(/smoothstep\(([\d.]+),([\d.]+),ridgeDepth\)/);
 assert.ok(+start>=4000&&+end>+start&&+end<=10000);
 for(const [x,y] of sceneryOffsets){
  draw(1440,900,1440,900);
  bind();
  assert.deepEqual(shift,[2*x/1440,2*y/900]);
  for(const i of [0,1]){
   const projected=-camera.elements[8+i],centred=-source.projectionMatrix.elements[8+i];
   assert.ok(Math.abs(projected+shift[i]-centred)<1e-12);
  }
 }
 scene.activeCamera={};
 bind();
 assert.deepEqual(shift,[0,0]);
 scene.activeCamera=camera;
 shaders.get('Landscape temporal resolve').material.isReady=()=>false;
 draw();
 bind();
 assert.deepEqual(shift,[0,0]);
});

test('the inverse reverse-Z transform follows a static terrain point as the pilot banks',t=>{
 const {source,draw,camera,shaders}=fixture(t);
 const point=new Vector4(42080,980,-12500,1);
 function project(){
  const e=reverseProjection(source.projectionMatrix.elements,new Float64Array(16));
  const clip=Vector4.TransformCoordinates(point,source.view.multiply(PoseMatrix.FromArray(e)));
  return clip.scaleInPlace(1/clip.w);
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
 assert.ok(Math.abs(metres+Vector4.TransformCoordinates(point,source.view).z)<1e-4);
 clip.copyFrom(Vector4.TransformCoordinates(clip,PoseMatrix.FromArray(effect.reprojection.m)));
 clip.scaleInPlace(1/clip.w);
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

test('Cinematic resolves the skyline within the TAA pass without mixing cockpit, cloud or world histories',()=>{
 const standard=sceneryResolveShader(false),cinematic=sceneryResolveShader(true);
 assert.doesNotMatch(standard,/resolveSilhouette|quadEdge/);
 assert.deepEqual(cinematic.match(/^var .*;/gm),standard.match(/^var .*;/gm));
 assert.equal(cinematic.match(/@fragment/g).length,1);
 const edge=cinematic.slice(cinematic.indexOf('fn resolveSilhouette'),cinematic.indexOf('@fragment'));
 const main=cinematic.slice(cinematic.indexOf('@fragment'));
 // Evaluate derivatives in uniform flow. The coverage sentinel bypasses
 // all neighbourhood reads. Pure sky still belongs to cloud reconstruction.
 assert.match(main,/let quadEdge=fwidth[\s\S]+if\(z>=1\.\)[\s\S]+-1\.\);\s+\}else\{[\s\S]+resolveSilhouette/);
 assert.match(cinematic,/metres<=0\.\)\{return rgb;\}/);
 assert.match(edge,/any\(opposite\) && all\(depths<vec4f\(1\.\)\)/);
 assert.doesNotMatch(edge,/lastLandscape|textureSample/);
 assert.match(edge,/return accumulateWorld\(p,z,metres,rgb\)/);
 // One diagonal lookup outside the candidate branch, only masked colour
 // reads inside. The opposite side never gets the majority of the pixel.
 assert.match(edge,/if\(quadEdge \|\| \(\(textureLoad\(landscapeDepth,outside/);
 assert.equal(edge.match(/if\(opposite\.[xyzw]\)\{sum\+=sampleWorld/g).length,4);
 const [,limit,weight]=edge.match(/mix\(rgb,sum\/taps,min\(([\d.]+),([\d.]+)\*taps\)\)/);
 for(const taps of [1,2,3,4]){
  const coverage=Math.min(+limit,+weight*taps);
  assert.ok(coverage>0&&coverage<.5);
 }
});

test('landscape history resets on lens cuts and resumes on a steady off-axis view',t=>{
 const {source,draw,dataset}=fixture(t);
 draw();draw();
 const update=source.updateProjectionMatrix.bind(source);
 let shift=.13;
 source.updateProjectionMatrix=()=>{
  update();
  source.projection.m[8]=shift;
  source.projection.markAsUpdated();
 };
 draw();assert.equal(dataset.sceneryTaa,'reset');
 shift+=.0001;
 draw();assert.equal(dataset.sceneryTaa,'reproject');
 source.aspect+=.3;
 draw();assert.equal(dataset.sceneryTaa,'reset');
 draw();assert.equal(dataset.sceneryTaa,'reproject');
 source.getEffectiveFOV=()=>source.fov/2;
 draw();assert.equal(dataset.sceneryTaa,'reset');
 draw();assert.equal(dataset.sceneryTaa,'reproject');
});

test('contact radius follows native projection and precedes history on both scenery paths',t=>{
 const {camera,draw,shaders}=fixture(t);
 for(const height of [720,1080]){
  draw(1600,height);
  const q=shaders.get('Landscape temporal resolve').material.contactParams;
  assert.deepEqual(q.asArray(),[camera.elements[10],camera.elements[14],Math.abs(camera.elements[5])*height*.5,1]);
 }
 for(const cinematic of [false,true]){
  const code=sceneryResolveShader(cinematic).split('@fragment').at(-1);
  assert.match(code,/if\(z>=1\.\)[\s\S]*else\{[\s\S]*let current=contactLighting\(sampleWorld\(p\),occlusion\)/);
  assert.match(code,/(resolveSilhouette|accumulateWorld)\(p,z,metres,current/);
 }
});
