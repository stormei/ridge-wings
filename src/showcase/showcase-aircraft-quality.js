import * as THREE from 'three';
import {arcusCockpitLighting,arcusSkyDirection} from '../aircraft/arcus/arcus-s-lighting.js';
import {cockpitLightingProfile} from '../rendering/cockpit/cockpit-lighting-trial.js';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {createAircraftSurfaceFactory,createAircraftDetailNormals} from '../aircraft/aircraft-surface-materials.js';
import {createExteriorCanopyMaterial} from '../aircraft/aircraft-exterior.js';
import {isAircraftCanopyGlass} from '../aircraft/flightgear-interior.js';
import {addRedHatchGrip} from '../rendering/cockpit/hatch-grip.js';
import {exteriorSkyDirection} from '../aircraft/aircraft-lighting.js';
import {smoothCanopyNormals,refineLs8Compass,createAircraftStructuralSeams} from '../aircraft/aircraft-mesh-details.js';

// The featured LS8 uses the same opaque/glass layers, detail atlases and
// close-range light rig as gameplay. Distant aircraft share the materials.
export function createShowcaseAircraftQuality(scene,renderer,environment,{landing=false}={}){
 const resources=new Set(),loader=new THREE.TextureLoader();
 const canopyMask=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);canopyMask.needsUpdate=true;resources.add(canopyMask);
 const reflection={texture:null};
 const pending=[];
 const texture=(name,{ao=false,repeat=0}={})=>{
  let done;pending.push(new Promise(resolve=>done=resolve));
  const map=loader.load(`/textures/aircraft/${name}.png`,()=>done(),undefined,error=>{console.warn('Aircraft detail texture:',name,error);done();});resources.add(map);
  map.colorSpace=THREE.NoColorSpace;map.anisotropy=Math.min(ao?8:16,renderer.capabilities.getMaxAnisotropy());
  if(ao){map.flipY=false;map.channel=1;}
  else if(repeat){map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.setScalar(repeat);}
  else map.flipY=false;
  return map;
 };
 const normals=createAircraftDetailNormals(renderer);Object.values(normals).forEach(t=>resources.add(t));
 const factory=createAircraftSurfaceFactory({AIRCRAFT:{name:'LS8',type:'sailplane'},renderer,environment,
  aircraftReflectionTarget:reflection,aircraftGelcoatColor:new THREE.Color(0xffffff),
  aircraftGelcoatNormal:texture('ask21-gelcoat-normal',{repeat:8.5}),
  aircraftGelcoatRoughness:texture('ask21-gelcoat-roughness',{repeat:5.5}),
  aircraftLs8ExteriorAo:texture('ls8-exterior-ao',{ao:true}),
  aircraftLs8CockpitAo:texture('ls8-cockpit-ao',{ao:true}),
  aircraftLs8InteriorAo:texture('ls8-interior-ao',{ao:true}),
  aircraftLs8CockpitRoughness:texture('ls8-cockpit-roughness'),...normals});
 const instrumentGlass=new THREE.MeshPhysicalMaterial({color:0xdce9ee,transparent:true,opacity:.082,depthWrite:false,side:THREE.DoubleSide,roughness:.075,ior:1.49,clearcoat:1,clearcoatRoughness:.035,specularIntensity:.92,envMap:reflection.texture,envMapIntensity:1.08});resources.add(instrumentGlass);
 instrumentGlass.forceSinglePass=true;instrumentGlass.alphaToCoverage=false;
 const compassGlass=instrumentGlass.clone();Object.assign(compassGlass,{opacity:.072,roughness:.095,clearcoatRoughness:.07,envMapIntensity:.72});resources.add(compassGlass);
 const addSeams=createAircraftStructuralSeams();
 const lights=[];
 const add=light=>{light.layers.set(1);scene.add(light);lights.push(light);if(light.target)scene.add(light.target);return light;};
 const sun=add(new THREE.DirectionalLight());sun.userData.foregroundShadowLight=true;sun.layers.enable(2);sun.castShadow=true;
 sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-10,right:10,top:6.5,bottom:-6.5,near:.5,far:80});sun.shadow.camera.updateProjectionMatrix();sun.shadow.camera.layers.set(1);
 Object.assign(sun.shadow,{bias:-.00012,normalBias:.004,radius:2,intensity:.95});
 const fill=add(new THREE.DirectionalLight(0xe6f4fb,.085)),bounce=add(new THREE.DirectionalLight(0xb9b39d,.03));
 const ambient=add(new THREE.HemisphereLight(0xc6dce6,0x615d52,.043));
 const up=new THREE.Vector3(0,1,0),direction=new THREE.Vector3(),skyDirection=new THREE.Vector3();
 let hero=null,nextProbe=-Infinity,lastTime=-Infinity,disposed=false;
 function prepare(model){
  const meshes=[];model.traverse(o=>{if(o.isMesh)meshes.push(o);});
  for(const mesh of meshes){
   const name=mesh.name.toLowerCase(),glass=isAircraftCanopyGlass(name);
   if(/wing|aileron|elevator|rudder|stabili[sz]er|airbrake|speedbrake|fuselage|canopy.*frame|gear.*door/i.test(name)){
    mesh.geometry=toCreasedNormals(mesh.geometry,THREE.MathUtils.degToRad(/fuselage|canopy.*frame/i.test(name)?48:36));
   }
   mesh.userData.foregroundCastsShadow=!glass&&!name.includes('pilot');mesh.castShadow=mesh.userData.foregroundCastsShadow;mesh.receiveShadow=!glass;
   const source=Array.isArray(mesh.material)?mesh.material:[mesh.material];
   if(name.startsWith('fgi_')){
    if(/vario(face2|shadow)/i.test(name)){mesh.visible=false;continue;}
    if(name.includes('glass')){mesh.material=instrumentGlass;mesh.renderOrder=4;continue;}
    for(const m of source){m.side=THREE.DoubleSide;if(m.map&&/(face|base|scale|needle)/i.test(name)&&m.isMeshStandardMaterial){m.emissive.set(0xffffff);m.emissiveMap=m.map;m.emissiveIntensity=/needle/i.test(name)?.1:.21;m.roughness=Math.max(m.roughness,.46);m.envMapIntensity=.24;}}
   }else if(glass){
    mesh.geometry=smoothCanopyNormals(mesh.geometry);
    mesh.material=createExteriorCanopyMaterial(reflection.texture);resources.add(mesh.material);mesh.renderOrder=3;
    // Never draw both skins from outside: duplicate glass doubles reflections.
    mesh.visible=!/int/i.test(name);
   }else if(name.includes('pilot')){
    for(const m of source){m.metalness=0;m.roughness=.82;m.envMapIntensity=.14;m.normalMap=normals.pilotFabricNormal;m.normalScale?.set(.2,.2);if('clearcoat'in m)m.clearcoat=0;if('specularIntensity'in m)m.specularIntensity=.24;factory.finishPilot(m);}
   }else mesh.material=Array.isArray(mesh.material)?source.map(m=>factory.createSurface(m,mesh.name,mesh.geometry)):factory.createSurface(source[0],mesh.name,mesh.geometry);
   if(!name.startsWith('fgi_')&&!name.includes('pilot'))addSeams(mesh);
  }
  refineLs8Compass(model,renderer,compassGlass);
  const grip=addRedHatchGrip(model,reflection.texture);
  // The source grip is attached to the hidden inner window; retain its pose
  // but reparent it so it remains visible through the exterior acrylic.
  if(grip){model.updateMatrixWorld(true);model.attach(grip);}
  // Gameplay's airborne LS8 pose: gear tucked away, doors at authored closed pose.
  const wheel=model.getObjectByName('GEAR_WHEEL');if(wheel)wheel.visible=false;
  model.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){resources.add(m);for(const value of Object.values(m))if(value?.isTexture&&value!==reflection.texture)resources.add(value);}});
 }
 function attach(object){
  hero=object;environment.setForegroundObject(hero);
  const glass=[];
  hero.traverse(o=>{if(!o.isMesh||!o.visible||!o.material.userData?.exteriorAcrylic)return;
   if(!resources.has(o.material)){o.material=createExteriorCanopyMaterial(reflection.texture,{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize});resources.add(o.material);}glass.push(o);
  });
  environment.setForegroundGlassObjects(glass);
 }
 const profile=arcusCockpitLighting(true,cockpitLightingProfile(true,true,true));
 const seatCaptures=new Map(),eyeWorld=new THREE.Vector3();
 let cockpitLights=null,lastSeat=-1,nextPanel=0,lastCapture=-Infinity;
 function update(time,seat=-1,visual,towEye=null){
  if(!hero||disposed)return;
  const cockpit=seat>=0&&visual,weather=cockpit?environment.getAircraftWeather(hero.position):null;
  direction.copy(environment.sunlight.position).sub(environment.sunlight.target.position).normalize();
  sun.color.copy(environment.sunlight.color);
  sun.intensity=cockpit?environment.clearSunIntensity*weather.direct:environment.sunlight.intensity;
  const eye=seat===1?hero.userData.landingRearEye:hero.userData.landingPilotEye;
  eyeWorld.copy(cockpit?eye:hero.position);
  if(cockpit)hero.localToWorld(eyeWorld);
  if(towEye)towEye.getWorldPosition(eyeWorld);
  sun.position.copy(eyeWorld).addScaledVector(direction,36);sun.target.position.copy(eyeWorld);
  if(seat!==lastSeat){
   const c=sun.shadow.camera;
   Object.assign(c,{left:cockpit?-1.1:-10,right:cockpit?1.1:10,top:cockpit?1.05:6.5,bottom:cockpit?-1.05:-6.5});c.updateProjectionMatrix();
   Object.assign(sun.shadow,{radius:cockpit?1.6:2,normalBias:cockpit?.00065:.004,bias:cockpit?-.00004:-.00012,needsUpdate:true});
   if(cockpit)nextProbe=-Infinity;
   for(const [id,capture] of seatCaptures)capture.asi?.setEnabled(id===seat);
  }
  fill.position.copy(hero.position).addScaledVector(exteriorSkyDirection(skyDirection,up,direction),12);fill.target.position.copy(hero.position);
  bounce.position.copy(hero.position).addScaledVector(up,-12);bounce.target.position.copy(hero.position);
  if(cockpit){
   cockpitLights??={diffuse:add(new THREE.AmbientLight(0xd9ddd8,0)),sky:add(new THREE.DirectionalLight(0xd7e8ed,0)),canopy:add(new THREE.PointLight(0xd7e8ed,0,3,2))};
   const {diffuse,sky,canopy}=cockpitLights;
   fill.position.copy(eyeWorld);fill.color.copy(environment.skyLightColor);fill.intensity=profile.fill*weather.diffuse;
   bounce.intensity=profile.bounce;ambient.color.copy(environment.skyLightColor);ambient.groundColor.setHex(0x746e62);ambient.intensity=profile.ambient*weather.diffuse;
   diffuse.intensity=profile.diffuse*weather.diffuse;sky.color.copy(environment.skyLightColor);sky.intensity=profile.sky*weather.diffuse;
   sky.position.copy(eyeWorld).addScaledVector(arcusSkyDirection(skyDirection,up,hero.quaternion),8);sky.target.position.copy(eyeWorld);
   canopy.position.set(-.42,.3,.15).add(eye);hero.localToWorld(canopy.position);canopy.color.copy(environment.skyLightColor);canopy.intensity=profile.canopyBounce*weather.diffuse;
   const level=visual.levels.get(0),material=level.canopy.interior,u=material.uniforms;
   material.userData.sunDirection.copy(direction);u.uProbeWorldPosition.value.copy(eyeWorld);
   u.uCockpitDepthTrial.value=profile.glass;u.uDirectSun.value=weather.direct*THREE.MathUtils.clamp(environment.clearSunIntensity/1.9,0,1);
  }else if(lastSeat>=0){
   for(const light of Object.values(cockpitLights))light.intensity=0;
   fill.color.setHex(0xe6f4fb);fill.intensity=.085;bounce.intensity=.03;ambient.color.setHex(0xc6dce6);ambient.groundColor.setHex(0x615d52);ambient.intensity=.043;
  }
  lastTime=time;lastSeat=seat;
 }
 return {canopyMask,reflection:reflection.texture,instrumentGlass,ready:Promise.all(pending),prepare,attach,update,dispose(){disposed=true;for(const capture of seatCaptures.values()){capture.asi?.dispose();capture.panel?.dispose();}for(const light of lights){light.removeFromParent();light.target?.removeFromParent();light.shadow?.dispose();}resources.forEach(r=>r.dispose());}};
}
