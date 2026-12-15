import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {sampleLodSurfaceHeight,TERRAIN_DEPTH_STATE} from '../src/scenery/terrain/terrain-clipmap.js';
function grid(){const g=new THREE.BufferGeometry(),points=[];for(let z=0;z<=2;z++)for(let x=0;x<=2;x++)points.push(x,x*7+z*11,z);g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));return{bounds:{minX:0,maxX:2,minZ:0,maxZ:2},segments:2,mesh:{geometry:g}}}
test('terrain sampling reaches exact final row/column, rather than penultimate vertices',()=>{const g=grid();for(const[x,z]of[[0,0],[2,0],[0,2],[2,2],[2,.3],[.8,2],[1.6,1.7]])assert.ok(Math.abs(sampleLodSurfaceHeight(g,x,z)-(x*7+z*11))<1e-6);assert.equal(sampleLodSurfaceHeight(g,3,1),null)});
test('a later, closer mountain is allowed to win the depth test',()=>{assert.equal(TERRAIN_DEPTH_STATE.stencilWrite,false);assert.equal(TERRAIN_DEPTH_STATE.depthTest,true);assert.equal(TERRAIN_DEPTH_STATE.depthWrite,true)});
