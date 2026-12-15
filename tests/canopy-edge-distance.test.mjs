import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {addCanopyEdgeDistance} from '../src/rendering/cockpit/canopy-edge-distance.js';
test('real boundary distances ignore duplicated UV/triangle seams',()=>{
 const g=new THREE.PlaneGeometry(1,1,2,2).toNonIndexed();
 addCanopyEdgeDistance(g);const d=g.getAttribute('canopyEdgeDistance'),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const expected=.5-Math.max(Math.abs(p.getX(i)),Math.abs(p.getY(i)));
  assert.ok(Math.abs(d.getX(i)-expected)<1e-6);
 }
 addCanopyEdgeDistance(g);assert.equal(g.getAttribute('canopyEdgeDistance'),d);g.dispose();
});
test('closed glass has no invented perimeter',()=>{
 const g=new THREE.SphereGeometry(1,16,8);addCanopyEdgeDistance(g);
 assert.ok([...g.getAttribute('canopyEdgeDistance').array].every(v=>v===1));g.dispose();
});
