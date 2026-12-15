import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameplayCloudBudget,gameplayCloudResolution} from '../src/rendering/clouds/gameplay-cloud-budget.js';
test('short dips preserve clouds; sustained load reduces clouds first',()=>{
 const c=createGameplayCloudBudget();let r;
 for(let now=0;now<=2000;now+=1000)r=c.update({fps:40,now,quality:'medium',enabled:true});
 assert.equal(r.resolution,.5);assert.equal(r.blockGlobalReduction,true);
 for(let now=3000;now<=4000;now+=1000)r=c.update({fps:40,now,quality:'medium',enabled:true});
 assert.equal(r.resolution,.45);assert.equal(r.blockGlobalReduction,true);
});
test('cloud floor eventually permits whole-image fallback',()=>{
 const c=createGameplayCloudBudget();let r;
 for(let now=0;now<=60000;now+=1000)r=c.update({fps:20,now,quality:'medium',enabled:true});
 assert.equal(r.resolution,.325);assert.equal(r.blockGlobalReduction,false);
});
test('disabled clouds do not block scaling and quality changes reset budget',()=>{
 const c=createGameplayCloudBudget();
 assert.equal(c.update({fps:20,now:0,quality:'medium',enabled:false}).blockGlobalReduction,false);
 assert.equal(c.update({fps:60,now:1000,quality:'high',enabled:true}).resolution,.68);
});
test('all presets retain a bounded floor and ignore paused measurements',()=>{
 for(const quality of ['low','medium','high','cinematic']){
  const c=createGameplayCloudBudget();let r;
  for(let now=0;now<=10000;now+=1000)r=c.update({fps:0,now,quality,enabled:true});
  assert.equal(r.resolution,gameplayCloudResolution(quality));
  for(let now=11000;now<=70000;now+=1000)r=c.update({fps:20,now,quality,enabled:true});
  assert.ok(r.resolution>=.28-1e-8);assert.equal(r.blockGlobalReduction,false);
 }
});
test('Bjorli can protect native ground pixels with a lower cloud-only floor',()=>{
 const c=createGameplayCloudBudget({minFactor:.5,maxResolution:.6,minResolution:.46});let r;
 for(let now=0;now<=70000;now+=1000)r=c.update({fps:20,now,quality:'cinematic',enabled:true});
 assert.equal(r.resolution,.46);assert.equal(r.blockGlobalReduction,false);
});
