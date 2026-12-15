import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createDiscusCanopyReflection,isDiscusInteriorReflectionMesh,projectDiscusInteriorRay} from '../aircraft/discus2c-rebuild/canopy-reflection.js';
import {createDiscusCanopyGlass,createDiscusInstrumentGlass} from '../aircraft/discus2c-rebuild/cockpit-optics.js';
import {bindAuthoredTransmission} from '../src/aircraft/powered/authored-transmission.js';

function renderer(){
 let target=null,alpha=.7,color=new T.Color(.1,.2,.3);const renders=[];
 return {renders,coordinateSystem:T.WebGLCoordinateSystem,xr:{enabled:true},shadowMap:{autoUpdate:true},autoClear:false,toneMapping:T.AgXToneMapping,
  getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearColor:c=>c.copy(color),getClearAlpha:()=>alpha,
  setClearColor(c,a){color=new T.Color(c);alpha=a;},setRenderTarget(t){target=t;},async compileAsync(){},
  render(scene,camera){renders.push({meshes:scene.children.filter(o=>o.isMesh),target,camera});}};
}
function fixture(){
 const aircraft=new T.Group(),model=new T.Group();aircraft.add(model);
 const normalMap=new T.Texture(),weather=new T.CubeTexture();weather.isRenderTargetTexture=true;
 const material=new T.MeshStandardMaterial({color:0x777777,roughness:.7,normalMap});
 const surfaces=['dashboard','left sidewall','right sidewall','seat and harness','rear canopy rail'].map(name=>{
  const mesh=new T.Mesh(new T.PlaneGeometry(.1,.1),material);mesh.name=name;mesh.userData.discusInterior=true;model.add(mesh);return mesh;
 });
 const display=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:new T.Texture()}));display.userData.discusInterior=true;model.add(display);
 const glassMaterial=createDiscusCanopyGlass(new T.MeshStandardMaterial(),{name:'CLEAR'});glassMaterial.envMap=weather;
 const glass=new T.Mesh(new T.PlaneGeometry(),glassMaterial);glass.userData.discusInterior=true;model.add(glass);
 const camera=new T.PerspectiveCamera();camera.position.set(.1,.3,.8);
 return {aircraft,model,surfaces,display,glass,camera,normalMap,getPilotEye:target=>(target??new T.Vector3()).set(0,.3,.75)};
}

test('canopy points outside a captured surface resolve its near side, and inside points resolve the exit',()=>{
 const probe=new T.Vector3(),ray=new T.Vector3(0,0,-1);
 assert.ok(projectDiscusInteriorRay(new T.Vector3(0,0,2),ray,probe,1).distanceTo(new T.Vector3(0,0,1))<1e-12);
 assert.ok(projectDiscusInteriorRay(new T.Vector3(0,0,.5),ray,probe,1).distanceTo(new T.Vector3(0,0,-1))<1e-12);
 assert.equal(projectDiscusInteriorRay(new T.Vector3(0,0,2),ray.clone().negate(),probe,1),null);
 const translatedProbe=new T.Vector3(20000,4000,-10000);
 assert.ok(projectDiscusInteriorRay(translatedProbe.clone().add(new T.Vector3(0,0,2)),ray,translatedProbe,1).distanceTo(new T.Vector3(0,0,1))<1e-12);
});

test('full cockpit cube captures all directions, source PBR detail and live screens without mutating the aircraft',async()=>{
 const f=fixture(),r=renderer(),visual={...f,glass:[f.glass]};
 const original=f.glass.material.onBeforeCompile;
 const reflection=createDiscusCanopyReflection(visual,f.aircraft,r,[]);
 reflection.update(f.camera,true,0);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(reflection.count,6);assert.equal(r.renders.length,6);
 assert.ok(f.surfaces.every(isDiscusInteriorReflectionMesh));assert.equal(isDiscusInteriorReflectionMesh(f.glass),false);
 const frame=r.renders[0];assert.equal(frame.target.width,512);assert.equal(frame.camera.far,2.5);
 const capture=frame.meshes.find(mesh=>mesh.geometry===f.surfaces[0].geometry);
 assert.notEqual(capture.material,f.surfaces[0].material);assert.equal(capture.material.normalMap,f.normalMap);assert.equal(capture.material.roughness,.7);
 assert.equal(frame.meshes.find(mesh=>mesh.geometry===f.display.geometry).material.map,f.display.material.map);
 assert.equal(r.getRenderTarget(),null);assert.equal(r.getClearAlpha(),.7);assert.equal(r.toneMapping,T.AgXToneMapping);assert.equal(r.shadowMap.autoUpdate,true);
 const restore=bindAuthoredTransmission(f.glass.material,new T.Texture(),new T.Vector2(800,600),new T.Texture());
 const shader={uniforms:{},fragmentShader:T.ShaderLib.physical.fragmentShader};f.glass.material.onBeforeCompile(shader,{});
 assert.match(shader.fragmentShader,/samplerCube uDiscusInterior/);assert.match(shader.fragmentShader,/authoredOpaqueDepth/);
 assert.match(shader.fragmentShader,/roughnessFactor=clamp/);assert.doesNotMatch(shader.fragmentShader,/vec3 pos = vWorldPosition/);
 reflection.update(f.camera,false,100);assert.equal(shader.uniforms.uDiscusInteriorReady.value,0);
 restore();reflection.dispose();assert.equal(f.glass.material.onBeforeCompile,original);
});

test('reflection capture refreshes screen content without relighting or head movement and stays local far from the origin',async()=>{
 const f=fixture(),r=renderer(),reflection=createDiscusCanopyReflection({...f,glass:[f.glass]},f.aircraft,r,[]);
 reflection.update(f.camera,true,0);await new Promise(resolve=>setImmediate(resolve));
 for(let i=0;i<6;i++)reflection.update(f.camera,true,1000+i*20);
 assert.equal(reflection.stats.bakes,2);
 f.aircraft.position.set(10000,4000,-20000);f.aircraft.rotation.y=.4;f.aircraft.updateMatrixWorld(true);
 f.camera.position.copy(f.aircraft.localToWorld(new T.Vector3(.1,.3,.8)));f.camera.quaternion.copy(f.aircraft.quaternion);
 reflection.update(f.camera,true,2000);
 const shader={uniforms:{},fragmentShader:T.ShaderLib.physical.fragmentShader};f.glass.material.onBeforeCompile(shader,{});
 const localEye=new T.Vector3().setFromMatrixPosition(shader.uniforms.uDiscusViewToInterior.value);
 assert.ok(localEye.distanceTo(new T.Vector3(.1,.3,.8))<1e-9);
 const capture=r.renders.at(-1).meshes.find(mesh=>mesh.geometry===f.surfaces[0].geometry);
 assert.ok(Math.abs(capture.material.envMapRotation.y+.4)<1e-9);
 reflection.dispose();
});

test('instrument reflection radiance compensates transparent lens coverage exactly once',()=>{
 const f=fixture(),lens=new T.Mesh(new T.PlaneGeometry(),createDiscusInstrumentGlass(new T.MeshStandardMaterial(),{name:'GAUGE_GLASS',pbrMetallicRoughness:{roughnessFactor:.13}}));
 lens.userData.instrumentGlass=true;f.model.add(lens);const original=lens.material.onBeforeCompile;
 const reflection=createDiscusCanopyReflection({...f,glass:[f.glass]},f.aircraft,renderer(),[]);
 const shader={uniforms:{},fragmentShader:T.ShaderLib.physical.fragmentShader};lens.material.onBeforeCompile(shader,{});
 assert.match(shader.fragmentShader,/cockpit\.a\*reflectedLight.indirectSpecular\)\/lensAlpha/);
 assert.equal(shader.uniforms.uDiscusInteriorStrength.value,1);
 assert.equal(lens.material.depthWrite,false);assert.equal(lens.material.transmission,0);
 reflection.dispose();assert.equal(lens.material.onBeforeCompile,original);
});
