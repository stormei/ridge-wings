import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,PlaneGeometry,MeshStandardMaterial,MeshBasicMaterial,Texture,Vector2,ShaderLib} from 'three';
import {prepareImportedDiscusMaterials} from '../aircraft/discus2c-rebuild/cockpit-materials.js';
import {createDiscusCanopyGlass} from '../aircraft/discus2c-rebuild/cockpit-optics.js';
import {bindAuthoredTransmission} from '../src/aircraft/powered/authored-transmission.js';

test('only the clear canopy variant is visible and both exterior registrations are restored',async()=>{
 const scene=new Group(),associations=new Map(),names=['GF_CANOPY_WINDSHIELD_BLUE_200','GF_CANOPY_WINDSHIELD_CLEAR_200','$REG_RIGHT','$REG_LEFT','DISCUS2C_DECALS'];
 const materials=names.map(name=>({name,pbrMetallicRoughness:{roughnessFactor:.03},...(name==='DISCUS2C_DECALS'?{alphaMode:'BLEND'}:{})}));
 const meshes=names.map((name,i)=>{const mesh=new Mesh(new PlaneGeometry(),new MeshStandardMaterial({name}));mesh.name=['Canopy_Window_Slider','Canopy_Window_Slider_Clear','EXT_REG_RIGHT','EXT_REG_LEFT','DECAL_TAIL_LEFT'][i];scene.add(mesh);associations.set(mesh,{meshes:i,primitives:0});return mesh;});
 const calls=[];const result=await prepareImportedDiscusMaterials({scene,parser:{associations,json:{materials,meshes:names.map((_,i)=>({primitives:[{material:i}]})),images:[],textures:[]}}},{displays:{material(name,options){calls.push({name,options});return new MeshBasicMaterial({transparent:options?.transparent});}}});
 assert.equal(meshes[0].visible,false);assert.equal(meshes[1].visible,true);assert.ok(result.glassObjects.includes(meshes[1]));
 for(const mesh of meshes.slice(2,4)){assert.equal(mesh.visible,true);assert.equal(mesh.userData.exteriorRegistration,true);assert.equal(mesh.material.transparent,true);}
 assert.deepEqual(calls.map(x=>x.name),['registrationExterior','registrationExterior']);assert.ok(calls.every(x=>x.options.lit));
 assert.equal(meshes[4].visible,true);assert.equal(meshes[4].material.transparent,true);
});

test('canopy micro-surface shading composes with opaque depth rejection and eye-space transmission',()=>{
 const source=new MeshStandardMaterial(),material=createDiscusCanopyGlass(source,{name:'GF_CANOPY_WINDSHIELD_CLEAR_100'});
 assert.equal(material.transmission,1);assert.equal(material.ior,1.49);assert.equal(material.thickness,.0025);
 const restore=bindAuthoredTransmission(material,new Texture(),new Vector2(800,600),new Texture());
 const shader={uniforms:{},fragmentShader:ShaderLib.physical.fragmentShader};material.onBeforeCompile(shader,{});
 assert.match(shader.fragmentShader,/roughnessFactor=clamp/);assert.match(shader.fragmentShader,/authoredOpaqueDepth/);
 assert.match(shader.fragmentShader,/vec3 pos = -vViewPosition/);assert.doesNotMatch(shader.fragmentShader,/vec3 pos = vWorldPosition/);
 restore();
});
