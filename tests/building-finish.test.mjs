import test from 'node:test';
import assert from 'node:assert/strict';
import {createGableRoof,buildingProfile,finishBuildingWalls} from '../src/scenery/building-finish.js';
import {MeshStandardMaterial,ShaderLib} from 'three';

test('shared gable has finite outward normals and fewer triangles than a box',()=>{
 const g=createGableRoof();g.computeBoundingBox();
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
 const m=finishBuildingWalls(new MeshStandardMaterial({vertexColors:true}));
 assert.equal(m.vertexColors,false);
 const shader={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader};m.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/instanceMatrix/);assert.match(shader.fragmentShader,/fwidth\(cells\)/);
 assert.match(shader.fragmentShader,/smoothstep\(500.,1100./);m.dispose();
});
