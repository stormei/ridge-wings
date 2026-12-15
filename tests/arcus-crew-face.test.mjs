import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import fs from 'node:fs';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadArcusCrewFace,ARCUS_FACE_SIZE,ARCUS_FACE_UV,ARCUS_FACE_MASK_U} from '../src/aircraft/arcus/arcus-crew-face.js';
test('face patch uploads only the shared UV island with correct colour space and orientation',async()=>{
 const source=new THREE.Texture({width:1254,height:1254});let releases=0;source.addEventListener('dispose',()=>releases++);
 const draws=[],canvas={getContext:()=>({drawImage:(...args)=>draws.push(args)})};
 const texture=await loadArcusCrewFace({loader:{loadAsync:async url=>{assert(url.endsWith('arcus-pilot-face-atlas-v1.png'));return source;}},canvasFactory:()=>canvas});
 assert.deepEqual([canvas.width,canvas.height],ARCUS_FACE_SIZE);assert.equal(texture.image,canvas);
 assert.deepEqual(draws[0],[source.image,0,0,1254*ARCUS_FACE_UV[0],1254*ARCUS_FACE_UV[1],0,0,...ARCUS_FACE_SIZE]);
 assert.equal(texture.colorSpace,THREE.SRGBColorSpace);assert.equal(texture.flipY,false);assert(texture.generateMipmaps);assert.equal(releases,1);texture.dispose();
});
test('face decode resources are released if the crop cannot be created',async()=>{
 const source=new THREE.Texture();let released=0;source.addEventListener('dispose',()=>released++);
 await assert.rejects(loadArcusCrewFace({loader:{loadAsync:async()=>source},canvasFactory:()=>({getContext:()=>null})}),/canvas unavailable/);
 assert.equal(released,1);
});
test('actual donor forehead and nose seam UVs stay inside the face replacement',async()=>{
 const b=fs.readFileSync(new URL('../public/models/sailplane/ask21-crew.glb',import.meta.url)),loader=new GLTFLoader();loader.register(()=>({name:'NO_TEXTURE',loadTexture:async()=>new THREE.Texture()}));
 const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');let seamVertices=0;
 scene.getObjectByName('pilot').traverse(mesh=>{if(!mesh.isMesh)return;const p=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv;
  for(let i=0;i<p.count;i++)if(p.getY(i)>.85&&uv.getX(i)>.207&&uv.getX(i)<.212&&uv.getY(i)<.35){
   seamVertices++;assert(uv.getX(i)<=ARCUS_FACE_UV[0]);assert(uv.getX(i)<=ARCUS_FACE_MASK_U);
  }
 });assert(seamVertices>5,'Regression includes the previously excluded centreline vertices');
});
