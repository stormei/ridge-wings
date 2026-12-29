import test from 'node:test';
import assert from 'node:assert/strict';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {bankOutcrops} from '../src/scenery/bjorli/m78-bank.js';
import {apronSides} from '../src/scenery/bjorli/bjorli-apron-height.js';

globalThis.location={search:'?location=bjorli&field77=1&field78=1'};
const {m78For,fieldComparison,approachPriority,fringeScale}=await import('../src/scenery/bjorli/m78.js');
const {fieldDaylight}=await import('../src/rendering/babylon/daylight-balance.js');
const {groundWGSL}=await import('../src/rendering/babylon/bjorli-ground.js');
delete globalThis.location;

test('M78 toggles to M77 and back while keeping the selected view and weather',()=>{
 const url='http://localhost/?location=bjorli&view=Approach&cloudMode=m66&field77=1&field78=1';
 const other=fieldComparison(url);
 assert.equal(other.label,'Compare M77');
 assert.ok(!m78For(new URL(other.href).search));
 assert.equal(fieldComparison(other.href).href,url);
 assert.ok(m78For('?location=bjorli&field78=1'));
 assert.equal(fieldComparison('http://localhost/?location=bjorli&field77=1').label,'Compare M76');
 for(const query of ['location=molde','location=bjorli&field77=0','location=bjorli&field76=0','location=bjorli&watereditor','location=bjorli&vegetationeditor'])assert.ok(!m78For(query+'&field78=1'));
});

test('approach favours forward tiles without changing close or rear priority',()=>{
 assert.equal(approachPriority(130,130,130,20),130);
 assert.equal(approachPriority(800,-800,800,20),800);
 assert.ok(approachPriority(800,800,800,20)<approachPriority(800,800,800,500));
 assert.equal(approachPriority(800,0,0,0),800);
});
test('woodland fringe keeps dense stands and a share of mature trees',()=>{
 assert.equal(fringeScale(.9,1,0),1);
 assert.equal(fringeScale(.1,1,.9),1);
 assert.ok(fringeScale(.1,1,0)>.25&&fringeScale(.1,1,0)<.4);
});
test('rock clusters are deterministic and clear of hardstand',()=>{
 const p=[],c=[],idx=[],again=[];
 bankOutcrops(p,c,idx);bankOutcrops(again,[],[]);
 assert.deepEqual(p,again);
 assert.equal(p.length,c.length);
 assert.ok(idx.length>0&&idx.every(i=>i>=0&&i<p.length/3));
 for(let i=0;i<p.length;i+=3){
  const [left,right]=apronSides(p[i+2]);
  assert.ok(p[i]<left||p[i]>right);
  assert.ok(p[i+1]<.45);
 }
});
test('warm beam and blue fill retain incident luminance',()=>{
 const sun={diffuse:new Color3(1,1,1),specular:new Color3(),intensity:2};
 const sky={diffuse:new Color3(1,1,1),groundColor:new Color3(),intensity:1};
 fieldDaylight(sun,sky,.5,1);
 assert.ok(sun.diffuse.r>sun.diffuse.b&&sky.diffuse.b>sky.diffuse.r);
 const Y=({diffuse:c,intensity:i})=>i*(.2126*c.r+.7152*c.g+.0722*c.b);
 assert.ok(Math.abs(.5*Y(sun)+Y(sky)-2)<1e-6);
 assert.deepEqual(sun.diffuse,sun.specular);
});
test('normal flight terrain includes close and distant detail',()=>{
 for(const mask of ['gully78','track78','ditch78'])assert.ok(groundWGSL.includes(mask));
});

test('each river shader uses its own model of shallow bars',async()=>{
 const river=await import('../src/rendering/babylon/bjorli-river.js');
 assert.match(river.currentWGSL,/let shoal78=.*shoal\.y/);
 assert.doesNotMatch(river.currentWGSL,/\*bar\b/);
 for(const source of [river.reflectedCurrentWGSL,river.integratedCurrentWGSL]){
  assert.match(source,/let bar=riverBar/);
  assert.match(source,/let shoal78=.*\*bar/);
 }
});
