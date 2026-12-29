import test from 'node:test';
import assert from 'node:assert/strict';
import {reflectionLevel,waterFragment} from '../src/rendering/babylon/water.js';
import {fjordFragment} from '../src/rendering/babylon/moldefjord.js';
import {lakeSteps,seaSteps} from '../src/rendering/babylon/fetch.js';

test('M18 mirror preserves mapped lakes and ignores land or unloaded sea',()=>{
 const sea={isVisible:true,position:{y:-582.96}};
 const data={levelAt:(x,z)=>z>0?0:null,seaAt:(x,z)=>x<0};
 assert.equal(reflectionLevel(data,sea,-1,1),0);
 assert.equal(reflectionLevel(data,sea,-1,-1),-582.96);
 assert.equal(reflectionLevel(data,sea,1,-1),null);
 sea.isVisible=false;
 assert.equal(reflectionLevel(data,sea,-1,-1),null);
 assert.equal(reflectionLevel({},sea,-1,-1),null);
});

test('M18 uses the two long-wave domains on open freshwater and retains M17 shelf',()=>{
 const lake=waterFragment(true,true,true,true,true);
 const base=waterFragment(true,true,true,true);
 assert.doesNotMatch(base,/openFetch|chopSampler/);
 for(const shader of [lake,base])assert.match(shader,/let gradeDepth=/);
 assert.match(lake,/moments\(chop,chopSampler,q\/16\./);
 assert.match(lake,/moments\(swell,swellSampler,q\/60\./);
 assert.doesNotMatch(lake,/glitterSampler/);
 for(const [shader,steps] of [[lake,lakeSteps],[fjordFragment,seaSteps]]){
  assert.equal(shader.match(/let upwind=p-down/g).length,steps.length);
  assert.equal(shader.match(/fn openFetch/g).length,1);
  assert.equal(shader.match(/var landscapeMap:/g).length,1);
 }
 assert.ok(lakeSteps.at(-1)<1024);
 assert.ok(seaSteps.at(-1)>5000);
});

test('offshore mirror follows the sea past northern and western survey limits only',()=>{
 const sea={isVisible:true,position:{y:-2.96}};
 const data={coast:{bounds:{value:{x:-200,z:500,y:-160,w:400}}},seaAt:()=>false};
 assert.equal(reflectionLevel(data,sea,-201,0),-2.96);
 assert.equal(reflectionLevel(data,sea,0,-161),-2.96);
 for(const [x,z] of [[0,0],[-200,-160],[301,-161],[-201,241]])
  assert.equal(reflectionLevel(data,sea,x,z),null);
});
