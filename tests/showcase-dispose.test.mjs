import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {disposeSceneResources} from '../src/showcase/showcase-dispose.js';
test('cleanup ignores settings objects and disposes shared resources once',()=>{
 const scene=new THREE.Scene(),geometry=new THREE.BoxGeometry(),texture=new THREE.Texture();
 const material=new THREE.ShaderMaterial({uniforms:{map:{value:texture}}});
 scene.add(new THREE.Mesh(geometry,material),new THREE.Mesh(geometry,material));
 const settings=new THREE.Object3D();settings.material={colour:'blue'};scene.add(settings);
 const counts=[0,0,0];
 [geometry,material,texture].forEach((resource,i)=>resource.addEventListener('dispose',()=>counts[i]++));
 disposeSceneResources(scene);assert.deepEqual(counts,[1,1,1]);
});
