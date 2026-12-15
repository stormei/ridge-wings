import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadArcus} from '../src/aircraft/arcus/arcus-s-aircraft.js';import {createArcusExteriorAo} from '../src/aircraft/arcus/arcus-exterior-ao.js';import {createArcusSurfacePass} from '../src/aircraft/arcus/arcus-surface-textures.js';
const path='../public/textures/aircraft/arcus-s/';
const manifest=JSON.parse(fs.readFileSync(new URL(path+'exterior-ao-v1.json',import.meta.url)));
const bytes=fs.readFileSync(new URL(path+'exterior-ao-bindings-v1.bin',import.meta.url));
const input=()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
const digest=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
test('assembled AO covers real wing roots and tail across all LODs without changing visual triangles, normals, UVs or pivots',async()=>{
 const texture=new T.Texture(),ao=createArcusExteriorAo(texture,manifest,input()),surface=createArcusSurfacePass(new T.Texture(),new T.Texture(),null,ao),originals=[];
 let disposed=0;texture.addEventListener('dispose',()=>disposed++);
 const loader={loadAsync:async url=>{const b=fs.readFileSync(new URL('../public'+url,import.meta.url)),parser=new GLTFLoader();parser.register(()=>({name:'TEST_TEXTURE',loadTexture:async()=>new T.Texture()}));const {scene}=await parser.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
  scene.traverse(o=>{if(!o.isMesh)return;const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();originals.push({o,attributes:Object.fromEntries(['position','normal','uv','uv1'].filter(k=>g.attributes[k]).map(k=>[k,digest(g.attributes[k].array)])),matrix:o.matrix.clone(),triangles:g.attributes.position.count/3});g.dispose();});return{scene};}};
 const runtime=await loadArcus(loader,{exteriorSurface:surface});for(const d of[90,300,10])await runtime.selectLod(d,false);
 for(const entry of manifest.lods){
  assert.equal(ao.stats.matched[entry.lod],entry.triangles,`LOD ${entry.lod} full assembled coverage`);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(new URL(`../public/models/arcus-s/arcus-s-lod${entry.lod}.glb`,import.meta.url))).digest('hex'),entry.sourceSha256);
  const model=runtime.levels.get(entry.lod).model;let root=0,tail=0;
  model.traverse(o=>{if(!o.isMesh||!o.userData.arcusExteriorAoTriangles)return;const n=o.userData.simulator_node_name??o.parent?.userData.simulator_node_name??o.name;
   if(/WING_ROOT/.test(n))root++;if(/STABILIZER/.test(n))tail++;
   const a=o.geometry.attributes.arcusExteriorAo;assert(a&&a.itemSize===3);
   const positions=o.geometry.attributes.position;for(let i=0;i<a.count;i+=3)if(a.getZ(i)<.5){const pa=new T.Vector3().fromBufferAttribute(positions,i),pb=new T.Vector3().fromBufferAttribute(positions,i+1),pc=new T.Vector3().fromBufferAttribute(positions,i+2);assert(new T.Triangle(pa,pb,pc).getArea()<1e-9,'only zero-area source triangles may lack AO');}assert(Array.from(a.array).every(Number.isFinite));assert(Array.from(a.array).every(v=>v>=0&&v<=1));
   const m=Array.isArray(o.material)?o.material[0]:o.material;const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s);
   assert.equal(s.uniforms.uArcusExteriorAo.value,texture);assert(s.fragmentShader.includes('reflectedLight.indirectDiffuse*=arcusShelter'));assert(!s.fragmentShader.includes('reflectedLight.directDiffuse*=arcusShelter'));assert(!s.fragmentShader.includes('max(.55,arcusSurface.r)'),'legacy contact must not double up');
  });assert.equal(root,2);assert.equal(tail,3);
 }
 for(const original of originals){if(!original.o.userData.arcusExteriorAoTriangles)continue;const g=original.o.geometry;
  assert.equal(g.attributes.position.count/3,original.triangles);for(const[k,hash]of Object.entries(original.attributes))assert.equal(digest(g.attributes[k].array),hash,k+' preserved');assert.deepEqual(original.o.matrix.elements,original.matrix.elements);
 }
 assert.equal(runtime.levels.get(0).triangles,99819);runtime.dispose();runtime.dispose();assert.equal(disposed,1);assert.equal(texture.colorSpace,T.NoColorSpace);
});
test('AO data rejects incomplete or invalid bindings',()=>{
 assert.throws(()=>createArcusExteriorAo(new T.Texture(),{...manifest,version:2},input()),/Unsupported/);
 assert.throws(()=>createArcusExteriorAo(new T.Texture(),manifest,new Float32Array(15)),/Invalid/);
});
