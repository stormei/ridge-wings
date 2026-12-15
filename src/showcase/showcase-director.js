import * as THREE from 'three';
import {ShowcaseCameraTrack} from './showcase-camera-track.js';
import {creditFlightPose,creditCloudPose,bjorliCreditRoute} from './showcase-credits.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {PA18,bindPa18Animations} from '../aircraft/powered/pa18-aircraft.js';
import {createExteriorCanopyMaterial} from '../aircraft/aircraft-exterior.js';
import {SHOWCASE_SITE} from './showcase-terrain.js';
import {piperScenicGeo} from './showcase-piper-route.js';
import {chooseRidgeRoute,ridgePose} from './showcase-ridge.js';
import {cloudEmergenceOffset,crossingGliderPose,sunsetFrame} from './showcase-feature-shots.js';

export function showcaseChapter(seconds,total=225){
 const time=Math.max(0,Math.min(seconds,total-.0001));
 const intro=Math.min(45,total*.4),balloon=Math.min(45,total*.16),glider=(total-intro-balloon)*80/180,piper=total-intro-glider-balloon;
 const cloud=Math.min(32,glider*.65);
 // Shorten only the ridge chapter; keep the finale and music endpoint fixed.
 const advance=Math.min(4,Math.max(0,glider-cloud));
 const ridgeDuration=glider-cloud-advance;
 // Borrow time from both long chapters, without moving the musical finale.
 const ridgeTrim=Math.min(8,ridgeDuration*.25),fjordTrim=Math.min(20,(piper+advance)*.3);
 const streetStart=intro+cloud+ridgeDuration-ridgeTrim;
 const streetDuration=ridgeTrim+fjordTrim;
 // Combine the former cloud interlude with a little fjord time for a complete
 // deployment and powered pass. Preserve the musical finale.
 const electricDuration=Math.min(38,streetDuration+piper+advance-fjordTrim-12);
 const fjordStart=streetStart+electricDuration;
 const index=time<intro?0:time<intro+cloud?4:time<streetStart?1:time<fjordStart?11:time<total-balloon?2:3;
 const start={0:0,4:intro,1:intro+cloud,11:streetStart,2:fjordStart,3:total-balloon}[index];
 const duration={0:intro,4:cloud,1:ridgeDuration-ridgeTrim,11:electricDuration,2:total-balloon-fjordStart,3:balloon}[index],local=time-start;
 const fadeIn=index===0?1.5:.6,fadeOut=index===3?1.5:.6;
 return {index,local,duration,fade:1-Math.min(1,local/fadeIn,(duration-local)/fadeOut)};
}
export function showcaseOpeningTitle(seconds,duration=45){
 // Ten seconds of scenery before any central title. Slow eased dissolves,
 // then a quiet beat between the studio credit and the game title.
 const stage=seconds<21?'studio':seconds<30?'designer':'title';
 const ease=value=>{const f=Math.max(0,Math.min(1,value));return f*f*(3-2*f);};
 const opacity=stage==='studio'?Math.min((seconds-10)/3,(20-seconds)/3):stage==='designer'?Math.min((seconds-21)/2,(29-seconds)/2):Math.min((seconds-30)/3,(duration-seconds)/3);
 return {stage,opacity:ease(opacity),subtitleOpacity:ease((seconds-34)/3)};
}
export function showcaseClosingTitle(seconds,duration,hold=0){
 // End-relative visual fade; exact musical phrasing needs auditioning per track.
 const cue=seconds-(duration-15);
 const ease=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
 return {active:cue>=0,darkness:ease(cue/4),opacity:ease((cue-4)/3)*(1-ease((hold-5)/3))};
}
export function piperScenicPosition(seconds){
 const {lat,lon}=piperScenicGeo(seconds);
 return new THREE.Vector3((lon-SHOWCASE_SITE.lon)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180),
  1450,(SHOWCASE_SITE.lat-lat)*111320);
}
export function piperCameraOffset(seconds,heading=0){
 const angle=heading+.3+seconds*Math.PI*2/100;
 return new THREE.Vector3(-Math.sin(angle)*40,18,Math.cos(angle)*40);
}
export function finaleCameraOffset(progress){
 const u=THREE.MathUtils.smoothstep(progress,.12,1);
 // Finish on the aircraft, not an empty panorama. Limit the pullback to
 // 42 metres so the LS8 remains legible until the fade takes over.
 return new THREE.Vector3(18+u*14,5+u*5,-10-u*14);
}
export function showcaseCloudStreetPose(route,time,duration){
 // External cloud surfing: a coordinated turn between cumulus masses,
 // distinct from the credits' straight cruise below the layer.
 const t=THREE.MathUtils.clamp(time,0,duration),speed=38,rate=-.06;
 const heading=route.heading+rate*t;
 const position=new THREE.Vector3(route.x+speed/rate*(Math.cos(route.heading)-Math.cos(heading)),route.altitude+1300+12*Math.sin(t/18),route.z-speed/rate*(Math.sin(heading)-Math.sin(route.heading)));
 const bank=Math.atan(speed*rate/9.81);
 const forward=new THREE.Vector3(Math.sin(heading),0,-Math.cos(heading));
 const right=new THREE.Vector3(Math.cos(heading),0,Math.sin(heading));
 const camera=position.clone().addScaledVector(forward,-21).addScaledVector(right,9);
 camera.y+=3;
 const target=position.clone().addScaledVector(forward,1);target.y+=3;
 return {position,heading,bank,camera,target};
}
export function createShowcaseDirector(scene,heightAt,{piper=false}={}){
 const root=new THREE.Group();root.name='Cinematic Piper';root.visible=false;scene.add(root);
 const abort=new AbortController(),resources=new Set();let disposed=false,animate=null,last=0,loaded=false,route=null,previousChapter=-1;
 const track=model=>model.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);}});
 const ready=(async()=>{
  if(!piper)return false;
  const response=await fetch(PA18.modelUrl,{signal:abort.signal});if(!response.ok)throw Error('Piper unavailable');
  const model=(await new GLTFLoader().parseAsync(await response.arrayBuffer(),'')).scene;track(model);
  if(disposed){resources.forEach(r=>r.dispose());return false;}
  model.traverse(o=>{if(!o.isMesh)return;
   if(o.userData.glass){o.material=createExteriorCanopyMaterial(null);o.material.side=THREE.DoubleSide;o.castShadow=false;}
   else{o.castShadow=o.receiveShadow=true;for(const m of Array.isArray(o.material)?o.material:[o.material]){m.roughness=.48;m.envMapIntensity=.75;if(m.map)m.map.anisotropy=8;}}
  });
  model.rotation.y=PA18.modelRotationY;model.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model),scale=PA18.wingspanM/box.getSize(new THREE.Vector3()).x;
  model.scale.setScalar(scale);model.position.copy(box.getCenter(new THREE.Vector3()).multiplyScalar(-scale));
  animate=bindPa18Animations(model);root.add(model);track(model);loaded=true;return true;
 })().catch(error=>{if(!disposed)console.warn('Showcase Piper:',error);return false;});
 let ridge=null,cloudTrack=null,creditValley=null,creditBjorli=null,showcaseStreet=null;
 return {ready,frame(chapter,camera,hero,aircraft=[],sunDirection=null){
  root.visible=false;
  // Molde now features the JSBSim glider, not the scripted Piper pass.
  if(chapter.index===2){previousChapter=2;return false;}
  if(chapter.index===7&&hero){
   // JSBSim owns the aircraft pose. Only the camera is choreographed here.
   if(previousChapter!==7||!cloudTrack)cloudTrack=new ShowcaseCameraTrack();
   const center=cloudTrack.update(hero.position,hero.userData.showcaseVelocity??new THREE.Vector3(),chapter.local);
   const u=THREE.MathUtils.smoothstep(chapter.local/chapter.duration,0,1);
   const h=hero.userData.showcaseHeading??1.92;
   const forward=new THREE.Vector3(Math.sin(h),0,-Math.cos(h));
   const right=new THREE.Vector3(Math.cos(h),0,Math.sin(h));
   // Tighten the same moving shot by 20%; preserve its viewing angles.
   camera.position.copy(center).addScaledVector(forward,(-23+8*u)*.8).addScaledVector(right,(14+7*Math.sin(u*Math.PI))*.8);
   camera.position.y-=(3+2*u)*.8;
   camera.up.set(0,1,0);
   camera.lookAt(center.clone().addScaledVector(forward,2.4).add(new THREE.Vector3(0,2.4,0)));
   previousChapter=7;return true;
  }
  camera.up.set(0,1,0);
  if((chapter.index===5||chapter.index===6)&&hero){
   if(!ridge)ridge=chooseRidgeRoute(heightAt);
   // The cloud credits follow the deep Romsdalen corridor, not the high plateau.
   if(chapter.index===6&&!creditValley){
    const p=piperScenicPosition(0);
    creditValley={x:p.x,z:p.z,heading:-1.23,altitude:2440};
   }
   if(chapter.index===5&&!creditBjorli)creditBjorli=bjorliCreditRoute(heightAt,SHOWCASE_SITE);
   const shot=creditCloudPose(chapter.index===6?creditValley:creditBjorli,chapter.local);
   if(chapter.index===5){
    // A modest tighter crop, preserving the established cloud-row composition.
    shot.camera.lerp(shot.position,.15);
    shot.target.lerp(shot.position,.15);
    shot.camera.y=shot.position.y-5.1;shot.target.y=shot.position.y+7.65;
   }
   hero.position.copy(shot.position);hero.rotation.set(0,Math.PI-shot.heading,shot.bank,'YXZ');
   aircraft.forEach((mesh,i)=>{mesh.visible=i===0;});
   camera.position.copy(shot.camera);camera.lookAt(shot.target);previousChapter=chapter.index;return true;
  }
  if(chapter.index===4&&hero){
   const u=chapter.local/chapter.duration;
   if(previousChapter!==4||!cloudTrack)cloudTrack=new ShowcaseCameraTrack();
   const velocity=hero.userData.showcaseVelocity??new THREE.Vector3();
   const center=cloudTrack.update(hero.position,velocity,chapter.local);
   const yaw=hero.userData.showcaseHeading===undefined?hero.rotation.y:Math.PI-hero.userData.showcaseHeading;
   const offset=cloudEmergenceOffset(u).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
   camera.position.copy(center).add(offset);
   camera.lookAt(center);
   previousChapter=4;return true;
  }
  if(chapter.index===3&&hero){
   if(sunDirection){
    const shot=sunsetFrame(hero.position,sunDirection,chapter.local/chapter.duration);
    camera.position.copy(shot.camera);camera.lookAt(shot.target);previousChapter=3;return true;
   }
   const offset=finaleCameraOffset(chapter.local/chapter.duration);
   offset.applyAxisAngle(new THREE.Vector3(0,1,0),hero.rotation.y);
   camera.position.copy(hero.position).add(offset);
   camera.lookAt(hero.position);previousChapter=3;return true;
  }
  if(chapter.index===1&&hero){
   if(!ridge)ridge=chooseRidgeRoute(heightAt);
   const shot=ridgePose(ridge,chapter.local,chapter.duration);
   hero.position.copy(shot.position);hero.rotation.set(0,Math.PI-shot.heading,shot.bank,'YXZ');
   camera.position.copy(shot.camera);camera.lookAt(shot.position);
   for(let i=1;i<aircraft.length;i++){
    const mesh=aircraft[i];mesh.visible=i<=3;
    if(i>3)continue;
    if(i===3){
     // A separate nearby pass during the last twelve seconds; two gliders
     // continue circling in the background with safe vertical separation.
     const t=chapter.local-(chapter.duration-12),crossing=crossingGliderPose(t);
     mesh.visible=t>=0;
     mesh.position.copy(shot.position).addScaledVector(shot.right,crossing.offset.x)
      .addScaledVector(shot.forward,crossing.offset.z);
     mesh.position.y+=crossing.offset.y;
     mesh.rotation.set(0,Math.PI-shot.heading-crossing.heading,crossing.bank,'YXZ');
     continue;
    }
    const angle=chapter.local*.12+i*Math.PI;
    mesh.position.set(ridge.x,ridge.altitude+70+i*30,ridge.z)
     .addScaledVector(shot.forward,1150+Math.sin(angle)*150)
     .addScaledVector(shot.right,Math.cos(angle)*150);
    const direction=shot.forward.clone().multiplyScalar(Math.cos(angle)).addScaledVector(shot.right,-Math.sin(angle));
    mesh.rotation.set(0,Math.PI-Math.atan2(direction.x,-direction.z),-.22,'YXZ');
   }
   previousChapter=1;return true;
  }
  if(chapter.index===2&&loaded){
   if(!route){
    const points=[];let altitude=1450;
    // A level aerial pass keeps low-resolution ground at panorama distance.
    for(let t=0;t<=100;t+=1){const p=piperScenicPosition(t);
     altitude=Math.max(altitude,heightAt(p.x,p.z)+650);
     if(t%5===0)points.push(p);
    }
    for(const p of points)p.y=altitude;
    route=new THREE.CatmullRomCurve3(points,false,'centripetal');
   }
   const u=chapter.local/chapter.duration,p=route.getPoint(u),tangent=route.getTangent(u),next=route.getTangent(Math.min(1,u+.005));
   p.y=Math.max(p.y,heightAt(p.x,p.z)+180);
   const heading=Math.atan2(tangent.x,-tangent.z),nextHeading=Math.atan2(next.x,-next.z);
   const turn=Math.atan2(Math.sin(nextHeading-heading),Math.cos(nextHeading-heading))/.5;
   const bank=THREE.MathUtils.clamp(Math.atan(34*turn/9.81),-.35,.35);
   root.position.copy(p);root.rotation.set(-Math.asin(tangent.y),Math.PI-heading,bank,'YXZ');
   const dt=Math.max(0,Math.min(.06,chapter.local-last));last=chapter.local;
   animate?.(key=>key==='propulsion/engine/engine-rpm'?2200:key==='velocities/vc-kts'?65:0,dt);
   const desired=p.clone().add(piperCameraOffset(chapter.local*100/chapter.duration,heading));
   // Keep a dedicated chase position: the intro camera is reset every frame.
   if(previousChapter!==2||chapter.local<.1)root.userData.chase=desired.clone();
   root.userData.chase.lerp(desired,1-Math.exp(-dt*3));
   root.userData.chase.y=Math.max(root.userData.chase.y,heightAt(root.userData.chase.x,root.userData.chase.z)+100);
   camera.position.copy(root.userData.chase);camera.lookAt(p);previousChapter=2;return true;
  }
  previousChapter=chapter.index;return false;
 },dispose(){disposed=true;abort.abort();root.removeFromParent();resources.forEach(r=>r.dispose());}};
}
