import {pixel,pane,group,FlightMaterial,Vector2,fragment} from './fixtures/discus.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

import {prepareImportedDiscusMaterials} from '../aircraft/discus2c-rebuild/cockpit-materials.js';
import {createDiscusCanopyGlass} from '../aircraft/discus2c-rebuild/cockpit-optics.js';
import {bindAuthoredTransmission} from '../src/aircraft/powered/authored-transmission.js';

test('only the clear canopy variant is visible and both exterior registrations are restored',async()=>{
 const scene=group(),names=['GF_CANOPY_WINDSHIELD_BLUE_200','GF_CANOPY_WINDSHIELD_CLEAR_200','$REG_RIGHT','$REG_LEFT','DISCUS2C_DECALS'];
 const materials=names.map(name=>({name,pbrMetallicRoughness:{roughnessFactor:.03},...(name==='DISCUS2C_DECALS'?{alphaMode:'BLEND'}:{})}));
 const meshes=names.map((name,i)=>{const mesh=pane(new FlightMaterial({name}));mesh.name=['Canopy_Window_Slider','Canopy_Window_Slider_Clear','EXT_REG_RIGHT','EXT_REG_LEFT','DECAL_TAIL_LEFT'][i];scene.attach(mesh);mesh.gltfNode=i;return mesh;});
 const calls=[];const result=await prepareImportedDiscusMaterials({scene,json:{nodes:names.map((_,mesh)=>({mesh})),materials,meshes:names.map((_,i)=>({primitives:[{material:i}]})),images:[],textures:[]}},{displays:{material(name,options){calls.push({name,options});return new FlightMaterial({unlit:true,transparent:options?.transparent});}}});
 assert.equal(meshes[0].visible,false);assert.equal(meshes[1].visible,true);assert.ok(result.glassObjects.includes(meshes[1]));
 for(const mesh of meshes.slice(2,4)){assert.equal(mesh.visible,true);assert.equal(mesh.userData.exteriorRegistration,true);assert.equal(mesh.material.transparent,true);}
 assert.deepEqual(calls.map(x=>x.name),['registrationExterior','registrationExterior']);assert.ok(calls.every(x=>x.options.lit));
 assert.equal(meshes[4].visible,true);assert.equal(meshes[4].material.transparent,true);
});

test('canopy micro-surface shading composes with opaque depth rejection and eye-space transmission',()=>{
 const source=new FlightMaterial(),material=createDiscusCanopyGlass(source,{name:'GF_CANOPY_WINDSHIELD_CLEAR_100'});
 assert.equal(material.transmission,1);assert.equal(material.ior,1.49);assert.equal(material.thickness,.0025);
 const restore=bindAuthoredTransmission(material,pixel(),new Vector2(800,600),pixel());
 const shader={uniforms:{},fragmentShader:fragment};material.onBeforeCompile(shader,{});
 assert.match(shader.fragmentShader,/roughnessFactor=clamp/);assert.match(shader.fragmentShader,/authoredOpaqueDepth/);
 assert.match(shader.fragmentShader,/vec3 pos = -vViewPosition/);assert.doesNotMatch(shader.fragmentShader,/vec3 pos = vWorldPosition/);
 restore();
});
