import {flightModel} from './fixtures/flight-model.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createYawStringVisual} from '../src/flight/yaw-string-visual.js';
test('yarn and fibers follow the airflow curve with finite, reusable geometry',t=>{
 const visual=createYawStringVisual({scene:flightModel(t).node.getScene()}),mesh=visual.group.children[0],fiber=visual.group.children[1],geometry=mesh.geometry;
 visual.update((t,p)=>p.set(.025*t*t,.05*t,-.18*t));
 assert.ok([...geometry.attributes.position.array,...geometry.attributes.normal.array,...fiber.geometry.attributes.position.array].every(Number.isFinite));
 const tip=geometry.attributes.position;let x=0;for(let i=640;i<650;i++)x+=tip.getX(i)/10;assert.ok(Math.abs(x-.025)<.0002);
 visual.update((t,p)=>p.set(-.02*t*t,.05*t,-.18*t));assert.equal(mesh.geometry,geometry);
 x=0;for(let i=640;i<650;i++)x+=tip.getX(i)/10;assert.ok(Math.abs(x+.02)<.0002);visual.dispose();
});
