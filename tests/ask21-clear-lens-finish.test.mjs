import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {createCockpitFinishPass} from '../src/rendering/cockpit/cockpit-finish-pass.js';
test('clear ASK21 lens retains physical reflection independently of its transmission alpha',()=>{
 const glass=sample.surface({transparent:true,opacity:.1,color:0x050708});
 glass.userData.clearInstrumentLens=true;
 const before=glass.onBeforeCompile,pass=createCockpitFinishPass(sample.branch(),{glass:[glass]});
 const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'};
 glass.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/outgoingLight\/=mix/);
 assert.match(shader.fragmentShader,/lensGrazing/);
 pass.setEnabled(true);assert.equal(shader.uniforms.uInstrumentReflection.value,1);
 pass.setEnabled(false);assert.equal(shader.uniforms.uInstrumentReflection.value,0);
 assert.equal(glass.opacity,.1);pass.dispose();assert.equal(glass.onBeforeCompile,before);
 glass.dispose();
});
