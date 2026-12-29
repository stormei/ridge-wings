import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {createShowcaseFjord} from '../src/showcase/showcase-fjord.js';

test('retired water URL switches cannot select an alternative renderer',()=>{
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/\.get\(['"]water['"]\)/);
 assert.match(source,/import \{createWater\} from '\.\.\/rendering\/babylon\/water\.js'/);
 assert.match(source,/const water=createWater\(root,renderer,regionalWater\?\.waterSite\?\?site,skyShowcase\?null:camera\)/);
});
test('standard retains approved colour, fine chop and reflection grade',async()=>{
 const water=createShowcaseFjord(new THREE.Scene(),()=>0,Promise.resolve(),()=>{},()=>null,{geometry:new THREE.PlaneGeometry(10,10)});
 await water.ready;
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};
 water.mesh.material.onBeforeCompile(shader);
 assert.equal(water.mesh.material.color.getHex(),0x17292e);
 assert.ok(shader.fragmentShader.includes('amplitude*cos(phase)*normalResolved'));
 assert.ok(shader.fragmentShader.includes('bodyReturn=mix(.70,.43,gust)'));
 assert.ok(shader.fragmentShader.includes('reflected*waterFresnel*reflectionStrength'));
 assert.ok(!shader.fragmentShader.includes('fjordSlopeNear'));
 water.dispose();
});
