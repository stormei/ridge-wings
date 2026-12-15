import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createAsk21VinylTexture} from '../src/aircraft/ask21/ask21-vinyl-texture.js';
test('vinyl texture is deterministic, repeatable and mipmapped, with packed surface detail',()=>{
 const a=createAsk21VinylTexture(),b=createAsk21VinylTexture();
 assert.deepEqual(a.image.data,b.image.data);assert.equal(a.image.width,256);
 assert.equal(a.wrapS,THREE.RepeatWrapping);assert.equal(a.wrapT,THREE.RepeatWrapping);
 assert.equal(a.generateMipmaps,true);assert.equal(a.minFilter,THREE.LinearMipmapLinearFilter);
 const heights=new Set(),roughness=new Set();
 for(let i=0;i<a.image.data.length;i+=4){heights.add(a.image.data[i+3]);roughness.add(a.image.data[i+2]);}
 assert.ok(heights.size>100);assert.ok(roughness.size>20);a.dispose();b.dispose();
});
