import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLandforms} from '../scripts/te2-landforms.mjs';
import {buildSurvey} from '../scripts/te2-survey.mjs';
import {buildMasks} from '../scripts/te2-masks.mjs';
import {BJORLI_RUNWAY as strip} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {airfieldPoint,bjorliApronTerrainHeight} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {swaleCentre} from '../src/scenery/terrain/drainage.js';

const survey=buildSurvey(),masks=buildMasks(),input={...survey,masks};
const delta=buildLandforms(input);
const index=(x,z)=>Math.floor(z+500)*1000+Math.floor(x+500);
const angle=strip.headingDeg*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
const atStrip=(u,v)=>delta[index(strip.centerX+s*u-c*v,strip.centerZ-c*u-s*v)];

test('one reproducible visual residual per metre, without input mutation',()=>{
 assert.throws(()=>buildLandforms({...input,height:new Uint16Array(8)}),/1000/);
 assert.ok(delta instanceof Float32Array);
 assert.equal(delta.length,1e6);
 const original=structuredClone(input);
 assert.deepEqual(buildLandforms(input),delta);
 assert.deepEqual(input,original);
 let min=0,max=0,steepest=0;
 for(let i=0;i<delta.length;i++){
  min=Math.min(min,delta[i]);
  max=Math.max(max,delta[i]);
  if(i%1000)steepest=Math.max(steepest,Math.abs(delta[i]-delta[i-1]));
  if(i>=1000)steepest=Math.max(steepest,Math.abs(delta[i]-delta[i-1000]));
 }
 assert.ok(min>=-.9&&min<-.6&&max<=.9&&max>.6);
 assert.ok(steepest<1);
});

test('partial access and water cells veto relief, with room for bilinear filtering',()=>{
 for(let i=0;i<delta.length;i++){
  const x=i%1000,z=Math.floor(i/1000);
  if(!bjorliApronTerrainHeight(x-499.5,z-499.5,1))assert.equal(delta[i],0);
  if(!masks[4*i+2]&&!masks[4*i+3])continue;
  for(let j=Math.max(0,z-1);j<=Math.min(z+1,999);j++)
   for(let k=Math.max(0,x-1);k<=Math.min(x+1,999);k++)assert.equal(delta[j*1000+k],0);
 }
});

test('strip, club landing field and crossing remain open beside the swale',()=>{
 for(let u=-425;u<=425;u++)for(const v of [-8,-6,0,6,8])assert.equal(atStrip(u,v),0);
 for(let u=0;u<=350;u++)for(let v=17;v<=67;v++){
  const {x,z}=airfieldPoint(u,v);
  assert.equal(delta[index(x,z)],0);
 }
 let depth=0,bank=0;
 for(let u=-360;u<=360;u++){
  const v=swaleCentre(u,1);
  depth+=atStrip(u,v);
  bank+=atStrip(u,v+4);
 }
 assert.ok(depth/721<-.4);
 assert.ok((bank-depth)/721>.55);
 for(let u=255;u<400;u++)assert.ok(Math.abs(atStrip(u,-swaleCentre(u,-1)))<.15);
});

test('rough woodland contrasts with managed fields and invalid survey stays neutral',()=>{
 let woodland=0,field=0,trees=0,grass=0;
 for(let i=0;i<delta.length;i++){
  if(masks[4*i]===255){woodland+=delta[i]**2;trees++;}
  if(masks[4*i+1]===255){field+=delta[i]**2;grass++;}
 }
 assert.ok(Math.sqrt(woodland/trees)>2*Math.sqrt(field/grass));
 const isolated=structuredClone(input),a=index(300,400),b=index(-200,300);
 assert.ok(delta[a]&&delta[b]);
 isolated.height[a]=65535;
 isolated.relief[4*b+3]=0;
 const altered=buildLandforms(isolated);
 for(const k of [a,b]){
  assert.equal(altered[k],0);
  assert.equal(altered[k+2],0);
  assert.equal(altered[k+7],delta[k+7]);
 }
});
