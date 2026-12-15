import test from 'node:test';
import assert from 'node:assert/strict';
import {addTerrainSurfaceDetail} from '../src/scenery/terrain/terrain-surface-detail.js';
function shader(){return {uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>'};}
test('Bjorli scanned detail binds all maps and preserves photo and pavement exclusions',()=>{
 const s=shader(),maps={mask:{value:{}},gravel:{value:{}},color:{value:{}},normal:{value:{}},arm:{value:{}}};addTerrainSurfaceDetail(s,{scannedGround:maps,aerialVegetation:true});
 assert.equal(s.uniforms.bjorliGroundNormal,maps.normal);
 assert.equal(s.uniforms.bjorliGroundArm,maps.arm);
 assert.match(s.fragmentShader,/scanMask=.*\(1\.-scanClear\)\*\(1\.-terrainPhotoOnly\)/);
 assert.match(s.fragmentShader,/scanMask\*=\(1\.-smoothstep\(250\.,1100\./);
 assert.match(s.fragmentShader,/mappedForest=landMask.r/);
 assert.match(s.fragmentShader,/\(1\.-mappedClear\)/);
 assert.equal(s.uniforms.bjorliGroundMask,maps.mask);
 assert.ok(s.fragmentShader.indexOf('vec3 scanNormal=')<s.fragmentShader.indexOf('scanT*scanNormal.x'));
 assert.match(s.fragmentShader,/roughnessFactor=mix\(roughnessFactor,scanArm.g/);
});
test('other terrain materials do not request Bjorli maps or uniforms',()=>{
 const s=shader();addTerrainSurfaceDetail(s);assert.equal(Object.keys(s.uniforms).length,0);assert.doesNotMatch(s.fragmentShader,/bjorliGround|scanMask|terrainPhotoOnly/);
});
