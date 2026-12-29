import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {FlightMaterial,loadAircraftMap} from '../aircraft/gltf-materials.js';
import {aircraftLight,shadowLight,lightOffset} from '../rendering/babylon/aircraft-light-inputs.js';
import {linear,GroundMap} from '../scenery/airfield/ground.js';
import {arcusCockpitLighting,arcusSkyDirection} from '../aircraft/arcus/arcus-s-lighting.js';
import {cockpitLightingProfile} from '../rendering/cockpit/cockpit-lighting-trial.js';
import {creasedNormals} from '../aircraft/creased-normals.js';
import {createAircraftSurfaceFactory,createAircraftDetailNormals} from '../aircraft/aircraft-surface-materials.js';
import {createExteriorCanopyMaterial} from '../aircraft/aircraft-exterior.js';
import {isAircraftCanopyGlass} from '../aircraft/flightgear-interior.js';
import {addRedHatchGrip} from '../rendering/cockpit/hatch-grip.js';
import {exteriorSkyDirection} from '../aircraft/aircraft-lighting.js';
import {smoothCanopyNormals,refineLs8Compass,createAircraftStructuralSeams} from '../aircraft/aircraft-mesh-details.js';

// The featured LS8 uses the same opaque/glass layers, detail atlases and
// close-range light rig as gameplay. Distant aircraft share the materials.
export function createShowcaseAircraftQuality(scene,renderer,environment,{landing=false}={}){
 const resources=new Set(),reflection={texture:null};
 const canopyMask=new GroundMap(new Uint8Array([0,0,0,255]),1,1);resources.add(canopyMask);
 async function texture(name,repeat=0,ao=false){
  try{
   const anisotropy=Math.min(ao?8:16,renderer.capabilities.getMaxAnisotropy());
   const map=await loadAircraftMap('/textures/aircraft/'+name+'.png',{anisotropy});
   if(disposed){map.dispose();return null;}
   if(ao)map.channel=1;
   if(repeat){
    map.wrapU=map.wrapV=Constants.TEXTURE_WRAP_ADDRESSMODE;
    map.repeat.set(repeat,repeat);map.flipY=true;
   }
   resources.add(map);
   return map;
  }catch(error){console.warn('Aircraft detail texture',name,error);return null;}
 }
 const normals=createAircraftDetailNormals(renderer);Object.values(normals).forEach(t=>resources.add(t));
 let factory;
 const ready=Promise.all([
  texture('ask21-gelcoat-normal',8.5),texture('ask21-gelcoat-roughness',5.5),
  texture('ls8-exterior-ao',0,true),texture('ls8-cockpit-ao',0,true),
  texture('ls8-interior-ao',0,true),texture('ls8-cockpit-roughness')
 ]).then(([aircraftGelcoatNormal,aircraftGelcoatRoughness,aircraftLs8ExteriorAo,
  aircraftLs8CockpitAo,aircraftLs8InteriorAo,aircraftLs8CockpitRoughness])=>{
  if(disposed)return;
  factory=createAircraftSurfaceFactory({AIRCRAFT:{name:'LS8',type:'sailplane'},renderer,environment,
   aircraftReflectionTarget:reflection,aircraftGelcoatColor:linear(0xffffff),
   aircraftGelcoatNormal,aircraftGelcoatRoughness,aircraftLs8ExteriorAo,
   aircraftLs8CockpitAo,aircraftLs8InteriorAo,aircraftLs8CockpitRoughness,...normals});
 });
 const instrumentGlass=new FlightMaterial({surface:'coated',color:linear(0xdce9ee),transparent:true,opacity:.082,depthWrite:false,side:Mesh.DOUBLESIDE,roughness:.075,ior:1.49,clearcoat:1,clearcoatRoughness:.035,specularIntensity:.92,envMap:reflection.texture,envMapIntensity:1.08});resources.add(instrumentGlass);
 instrumentGlass.forceSinglePass=true;instrumentGlass.alphaToCoverage=false;
 const compassGlass=instrumentGlass.clone();Object.assign(compassGlass,{opacity:.072,roughness:.095,clearcoatRoughness:.07,envMapIntensity:.72});resources.add(compassGlass);
 const addSeams=createAircraftStructuralSeams();
 const previousLights=renderer.aircraftLights;
 const sun=shadowLight(0xffffff,1);
 Object.assign(sun.shadow.camera,{left:-10,right:10,top:6.5,bottom:-6.5,near:.5,far:80});
 sun.shadow.camera.updateProjectionMatrix();
 Object.assign(sun.shadow,{bias:-.00012,normalBias:.004,radius:2,intensity:.95});
 const fill=aircraftLight(0xe6f4fb,.085),bounce=aircraftLight(0xb9b39d,.03),ambient=aircraftLight(0xc6dce6,.043);
 ambient.groundColor=linear(0x615d52);
 const cockpitLights={diffuse:aircraftLight(0xd9ddd8,0),sky:shadowLight(0xd7e8ed,0),canopy:aircraftLight(0xd7e8ed,0)};
 cockpitLights.canopy.distance=3;
 const rig={sun,fill,ambient,ground:bounce,diffuse:cockpitLights.diffuse,sky:cockpitLights.sky,
  bounce:cockpitLights.canopy,weatherDirect:1,panelLighting:false};
 const up=new Vector3(0,1,0),direction=new Vector3(),skyDirection=new Vector3();
 let hero=null,disposed=false;
 function prepare(model){
  if(!factory)return ready.then(()=>{if(!disposed)prepare(model);});
  const meshes=[];model.traverse(o=>{if(o.isMesh)meshes.push(o);});
  for(const mesh of meshes){
   const name=mesh.name.toLowerCase(),glass=isAircraftCanopyGlass(name);
   if(/wing|aileron|elevator|rudder|stabili[sz]er|airbrake|speedbrake|fuselage|canopy.*frame|gear.*door/i.test(name)){
    mesh.geometry=creasedNormals(mesh.geometry,(/fuselage|canopy.*frame/i.test(name)?48:36)*Math.PI/180);
   }
   mesh.userData.foregroundCastsShadow=!glass&&!name.includes('pilot');mesh.castShadow=mesh.userData.foregroundCastsShadow;mesh.receiveShadow=!glass;
   const source=Array.isArray(mesh.material)?mesh.material:[mesh.material];
   if(name.startsWith('fgi_')){
    if(/vario(face2|shadow)/i.test(name)){mesh.visible=false;continue;}
    if(name.includes('glass')){mesh.material=instrumentGlass;mesh.renderOrder=4;continue;}
    for(const m of source){m.side=Mesh.DOUBLESIDE;if(m.map&&/(face|base|scale|needle)/i.test(name)&&m instanceof FlightMaterial){m.emissive.set(1,1,1);m.emissiveMap=m.map;m.emissiveIntensity=/needle/i.test(name)?.1:.21;m.roughness=Math.max(m.roughness,.46);m.envMapIntensity=.24;}}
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
  if(grip){
   model.updateMatrixWorld(true);
   const inverse=Matrix.Invert(model.node.getWorldMatrix());
   const pose=grip.node.getWorldMatrix().multiply(inverse);
   model.attach(grip);
   pose.decompose(grip.scale,grip.quaternion,grip.position);
  }
  // Gameplay's airborne LS8 pose: gear tucked away, doors at authored closed pose.
  const wheel=model.getObjectByName('GEAR_WHEEL');if(wheel)wheel.visible=false;
  model.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){resources.add(m);for(const value of Object.values(m))if(value?.isTexture&&value!==reflection.texture)resources.add(value);}});
 }
 function attach(object){
  renderer.aircraftLights=rig;hero=object;environment.setForegroundObject(hero);
  const glass=[];
  hero.traverse(o=>{if(!o.isMesh||!o.visible||!o.material.userData?.exteriorAcrylic)return;
   if(!resources.has(o.material)){o.material=createExteriorCanopyMaterial(reflection.texture,{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize});resources.add(o.material);}glass.push(o);
  });
  environment.setForegroundGlassObjects(glass);
 }
 const profile=arcusCockpitLighting(true,cockpitLightingProfile(true,true,true));
 const eyeWorld=new Vector3();
 let lastSeat=-1;
 function update(time,seat=-1,visual,towEye=null){
  if(!hero||disposed)return;
  const cockpit=seat>=0&&visual,weather=cockpit?environment.getAircraftWeather(hero.position):null;
  environment.sunlight.position.subtractToRef(environment.sunlight.target.position,direction).normalize();
  rig.weatherDirect=weather?.direct??1;
  sun.color.copyFrom(environment.sunlight.color);
  sun.intensity=cockpit?environment.clearSunIntensity*weather.direct:environment.sunlight.intensity;
  const eye=seat===1?hero.userData.landingRearEye:hero.userData.landingPilotEye;
  eyeWorld.copyFrom(cockpit?eye:hero.position);
  if(cockpit)Vector3.TransformCoordinatesToRef(eyeWorld,hero.node.computeWorldMatrix(true),eyeWorld);
  if(towEye)towEye.node.computeWorldMatrix(true).getTranslationToRef(eyeWorld);
  lightOffset(sun.position,eyeWorld,direction,36);sun.target.position.copyFrom(eyeWorld);
  if(seat!==lastSeat){
   const c=sun.shadow.camera;
   Object.assign(c,{left:cockpit?-1.1:-10,right:cockpit?1.1:10,top:cockpit?1.05:6.5,bottom:cockpit?-1.05:-6.5});c.updateProjectionMatrix();
   Object.assign(sun.shadow,{radius:cockpit?1.6:2,normalBias:cockpit?.00065:.004,bias:cockpit?-.00004:-.00012,needsUpdate:true});
  }
  lightOffset(fill.position,hero.position,exteriorSkyDirection(skyDirection,up,direction),12);fill.target.position.copyFrom(hero.position);
  lightOffset(bounce.position,hero.position,up,-12);bounce.target.position.copyFrom(hero.position);
  if(cockpit){
   const {diffuse,sky,canopy}=cockpitLights;
   fill.position.copyFrom(eyeWorld);fill.color.copyFrom(environment.skyLightColor);fill.intensity=profile.fill*weather.diffuse;
   bounce.intensity=profile.bounce;ambient.color.copyFrom(environment.skyLightColor);ambient.groundColor.copyFrom(linear(0x746e62));ambient.intensity=profile.ambient*weather.diffuse;
   diffuse.intensity=profile.diffuse*weather.diffuse;sky.color.copyFrom(environment.skyLightColor);sky.intensity=profile.sky*weather.diffuse;
   lightOffset(sky.position,eyeWorld,arcusSkyDirection(skyDirection,up,hero.quaternion),8);sky.target.position.copyFrom(eyeWorld);
   canopy.position.set(-.42,.3,.15).addInPlace(eye);Vector3.TransformCoordinatesToRef(canopy.position,hero.node.getWorldMatrix(),canopy.position);canopy.color.copyFrom(environment.skyLightColor);canopy.intensity=profile.canopyBounce*weather.diffuse;
   const level=visual.levels.get(0),material=level.canopy.interior,u=material.uniforms;
   material.userData.sunDirection.copyFrom(direction);u.uProbeWorldPosition.value.copyFrom(eyeWorld);
   u.uCockpitDepthTrial.value=profile.glass;u.uDirectSun.value=weather.direct*Clamp(environment.clearSunIntensity/1.9,0,1);
  }else if(lastSeat>=0){
   for(const light of Object.values(cockpitLights))light.intensity=0;
   fill.color.copyFrom(linear(0xe6f4fb));fill.intensity=.085;bounce.intensity=.03;ambient.color.copyFrom(linear(0xc6dce6));ambient.groundColor.copyFrom(linear(0x615d52));ambient.intensity=.043;
  }
  lastSeat=seat;
 }
 return {canopyMask,reflection:reflection.texture,instrumentGlass,ready,prepare,attach,update,dispose(){
  if(disposed)return;
  disposed=true;
  if(renderer.aircraftLights===rig)renderer.aircraftLights=previousLights;
  resources.forEach(r=>r.dispose());resources.clear();
 }};
}
