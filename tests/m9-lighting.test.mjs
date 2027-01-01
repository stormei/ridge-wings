import test from 'node:test';
import assert from 'node:assert/strict';
import {m9LightingWGSL} from '../src/rendering/babylon/m9-lighting.js';
import {terrainStages} from '../src/rendering/babylon/m9-terrain.js';
import {lightUboDeclarationWGSL} from '@babylonjs/core/ShadersWGSL/ShadersInclude/lightUboDeclaration.js';
import {pbrDirectLightingFunctionsWGSL} from '@babylonjs/core/ShadersWGSL/ShadersInclude/pbrDirectLightingFunctions.js';

// Evaluate the coefficients used by the shader against direct quadrature
// of a linear sky, including the clipped part behind a steep receiver.
const [,a,b,c]=m9LightingWGSL.match(/angle9=sqrt\(1\.-up9\)\*\(([.\d]+)\+up9\*\(([-.\d]+)\+([.\d]+)\*up9\)\)/).map(Number);
const tilt=y=>Math.sqrt(1-y)*(a+y*(b+c*y));
function moment(x,y,side,vertical){
 const angle=tilt(y),plane=(1+y)/2;
 return plane+2/3*((1-angle)*x*side+((1-angle)*y+Math.abs(x)/Math.PI-plane)*vertical);
}
function quadrature(x,y,side,vertical){
 let integral=0;
 const rows=96,cols=192;
 for(let i=0;i<rows;i++){
  const up=(i+.5)/rows,horizontal=Math.sqrt(1-up*up);
  for(let j=0;j<cols;j++){
   const east=horizontal*Math.cos((j+.5)*2*Math.PI/cols);
   const sky=1+side*east+vertical*(up-2/3);
   integral+=Math.max(0,x*east+y*up)*sky;
  }
 }
 return 2*integral/(rows*cols);
}

test('M9 integrates the clipped sky lobe, preserves horizontal flux and follows sun azimuth',()=>{
 for(let k=0;k<=1000;k++){
  const y=k/1000;
  assert.ok(Math.abs(tilt(y)-Math.acos(y)/Math.PI)<.00036);
 }
 for(const [side,vertical] of [[0,0],[0,6/7],[.7,-.38]]){
  assert.equal(moment(0,1,side,vertical),1);
  for(const degrees of [0,15,30,50,70,85,90,-30,-90]){
   const theta=degrees*Math.PI/180,x=Math.sin(theta),y=Math.cos(theta);
   assert.ok(Math.abs(quadrature(x,y,side,vertical)-moment(x,y,side,vertical))<.0006);
   assert.equal(moment(x,y,side,vertical),moment(-x,y,-side,vertical));
  }
 }
 assert.ok(moment(.8,.6,.7,-.38)>moment(-.8,.6,.7,-.38));
});

test('M9 uses the Babylon hemisphere contract and has no direct or texture side effects',()=>{
 assert.match(lightUboDeclarationWGSL.shader,/vLightData: vec4f/);
 assert.match(lightUboDeclarationWGSL.shader,/vLightGround: vec3f/);
 assert.match(lightUboDeclarationWGSL.shader,/vLightDiffuse: vec4f/);
 assert.match(pbrDirectLightingFunctionsWGSL.shader,/return mix\(groundColor,lightColor,info.NdotL\)/);
 assert.match(m9LightingWGSL,/#ifdef HEMILIGHT1/);
 assert.match(m9LightingWGSL,/open9=saturate\(min\(horizon9.y,plane9\*ridgeSky9\)\)/);
 assert.match(m9LightingWGSL,/soil9\*\(\(1\.-plane9\)\+\.74\*hidden9\)/);
 assert.match(m9LightingWGSL,/skyResponse=mix\(vec3f\(1\.\),response9,daylight/);
 assert.doesNotMatch(m9LightingWGSL,/texture\w*\(|\b(?:shadow|normalW|surfaceAlbedo|cloudBlocked)\s*[*+\-]?=|\b(?:dpdx|dpdy|acos|pow|exp)\(/);
 assert.equal(terrainStages('?m9Lighting=0').lighting,false);
 assert.equal(terrainStages('?terrainM9=0').lighting,false);
 assert.equal(terrainStages('?location=schanis').lighting,true);
 assert.equal(terrainStages('?location=molde&m9Shadows=0').lighting,true);
});
