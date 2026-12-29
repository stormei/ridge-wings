import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import test from 'node:test';import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {canopyRainAirflow} from '../src/rendering/cockpit/canopy-rain-flow.js';
test('canopy airflow runs aft at zero alpha/beta and responds to sideslip',()=>{
 const v=new Vector3();canopyRainAirflow(v,40,0,0);assert.deepEqual(v.asArray(),[-0,0,-40]);
 canopyRainAirflow(v,40,.1,.2);assert.ok(v.x<0&&v.y>0&&v.z<0);assert.ok(Math.abs(v.length()-40)<1e-10);
 canopyRainAirflow(v,40,.1,-.2);assert.ok(v.x>0);
});
test('stationary and invalid telemetry have no aerodynamic drive',()=>{
 const v=new Vector3();canopyRainAirflow(v,0,.4,.5);assert.equal(v.length(),0);
 canopyRainAirflow(v,NaN,NaN,NaN);assert.equal(v.length(),0);
});
