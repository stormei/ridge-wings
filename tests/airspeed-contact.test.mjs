import test from 'node:test';
import assert from 'node:assert/strict';
import {createAirspeedContactGeometry} from '../src/aircraft/ls8/ls8-airspeed-finish.js';
test('contact shade stays outside dial with a transparent outer edge',()=>{
 const g=createAirspeedContactGeometry(),p=g.attributes.position,c=g.attributes.color;
 for(let i=0;i<p.count;i++){
  const r=Math.hypot(p.getX(i),p.getY(i));
  assert.ok(r>=.03979&&r<=.04301);
  assert.ok(c.getW(i)>=0&&c.getW(i)<=.27);
  if(r>.042)assert.equal(c.getW(i),0);
 }
 assert.equal(g.index.count/3,128);g.dispose();
});
