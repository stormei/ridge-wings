import {prepareAS33} from '../../aircraft/as33/flight.js';
import {ELECTRIC_SHOWCASE_DURATION,as33RevealSurface,showcaseAircraft,electricShowcaseFrame,formationShowcaseFrame} from './showcase-as33.js';
import {createArcusModelReveal} from '../aircraft/arcus/arcus-model-reveal.js';
import {createWingFlex} from '../aircraft/wing-flex.js';
import {canopyRainAirflow} from '../rendering/cockpit/canopy-rain-flow.js';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createShowcaseAircraftQuality} from './showcase-aircraft-quality.js';
import {loadShowcaseFlight} from './showcase-flight-runtime.js';
import {loadArcus} from '../aircraft/arcus/arcus-s-aircraft.js';
import {loadArcusSurfaceTextures} from '../aircraft/arcus/arcus-surface-textures.js';
import {loadArcusCockpitAssets} from '../aircraft/arcus/arcus-cockpit-assets.js';
import {fitArcusCrew} from '../aircraft/arcus/arcus-crew.js';
import {loadArcusCrewFace} from '../aircraft/arcus/arcus-crew-face.js';
import {loadAuthoredDiscus} from '../aircraft/discus/discus2b-aircraft.js';
import {finishDiscus2b} from '../aircraft/discus/discus2b-finish.js';
import {bindDiscusGear,bindDiscusSystems} from '../aircraft/discus/discus2b-systems.js';
import {createSoaringWeather} from '../atmosphere/soaring-weather.js';
import {showcaseWind} from './showcase-flight-dynamics.js';
import {placeTrollGlider,trollHeading} from '../scenery/trollveggen/trollveggen-pass.js';
import {SHOWCASE_SITE} from './showcase-terrain.js';
import {harbourHeading,harbourOrigin} from '../ui/landing/landing-andalsnes.js';
import {moldeFlightOrigin,placeMoldeWaterfrontGlider} from './showcase-molde.js';
import {chooseRidgeRoute} from './showcase-ridge.js';
import {bindArcusCanopy} from '../aircraft/arcus/arcus-s-canopy.js';
import {createExteriorCanopyMaterial} from '../aircraft/aircraft-exterior.js';
import {thermalBank,createLandingThermalPass,createThermalCues,sharedThermalLift} from './showcase-thermal.js';
import {detailCameraFrame} from './showcase-detail-camera.js';
import {advanceCompanion} from '../flight/soaring-companions.js';
import {disposeSceneResources} from './showcase-dispose.js';
import {createVariometer} from '../flight/variometer.js';
import {loadLandingTow} from '../ui/landing/landing-tow.js';
import {yawStringAirflow} from '../flight/yaw-string-dynamics.js';
import {landingCloudBase} from '../ui/landing/landing-camera.js';
import {ridgeFlight} from '../ui/landing/landing-ridge.js';
import {sunsetFrame} from './showcase-feature-shots.js';

// Aircraft pose is written only by JSBSim. Directors may author camera paths.
export function createShowcaseGliders(scene,{origin,heading,heightAt,renderer,environment,landing=false,as33Showcase=true,thermalValley=origin,creditCourse=null,anisotropy=16}){
 const root=new THREE.Group();root.name='Physics soaring formation';scene.add(root);
 const quality=createShowcaseAircraftQuality(scene,renderer,environment,{landing}),abort=new AbortController();
 const cues=createThermalCues(scene);let thermalCore=null;
 let activeChapter=null,activeLandingShot=null,as33LandingKey=null,lastAS33Local=0;
 const featured=()=>pilots.find(p=>p.as33===((landing?activeLandingShot?.aircraft==='as33':showcaseAircraft(activeChapter??{})==='as33')))??pilots[0];
 const pilots=[];let disposed=false,lastTime=null,chapterKey=null,lastLocal=0,litFocus=null,lastAnimationTime=null;
 const weather=createSoaringWeather({height:heightAt});
 weather.configure({atmosphere:'strong',cloudBase:3050,windMps:7,windFrom:260,hourOfDay:14,turbulence:.25});
 const unshiftedPosition=new THREE.Vector3();
 const thermalPass=landing&&!creditCourse?createLandingThermalPass(scene,weather,heightAt,thermalValley):null;
 async function loadDiscus(loader){
  const visual=await loadAuthoredDiscus(loader,{anisotropy});
  const finish=finishDiscus2b(visual.model,{reflection:quality.reflection,instrumentGlass:quality.instrumentGlass,compositedGlass:false});
  const systems=bindDiscusSystems(visual.model);systems.setGear(0);
  for(const pane of visual.glass){pane.material=createExteriorCanopyMaterial(quality.reflection,{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize});}
  const source=await loader.loadAsync('/models/sailplane/ask21-crew.glb');
  const eye=visual.getPilotEye(new THREE.Vector3());
  // Fit the seated front occupant with the same crew material/pose pipeline.
  eye.applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI);
  const crew=fitArcusCrew(source.scene,[eye,eye.clone()],{faceTexture:await loadArcusCrewFace(),reflection:quality.reflection});
  // The narrower Discus shell needs a smaller seated pose, anchored at the eye.
  crew.root.scale.setScalar(.8);crew.root.position.copy(eye).multiplyScalar(.2);
  crew.root.getObjectByName('ARCUS_CREW_REAR').visible=false;
  return {visual,finish,systems,crew};
 }
 async function loadAS33(loader){
  const glider=await loader.loadAsync(new URL('../../aircraft/as33-me/AS33-Me-electric-v1.glb',import.meta.url).href);
  const source=prepareAS33(glider,{reflection:quality.reflection,maxAnisotropy:anisotropy});
  for(const pane of source.glass){
   pane.material=createExteriorCanopyMaterial(quality.reflection,{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize});
   pane.userData.glass=true;
  }
  return {...source,getPilotEye:(target=new THREE.Vector3())=>target.copy(source.eye),
   update(values,dt){source.pose(dt,{roll:values.aileron,pitch:values.elevator,yaw:values.rudder,flapIndex:4,gearUp:1,brake:0,groundSpeed:0,canopy:0,electricDrive:values.electricDrive,bank:values.bank});}};
 }
 const canopyWorldToAircraft=new THREE.Matrix3();
 const landingVario=createVariometer();
 const companions=[];
 let companionSource;
 async function loadLandingCompanions(){
  const {scene:source}=await new GLTFLoader().loadAsync('/models/discus-2b/discus-2b-lod2.glb');
  if(disposed){disposeSceneResources(source);return;}
  companionSource=source;
  bindDiscusGear(source).setGear(0);
  const forward=new THREE.Vector3(Math.sin(heading),0,-Math.cos(heading));
  const right=new THREE.Vector3(Math.cos(heading),0,Math.sin(heading));
  for(let i=0;i<3;i++){
   const mesh=source.clone(true),altitude=origin.y-90+65*i;
   const phase=i*Math.PI*2/3,radius=125+18*i;
   const core=origin.clone().addScaledVector(forward,490+i*65).addScaledVector(right,45*(i-1));
   mesh.name='Landing Discus '+(i+1);
   mesh.position.copy(core).addScaledVector(forward,radius*Math.sin(phase)).addScaledVector(right,radius*Math.cos(phase));
   mesh.position.y=altitude;
   const course=heading+Math.PI-phase;
   mesh.rotation.set(0,Math.PI-course,0,'YXZ');root.add(mesh);
   const pilot={mesh,position:mesh.position,heading:course,bank:0,pitch:0,vario:0,circling:true};
   const air={thermal:{x:core.x,z:core.z,radius:radius/.23},ground:heightAt,wind:{x:.7,z:.3},
    lift:position=>1+(altitude-position.y)*.035};
   companions.push({pilot,air,flex:createWingFlex(mesh),flexElapsed:0});
  }
 }
 const pass=landing?ridgeFlight(origin,heading):null;
 let landingTow,arcusReveal,as33Reveal,towForeground=false;
 const fjordOrigin=moldeFlightOrigin(),upAxis=new THREE.Vector3(0,1,0);
 let urbanEntry=null,fjordEntry=null,gustStrength=0,verticalGustMps=0;
 let crewPortrait=false;
 let cloudPassBase=null,cloudPassOffset=0,landingSeat=-1,landingClock=0,displayBank=0,displayWeight=0,thermalLift=0;
 const wingLight={value:0};
 const aircraftCount=landing?(as33Showcase?2:1):3;
 const ready=(async()=>{
  for(let i=0;i<aircraftCount;i++){
   const arcus=i===0,as33=i===1,loader=new GLTFLoader();
   const flight=await loadShowcaseFlight(abort.signal,arcus?'arcus':as33?'as33':'ls8');
   if(disposed){flight.fdm.destroy();return false;}
   let visual,crew=null,finish=null,systems=null;
   if(arcus){
    const exteriorSurface=await loadArcusSurfaceTextures(undefined,{wingLight:landing?wingLight:null}),cockpitAssets=await loadArcusCockpitAssets();
    visual=await loadArcus(loader,{exteriorSurface,cockpitAssets,anisotropy,reflection:quality.reflection,instrumentGlass:quality.instrumentGlass,createCanopy:model=>bindArcusCanopy(model,{mask:quality.canopyMask,reflection:quality.reflection,worldToAircraft:canopyWorldToAircraft,transmission:{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize}})});
    const source=await loader.loadAsync('/models/sailplane/ask21-crew.glb');
    const faceTexture=await loadArcusCrewFace();
    crew=fitArcusCrew(source.scene,[visual.levels.get(0).getPilotEye(0),visual.levels.get(0).getPilotEye(1)],{faceTexture,reflection:quality.reflection,getStickGrip:(seat,p,q)=>visual.getStickGrip(seat,p,q)});
   }else if(as33){
    visual=await loadAS33(loader);
   }else{
    ({visual,finish,systems,crew}=await loadDiscus(loader));
   }
   const mesh=new THREE.Group();mesh.name=arcus?'Showcase Arcus S':as33?'Showcase AS33 Me':`Showcase Discus ${i}`;
   if(landing&&arcus){
    visual.model.traverse(node=>{
     if(node.userData.simulator_node_name==='FRONT | STICK')mesh.userData.frontStick=node;
    });
    mesh.userData.landingPilotEye=visual.getPilotEye();
    mesh.userData.landingRearEye=visual.levels.get(0).getPilotEye(1);
    const flap=visual.model.getObjectByName('FLAP_OUTER_R'),aileron=visual.model.getObjectByName('AILERON_INNER_R');
    if(flap&&aileron)mesh.userData.wingDetail={flap,aileron};
   }
   mesh.add(visual.model);if(!arcus&&!as33)visual.model.rotation.y+=Math.PI;
   if(crew){mesh.add(crew.root);crew.setView(false,0);}
   mesh.traverse(o=>{if(o.isMesh){o.layers.enable(1);o.castShadow=o.userData.foregroundCastsShadow??!o.userData.glass;}});
   if(disposed){flight?.fdm.destroy();crew?.dispose();systems?.dispose();finish?.dispose();visual.dispose();return false;}
   root.add(mesh);
   if(landing&&arcus)arcusReveal=createArcusModelReveal(mesh,visual.model);
   if(landing&&as33)as33Reveal=createArcusModelReveal(mesh,visual.model,{surface:as33RevealSurface});
   if(as33)mesh.userData.landingPilotEye=visual.getPilotEye();
   const anchor=origin.clone().add(new THREE.Vector3(i*55,30*i,100*i));
   // Start on an inbound quartering pass so the forward motion reads from the first frame.
   if(pass){anchor.copy(creditCourse?.start??pass.start);if(as33)anchor.add(new THREE.Vector3(Math.cos(heading)*28,6,Math.sin(heading)*28));}
   const initialHeading=creditCourse?.heading??pass?.heading??heading;
   flight.reset({heading:initialHeading,altitude:anchor.y,cloudTurn:true,maxTime:landing?Infinity:3600});
   const pilot={mesh,visual,crew,finish,systems,flight,anchor,arcus,as33,state:null,flex:arcus?null:createWingFlex(visual.model,as33?{span:9,branch:/^(Port|Starboard)_(airbrake|fixed_(wing|root)|Flap|Inboard_aileron|Outer_aileron|Inner_panel|Outer_panel|wing)/i}:undefined)};pilots.push(pilot);
   if(landing){
    flight.targetBank=creditCourse?state=>{
     const desired=creditCourse.heading+.115*Math.sin(flight.time/15);
     const error=Math.atan2(Math.sin(desired-state.heading),Math.cos(desired-state.heading));
     return THREE.MathUtils.clamp(error*1.5,-.125,.125);
    }:state=>THREE.MathUtils.lerp(pass.targetBank(state),displayBank,displayWeight);
    // A broad band of rising air lets the Arcus hold its soaring height.
    flight.airmass=({y},t)=>{
     if(thermalPass?.air)return thermalPass.air;
     const gust=creditCourse?.42*Math.sin(t*1.17)+.21*Math.sin(t*2.09):0;
     const rough=gustStrength?showcaseWind(t):null;
     return {north:.6+(rough?.north??0)*gustStrength*2.4,east:1.2+(rough?.east??0)*gustStrength*2.6,up:THREE.MathUtils.clamp(1+thermalLift+(anchor.y-y)*.025+.2*Math.sin(t*.08)+gust-(rough?.down??0)*gustStrength*1.9,-4,6)+verticalGustMps};
    };

   }else flight.airmass=(p,t)=>{weather.setTime(t+240);const position={x:p.x+anchor.x,y:p.y,z:p.z+anchor.z},air=weather.sample(position);if(thermalCore)air.up=sharedThermalLift(thermalCore,position);return air;};
   if(arcus){visual.update({gear:0});quality.attach(mesh);environment.setForegroundGlassObjects(visual.glass);}
  }
  if(landing&&!disposed){
   loadLandingTow(scene,{reflection:quality.reflection,anisotropy,transmission:{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize}}).then(tow=>{
    if(disposed){tow.dispose();return;}
    landingTow=tow;pilots[0].mesh.userData.towReady=true;pilots[0].mesh.userData.towPilotEye=tow.pilotEye;
   }).catch(error=>console.warn('Landing tow unavailable',error));
   try{await loadLandingCompanions();}catch(error){if(!disposed)console.warn('Landing Discus gliders unavailable',error);}
  }
  await quality.ready;return true;
 })().catch(error=>{console.error('Showcase aircraft initialization failed',error);return false;});
 function pose(p,s){p.mesh.position.copy(p.anchor).add(new THREE.Vector3(s.x,s.y,s.z));p.mesh.rotation.set(-s.pitch,Math.PI-s.heading,s.bank,'YXZ');p.mesh.userData.rollRate=s.roll;p.mesh.userData.loadFactor=s.load;p.mesh.userData.showcaseHeading=s.heading;p.mesh.userData.showcaseVelocity=new THREE.Vector3(s.vx,s.vy,s.vz);}
 return {ready,get physicsReady(){return pilots.length===aircraftCount;},getThermalTelemetry:()=>thermalCore?pilots.map(p=>({name:p.arcus?'ARCUS':p.as33?'AS33':'DISCUS',gain:p.state?.y??0,vario:p.state?.vy??0,up:thermalCore?sharedThermalLift(thermalCore,p.mesh.position):weather.sample(p.mesh.position).up})):null,getHero:()=>featured()?.mesh??null,get hasCompanions(){return companions.length===3;},getAircraft:()=>[...pilots.map(p=>p.mesh),...companions.map(c=>c.pilot.mesh)],
  stageFinale(){},stageCloudEdge(){},stageAction(){return false;},setShowcaseCockpit(){},
  stageChapter(chapter){
   if(landing)return;
   activeChapter=chapter;
   const hero=pilots[0];if(!hero||pilots.length<aircraftCount)return;
   const key=`${chapter.index}:${chapter.start??''}:${chapter.aircraft??''}`;
   if(key!==chapterKey||chapter.local<lastLocal){
    chapterKey=key;let anchor=origin.clone(),h=heading;
    if(chapter.index===2){anchor=moldeFlightOrigin();h=Math.PI/2;}
    else if([1,9,10].includes(chapter.index)){const route=chooseRidgeRoute(heightAt);anchor.set(route.x,route.altitude+300,route.z);h=route.heading;}
    else anchor.y=Math.max(anchor.y,chapter.index===7?2900:2600);
    let thermalTarget=null;
    if(chapter.index===4){
     weather.configure({windMps:2,turbulence:.08});weather.setTime(240);
     const candidates=[];
     for(const y of [1100,1500,1900,2300])for(const source of weather.sources({x:anchor.x,y,z:anchor.z})){
      const altitude=source.ground+Math.min(1000,(source.top-source.ground)*.45);
      if(altitude<source.ground+400)continue;
      const score=weather.sample({x:source.x,y:altitude,z:source.z}).up;
      candidates.push({...source,altitude,score});
     }
     const thermal=candidates.sort((a,b)=>b.score-a.score)[0];thermalTarget=thermal;
     if(thermal)anchor.set(thermal.x,thermal.altitude,thermal.z);
    }else weather.configure({windMps:7,turbulence:.25});
    if(thermalTarget){thermalTarget.radius=Math.max(330,thermalTarget.radius);thermalTarget.strength=6.5;}
    thermalCore=thermalTarget;
    pilots.forEach((p,i)=>{p.anchor.copy(anchor).add(new THREE.Vector3(i*55,i*30,i*100));p.anchor.y=Math.max(p.anchor.y,heightAt(p.anchor.x,p.anchor.z)+650);if(thermalTarget){const phase=i===1?.22:i*2.1,r=Math.min(130,thermalTarget.radius*.55);p.anchor.set(thermalTarget.x+Math.cos(phase)*r,anchor.y+(i===1?8:i*55),thermalTarget.z+Math.sin(phase)*r);}
     if(chapter.index===8&&i===1){p.anchor.copy(hero.anchor).add(new THREE.Vector3(Math.cos(h)*28,6,Math.sin(h)*28));}
     const flightHeading=thermalTarget?Math.atan2(Math.sin(i===1?.22:i*2.1),Math.cos(i===1?.22:i*2.1)):h;
     p.flight.reset({heading:flightHeading,altitude:p.anchor.y,cloudTurn:true,turnDirection:i===2?-1:1,maxTime:3600});p.state=p.flight.sample();
     p.flight.targetBank=thermalTarget?(state)=>thermalBank(state,{x:p.anchor.x+state.x,z:p.anchor.z+state.z},thermalTarget,Math.min(130,thermalTarget.radius*.55)):null;
     if(thermalTarget)p.state=p.flight.advance(60);
     if(p.as33&&chapter.index===11){p.flight.poweredSequence=true;p.flight.targetBank=()=>.06;}
     pose(p,p.state);});
   }
   if(chapter.index===11){
    const electric=pilots.find(p=>p.as33);
    if(electric){electric.state=electric.flight.advance(Math.max(0,chapter.local/chapter.duration)*ELECTRIC_SHOWCASE_DURATION);pose(electric,electric.state);}
   }
   lastLocal=chapter.local;
  },
  update(time,shot,flightRate=1){const dt=lastTime===null?0:Math.max(0,Math.min(.1,time-lastTime))*flightRate;lastTime=time;
   activeLandingShot=shot;
   if(landing&&pilots.length){
    wingLight.value=Number(shot?.name==='romsdalen-valley');
    landingClock+=dt;
    const ease=THREE.MathUtils.smootherstep;
    displayWeight=0;displayBank=0;
    const controls=shot?.name==='arcus-quarter';
    const dynamics=shot?.bankTargetRad!==undefined;
    const fjordSeat=shot?.fjordView==='cockpit';
    gustStrength=shot?.gustStrength??.14;
    verticalGustMps=shot?.verticalGustMps??0;
    const portrait=!!shot?.crewPortrait;
    const seat=(portrait||fjordSeat||shot?.fjordView==='city'||shot?.filmCockpit||shot?.weather?.cockpit)?0:shot?.name.endsWith('-cockpit')?(shot.name==='arcus-rear-cockpit'?1:0):-1;
    if(seat!==landingSeat||portrait!==crewPortrait){
     crewPortrait=portrait;
     landingSeat=seat;
     pilots[0].visual.setCockpit(seat>=0);
     pilots[0].crew.setView(seat>=0&&!portrait,Math.max(seat,0));
    }
    const flex=shot?.name==='arcus-chase',thermal=shot?.name==='arcus-thermal';
    const local=shot?.local??0;
    pilots[0].flight.targetPitch=flex?THREE.MathUtils.degToRad(
     -16*ease(local,0,2.5)+28*ease(local,3.5,6.5)-12*ease(local,8,11.5)):null;
    if(fjordSeat){
     displayWeight=1;displayBank=.69*ease(local,14,17)*(1-ease(local,24,27.5));
     pilots[0].flight.targetPitch=THREE.MathUtils.degToRad(-12+10*ease(local,17,21));
    }
    if(shot?.name==='andalsnes-flyby'||shot?.name==='romsdalen-valley'){displayWeight=1;displayBank=.09;}
    if(dynamics){displayBank=shot.bankTargetRad;displayWeight=1;}
    if(controls){displayBank=.25;displayWeight=1;}
    if(shot?.name==='valley-return'){displayWeight=ease(local,0,3);displayBank=0;}
    if(shot?.opening&&shot.lap===0){displayBank=.36-.09*ease(local,0,7);displayWeight=1;}
    if(shot?.name==='arcus-model'){displayBank=.16;displayWeight=ease(local,10,17);}
    if(flex){displayBank=.25*(1-ease(local,0,4));displayWeight=1;}
    const hero=pilots[0];
    const unshifted=unshiftedPosition.copy(hero.anchor);
    if(hero.state)unshifted.add(hero.state);
    thermalPass?.update(thermal,landingClock,unshifted,hero.state?.heading??heading);
    thermalLift=0;
    if(shot?.weather?.id==='blue'){
     thermalLift=2.8*ease(local,0,2)*(1-ease(local,8,10));
     displayWeight=ease(local,0,2);displayBank=.46;
    }
    if(thermalPass?.core&&hero.state){
     const radius=Math.max(85,thermalPass.core.radius);
     const correction=thermalBank(hero.state,unshifted.add(thermalPass.offset),thermalPass.core,radius);
     displayBank=THREE.MathUtils.clamp(correction-Math.atan(hero.state.speed**2/(9.81*radius)),-.70,.45);
     displayWeight=1;
    }
    if(shot?.name==='airfield'){displayWeight=1;displayBank=0;}
    // Ease in the aileron input during the wing close-up.
    const rollTime=controls?local:-1;
    pilots[0].flight.aileronOverride=rollTime>=0&&rollTime<4
     ?.18*ease(rollTime,0,1)*(1-ease(rollTime,2.5,4)):null;
    pilots[0].flight.set('fcs/flap-cmd-norm',controls?.45*ease(local,2,4)*(1-ease(local,7,10)):0);
    pilots[0].flight.speed=creditCourse?63:58;
   }
   for(const companion of companions){
    const {pilot,air}=companion;
    const previousBank=pilot.bank;
    advanceCompanion(pilot,dt,air);
    companion.flexElapsed+=dt;
    if(companion.flexElapsed>=1/12){
     companion.flex.update(companion.flexElapsed,{load:1/Math.cos(pilot.bank),speed:pilot.circling?23:28,roll:dt?(pilot.bank-previousBank)/dt:0});
     companion.flexElapsed=0;
    }
    pilot.mesh.rotation.set(-pilot.pitch,Math.PI-pilot.heading,pilot.bank,'YXZ');
   }
   if(landing&&pilots[1]?.as33){
    const p=pilots[1],key=`${shot?.name}:${shot?.lap??0}:${!!shot?.formation}`,hero=pilots[0];
    if(key!==as33LandingKey||(shot?.name==='as33-electric'&&shot.local<lastAS33Local)){
     as33LandingKey=key;
     const h=hero.state?.heading??heading;
     p.anchor.copy(hero.mesh.position).add(new THREE.Vector3(Math.cos(h)*28,6,Math.sin(h)*28));
     p.flight.reset({heading:h,altitude:p.anchor.y,cloudTurn:true,maxTime:3600});
     p.flight.targetBank=()=>hero.state?.bank??0;
     p.flight.airmass=()=>({north:.6,east:1.2,up:1});
     if(shot?.name==='as33-electric'){p.flight.poweredSequence=true;p.flight.targetBank=()=>.06;p.flight.airmass=()=>({north:0,east:0,up:0});}
    }
    lastAS33Local=shot?.local??0;
    if(shot?.name==='as33-electric'){p.state=p.flight.advance(shot.local/shot.seconds*ELECTRIC_SHOWCASE_DURATION);pose(p,p.state);}
   }
   for(const p of pilots){if(p.as33&&(landing?shot?.name==='as33-electric':activeChapter?.index===11))continue;p.state=p.flight.advance(landing&&!p.as33?landingClock:p.flight.time+dt);pose(p,p.state);}
   // Establish the high-altitude shot under the fade. Preserve all subsequent
   // vertical motion from the flight model until the next cut.
   const cloudBase=shot?.cloudProfile?.base??shot?.weather?.base??landingCloudBase;
   const clearance=shot?.cloudBaseClearance??(['arcus-model','arcus-cloud-cockpit'].includes(shot?.name)?45:null);
   if(clearance!==null&&pilots.length){
    const position=pilots[0].mesh.position,passBase=cloudBase-clearance;
    if(cloudPassBase!==passBase){cloudPassBase=passBase;cloudPassOffset=passBase-position.y;}
    position.y+=cloudPassOffset;
   }else cloudPassBase=null;
   if(landing&&pilots.length){
    const {mesh,flight,state,visual}=pilots[0];
    mesh.userData.thermalPass=null;
    if(thermalPass?.air){
     mesh.position.add(thermalPass.offset);
     mesh.userData.thermalPass={core:thermalPass.core,air:thermalPass.air};
    }
    if(shot?.fjordView==='cockpit'){
     if(!fjordEntry){
      const ferry=shot.fjordTraffic?.ferry;
      const origin=ferry?new THREE.Vector3(ferry.x-330,260,ferry.z-380):fjordOrigin.clone();
      if(!ferry)origin.y-=360;
      fjordEntry={position:mesh.position.clone(),yaw:state.heading-Math.PI/2,origin};
     }
     mesh.position.sub(fjordEntry.position).applyAxisAngle(upAxis,fjordEntry.yaw).add(fjordEntry.origin);
     mesh.rotation.y+=fjordEntry.yaw;
    }else fjordEntry=null;
    const instrumentHeading=shot?.fjordView==='city'?placeMoldeWaterfrontGlider(mesh,shot.progress):state.heading;
    if(shot?.name==='romsdalen-valley'){
     placeTrollGlider(mesh.position,shot.progress,SHOWCASE_SITE);
     mesh.rotation.y=Math.PI-trollHeading;
    }
    if(shot?.name==='andalsnes-flyby'){
     urbanEntry??={position:mesh.position.clone(),yaw:state.heading-harbourHeading};
     mesh.position.sub(urbanEntry.position).applyAxisAngle(upAxis,urbanEntry.yaw).add(harbourOrigin);
     mesh.rotation.y+=urbanEntry.yaw;
    }else urbanEntry=null;
    for(const level of visual.levels.values()){
     const uniforms=level.canopy?.interior.uniforms;
     if(!uniforms)continue;
     uniforms.uRain.value=shot?.canopyRain??0;
     if(uniforms.uRain.value>0){
      uniforms.uRainTime.value=shot.local;
      canopyRainAirflow(uniforms.uRainAirflow.value,state.speed,flight.get('aero/alpha-rad'),flight.get('aero/beta-rad')).applyQuaternion(mesh.quaternion);
     }
    }
    const towing=shot?.name==='airfield'&&landingTow;
    landingTow?.update(mesh,!!towing,dt,shot?.local??0,!!shot?.towCockpit);
    if(towForeground!==!!towing){
     towForeground=!!towing;
     // The world pass clips everything within one metre. Put the active tug
     // and its glazing through the same close-range passes as a playable aircraft.
     environment.setForegroundObject(towForeground?landingTow.model:mesh);
     environment.setForegroundGlassObjects(towForeground?landingTow.glass:visual.glass);
    }
    if(towing)mesh.userData.loadFactor=Math.cos(mesh.rotation.x)/Math.cos(mesh.rotation.z);
    mesh.userData.towAirflow=towing?landingTow.airflow:null;
    // Compute energy from the continuous flight path, excluding editorial altitude cuts.
    const vario=landingVario.update({altitudeM:state.y,tasMps:state.speed,dt});
    const instruments={iasKph:flight.get('velocities/vc-kts')*1.852,altitudeM:mesh.position.y,
     headingDeg:THREE.MathUtils.euclideanModulo(THREE.MathUtils.radToDeg(instrumentHeading),360),
     varioMps:vario.electronic,backupVarioMps:vario.mechanical};
    mesh.userData.instruments=instruments;
    if(landingSeat>=0)visual.setFlightData(instruments);
   }
  },
  // Camera choreography observes the integrated aircraft; it never moves them.
  animateAirframe(chapter,time,camera){
   const hero=pilots[0];if(!hero||pilots.length<aircraftCount)return;
   const animationDt=lastAnimationTime===null?0:THREE.MathUtils.clamp(time-lastAnimationTime,0,.1);lastAnimationTime=time;
   for(const p of pilots){
    if(!landing)pose(p,p.state??p.flight.sample());
    p.mesh.visible=landing?(p.arcus||!!activeLandingShot?.formation||p===featured()):activeChapter?.index===4||activeChapter?.index===8||p===featured();
    if(landing&&activeLandingShot?.aircraft==='as33'&&p.arcus)p.mesh.visible=false;
    const get=k=>p.flight.get(k),values={aileron:get('fcs/left-aileron-pos-norm'),elevator:-get('fcs/elevator-pos-norm'),rudder:get('fcs/rudder-pos-norm'),airbrake:0,gear:0,canopy:0,canopyOpen:0,electricDrive:p.flight.electricDrive,bank:p.state?.bank??0};
    if(landing&&p.arcus)values.flaps=get('fcs/flap-pos-norm');
    const string=p.visual.yawStrings??p.visual.yawString;
    if(string&&animationDt>0)string.update(p.mesh.userData.towAirflow?{...p.mesh.userData.towAirflow,dt:animationDt}:yawStringAirflow(get,animationDt));
    p.visual.update(values,animationDt);
    if(p.as33){
     p.mesh.userData.instruments={iasKph:get('velocities/vc-kts')*1.852,altitudeM:p.mesh.position.y,varioMps:p.state?.vy??0};
     if(p.mesh.visible)p.visual.display(performance.now(),{
      ...p.mesh.userData.instruments,electricDrive:p.flight.electricDrive,
      headingDeg:THREE.MathUtils.radToDeg(get('attitude/psi-rad')),x:p.mesh.position.x,z:p.mesh.position.z,
      macCready:1,airborne:true,fix:3
     });
    }
    if(animationDt>0){
     const load=p.mesh.userData.loadFactor;
     if(p.arcus)p.visual.updateFlex(load,animationDt);
     else p.flex.update(animationDt,{load,speed:p.state.speed,roll:p.state.roll});
    }
    p.systems?.setGear(0);
    
    if(landing&&p.arcus)p.mesh.userData.flexMetres=p.visual.flexMetres;
    if(!p.arcus&&p.crew)p.crew.root.getObjectByName('ARCUS_CREW_REAR').visible=false;
   }
   if(landing){
    const focus=featured();
    if(litFocus!==focus){quality.attach(focus.mesh);environment.setForegroundGlassObjects(focus.visual.glass);litFocus=focus;}
    // Attach the foreground first: it assigns render layers. The reveal masks
    // those layers while showing topology and clay.
    arcusReveal?.update(activeLandingShot?.name==='arcus-model'&&!activeLandingShot.formation?activeLandingShot.local:null);
    as33Reveal?.update(activeLandingShot?.name==='as33-model'?activeLandingShot.local:null);
    if(landingSeat>=0){
     hero.mesh.updateWorldMatrix(true,false);
     canopyWorldToAircraft.setFromMatrix4(hero.mesh.matrixWorld).invert();
    }
    hero.crew?.update(animationDt,{bank:hero.state?.bank??0,cameraPosition:camera.position});
    renderer.domElement.dataset.landingShot='bjorli-overview';
    if(activeLandingShot?.formation)renderer.domElement.dataset.showcaseFormation=JSON.stringify(pilots.map(p=>({name:p.mesh.name,position:p.mesh.position.toArray(),visible:p.mesh.visible})));else delete renderer.domElement.dataset.showcaseFormation;
    return;
   }
   const focus=featured();
   if(litFocus!==focus){quality.attach(focus.mesh);environment.setForegroundGlassObjects(focus.visual.glass);litFocus=focus;}
   const progress=THREE.MathUtils.clamp(chapter.local/chapter.duration,0,1),u=progress*progress*progress*(progress*(progress*6-15)+10),h=focus.state?.heading??heading;
   const forward=new THREE.Vector3(Math.sin(h),0,-Math.cos(h)),right=new THREE.Vector3(Math.cos(h),0,Math.sin(h));
   const scenic=[0,2,7].includes(chapter.index);
   const angle=(scenic?.85:.65)+u*.35,distance=scenic?55+65*u:27+12*u;
   camera.position.copy(focus.mesh.position).addScaledVector(right,Math.cos(angle)*distance).addScaledVector(forward,Math.sin(angle)*distance);
   camera.position.y+=scenic?12+24*u:4+7*u;
   camera.up.set(0,1,0);camera.lookAt(focus.mesh.position);
   if([1,4,8,9,10].includes(chapter.index)){
    const eye=focus.visual.getPilotEye(new THREE.Vector3());
    const shot=detailCameraFrame(eye,progress,{arcus:focus.arcus});
    focus.mesh.updateMatrixWorld(true);
    camera.position.copy(focus.mesh.localToWorld(shot.position));
    camera.lookAt(focus.mesh.localToWorld(shot.target));
   }
   if(chapter.index===3){const shot=sunsetFrame(hero.mesh.position,environment.sunDirection,u);camera.position.copy(shot.camera);camera.lookAt(shot.target);}
   if(chapter.index===4&&thermalCore){
    const edge=Math.min(progress/.2,(1-progress)/.2),blend=THREE.MathUtils.smoothstep(edge,0,1);
    const center=pilots.reduce((v,p)=>v.add(p.mesh.position),new THREE.Vector3()).multiplyScalar(1/pilots.length);
    const wide=center.clone().add(new THREE.Vector3(390,220,390));
    camera.position.lerp(wide,1-blend);
    const look=hero.visual.getPilotEye(new THREE.Vector3());hero.mesh.localToWorld(look);camera.lookAt(look.lerp(center,1-blend));
   }
   if([4,8].includes(chapter.index)&&pilots[1]?.as33){
    const shot=formationShowcaseFrame(hero.mesh,pilots[1].mesh,progress,camera.aspect);
    camera.position.copy(shot.position);camera.lookAt(shot.target);
   }
   if(chapter.index===11){
    const shot=electricShowcaseFrame(progress);focus.mesh.updateMatrixWorld(true);
    camera.position.copy(focus.mesh.localToWorld(shot.position));camera.lookAt(focus.mesh.localToWorld(shot.target));
    renderer.domElement.dataset.showcaseElectric=JSON.stringify({travel:focus.flight.electricDrive.travel,rpm:focus.flight.electricDrive.rpm,thrust:focus.flight.electricDrive.thrust,phase:focus.flight.electricDrive.phase});
   }else delete renderer.domElement.dataset.showcaseElectric;
   for(const p of pilots)p.crew?.update(animationDt,{bank:p.state?.bank??0,cameraPosition:camera.position,lookWeight:.85});
   cues.update(chapter.index===4?thermalCore:null,time,hero.mesh.position.y);
   if(chapter.index===4){const sources=weather.cloudSources(hero.mesh.position);environment.setSoaringClouds(sources,hero.mesh.position);}
   renderer.domElement.dataset.showcasePhysics=JSON.stringify(pilots.map(p=>({name:p.mesh.name,model:p.flight.model,time:p.flight.time,gear:0,bank:p.state?.bank,speed:p.state?.speed,pilots:p.arcus?2:1,core:thermalCore?{strength:thermalCore.strength,score:thermalCore.score,radius:thermalCore.radius,distance:Math.hypot(p.mesh.position.x-thermalCore.x,p.mesh.position.z-thermalCore.z)}:null,altitude:p.mesh.position.y,gain:p.state?.y,vario:p.state?.vy,thermal:weather.sample(p.mesh.position).thermal})));
   root.userData.flightDynamics=pilots.map(p=>({name:p.mesh.name,model:p.flight.model,time:p.flight.time,gear:0,thermal:weather.sample(p.mesh.position).thermal}));
  },updateRendering:time=>quality.update(time,landingSeat,featured()?.visual,towForeground?landingTow.pilotEye:null),
  dispose(){disposed=true;thermalPass?.dispose();arcusReveal?.dispose();as33Reveal?.dispose();landingTow?.dispose();for(const c of companions)c.flex.dispose();if(companionSource)disposeSceneResources(companionSource);cues.dispose();abort.abort();quality.dispose();for(const p of pilots){p.flex?.dispose();p.flight?.fdm.destroy();p.crew?.dispose();p.systems?.dispose();p.finish?.dispose();p.visual.dispose();}root.removeFromParent();}
 };
}
