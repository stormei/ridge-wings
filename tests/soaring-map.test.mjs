import test from 'node:test';
import assert from 'node:assert/strict';
import {airCategory,soaringLesson,smoothMapHeading,mapOffsetToWorld,bindSoaringMapFocus} from '../src/ui/weather/soaring-map.js';
test('map releases mouse focus and flight shortcuts while preserving keyboard navigation',()=>{
 const handlers={};let restored=0;
 bindSoaringMapFocus({addEventListener:(name,fn)=>handlers[name]=fn},()=>restored++);
 const button={closest:selector=>selector.includes('button')?button:null};
 const select={closest:selector=>selector.includes('select')?select:null};
 handlers.click({target:button,detail:1});assert.equal(restored,1);
 handlers.pointerdown({target:select});handlers.click({target:select,detail:1});assert.equal(restored,1);
 handlers.change({target:select});assert.equal(restored,2);
 let stopped=false,prevented=false;
 const keyEvent=key=>({target:select,key,stopPropagation:()=>stopped=true,preventDefault:()=>prevented=true});
 handlers.keydown(keyEvent('ArrowDown'));assert.equal(stopped,true);assert.equal(restored,2);
 stopped=false;handlers.keydown(keyEvent('c'));assert.equal(stopped,false);assert.equal(restored,3);
 handlers.keydown(keyEvent('Escape'));assert.equal(stopped,true);assert.equal(prevented,true);assert.equal(restored,4);
 handlers.click({target:button,detail:0});assert.equal(restored,4);
});
test('heading smoothing crosses north by the short path',()=>{
 const current=359*Math.PI/180,target=Math.PI/180;
 const result=smoothMapHeading(current,target,.1);
 assert.ok(result>current&&result<361*Math.PI/180);
 assert.equal(smoothMapHeading(current,target,0),current);
});
test('heading-up map clicks transform back into east/south world coordinates',()=>{
 const ahead=mapOffsetToWorld(0,-100,Math.PI/2);
 assert.ok(Math.abs(ahead.x-100)<1e-9);
 assert.ok(Math.abs(ahead.z)<1e-9);
 const north=mapOffsetToWorld(20,-100,0);
 assert.deepEqual(north,{x:20,z:-100});
});
test('map identifies net sink despite a weak thermal and prioritises dangerous lee air',()=>{
 assert.equal(airCategory({thermal:.5,ridge:-1,up:-.5,shelter:0}),'sink');
 assert.equal(airCategory({thermal:0,ridge:-1,up:-1,shelter:.8}),'lee');
 assert.equal(airCategory({thermal:.2,ridge:1,up:1.2,shelter:0}),'ridge');
 assert.equal(airCategory({thermal:2,ridge:.1,up:2.1,shelter:0}),'thermal');
});
test('ridge coaching explicitly instructs clearance and turns away from the slope',()=>{
 const [,advice]=soaringLesson({thermal:0,ridge:1,up:1,shelter:0});
 assert.match(advice,/clearance/);assert.match(advice,/away from the hillside/);
});
