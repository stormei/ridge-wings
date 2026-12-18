import test from 'node:test';
import assert from 'node:assert/strict';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {balanceDaylight,balanceCabin,apertureGain} from '../src/rendering/babylon/daylight-balance.js';
import {aerialShader,aerialWGSL} from '../src/rendering/babylon/aerial-perspective.js';
import {cinematicScenery,flightSize,qualityScenery} from '../src/rendering/babylon/renderer.js';
import {sceneryResolveShader} from '../src/rendering/babylon/scenery-resolve.js';
import {atmosphereBudget} from '../src/rendering/babylon/atmosphere-profile.js';
import {createRenderScaleController} from '../src/rendering/render-scale.js';

test('Bjorli Cinematic absorbs isolated stalls and recovers cloud detail under sustained headroom',()=>{
 const budget=atmosphereBudget(3,true);
 assert.deepEqual([18,50,29,28,46,51,54,50].map(budget.cloudStep),[0,0,0,-1,0,0,0,1]);
 assert.deepEqual([20,0,21].map(budget.cloudStep),[0,0,0]);
 budget.reset();
 assert.equal(budget.cloudStep(22),0);
 for(const other of [atmosphereBudget(3,false),atmosphereBudget(2,true),atmosphereBudget(0,true)]){
  assert.equal(other.targetFps,56);
  assert.deepEqual([31,54,58].map(other.cloudStep),[-1,0,1]);
 }
 const controller=createRenderScaleController();
 let scale=1.5;
 const sample=(fps,now)=>scale=controller.update({scale,min:1,max:1.5,targetFps:budget.targetFps,fps,now});
 for(let i=0;i<20;i++)sample(46,i*1000);
 assert.equal(scale,1.5);
 for(let i=20;i<27;i++)sample(36,i*1000);
 assert.ok(scale<1.5);
});

const Y=c=>c.r*.2126+c.g*.7152+c.b*.0722;
function rig(){
 const sun={diffuse:new Color3(1,.96,.93),specular:new Color3(),intensity:2.6};
 const fill={diffuse:new Color3(.82,1,1.42),intensity:1.34,groundColor:new Color3(.47,.43,.38)};
 return {sun,fill};
}

test('daylight adapts sky chroma and keeps the horizontal irradiance budget after white balance',()=>{
 for(const cover of [0,.23,.65,1]){
  const {sun,fill}=rig(),sky=Y(fill.diffuse);
  const ev=balanceDaylight(sun,fill,.78,cover);
  assert.ok(Math.abs(Y(fill.diffuse)-sky)<1e-7);
  assert.ok(fill.diffuse.b>fill.diffuse.r&&fill.diffuse.b-fill.diffuse.r<.18);
  assert.deepEqual(sun.specular,sun.diffuse);
  const direct=Y(sun.diffuse)*.78;
  assert.ok(Math.abs(direct*sun.intensity+sky*fill.intensity-(direct*2.6+sky*1.34))<1e-7);
  assert.ok(ev>=2**(-.10)&&ev<=2**.09);
 }
 const {sun,fill}=rig();
 sun.intensity=fill.intensity=0;
 assert.equal(balanceDaylight(sun,fill,-.1,1),1);
 assert.deepEqual(fill.diffuse.asArray(),[.82,1,1.42]);
});

test('the Me canopy responds to atmospheric irradiance, bank and cloud transmission',()=>{
 const high={x:.041,y:.066,z:.141};
 const noon=apertureGain(high,.98,1);
 assert.ok(noon>1&&noon<1.12);
 assert.ok(apertureGain(high,.22,1)<noon*.8);
 assert.ok(apertureGain(high,.98,.5)<noon);
 assert.ok(apertureGain({x:.028,y:.037,z:.064},.98,1)<noon);
 assert.equal(apertureGain({x:0,y:0,z:0},0,-1),.38);
});

test('cabins preserve the luminance of indirect sky while receiving a warmer ground return',()=>{
 const {sun:key,fill:hemi}=rig(),bounce=new Color3(1,1,1);
 const sky=Y(hemi.diffuse),ground=Y(hemi.groundColor);
 balanceCabin(hemi,key,bounce,{direct:.98});
 assert.ok(Math.abs(Y(hemi.diffuse)-sky)<1e-7);
 assert.ok(Y(hemi.groundColor)>ground);
 assert.ok(bounce.r>bounce.g&&bounce.g>bounce.b);
 assert.equal(aerialShader(false),aerialWGSL);
 assert.match(aerialShader(true),/rgb\*transmission\+veil/);
});

test('native scenery headroom follows the existing scale without increasing the cloud grid',()=>{
 const sizes=[1,1.1,1.2,1.3,1.4,1.5].map(scale=>{
  const size=flightSize(1100,680,scale,true,false,2);
  const scene=cinematicScenery(size,scale);
  assert.ok(scene.width>=qualityScenery(size).width&&scene.width<=size.outputWidth);
  assert.equal(scene.cloudWidth??scene.width,size.width);
  assert.equal(scene.cloudHeight??scene.height,size.height);
  return scene.width;
 });
 assert.deepEqual(sizes,[...sizes].sort((a,b)=>a-b));
 const small=cinematicScenery(flightSize(800,500,1.5,true,false,2),1.5);
 assert.equal(small.width,small.outputWidth);
 const native=flightSize(1280,720,1,true,false,1);
 assert.equal(cinematicScenery(native,1),native);
 assert.doesNotMatch(sceneryResolveShader(false),/let residual=/);
 assert.match(sceneryResolveShader(true),/clamp\(rgb\+detail,lo,hi\)/);
});

test('local cloud history survives a small scenery resize and releases in overload',()=>{
 const scene=scale=>cinematicScenery(flightSize(1100,680,scale,true,false,2),scale,true);
 assert.equal(scene(1.4).cloudWidth,scene(1.5).cloudWidth);
 assert.equal(scene(1.4).cloudHeight,scene(1.5).cloudHeight);
 assert.ok(scene(1.4).width<scene(1.5).width);
 assert.equal(scene(1.1).cloudWidth,undefined);
 assert.ok(scene(1.2).cloudWidth<scene(1.4).cloudWidth);
});
