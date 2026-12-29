import test from 'node:test';
import assert from 'node:assert/strict';
import {createGableRoof,buildingProfile,finishBuildingWalls} from '../src/scenery/building-finish.js';
import {groundStyle} from '../src/scenery/airfield/ground.js';
import {mappedFragment,mappedVertex} from '../src/rendering/babylon/urban-buildings.js';

test('shared gable has finite outward normals and fewer triangles than a box',()=>{
 const g=createGableRoof();
 assert.equal(g.attributes.position.count/3,8);
 assert.equal(g.boundingBox.min.y,0);assert.equal(g.boundingBox.max.y,1);
 for(const n of g.attributes.normal.array)assert.ok(Number.isFinite(n));
 assert.ok(g.attributes.normal.getX(0)<0);assert.ok(g.attributes.normal.getY(0)>0);
 g.dispose();
});
test('roof preserves total height and runs along the long footprint axis',()=>{
 for(const [w,d,h] of [[8,12,6],[14,8,5],[50,40,10]]){
  const p=buildingProfile(w,d,h);assert.ok(Math.abs(p.eave+p.rise-h)<1e-9);
  assert.equal(p.turn,w>d?Math.PI/2:0);assert.ok(p.rise>0);
 }
 assert.ok(buildingProfile(50,40,10).rise<.3);
});
test('wall details are filtered and instanced without new texture lookups',()=>{
 const m=finishBuildingWalls(groundStyle({vertexColors:true}));
 assert.equal(m.vertexColors,false);
 assert.ok(m.userData.mappedWalls);
 assert.match(mappedVertex.CUSTOM_VERTEX_MAIN_BEGIN,/vertexInputs.world0/);assert.match(mappedFragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS,/fwidth\(cells\)/);
 assert.match(mappedFragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS,/smoothstep\(500.,1100./);m.dispose();
});
