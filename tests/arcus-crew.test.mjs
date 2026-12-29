import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {fitArcusCrew} from '../src/aircraft/arcus/arcus-crew.js';
test('ASK21 crew trial fits both eyes, hides the occupied camera seat, culls at distance and disposes once',async()=>{
 const data=fs.readFileSync(new URL('../public/models/sailplane/ask21-crew.glb',import.meta.url));
 const loader=new GLTFLoader();loader.register(()=>({name:'TEST_TEXTURE',loadTexture:async()=>new THREE.Texture()}));
 const source=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')).scene;
 const eyes=[new THREE.Vector3(0,.27,1.77),new THREE.Vector3(0,.33,.67)],reflection=new THREE.CubeTexture();
 const geometry=source.getObjectByName('copilot').geometry;let released=0;geometry.addEventListener('dispose',()=>released++);
 const faceTexture=new THREE.Texture();let faceReleased=0;faceTexture.addEventListener('dispose',()=>faceReleased++);
 const crew=fitArcusCrew(source,eyes,{reflection,faceTexture});assert.equal(crew.occupants.length,2);
 const uniforms=[],details=new Set();for(const occupant of crew.occupants){const materials=new Set();occupant.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);});
  for(const material of materials){assert(material.map,'Original atlas retained');assert.equal(material.clearcoat,0);const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};material.onBeforeCompile(shader);assert(shader.fragmentShader.includes('crewFabric'));assert(shader.fragmentShader.includes('crewResolved'));assert.equal(shader.uniforms.uCrewFace.value,faceTexture,'Both seats share the face patch');assert(shader.fragmentShader.includes('if(crewFace>.5)'));uniforms.push(shader.uniforms.uCrewShirt.value.toGammaSpace(true).toHexString());details.add(shader.uniforms.uCrewDetail.value);}}
 assert.equal(details.size,1,'Both occupants share one static PBR detail texture');
 const detail=[...details][0];assert.equal(detail.image.width,128);assert.equal(detail.gammaSpace,false);assert(detail.generateMipmaps);
 let detailReleased=0;detail.onDisposeObservable.add(()=>detailReleased++);
 assert.equal(new Set(uniforms).size,2,'Distinct front and rear clothing colours');
 const heads=crew.heads,positions=heads.map(h=>h.meshes.map(m=>Array.from(m.geometry.attributes.position.array)));
 let turning=false,independent=false,previous=heads.map(h=>h.pose.yaw);
 for(let frame=0;frame<3600;frame++){
  crew.update(1/60,{bank:.3});
  heads.forEach((head,i)=>{const pose=head.pose;assert(Math.abs(pose.yaw)<=.76);assert(Math.abs(pose.yaw-previous[i])<.045);assert(head.matrix.elements.every(Number.isFinite));previous[i]=pose.yaw;});
  turning||=Math.abs(heads[0].pose.yaw)>.1;independent||=Math.abs(heads[0].pose.yaw-heads[1].pose.yaw)>.1;
 }
 assert(turning&&independent,'Smooth independent head scans');
 const paused=heads.map(h=>h.matrix.clone());crew.update(0,{bank:-1});heads.forEach((h,i)=>assert(h.matrix.equals(paused[i])));
 heads.forEach((h,i)=>h.meshes.forEach((mesh,j)=>{
  assert.deepEqual(Array.from(mesh.geometry.attributes.position.array),positions[i][j]);
  const weights=mesh.geometry.attributes.crewHeadWeight,vertices=mesh.geometry.attributes.position;
  for(let k=0;k<weights.count;k++){
   if(vertices.getY(k)<.7)assert.equal(weights.getX(k),0,'Lower body stays fixed');
   if(vertices.getY(k)-(i?.06355:0)<.895&&Math.abs(vertices.getX(k)-.0033)>.18)assert.equal(weights.getX(k),0,'Shoulders stay fixed');
  }
  assert(h.pivot.clone().applyMatrix4(h.matrix).distanceTo(h.pivot)<1e-8,'Rotation retains the neck pivot');
  const depth={uniforms:{},vertexShader:THREE.ShaderLib.depth.vertexShader};mesh.customDepthMaterial.onBeforeCompile(depth);assert.equal(depth.uniforms.uCrewHead.value,h.matrix);assert(depth.vertexShader.includes('crewHeadWeight'));
 }));
 for(const o of crew.occupants){assert(new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).x<.60);assert.equal(o.scale.x,1);assert(o.visible);}
 crew.setView(true,0);assert(!crew.occupants[0].visible&&crew.occupants[1].visible);
 crew.setView(true,1);assert(crew.occupants[0].visible&&!crew.occupants[1].visible);
 crew.setView(false,1);assert(crew.occupants.every(o=>o.visible));crew.setDistance(200);assert(crew.occupants.every(o=>!o.visible));crew.setDistance(22);assert(crew.occupants.every(o=>o.visible));
 let externalReleased=0;reflection.addEventListener('dispose',()=>externalReleased++);crew.dispose();crew.dispose();assert.equal(released,1);assert.equal(detailReleased,1);assert.equal(faceReleased,1);assert.equal(externalReleased,0);reflection.dispose();
});
