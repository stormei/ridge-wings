import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {bindEurofox} from '../src/aircraft/powered/eurofox2k-aircraft.js';
test('Eurofox finish retains geometry and livery, separates materials and preserves borrowed reflections',async()=>{
 const bytes=fs.readFileSync(new URL('../public/models/eurofox-2k/eurofox-2k.glb',import.meta.url));
 const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
 const gltf=await loadFlightGLTF(scene,'eurofox.glb',{bytes,imageDecoder:()=>({width:512,height:512})});
 const source=[];gltf.scene.traverse(mesh=>{if(mesh.isMesh)source.push({mesh,geometry:mesh.geometry,position:mesh.geometry.attributes.position.array.slice(),normal:mesh.geometry.attributes.normal.array.slice(),uv:mesh.geometry.attributes.uv?.array.slice(),materials:Array.isArray(mesh.material)?mesh.material:[mesh.material]});});
 const texture=()=>RawTexture.CreateRGBATexture(new Uint8Array(4),1,1,scene);
 const reflection=texture();let reflectionDisposals=0;reflection.onDisposeObservable.add(()=>reflectionDisposals++);
 const composite={color:texture(),depth:texture(),size:new Vector2(1280,720)};
 const visual=bindEurofox(gltf,{reflection,transmission:composite,rotationY:0});
 assert.equal(visual.triangles,193485);for(const [partName,parentName] of [['GEOMETRY_WING_FAIR_R243_L','AIRFRAME_STATIC.001'],['GEOMETRY_WING_FAIR_R243_R','AIRFRAME_STATIC.001'],['GEOMETRY_FLAPERON_FAIR_R243_L','AILERON_L.001'],['GEOMETRY_FLAPERON_FAIR_R243_R','AILERON_R.001']]){const part=gltf.scene.getObjectByName(partName);assert(part?.userData.eurofoxAuthoredSurfaceNormals);assert.equal(part.parent.name,parentName.replaceAll('.', ''));assert(part.position.length()<1e-6);assert(Math.abs(part.quaternion.w-1)<1e-6);assert(Vector3.Distance(part.scale,Vector3.One())<1e-6);}const cowl=gltf.scene.getObjectByName('GEOMETRY_COWLING_FAIR_R238');const cp=cowl.geometry.attributes.position,ci=cowl.geometry.index,edges=new Map();const key=i=>[cp.getX(i),cp.getY(i),cp.getZ(i)].map(x=>x.toFixed(7)).join(',');for(let i=0;i<ci.count;i+=3){const ids=[ci.getX(i),ci.getX(i+1),ci.getX(i+2)];for(let k=0;k<3;k++){const a=key(ids[k]),b=key(ids[(k+1)%3]);const edge=a<b?a+'|'+b:b+'|'+a;edges.set(edge,(edges.get(edge)||0)+1);}}assert([...edges.values()].every(n=>n===2),'Cowling must have exactly two faces per welded edge');const floor=gltf.scene.getObjectByName('GEOMETRY_COCKPIT_FLOOR_R240');assert(floor);floor.geometry.computeBoundingBox();assert(floor.geometry.boundingBox.min.y>.734,'Floor must stay above the underside clearance datum');assert.equal(floor.geometry.index.count/3,96);assert(gltf.scene.getObjectByName('GEOMETRY_FLOOR_BOOTS_R240'));for(const name of ['GEOMETRY_WINDSHIELD_R239','GEOMETRY_COCKPIT_FLOOR_R240','GEOMETRY_FLOOR_BOOTS_R240']){const part=gltf.scene.getObjectByName(name);assert(part.position.length()<1e-6,'New parts must stay in the static local datum');assert(Math.abs(part.quaternion.w-1)<1e-6);assert(Vector3.Distance(part.scale,Vector3.One())<1e-6);}const screen=gltf.scene.getObjectByName('GEOMETRY_WINDSHIELD_R239');assert(screen?.userData.eurofoxAuthoredSurfaceNormals);assert.equal(screen.geometry.index.count/3,6144);assert.equal(visual.controls.manifest.joints.length,69);
 assert(visual.materialFinish.paint>0&&visual.materialFinish.fabric>0&&visual.materialFinish.glass>0&&visual.materialFinish.metal>0);
 for(const s of source){
  const current=s.mesh.geometry;if(s.mesh.userData.eurofoxAuthoredSurfaceNormals){assert.equal(current,s.geometry);assert.deepEqual(current.attributes.normal.array,s.normal);}assert.deepEqual(current.attributes.position.array,s.position);if(s.uv)assert.deepEqual(current.attributes.uv.array,s.uv);if(!s.mesh.userData.eurofoxRepairedNormals){assert.equal(current,s.geometry);assert.deepEqual(current.attributes.normal.array,s.normal);}else{for(let i=0;i<current.attributes.normal.count;i++)assert(Math.abs(Vector3.FromArray(current.attributes.normal.array,3*i).length()-1)<1e-4);}
  const materials=Array.isArray(s.mesh.material)?s.mesh.material:[s.mesh.material];
  for(const[m,original]of materials.map((m,i)=>[m,s.materials[i]])){
   if(/R198 \|/.test(m.name)){assert.equal(m.map,original.map,'Livery UV/map must remain authored');assert.equal(m.metalness,0);assert(m.clearcoat>0&&m.clearcoat<.3);assert.equal(m.normalMap,null);}
   if(m.userData.eurofoxGlazing){assert.equal(m.userData.exteriorAcrylic,true);assert.equal(m.depthWrite,false);assert.equal(m.metalness,0);assert.equal(m.color.toLuminance(),0);assert.equal(s.mesh.userData.foregroundCastsShadow,false);}
   if(m.userData.eurofoxFinish==='rubber')assert(m.roughness>.7);
   if(m.userData.eurofoxFinish==='metal')assert(m.metalness>.8);
  }
 }
 visual.setFlightData({iasKph:130,altitudeM:800});visual.update({propellerRPM:1800,ignition:2},1/60);
 visual.dispose();visual.dispose();assert.equal(reflectionDisposals,0,'Host reflection cube is borrowed, never disposed with aircraft');assert.equal(scene.transformNodes.length,0);engine.dispose();
});
