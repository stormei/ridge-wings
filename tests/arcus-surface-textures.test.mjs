import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadArcus} from '../src/aircraft/arcus/arcus-s-aircraft.js';import {createArcusSurfacePass} from '../src/aircraft/arcus/arcus-surface-textures.js';
const hash=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
test('surface atlas shares three maps across LODs, keeps authored buffers and disposes once',async()=>{
 const atlas=new THREE.Texture(),tile=new THREE.Texture(),fittings=new THREE.Texture(),pass=createArcusSurfacePass(atlas,tile,fittings);let released=0;atlas.addEventListener('dispose',()=>released++);tile.addEventListener('dispose',()=>released++);fittings.addEventListener('dispose',()=>released++);const originals=[];
 const loader={loadAsync:async url=>{const b=fs.readFileSync(new URL(`../public${url}`,import.meta.url)),gltf=new GLTFLoader();gltf.register(()=>({name:'TEST_TEXTURE',loadTexture:async()=>new THREE.Texture()}));const scene=(await gltf.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')).scene;scene.traverse(o=>{if(o.isMesh)originals.push({o,p:hash(o.geometry.attributes.position.array),n:hash(o.geometry.attributes.normal.array),uv:o.geometry.attributes.uv?hash(o.geometry.attributes.uv.array):null});});return {scene};}};
 const runtime=await loadArcus(loader,{exteriorSurface:pass});for(const distance of [90,300,10])await runtime.selectLod(distance,false);
 assert.equal(runtime.levels.size,3);const maps=new Set();
 for(const [lod,api]of runtime.levels){let fuselage=0,roots=0;const roles=new Set();api.model.traverse(o=>{
  if(!o.isMesh)return;const fd=o.geometry.attributes.arcusFittingData;if(fd){assert.equal(fd.itemSize,4);assert(Array.from(fd.array).every(Number.isFinite));roles.add(Math.round(fd.getZ(0)));}
  const ms=Array.isArray(o.material)?o.material:[o.material];if(!ms.some(m=>/^Arcus \| polished white gelcoat/.test(m.name)))return;
  const data=o.geometry.attributes.arcusSurfaceData;assert(data&&data.itemSize===4);assert(Array.from(data.array).every(Number.isFinite));
  if(data.getW(0)>.5&&data.getW(0)<1.5)fuselage++;if(data.getW(0)>1.5&&data.getW(0)<2.5)roots++;
  for(const m of ms){if(!/^Arcus \| polished white gelcoat/.test(m.name))continue;const s={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s);maps.add(s.uniforms.uArcusSurfaceAtlas.value);maps.add(s.uniforms.uArcusMicrofinish.value);maps.add(s.uniforms.uArcusFittingDetail.value);assert(s.fragmentShader.includes('reflectedLight.indirectDiffuse*='));assert(s.fragmentShader.includes('smoothstep(2.,8.'));}
 });assert(fuselage>0&&roots>=2,`Fuselage and roots in LOD ${lod}`);if(lod===0)for(const role of [1,2,3,4])assert(roles.has(role),`Fitting role ${role} is bound on real LOD0 parts`);}
 assert.equal(maps.size,3);for(const b of originals){assert.equal(hash(b.o.geometry.attributes.position.array),b.p);if(!b.o.userData.arcusCapNormals)assert.equal(hash(b.o.geometry.attributes.normal.array),b.n);assert.equal(b.o.geometry.attributes.uv?hash(b.o.geometry.attributes.uv.array):null,b.uv);}
 assert.equal(released,0);runtime.dispose();runtime.dispose();assert.equal(released,3);assert.equal(atlas.colorSpace,THREE.NoColorSpace);assert.equal(tile.wrapS,THREE.RepeatWrapping);
});
