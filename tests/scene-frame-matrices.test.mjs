import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {withFrameMatrices} from '../src/rendering/scene-frame-matrices.js';

test('scene passes share current world matrices and the next frame still updates moving objects',()=>{
 const scene=sample.branch(),child=sample.branch();scene.attach(child);child.position.x=7;
 let updates=0;const update=scene.updateMatrixWorld.bind(scene);
 scene.updateMatrixWorld=()=>{updates++;update();};
 const passes=()=>{for(let i=0;i<5;i++)if(scene.matrixWorldAutoUpdate)scene.updateMatrixWorld();return child.matrixWorld.elements[12];};
 assert.equal(withFrameMatrices(scene,passes),7);assert.equal(updates,1);
 assert.equal(scene.matrixWorldAutoUpdate,true);
 child.position.x=11;assert.equal(withFrameMatrices(scene,passes),11);assert.equal(updates,2);
});
test('matrix policy restores automatic updates even after a render failure',()=>{
 const scene=sample.branch();assert.throws(()=>withFrameMatrices(scene,()=>{throw Error('render failed');}),/render failed/);
 assert.equal(scene.matrixWorldAutoUpdate,true);
 scene.matrixWorldAutoUpdate=false;withFrameMatrices(scene,()=>{});assert.equal(scene.matrixWorldAutoUpdate,false);
});
