import {pixel,pane,FlightMaterial,Vector2} from './fixtures/discus.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

import {bindAuthoredTransmission} from '../src/aircraft/powered/authored-transmission.js';

test('authored glass samples composited background without replacing its PBR properties',()=>{
 const normal=pixel(),background=pixel(),size=new Vector2(800,600);
 const material=new FlightMaterial({surface:'coated',transmission:1,roughness:.07,ior:1.49,normalMap:normal});
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey;
 const restore=bindAuthoredTransmission(material,background,size);
 const shader={uniforms:{},fragmentShader:'#include <transmission_pars_fragment>'};
 material.onBeforeCompile(shader,{});
 assert.equal(material.transmission,1);assert.equal(material.roughness,.07);
 assert.equal(material.ior,1.49);assert.equal(material.normalMap,normal);
 assert.equal(shader.uniforms.authoredTransmissionMap.value,background);
 assert.equal(shader.uniforms.authoredTransmissionSize.value,size);
 assert(shader.fragmentShader.includes('vec3 paneBackground(vec2 uv)'));
 assert(!shader.fragmentShader.includes('transmissionSamplerMap'));
 assert.equal(shader.uniforms.transmission.value,1);
 restore();assert.equal(material.onBeforeCompile,previous);assert.equal(material.customProgramCacheKey,key);
});

test('Discus canopy behind an opaque dashboard is depth-rejected with eye-space refraction',async()=>{
 const {bindForegroundAuthoredTransmission}=await import('../src/aircraft/powered/authored-transmission.js');
 const normal=pixel(),background=pixel(),depth=pixel(),size=new Vector2(1200,900);
 const material=new FlightMaterial({surface:'coated',transmission:.99,roughness:.12,ior:1.47,normalMap:normal});const mesh=pane(material);mesh.userData.discus2cImported=true;
 const original=material.onBeforeCompile;const restore=bindForegroundAuthoredTransmission(mesh,background,size,depth);
 const shader={uniforms:{},fragmentShader:'#include <transmission_pars_fragment>\n#include <transmission_fragment>'};material.onBeforeCompile(shader,{});
 assert.equal(shader.uniforms.authoredOpaqueDepth.value,depth);
 assert.match(shader.fragmentShader,/gl_FragCoord\.z > texture2D\(authoredOpaqueDepth/);assert.match(shader.fragmentShader,/discard;/);
 assert.match(shader.fragmentShader,/vec3 pos = -vViewPosition/);assert.doesNotMatch(shader.fragmentShader,/vec3 pos = vWorldPosition/);
 assert.equal(material.normalMap,normal);assert.equal(material.roughness,.12);assert.equal(material.transmission,.99);
 restore();assert.equal(material.onBeforeCompile,original);
});
