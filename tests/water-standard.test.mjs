import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Geometry} from '@babylonjs/core/Meshes/geometry.js';
import {CreatePlaneVertexData} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
const plane=size=>new Geometry('water',scene,CreatePlaneVertexData({size}));
import {labShader} from '../src/scenery/water/lab-surface.js';
let scene;
test.beforeEach(()=>{scene=new Scene(new NullEngine());});
test.afterEach(()=>scene.getEngine().dispose());
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createShowcaseFjord} from '../src/showcase/showcase-fjord.js';

test('retired water URL switches cannot select an alternative renderer',()=>{
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/\.get\(['"]water['"]\)/);
 assert.match(source,/import \{createWater\} from '\.\.\/rendering\/babylon\/water\.js'/);
 assert.match(source,/const water=createWater\(root,renderer,regionalWater\?\.waterSite\?\?site,skyShowcase\?null:camera\)/);
});
test('standard retains approved colour, fine chop and reflection grade',async()=>{
 const water=createShowcaseFjord(scene,()=>0,Promise.resolve(),()=>{},()=>null,{geometry:plane(10)});
 await water.ready;
 const shader=labShader();
 water.mesh.material.onBeforeCompile(shader);
 assert.equal(water.mesh.material.color.toGammaSpace(true).toHexString(),'#17292E');
 assert.ok(shader.fragmentShader.includes('amplitude*cos(phase)*normalResolved'));
 assert.ok(shader.fragmentShader.includes('bodyReturn=mix(.70,.43,gust)'));
 assert.ok(shader.fragmentShader.includes('reflected*waterFresnel*reflectionStrength'));
 assert.ok(!shader.fragmentShader.includes('fjordSlopeNear'));
 water.dispose();
});
