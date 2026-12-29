import {Constants} from '@babylonjs/core/Engines/constants.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import * as THREE from 'three';import {GLTFLoader}from 'three/addons/loaders/GLTFLoader.js';
import {prepareArcus}from '../src/aircraft/arcus/arcus-s-aircraft.js';import{createArcusCockpitAssets}from '../src/aircraft/arcus/arcus-cockpit-assets.js';
import {createArcusAsiPaint}from '../src/aircraft/arcus/arcus-asi-paint.js';
const hash=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
async function scene(name){const b=fs.readFileSync(new URL('../public/models/arcus-s/'+name,import.meta.url)),l=new GLTFLoader();l.register(()=>({name:'TEST',loadTexture:async()=>new THREE.Texture()}));return(await l.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
async function aircraft(enabled){const assets=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),new THREE.Texture()),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:assets,asiReference:enabled,instrumentFinish:false});return{api,assets,dispose(){api.dispose();assets.dispose();}};}
const name=o=>o.userData.simulator_node_name??o.parent?.userData.simulator_node_name??o.name;
function otherTriangles(g){const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,ix=g.index,out=[];for(let i=0;i<(ix?.count??p.count);i+=3){const ids=[0,1,2].map(k=>ix?ix.getX(i+k):i+k);if(ids.every(j=>Math.hypot(p.getX(j),p.getY(j)-.136)<.048))continue;out.push(ids.map(j=>[p.getX(j),p.getY(j),p.getZ(j),n.getX(j),n.getY(j),n.getZ(j),u.getX(j),u.getY(j)].map(v=>v.toFixed(6)).join(',')).sort().join('|'));}return out.sort();}
test('one front ASI is rebuilt below 100k without changing the other instruments, canopy, pivots or material batching',async()=>{
 const a=await aircraft(false),b=await aircraft(true),old=new Map();a.api.model.traverse(o=>{if(o.isMesh)old.set(o.name,o);});assert.equal(a.api.triangles,99987);assert.equal(b.api.triangles,99996);let roles=[];
 b.api.model.traverse(o=>{if(!o.isMesh)return;const before=old.get(o.name);assert(before);assert(o.position.equals(before.position));assert(o.quaternion.equals(before.quaternion));
  const role=o.userData.arcusAsiRole;if(!role){assert.equal(hash(o.geometry.attributes.position.array),hash(before.geometry.attributes.position.array),o.name);assert.equal(hash(o.geometry.attributes.normal.array),hash(before.geometry.attributes.normal.array),o.name);return;}
  roles.push(role);assert.equal(o.material.userData.arcusAsiRole,role);assert(o.material.customProgramCacheKey().includes('asi-reference-'+role));
  if(role==='bezel'||role==='glass'){assert.deepEqual(otherTriangles(o.geometry),otherTriangles(before.geometry));assert(o.geometry.attributes.arcusAsiProfile);}
  if(role==='fasteners'){assert.equal(hash(o.geometry.attributes.position.array),hash(before.geometry.attributes.position.array));assert.equal(hash(o.geometry.attributes.normal.array),hash(before.geometry.attributes.normal.array));assert.equal(hash(o.geometry.attributes.uv.array),hash(before.geometry.attributes.uv.array));}
  if(role==='pocket'){assert.equal(o.geometry.attributes.position.count,before.geometry.attributes.position.count);assert.equal(hash(o.geometry.attributes.uv2.array),hash(before.geometry.attributes.uv2.array));let moved=0;const p=o.geometry.attributes.position,q=before.geometry.attributes.position;for(let i=0;i<p.count;i++){assert(Math.abs(p.getY(i)-q.getY(i))<1e-8);assert(Math.abs(p.getZ(i)-q.getZ(i))<1e-8);const d=q.getX(i)-p.getX(i);assert(d>=-1e-7&&d<=.001201);if(d>.001)moved++;}assert(moved>0);}
 });
 assert.deepEqual(roles.sort(),['bezel','dial','glass','panel','panel','pocket','pointer','fasteners'].sort());
 assert.equal(old.size,(()=>{let n=0;b.api.model.traverse(o=>{if(o.isMesh)n++;});return n;})());a.dispose();b.dispose();
});
test('prototype retains the mechanical calibration and illumination and keeps its surfaces physically separated',async()=>{
 const a=await aircraft(false),b=await aircraft(true);let needleA,needleB,dial,lens;
 for(const [runtime,which]of [[a,'a'],[b,'b']])runtime.api.model.traverse(o=>{if(name(o)==='FRONT | ASI_NEEDLE'){if(which==='a')needleA=o;else needleB=o;}if(which==='b'&&o.userData.arcusAsiRole==='dial')dial=o;if(which==='b'&&o.userData.arcusAsiRole==='glass')lens=o;});
 for(const iasKph of [0,40,107,200,250,300]){const d={iasKph,altitudeM:1474,varioMps:1.2,headingDeg:71,qnhHpa:1013};a.api.controls.setFlightData(d);b.api.controls.setFlightData(d);assert(needleA.parent.quaternion.angleTo(needleB.parent.quaternion)<1e-7);}
 for(const value of [0,.5,1]){a.api.controls.setInstrumentLighting(value);b.api.controls.setInstrumentLighting(value);assert.equal(needleB.material.emissiveIntensity,needleA.material.emissiveIntensity);}
 const db=new THREE.Box3().setFromObject(dial),lb=new THREE.Box3().setFromObject(lens),nb=new THREE.Box3().setFromObject(needleB);assert(db.min.z>nb.max.z);assert(lb.max.z<nb.min.z);
 for(const m of [lens.material,needleB.material]){const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};m.onBeforeCompile(shader);assert(!shader.fragmentShader.includes('uTime'));if(m===lens.material){assert(shader.fragmentShader.includes('reflectedLight.directSpecular+reflectedLight.indirectSpecular'));assert(shader.fragmentShader.includes('asiLensEdge'));assert.equal(m.clearcoat,0);assert.equal(m.ior,1.52);assert(m.depthTest&&!m.depthWrite);}}
 a.dispose();b.dispose();
});
test('transferred prototype geometry and materials are released once; shared reflection remains host-owned',async()=>{
 const assets=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),new THREE.Texture()),reflection=new THREE.CubeTexture(),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:assets,reflection,instrumentFinish:false});let reflectionDisposals=0;reflection.addEventListener('dispose',()=>reflectionDisposals++);const counts=[];
 api.model.traverse(o=>{if(!o.userData.arcusAsiRole)return;const state={g:0,m:0};o.geometry.addEventListener('dispose',()=>state.g++);o.material.addEventListener('dispose',()=>state.m++);counts.push(state);});
 api.dispose();api.dispose();assets.dispose();assets.dispose();for(const c of counts){assert.equal(c.g,1);assert.equal(c.m,1);}assert.equal(reflectionDisposals,0);reflection.dispose();
});
test('local powder coat is deterministic, mipmapped non-colour data shared by the two panel materials and freed once',async()=>{
 const one=createArcusAsiPaint(),two=createArcusAsiPaint();assert.equal(hash(one.image.data),hash(two.image.data));assert.equal(one.image.width,256);assert.equal(one.image.height,256);assert.equal(one.gammaSpace,false);assert.equal(one.samplingMode,Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);assert.equal(one.wrapU,Constants.TEXTURE_WRAP_ADDRESSMODE);assert(one.generateMipmaps);let average=0,min=255,max=0;for(let i=3;i<one.image.data.length;i+=4){const h=one.image.data[i];average+=h;min=Math.min(min,h);max=Math.max(max,h);}average/=256*256;assert(average>125&&average<130);assert(max-min>70);one.dispose();two.dispose();
 const runtime=await aircraft(true),paint=new Set();let panels=0,screws=0;
 runtime.api.model.traverse(o=>{if(!['panel','fasteners'].includes(o.userData.arcusAsiRole))return;const s={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};o.material.onBeforeCompile(s);
  assert(!s.fragmentShader.includes('uTime'));
  if(o.userData.arcusAsiRole==='panel'){panels++;paint.add(s.uniforms.uAsiPowderPaint.value);assert(s.uniforms.uAsiPaintToAircraft.value.isMatrix4);assert(s.fragmentShader.includes('reflectedLight.indirectDiffuse*=1.-max(asiMountContact'));assert(!s.fragmentShader.includes('reflectedLight.directDiffuse*='));assert(s.fragmentShader.includes('textureGrad(uAsiPowderPaint,asiPaintUv,asiPaintDx,asiPaintDy)'));}
  else{screws++;assert(s.fragmentShader.includes('asiScrewHeight=-.00012'));assert(s.fragmentShader.includes('asiMachiningResolved'));assert(s.fragmentShader.includes('fwidth(asiScrewQ)'));const p=o.geometry.attributes.position,ix=o.geometry.index;let triangles=0;for(let i=0;i<(ix?.count??p.count);i+=3){const ids=[0,1,2].map(k=>ix?ix.getX(i+k):i+k);if(ids.every(j=>Math.hypot(Math.abs(p.getX(j))-.03608,Math.abs(p.getY(j)-.136)-.03608)<.00255))triangles++;}assert.equal(triangles,192,'four original 48-triangle mounting heads');}
 });
 assert.equal(panels,2);assert.equal(screws,1);assert.equal(paint.size,1);let releases=0;[...paint][0].onDisposeObservable.add(()=>releases++);runtime.dispose();assert.equal(releases,1);
});
