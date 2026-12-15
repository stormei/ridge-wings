import test from 'node:test';import assert from 'node:assert/strict';
import {MeshStandardMaterial,ShaderLib} from 'three';import {calibrateBjorliPavement} from '../src/scenery/bjorli/bjorli-pavement.js';
test('worn apron is lighter than runway and keeps texture variation bounded',()=>{
 const compile=apron=>{const m=calibrateBjorliPavement(new MeshStandardMaterial(),{apron}),s={uniforms:{},fragmentShader:ShaderLib.standard.fragmentShader};m.onBeforeCompile(s);return s;};
 const a=compile(true),r=compile(false);
 assert.ok(a.uniforms.bjorliPavementAlbedo.value.r>r.uniforms.bjorliPavementAlbedo.value.r);
 assert.ok(a.uniforms.bjorliPavementAlbedo.value.r>.3);
 assert.match(a.fragmentShader,/aggregate=clamp/);assert.match(a.fragmentShader,/bjorliPavementAlbedo\*aggregate/);
});
