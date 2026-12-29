import {readPoint} from '../src/aircraft/arcus/arcus-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import{buildArcusPanelSwitches,buildArcusPanelKnobs,buildArcusPanelScrews}from'../src/aircraft/arcus/arcus-panel-hardware.js';import{arcusInstrumentLayout}from'../src/aircraft/arcus/arcus-instrument-finish.js';
function validate(g){for(const attribute of Object.values(g.attributes))assert([...attribute.array].every(Number.isFinite));const p=g.attributes.position,n=g.attributes.normal;for(let i=0;i<n.count;i++){const v=readPoint(n,i,new Vector3());assert(Math.abs(v.length()-1)<1e-5);}g.computeBoundingBox();const uv=g.attributes.uv;for(const value of uv.array)assert(value>=0&&value<=1);return p;}
test('toggle assemblies have insulating seats, washers, real hex nuts, tapered stalks and volumetric caps on both panels',()=>{
 for(const seat of[0,1]){const m=buildArcusPanelSwitches(seat),t=buildArcusPanelSwitches(seat,true);validate(m);validate(t);assert.equal(m.attributes.position.count/3,392);assert.equal(t.attributes.position.count/3,168);assert(new Set(m.attributes.arcusSwitchRole.array).has(1));const plane=seat?1.504:2.834,dy=seat?.06:0;
  assert(m.boundingBox.min.z<plane-.01);assert(m.boundingBox.max.z<=plane+1e-6);assert(t.boundingBox.min.z<plane-.014);assert(t.boundingBox.max.z>plane-.014);assert(t.boundingBox.min.y<.0512+dy);
  // The revised coaming moves the pair 12 mm inboard, retaining 24 mm spacing.
  const first=.180,second=first+.024,seatRadius=.0052;
  assert(Math.abs(m.boundingBox.min.x-(first-seatRadius))<1e-6);
  assert(Math.abs(m.boundingBox.max.x-(second+seatRadius))<1e-6);
  m.dispose();t.dispose();
 }
});
test('knobs have real shanks and rounded bodies; domed screws retain all 34 mounting locations without extra mesh batches',()=>{
 for(const seat of[0,1]){const k=buildArcusPanelKnobs(seat),s=buildArcusPanelScrews(arcusInstrumentLayout(seat),seat);validate(k);validate(s);assert.equal(k.attributes.position.count/3,1608);assert.equal(s.attributes.position.count/3,1224);const data=s.attributes.arcusFastenerData,centres=new Set();for(let i=0;i<data.count;i++)centres.add(data.getW(i).toFixed(6));assert.equal(centres.size,34);assert(s.boundingBox.min.z<(seat?1.504:2.834)-.00149);k.dispose();s.dispose();}
});
