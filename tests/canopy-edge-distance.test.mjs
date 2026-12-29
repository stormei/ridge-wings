import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {addCanopyEdgeDistance} from '../src/rendering/cockpit/canopy-edge-distance.js';
test('real boundary distances ignore duplicated UV/triangle seams',()=>{
 const g=sample.expanded(sample.grid(1,2));
 addCanopyEdgeDistance(g);const d=g.getAttribute('canopyEdgeDistance'),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const expected=.5-Math.max(Math.abs(p.getX(i)),Math.abs(p.getZ(i)));
  assert.ok(Math.abs(d.getX(i)-expected)<1e-6);
 }
 addCanopyEdgeDistance(g);assert.equal(g.getAttribute('canopyEdgeDistance'),d);g.dispose();
});
test('closed glass has no invented perimeter',()=>{
 const g=sample.box();addCanopyEdgeDistance(g);
 assert.ok([...g.getAttribute('canopyEdgeDistance').array].every(v=>v===1));g.dispose();
});
