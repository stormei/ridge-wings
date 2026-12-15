import {electricShowcaseFrame,formationShowcaseFrame} from '../../showcase/showcase-as33.js';
import {MathUtils,Vector3} from 'three';
import {frameTrollGlider,frameTrollReverse} from '../../scenery/trollveggen/trollveggen-pass.js';
import {frameHarbourFlyby,harbourOrigin} from './landing-andalsnes.js';
import {applyMoldeWaterPanorama} from '../../showcase/showcase-molde.js';
import {frameArcusWingtip,wingtipFov} from '../../aircraft/arcus/arcus-wingtip-camera.js';
import {createChaseCamera} from '../../flight/chase-camera.js';

// A finite gust in vertical air velocity, with a smooth entry and exit.
function verticalGust(seconds,start,duration,peakMps){
 const phase=(seconds-start)/duration;
 return phase>0&&phase<1?peakMps*Math.sin(Math.PI*phase)**2:0;
}
const openingHold=4;
const openingMessages=[
 {text:'Soaring over Bjorli, Norway',seconds:4}
];
const openingMessageSeconds=openingMessages.reduce((total,message)=>total+message.seconds,0);
const openingFade=.85;
// Esri World Imagery at the runway, zooms 12–18: WV03, 2018-06-09.
// The service gives the date only. Estimate the clock from NNW shadows
// of isolated trees and buildings in the north-up airfield photograph.
export const bjorliPhotoHour=12+50/60;
export const bjorliPhotoInstant=Date.UTC(2018,5,9,10,50);
const shots=[
 ['village-overview',openingHold+openingMessageSeconds+openingFade,'',[]],
 ['arcus-model',21,'Meet the Arcus S & AS33',['Built in Blender through the Model Context Protocol (MCP).','The tandem Arcus S and single-seat AS33 Me share the sky.']],
 ['arcus-cloud-cockpit',29,'Flight dynamics',['JSBSim calculates the aircraft’s response 120 times per second.','The airspeed needle and total-energy vario follow the simulated flight.','At cloud edge, vertical gusts change the load. Cross-gusts deflect the yaw string.','As the gusts ease, watch the stick lead into the next turn.']],
 ['arcus-quarter',10,'Wing controls',['The right aileron deflects as the pilot rolls into the turn.']],
 ['arcus-chase',12,'Wing flex',['Watch the tips rise as the pullout increases wing load.']],
 ['arcus-wingtip',9,'Over Bjorli',['The Arcus banks over the valley.']],
 ['as33-model',21,'Modelling the AS33 in Blender',['From the mesh topology to the finished AS33 Me.','Built in Blender through the Model Context Protocol (MCP).']],
 ['as33-ridge',12,'AS33 Me in flight',['An 18-metre single-seat sailplane over the valley.']],
 ['as33-electric',24,'AS33 Me · electric flight',['Deploy the retractable electric motor.','Start the propeller and fly under electric power.']],
 ['weather-panorama',27,'Weather & lift',['Blue thermal · The Arcus banks in rising air under a cloudless sky.','Fair-weather cumulus · Rising air cools to cloud base, forming scattered clouds with flat bases.','Rain shower · Beneath a towering cumulus, raindrops stream back across the canopy.']],
 ['molde-fjord',28,'Water & reflections',['Ripples break up the reflected mountain skyline.','From above, wind ripples catch the light across the fjord.','Look into the turn as the Arcus banks over the water.']],
 ['andalsnes-flyby',15,'Urban areas in Romsdal',['Fly the Åndalsnes waterfront past Norsk Tindesenter and the railway station.','Explore more than 2,000 mapped buildings in Åndalsnes and the surrounding area.']],
 ['arcus-panel-cockpit',12,'Live instruments',['The airspeed needle shows indicated airspeed.','The total-energy variometer accounts for changes in both speed and height.']],
 ['airfield',16,'Eurofox aerotow',['From the Eurofox cockpit, the tug pilot leads the climb over Bjorli.','A 60-metre towrope links the Eurofox and Arcus until release.']],
 ['arcus-thermal',23,'Thermal soaring',['The Arcus circles a column of rising air high above the valley.','Rising markers trace the wind drift from source to core.','Compare the thermal updraft with the Arcus’s total-energy vario.','Wind blowing up a slope also contributes ridge lift.']],
 ['ridge',17,'Atmospheric scattering',['Low sunlight travels farther through the atmosphere, warming the horizon.','Haze softens each successive ridgeline toward the horizon.']],
 ['arcus-rear-cockpit',14,'Tandem cockpit',['The rear seat looks forward over the front pilot.','The rear pilot is visible over the front pilot’s shoulder.']],
 ['valley-return',10,'',[]]
];
export const landingCloudBase=2400;

const clearArcusSky={id:'arcus-clear',base:landingCloudBase+480,depth:540,cover:.23,high:0,mid:0,visibility:145};
const cloudEdgeEntry=11;
const sunlitSky={id:'sunlit-cumulus',base:landingCloudBase+140,depth:1280,cover:.32,high:0,mid:0,visibility:120};

const rainShower={id:'heavy-rain',start:14,cockpit:true,cover:.57,base:2120,depth:1950,visibility:54,high:.035,mid:0,cloudBaseClearance:140};
const weatherCuts=[
 {id:'blue',start:0,cover:0,base:2600,depth:0,visibility:145,high:0,mid:0},
 {id:'cumulus',start:7,cover:.42,base:1950,depth:1150,visibility:110,high:.04,mid:0},
 rainShower
];

// Same-flight edits carry the live aircraft attitude through the cut.
const matchCuts=new Set(['arcus-model/arcus-cloud-cockpit',
 'arcus-quarter/arcus-chase','valley-return/village-overview']);
export function landingShotStart(name){
 const index=shots.findIndex(([id])=>id===name);
 if(index<0)throw new Error('Unknown landing shot '+name);
 return shots.slice(0,index).reduce((total,[,seconds])=>total+seconds,0);
}
export const harbourFlybyStart=shots.slice(0,shots.findIndex(([id])=>id==='andalsnes-flyby')).reduce((total,[,seconds])=>total+seconds,0);
export const landingSequenceDuration=shots.reduce((total,[,seconds])=>total+seconds,0);

export function landingShotAt(time){
 const lap=Math.floor(time/landingSequenceDuration);
 let local=time%landingSequenceDuration;
 for(const [index,[name,seconds,title,details]] of shots.entries()){
  if(local<seconds){
   // Hold full opacity for at least one capped simulation frame on both
   // sides of the cut so a low frame rate cannot expose the camera jump.
   const previous=shots[(index+shots.length-1)%shots.length][0],next=shots[(index+1)%shots.length][0];
   const fadeIn=time===local||matchCuts.has(previous+'/'+name)?0:1-MathUtils.smootherstep(local,.065,.54);
   const fadeOut=matchCuts.has(name+'/'+next)?0:MathUtils.smootherstep(local,seconds-.42,seconds-.065);
   const opening=name==='village-overview';
   const hour=name==='molde-fjord'?17.1:bjorliPhotoHour;
   const shot={opening,compactBrand:!opening||local>=openingHold,name,hour,title,details,seconds,local,progress:local/seconds,fade:Math.max(fadeIn,fadeOut),lap};
   if(name==='valley-return'&&local>=seconds-2.4){
    shot.returnToPicture=true;
    shot.compactBrand=false;
   }
   if(name==='ridge'){
    shot.skyRate=5;
    shot.hour=21.4+Math.floor(local*shot.skyRate)/3600;
   }
   if(opening){
    shot.presenter=local<3;
    let age=local-openingHold;
    for(const message of openingMessages){
     if(age>=0&&age<message.seconds){
      shot.message=message.text;
      shot.messageOpacity=MathUtils.smootherstep(age,0,.4)*(1-MathUtils.smootherstep(age,message.seconds-.4,message.seconds));
      break;
     }
     age-=message.seconds;
    }
    shot.fade=Math.max(fadeIn,MathUtils.smootherstep(local,openingHold+openingMessageSeconds,seconds-.065));
   }
   if(name==='weather-panorama'){
    shot.weatherIndex=weatherCuts.findLastIndex(cut=>local>=cut.start);
    shot.weather=weatherCuts[shot.weatherIndex];
    if(shot.weather.cockpit){
     const entry=MathUtils.smootherstep(local,shot.weather.start,shot.weather.start+1.5);
     shot.cloudBaseClearance=shot.weather.cloudBaseClearance;
     const showerAge=local-shot.weather.start-3;
     shot.rainIntensity=MathUtils.smootherstep(showerAge,0,1.2);
     shot.canopyRain=1.7*MathUtils.smootherstep(showerAge,0,1.8);
     shot.gustStrength=.35+.30*entry;
    }
    for(const cut of weatherCuts.slice(1)){
     shot.fade=Math.max(shot.fade,1-MathUtils.smootherstep(Math.abs(local-cut.start),.06,.38));
    }
   }
   if(name==='arcus-thermal')shot.fade=Math.max(shot.fade,1-MathUtils.smootherstep(Math.abs(local-13),.06,.38));
   if(name==='arcus-wingtip'){
    shot.bankTargetRad=.08+.41*MathUtils.smootherstep(local,.3,4)-.22*MathUtils.smootherstep(local,6,9);
    // Load the wing as the bank builds, then briefly unload it before rollout.
    shot.verticalGustMps=verticalGust(local,1.5,2.2,2.6)+verticalGust(local,4.1,1.7,-1.8);
   }
   if(name==='arcus-rear-cockpit'){
    shot.crewPortrait=local>=7;
    shot.fade=Math.max(shot.fade,1-MathUtils.smootherstep(Math.abs(local-7),.06,.42));
   }
   if(name==='arcus-model'){
    shot.formation=local>=9;
    shot.detailStarts=[4.65,9.1];
    shot.fade=Math.max(shot.fade,1-MathUtils.smootherstep(Math.abs(local-9),.065,.45));
   }
   if(['as33-model','as33-ridge','as33-electric'].includes(name))shot.aircraft='as33';
   if(name==='as33-electric')shot.detailStarts=[0,14];
   if(name==='as33-model'){shot.detailStarts=[1,10];shot.cloudProfile=clearArcusSky;}
   if(name==='airfield'){
    shot.towCockpit=local>=3.5&&local<7.5;
    shot.detailStarts=[4.65,10.2];
    for(const cut of [3.5,7.5])shot.fade=Math.max(shot.fade,1-MathUtils.smootherstep(Math.abs(local-cut),.08,.42));
   }
   if(name==='molde-fjord'){
    shot.fjordView=local<8.8?'surface':local<14?'high':'cockpit';
    for(const cut of [8.8,14])shot.fade=Math.max(shot.fade,1-MathUtils.smootherstep(Math.abs(local-cut),.08,.42));
   }
   if(['arcus-quarter','arcus-chase'].includes(name)){
    shot.cloudProfile=sunlitSky;
    shot.cloudBaseClearance=-170;
    shot.gustStrength=.10;
   }
   if(name==='arcus-model'){
    shot.cloudProfile=clearArcusSky;
    shot.cloudBaseClearance=525;
    shot.gustStrength=0;
   }
   if(name==='arcus-cloud-cockpit'){
    shot.cloudProfile=rainShower;
    shot.cloudBaseClearance=rainShower.cloudBaseClearance;
    shot.detailStarts=[4.65,8,17,24];
    shot.captionVisible=local<10.5||local>=17;
    // The pilot tracks this bank through JSBSim. Gusts enter the same airmass
    // sampled by the flight model, instruments and yaw string.
    const ease=MathUtils.smootherstep;
    shot.panelLook=ease(local,2,5)*(1-ease(local,8,10.5));
    shot.bankTargetRad=.16+.32*ease(local,3,8)-.36*ease(local,19,23)+.13*ease(local,24,28);
    shot.verticalGustMps=verticalGust(local,12,2.5,3.2)+verticalGust(local,15,2.7,-2.8)
     +verticalGust(local,18.5,2.4,2.2);
    shot.stickView=ease(local,23,26);
    shot.gustStrength=ease(local,cloudEdgeEntry,13)*(1-ease(local,20,25));
   }
   return shot;
  }
  local-=seconds;
 }
}

export function landingFlightRate(shot){
 if(!shot)return 1;
 const t=shot.local;
 if(shot.fjordView==='cockpit'){
  return 1+.5*MathUtils.smootherstep(t,15,18)*(1-MathUtils.smootherstep(t,22,26));
 }
 return 1;
}

export function cloudCreditShot(time,duration){
 const [name,,title,details]=shots.find(([id])=>id==='arcus-cloud-cockpit');
 return {name,hour:bjorliPhotoHour,title,details,straightCruise:true,local:time,progress:Math.min(time/duration,1),fade:0,captionVisible:false,lap:0};
}

export function createLandingCameras({runway,ridge,station,heightAt,bearing=0,reducedMotion=false}){
 const chase=createChaseCamera(),target=new Vector3(),outer=new Vector3();
 const ridgeSun=new Vector3(),returnAnchor=new Vector3();
 const forward=new Vector3(Math.sin(bearing),0,-Math.cos(bearing));
 const right=new Vector3(Math.cos(bearing),0,Math.sin(bearing));
 let returnLap=-1;
 let lastName='',lastTime=0;
 return function frame(time,camera,aircraft,shot=landingShotAt(time),sunDirection){
  if(shot.name!==lastName){
   chase.reset();
   if(shot.name==='ridge'&&sunDirection)ridgeSun.copy(sunDirection);
  }
  const dt=MathUtils.clamp(time-lastTime,0,.1);
  lastName=shot.name;lastTime=time;
  const u=MathUtils.smootherstep(shot.progress,0,1);
  const rearSeat=shot.name==='arcus-rear-cockpit';
  const waterfront=shot.fjordView==='city';
  const fjordSeat=shot.fjordView==='cockpit';
  const cockpit=(rearSeat||shot.filmCockpit||shot.weather?.cockpit||fjordSeat||waterfront||shot.name.endsWith('-cockpit'))&&aircraft[0]?.userData[rearSeat?'landingRearEye':'landingPilotEye'];
  const wing=shot.name==='arcus-quarter'&&aircraft[0]?.userData.wingDetail;
  const panel=shot.name==='arcus-panel-cockpit';
  const tugEye=shot.towCockpit&&aircraft[0]?.userData.towPilotEye;
  const wingtip=(shot.filmWingtip||shot.name==='arcus-wingtip')&&aircraft[0];
  const fov=wingtip?wingtipFov:shot.crewPortrait?76:tugEye?78:panel?48:cockpit?68-18*(shot.panelLook??0):wing?40:shot.fjordView==='high'?64:50,near=(wingtip||cockpit||tugEye)?.055:wing?.18:1;

  if(camera.fov!==fov||camera.near!==near){camera.fov=fov;camera.near=near;camera.updateProjectionMatrix();}
  camera.up.set(0,1,0);
  const as33=aircraft.find(plane=>plane.name==='Showcase AS33 Me');
  if(shot.formation&&as33&&aircraft[0]){
   const frame=formationShowcaseFrame(aircraft[0],as33,shot.progress,camera.aspect);
   camera.position.copy(frame.position);camera.lookAt(frame.target);
  }else if(shot.aircraft==='as33'&&shot.name!=='as33-model'&&as33){
   const frame=shot.name==='as33-electric'?electricShowcaseFrame(shot.progress):{position:new Vector3(18+u*7,5+u*3,14-u*4),target:new Vector3()};
   as33.updateMatrixWorld(true);camera.position.copy(as33.localToWorld(frame.position));camera.lookAt(as33.localToWorld(frame.target));
  }else if(wingtip){
   frameArcusWingtip(camera,wingtip,wingtip.userData.flexMetres);
  }else if(shot.crewPortrait&&cockpit){
   const plane=aircraft[0],eye=plane.userData.landingPilotEye;
   camera.position.copy(eye);camera.position.x+=.18;camera.position.y-=.03;camera.position.z+=.44;
   plane.localToWorld(camera.position);
   target.copy(eye);target.x-=.045;target.y-=.07;plane.localToWorld(target);
   plane.getWorldQuaternion(camera.quaternion);
   camera.up.applyQuaternion(camera.quaternion);camera.lookAt(target);
  }else if(tugEye){
   tugEye.getWorldPosition(camera.position);
   aircraft[0].getWorldQuaternion(camera.quaternion);
   camera.rotateY(Math.PI);camera.rotateX(MathUtils.degToRad(-12));
   if(!reducedMotion){
    const t=shot.local;
    const sway=Math.sin(t*1.73)+.28*Math.sin(t*3.1);
    const heave=Math.sin(t*2.15+.6)+.20*Math.sin(t*9.4);
    camera.translateX(.005*sway);camera.translateY(.004*heave);
    camera.rotateZ(.0035*sway);camera.rotateX(.0028*heave);
   }
  }else if(cockpit){
   const arcus=aircraft[0];
   camera.position.copy(cockpit);arcus.localToWorld(camera.position);
   arcus.getWorldQuaternion(camera.quaternion);
   // Arcus flies along local +Z. Keep the horizon banked with the airframe.
   camera.rotateY(Math.PI);
   if(rearSeat)camera.rotateY(-.40-.23*u);
   if(waterfront){
    camera.rotateY(-MathUtils.degToRad(64-26*u));
    camera.rotateX(-MathUtils.degToRad(25));
   }else camera.rotateX(panel?-.39:shot.straightCruise?.055:shot.name==='arcus-cloud-cockpit'?.17+.05*u-.56*(shot.panelLook??0):-.058);
   if(shot.weather?.cockpit){
    const glance=reducedMotion?.5:MathUtils.smootherstep(shot.local-shot.weather.start,0,3);
    camera.rotateX(.21);
    camera.rotateY(-.26*glance);
   }
   if(shot.stickView&&arcus.userData.frontStick){
    arcus.userData.frontStick.getWorldPosition(target);
    camera.worldToLocal(target);
    camera.rotateY(Math.atan2(-target.x,-target.z)*shot.stickView);
    camera.rotateX(Math.atan2(target.y,Math.hypot(target.x,target.z))*.85*shot.stickView);
   }
   if(fjordSeat){
    const look=MathUtils.smootherstep(shot.local,15.2,18.7)*(1-MathUtils.smootherstep(shot.local,23.5,27.7));
    camera.translateX(.036*look);
    if(shot.fjordTraffic?.ferry){
     target.copy(shot.fjordTraffic.ferry);
     camera.worldToLocal(target);
     const follow=.84+.16*look;
     camera.rotateY(Math.atan2(-target.x,-target.z)*follow);
     camera.rotateX(Math.atan2(target.y,Math.hypot(target.x,target.z))*follow);
    }else{
     camera.rotateY(-1.06*look);
     camera.rotateX(-.25*look);
    }
   }
   if(!reducedMotion){
    const rollRate=MathUtils.clamp(arcus.userData.rollRate??0,-1,1);
    const loadDelta=MathUtils.clamp((arcus.userData.loadFactor??1)-1,-1,1);
    const vibration=(Math.sin(time*6)+.3*Math.sin(time*10))*(.00065+.0007*Math.abs(loadDelta));
    const sway=Math.sin(time*1.6)+.35*Math.sin(time*2.7);
    camera.translateX(.0026*sway-rollRate*.006);
    camera.translateY(1.25*vibration-loadDelta*(shot.straightCruise?.018:.003));
    camera.rotateX(vibration*.45+(shot.straightCruise?.009*loadDelta:0));
    camera.rotateZ(.0019*sway-rollRate*.0075);
    if(shot.gustStrength){
     const bump=shot.gustStrength*(.35+.65*Math.min(1,Math.abs(loadDelta)*2));
     camera.translateY(bump*(.008*Math.sin(time*12.1)-.025*loadDelta));
     camera.translateX(bump*.006*Math.sin(time*8.4+.8));
     camera.rotateX(bump*(.009*Math.sin(time*10.7)-.023*loadDelta));
     camera.rotateZ(bump*(.011*Math.sin(time*8.4)-.018*rollRate));
    }
   }
  }else if((shot.name==='arcus-model'&&aircraft[0])||(shot.name==='as33-model'&&as33)){
   const plane=shot.name==='as33-model'?as33:aircraft[0];
   // Frame the span from ahead, then move alongside the tandem canopy.
   const orbit=shot.name==='as33-model'?(reducedMotion?.45:MathUtils.smootherstep(shot.progress,.25,1)):shot.filmModel?(reducedMotion?.55:MathUtils.smootherstep(shot.progress,.42,1)):reducedMotion?.45:u;
   const angle=MathUtils.degToRad(shot.filmModel?78-38*orbit:28+108*orbit);
   const wide=Math.max(27,14/(camera.aspect*Math.tan(MathUtils.degToRad(fov/2))));
   const close=Math.max(4.6,3.6/camera.aspect);
   const radius=MathUtils.lerp(shot.filmModel?Math.max(8,7/camera.aspect):wide,close,MathUtils.smootherstep(orbit,.15,1));
   target.set(shot.filmModel?-1.2*(1-orbit):0,.25,1.4*orbit);
   if(plane.userData.landingPilotEye)target.lerp(plane.userData.landingPilotEye,orbit);
   camera.position.set(radius*Math.sin(angle),1.0+.45*orbit,radius*Math.cos(angle)).add(target);
   plane.localToWorld(camera.position);
   plane.localToWorld(target);
   camera.position.y=target.y+1.0+.45*orbit;
   camera.up.set(0,1,0);
   camera.lookAt(target);
  }else if(shot.name==='valley-return'&&aircraft[0]){
   // Pull away on the valley bearing; leave the aircraft in the upper right.
   const reach=Math.max(28,25/camera.aspect)+48*u;
   camera.position.copy(aircraft[0].position).addScaledVector(forward,-reach)
    .addScaledVector(right,-reach*Math.min(1,camera.aspect)*(.03+.24*u));
   camera.position.y-=reach*(.015+.025*u);
   camera.position.y=Math.max(camera.position.y,heightAt(camera.position.x,camera.position.z)+120);
   returnAnchor.copy(camera.position);returnLap=shot.lap;
   target.copy(camera.position).addScaledVector(forward,6000);target.y-=450;
   camera.lookAt(target);
  }else if(shot.opening&&shot.lap===0&&aircraft[0]){
   // Match the poster: a banked Arcus high on the right, above the valley.
   const plane=aircraft[0];
   target.set(runway.x-plane.position.x,0,runway.z-plane.position.z);
   if(target.lengthSq()<1)target.copy(forward);
   target.normalize();
   const halfHeight=Math.tan(MathUtils.degToRad(fov/2));
   const distance=Math.max(56,60/camera.aspect);
   camera.position.copy(plane.position).addScaledVector(target,-distance);
   camera.position.y+=distance*.03;
   camera.lookAt(plane.position);
   camera.translateX(-distance*halfHeight*camera.aspect*.35);
   camera.translateY(-distance*halfHeight*.32);
   camera.rotateX(-.13);
   camera.translateY(distance*.13);
  }else if(shot.opening){
   if(returnLap===shot.lap-1&&shot.lap>0)camera.position.copy(returnAnchor);
   // Slide across the near shoulder while sighting down the valley.
   target.copy(camera.position).addScaledVector(forward,6000);target.y-=450;
   const slide=reducedMotion?0:42*Math.sin(shot.progress*Math.PI/2);
   camera.position.addScaledVector(right,slide);
   camera.position.y=Math.max(camera.position.y,heightAt(camera.position.x,camera.position.z)+120);
   camera.lookAt(target);
  }else if(wing){
   const plane=aircraft[0];
   wing.flap.getWorldPosition(target);
   wing.aileron.getWorldPosition(outer);
   target.lerp(outer,.20+.60*MathUtils.smootherstep(shot.local,7,10));
   const distance=MathUtils.clamp(1.4/camera.aspect,.95,2.8);
   camera.position.set(.7-.5*u,.78*distance,-2.4*distance).applyQuaternion(plane.quaternion).add(target);
   camera.up.set(0,1,0).applyQuaternion(plane.quaternion);
   camera.lookAt(target);
   camera.up.set(0,1,0);
  }else if(shot.name==='arcus-thermal'&&aircraft[0]?.userData.thermalPass&&shot.local<13){
   const plane=aircraft[0],{core}=plane.userData.thermalPass;
   // Look along the valley at the airborne core. The horizon and circling
   // wing give the thermal scale without aiming the camera at its source.
   target.copy(plane.position);
   target.x+=(core.x-target.x)*.18;
   target.z+=(core.z-target.z)*.18;
   const distance=145/Math.min(1,camera.aspect);
   const angle=3.46+(reducedMotion?0:.32*u);
   camera.position.set(target.x+Math.cos(angle)*distance,target.y+distance*.07,
    target.z+Math.sin(angle)*distance);
   camera.up.set(0,1,0);camera.lookAt(target);
  }else if(shot.name==='weather-panorama'){
   // Traverse the ridge shoulder under the cumulus, with a level horizon.
   const weather=shot.weather,age=shot.local-weather.start;
   const side=weather.id==='blue'?1:weather.id==='cumulus'?-1:.35;
   camera.position.copy(ridge);
   camera.position.x+=side*830+age*18;
   camera.position.z+=side*470-age*8;
   camera.position.y=Math.max(weather.base-400,heightAt(camera.position.x,camera.position.z)+175);
   target.copy(station);target.x+=side*1700;target.y=weather.base+(weather.id==='cumulus'?550:-180);
   if(weather.id==='blue'&&aircraft[0]){
    const plane=aircraft[0];
    camera.position.set(19,3,-38).applyQuaternion(plane.quaternion).add(plane.position);
    camera.position.y=Math.max(camera.position.y,heightAt(camera.position.x,camera.position.z)+10);
    target.copy(plane.position);
   }
   camera.lookAt(target);
  }else if(shot.name==='romsdalen-valley'&&aircraft[0]){
   if(shot.reverseAngle)frameTrollReverse(camera,aircraft[0].position,shot.local);
   else frameTrollGlider(camera,aircraft[0].position);
  }else if(shot.name==='andalsnes-flyby'){
   frameHarbourFlyby(camera,aircraft[0]?.position??harbourOrigin,u);
  }else if(shot.name==='molde-fjord'){
   applyMoldeWaterPanorama(shot.local,camera,shot.fjordView==='high',shot.fjordTraffic);
  }else if(shot.name==='airfield'&&aircraft[0]?.userData.towReady){
   const plane=aircraft[0];
   // Begin on the tug, then follow the rope back until both aircraft fit.
   const reveal=reducedMotion?1:MathUtils.smootherstep(shot.local,shot.filmTow?1:7.5,12);
   const radius=MathUtils.lerp(Math.max(17,15/camera.aspect),Math.max(82,102/camera.aspect),reveal);
   const angle=MathUtils.degToRad(reducedMotion?90:48+94*shot.progress);
   target.set(0,0,MathUtils.lerp(67,33.5,reveal)).applyQuaternion(plane.quaternion).add(plane.position);
   camera.position.set(radius*Math.sin(angle),radius*.19,radius*Math.cos(angle))
    .applyQuaternion(plane.quaternion).add(target);
   camera.up.set(0,1,0);
   camera.lookAt(target);
  }else if(shot.name==='airfield'||shot.name==='ridge'){
   const airfield=shot.name==='airfield';
   const landmark=airfield?runway:ridge;
   camera.position.copy(landmark);
   camera.position.x+=airfield?-1650+190*u:-280+140*u;
   camera.position.z+=airfield?-1200-100*u:85+75*u;
   camera.position.y=Math.max(airfield?1530:1370,heightAt(camera.position.x,camera.position.z)+180);
   target.copy(airfield?runway:station);target.y=airfield?runway.y+260:heightAt(target.x,target.z)+120;
   if(!airfield&&sunDirection){
    target.copy(camera.position).addScaledVector(ridgeSun,6400);
    target.x+=ridgeSun.z*1550;target.z-=ridgeSun.x*1550;
    target.y=camera.position.y+280;
   }
   camera.lookAt(target);
  }else if(shot.name!=='village-overview'&&aircraft.length){
   const plane=aircraft[0],flex=shot.name==='arcus-chase',thermal=shot.name==='arcus-thermal';
   const spacing=MathUtils.clamp(1.55/camera.aspect,.95,2.75);
   // Allow for the full 20 m span and the nearer tip in a quartering view.
   const spanDistance=Math.max(17,14/(camera.aspect*Math.tan(MathUtils.degToRad(fov/2))));
   // Bring the wing line across the frame before the pullout; hold the
   // viewing angle while the load changes so the bend reads against the ridge.
   const flexDistance=Math.max(14,12.3/(camera.aspect*Math.tan(MathUtils.degToRad(fov/2))));
   const flexYaw=.31*(1-MathUtils.smootherstep(shot.local,1,6))+.045;
   chase.update(camera,{position:plane.position,heading:Math.PI-plane.rotation.y,
    orbitYaw:flex?flexYaw:thermal?.45+1.0*u:-.72+.30*u,
    orbitPitch:flex?.085:thermal?.11-.06*u:.14,
    distance:flex?flexDistance:thermal?Math.max(23,spanDistance):32*spacing,dt});
   if(!flex&&camera.aspect>=1)camera.rotateY(.10);
  }
  return shot;
 };
}
