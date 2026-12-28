import test from 'node:test';
import assert from 'node:assert/strict';
import {stripHeight,contactStrength} from '../src/flight/me-ground-shadow.js';
import {BJORLI_RUNWAY as runway} from '../src/scenery/bjorli/bjorli-airfield-layout.js';

test('Me contact fades as the wheel or low wing clears the surface',()=>{
 assert.equal(contactStrength(-.01,.45),1);
 assert.equal(contactStrength(.225,.45),.5);
 assert.equal(contactStrength(.5,.45),0);
});
test('contact clears runway paint and follows the lower grass lane',()=>{
 const h=runway.headingDeg*Math.PI/180;
 const cross=m=>stripHeight({x:runway.centerX+m*Math.cos(h),z:runway.centerZ+m*Math.sin(h)});
 assert.ok(cross(5.95)>.055&&cross(5.95)<.07);
 assert.equal(cross(-12),.05);
 assert.equal(cross(90),null);
});
