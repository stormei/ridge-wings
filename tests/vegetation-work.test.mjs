import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceVegetationWork} from '../src/scenery/vegetation/vegetation-work.js';
test('rebuild pauses at its time budget and resumes without losing candidates',()=>{
 let clock=0,count=0;
 function* build(){for(let i=0;i<100;i++){count++;clock+=.4;yield}}
 const iterator=build();let slices=0,result;
 do{result=advanceVegetationWork(iterator,{budgetMs:2,now:()=>clock});assert.ok(result.steps<=6);slices++}while(!result.done);
 assert.equal(count,100);assert.ok(slices>=17);
});
test('step cap also bounds work when the timer has coarse resolution',()=>{
 let count=0;function* build(){while(true){count++;yield}}
 const result=advanceVegetationWork(build(),{maxSteps:32,now:()=>0});assert.equal(count,32);assert.equal(result.done,false);
});
