import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {applyTerrainLightingTrial,TERRAIN_CLOUD_SHADOW_STRENGTH} from '../src/scenery/terrain/terrain-lighting-trial.js';

test('terrain cloud shadow receiver is not limited to Bjorli',()=>{
 const game=readFileSync(new URL('../src/app/game.js',import.meta.url),'utf8');
 assert.match(game,/if\(!waterEditorMode&&!vegetationEditorMode\)\{terrainLightingTrial=createTerrainLightingTrial/);
});

test('cloud shading changes only sun direct light and leaves albedo/output alone',()=>{
 const shader={uniforms:{},fragmentShader:'varying vec3 vTerrainWorldPosition;\n'+THREE.ShaderLib.standard.fragmentShader};
 const uniforms={groundShadowEnabled:{value:1},groundBalanceEnabled:{value:0}};
 applyTerrainLightingTrial(shader,uniforms);
 assert.equal(shader.uniforms.groundShadowEnabled,uniforms.groundShadowEnabled);
 assert.match(shader.fragmentShader,/directLight.color\*=groundCloudTransmission/);
 assert.match(shader.fragmentShader,/if\(groundShadowEnabled<\.5/);
 assert.match(shader.fragmentShader,/groundMainPass\(\)<\.5/);
 assert.equal(TERRAIN_CLOUD_SHADOW_STRENGTH,.70);
 assert.match(shader.fragmentShader,/return mix\(1\.,transmission,0\.70\)/);
 assert.equal((shader.fragmentShader.match(/varying vec3 vTerrainWorldPosition;/g)||[]).length,1);
 assert.doesNotMatch(shader.fragmentShader,/vec3 trialSunView/); // Three unrolls directional loops in one scope.
 assert.doesNotMatch(shader.fragmentShader,/diffuseColor\.rgb\s*[*=]/);
 uniforms.groundShadowEnabled.value=0;assert.equal(shader.uniforms.groundBalanceEnabled.value,0);
});
