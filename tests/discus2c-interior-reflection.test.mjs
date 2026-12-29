import {pixel,pane,world,group,FlightMaterial,Vector2,Vector3,Color3,Quaternion,fragment} from './fixtures/discus.mjs';
import {captureFixture} from './fixtures/cockpit-capture.mjs';
import {InspectionCamera} from '../src/rendering/babylon/inspection.js';
import test from 'node:test';
import assert from 'node:assert/strict';

import {createDiscusCanopyReflection,isDiscusInteriorReflectionMesh,projectDiscusInteriorRay} from '../aircraft/discus2c-rebuild/canopy-reflection.js';
import {createDiscusCanopyGlass,createDiscusInstrumentGlass} from '../aircraft/discus2c-rebuild/cockpit-optics.js';
import {bindAuthoredTransmission} from '../src/aircraft/powered/authored-transmission.js';

function renderer(t){
 const mock=captureFixture(t,world);
 mock.render=target=>{mock.captured=target.renderList.slice();};
 return mock;
}
function fixture(){
 const aircraft=group(),model=group();aircraft.attach(model);
 const normalMap=pixel(),weather=pixel();weather.isRenderTarget=true;
 const material=new FlightMaterial({color:Color3.FromHexString('#777777').toLinearSpace(true),roughness:.7,normalMap});
 const surfaces=['dashboard','left sidewall','right sidewall','seat and harness','rear canopy rail'].map(name=>{
  const mesh=pane(material);mesh.name=name;mesh.userData.discusInterior=true;model.attach(mesh);return mesh;
 });
 const display=pane(new FlightMaterial({unlit:true,map:pixel()}));display.userData.discusInterior=true;model.attach(display);
 const glassMaterial=createDiscusCanopyGlass(new FlightMaterial(),{name:'CLEAR'});glassMaterial.envMap=weather;
 const glass=pane(glassMaterial);glass.userData.discusInterior=true;model.attach(glass);
 const camera=new InspectionCamera();camera.position.set(.1,.3,.8);
 return {aircraft,model,surfaces,display,glass,camera,normalMap,getPilotEye:target=>(target??new Vector3()).set(0,.3,.75)};
}

test('canopy points outside a captured surface resolve its near side, and inside points resolve the exit',()=>{
 const probe=new Vector3(),ray=new Vector3(0,0,-1);
 assert.ok(Vector3.Distance(projectDiscusInteriorRay(new Vector3(0,0,2),ray,probe,1),new Vector3(0,0,1))<1e-12);
 assert.ok(Vector3.Distance(projectDiscusInteriorRay(new Vector3(0,0,.5),ray,probe,1),new Vector3(0,0,-1))<1e-12);
 assert.equal(projectDiscusInteriorRay(new Vector3(0,0,2),ray.clone().negate(),probe,1),null);
 const translatedProbe=new Vector3(20000,4000,-10000);
 assert.ok(Vector3.Distance(projectDiscusInteriorRay(translatedProbe.clone().add(new Vector3(0,0,2)),ray,translatedProbe,1),new Vector3(0,0,1))<1e-12);
});

test('full cockpit cube captures all directions, source PBR detail and live screens without mutating the aircraft',async t=>{
 const f=fixture(),r=renderer(t),visual={...f,glass:[f.glass]};
 const original=f.glass.material.onBeforeCompile;
 const reflection=createDiscusCanopyReflection(visual,f.aircraft,r,[]);
 reflection.update(f.camera,true,0);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(reflection.count,6);assert.equal(reflection.stats.faceRenders,6);
 assert.ok(f.surfaces.every(isDiscusInteriorReflectionMesh));assert.equal(isDiscusInteriorReflectionMesh(f.glass),false);
 assert.equal(r.renders[0].getRenderWidth(),512);
 assert.equal(r.captured.length,6);assert(r.captured.every(mesh=>mesh.material.getClassName()==='ShaderMaterial'));
 assert.equal(f.surfaces[0].material.normalMap,f.normalMap);assert.equal(f.surfaces[0].material.roughness,.7);
 assert.equal(f.display.material.unlit,true);assert(f.display.material.map);
 const restore=bindAuthoredTransmission(f.glass.material,pixel(),new Vector2(800,600),pixel());
 const shader={uniforms:{},fragmentShader:fragment};f.glass.material.onBeforeCompile(shader,{});
 assert.match(shader.fragmentShader,/samplerCube uDiscusInterior/);assert.match(shader.fragmentShader,/authoredOpaqueDepth/);
 assert.match(shader.fragmentShader,/roughnessFactor=clamp/);assert.doesNotMatch(shader.fragmentShader,/vec3 pos = vWorldPosition/);
 reflection.update(f.camera,false,100);assert.equal(shader.uniforms.uDiscusInteriorReady.value,0);
 restore();reflection.dispose();assert.equal(f.glass.material.onBeforeCompile,original);
});

test('reflection capture refreshes screen content without relighting or head movement and stays local far from the origin',async t=>{
 const f=fixture(),r=renderer(t),reflection=createDiscusCanopyReflection({...f,glass:[f.glass]},f.aircraft,r,[]);
 reflection.update(f.camera,true,0);await new Promise(resolve=>setImmediate(resolve));
 for(let i=0;i<6;i++)reflection.update(f.camera,true,1000+i*20);
 assert.equal(reflection.stats.bakes,2);
 f.aircraft.position.set(10000,4000,-20000);Quaternion.RotationYawPitchRollToRef(.4,0,0,f.aircraft.quaternion);f.aircraft.updateMatrixWorld(true);
 f.camera.position.copyFrom(Vector3.TransformCoordinates(new Vector3(.1,.3,.8),f.aircraft.node.getWorldMatrix()));f.camera.quaternion.copyFrom(f.aircraft.quaternion);
 reflection.update(f.camera,true,2000);
 const shader={uniforms:{},fragmentShader:fragment};f.glass.material.onBeforeCompile(shader,{});
 const localEye=shader.uniforms.uDiscusViewToInterior.value.getTranslation();
 assert.ok(Vector3.Distance(localEye,new Vector3(.1,.3,.8))<1e-9);
 assert.ok(Math.abs(shader.uniforms.uDiscusViewToInterior.value.m[0]-1)<1e-9);
 reflection.dispose();
});

test('instrument reflection radiance compensates transparent lens coverage exactly once',t=>{
 const f=fixture(),lens=pane(createDiscusInstrumentGlass(new FlightMaterial(),{name:'GAUGE_GLASS',pbrMetallicRoughness:{roughnessFactor:.13}}));
 lens.userData.instrumentGlass=true;f.model.attach(lens);const original=lens.material.onBeforeCompile;
 const reflection=createDiscusCanopyReflection({...f,glass:[f.glass]},f.aircraft,renderer(t),[]);
 const shader={uniforms:{},fragmentShader:fragment};lens.material.onBeforeCompile(shader,{});
 assert.match(shader.fragmentShader,/cockpit\.a\*reflectedLight.indirectSpecular\)\/lensAlpha/);
 assert.equal(shader.uniforms.uDiscusInteriorStrength.value,1);
 assert.equal(lens.material.depthWrite,false);assert.equal(lens.material.transmission,0);
 reflection.dispose();assert.equal(lens.material.onBeforeCompile,original);
});
