import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightGeometry,FlightStream} from '../src/aircraft/flight-geometry.js';
import {splitHatchGrip} from '../src/rendering/cockpit/hatch-grip.js';
import {isCockpitCaptureMesh} from '../src/rendering/cockpit/cockpit-static-cube.js';
test('only round grip triangles receive the custom finish',()=>{
 const geometry=new FlightGeometry({});geometry.setAttribute('position',new FlightStream(Float32Array.from([-.28,.04,-.51,-.28,.05,-.51,-.28,.045,-.50, 0,0,0,1,0,0,0,1,0]),3));
 const split=splitHatchGrip(geometry);assert.deepEqual([...split.gripGeometry.index.array],[0,1,2]);assert.deepEqual([...split.paneGeometry.index.array],[3,4,5]);
 assert.ok(isCockpitCaptureMesh({name:'HATCH_GRIP',isMesh:true}));
 split.gripGeometry.dispose();split.paneGeometry.dispose();geometry.dispose();
});
