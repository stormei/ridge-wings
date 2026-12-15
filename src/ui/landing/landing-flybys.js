import * as THREE from 'three';
import {ACTION_AIRFIELD} from '../../showcase/showcase-action.js';
import {showcaseRunwayCenter} from '../../showcase/showcase-action-airfield.js';
import {chooseRidgeRoute,ridgePose} from '../../showcase/showcase-ridge.js';

import {moldeFlightOrigin} from '../../showcase/showcase-molde.js';

export const LANDING_CLOUD_BASE=2650;

const shots=[
 {id:'arcus-closeup',aircraft:'arcus',duration:32},
 {id:'runway',aircraft:'eurofox',duration:26,tow:true},
 {id:'coast',aircraft:'discus',duration:30,molde:true},
 {id:'front-seat',aircraft:'arcus',duration:28},
 {id:'harbour',aircraft:'eurofox',duration:27,molde:true},
 {id:'ridge',aircraft:'discus',duration:30},
 {id:'thermal',aircraft:'arcus',duration:32},
 {id:'fjord-tow',aircraft:'eurofox',duration:28,molde:true,tow:true},
 {id:'cloud-base',aircraft:'arcus',duration:32},
 {id:'panorama',aircraft:'arcus',duration:31,molde:true}
];

export function createLandingFlybys(root,heightAt,moldeReady=()=>false){
 const fjordOrigin=moldeFlightOrigin();
 const runway=showcaseRunwayCenter();
 const vertices=new THREE.Float32BufferAttribute(new Float32Array(9),3);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',vertices);
 const rope=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:0xf6d18f}));
 rope.frustumCulled=false;rope.visible=false;root.add(rope);
 const forward=new THREE.Vector3(),right=new THREE.Vector3(),target=new THREE.Vector3();
 const a=new THREE.Vector3(),b=new THREE.Vector3(),mid=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
 let pilotEye=null,cockpitActive=false;
 let elapsed=0,index=0,ridge=null,name='',fade=0,first=true,airflow=0;
 return {
  get location(){return shots[index].molde?'Molde':'Bjorli';},get shot(){return shots[index].id;},
  get airflow(){return airflow;},get name(){return name;},get fade(){return fade;},
  frame(hero,visitors,dt,camera){
   const aircraft=type=>type==='arcus'?hero:visitors.find(v=>v.powered===(type==='eurofox'));
   elapsed+=dt;
   if(elapsed>=shots[index].duration){
    elapsed-=shots[index].duration;
    do{index=(index+1)%shots.length;}while(!aircraft(shots[index].aircraft)||(shots[index].molde&&!moldeReady()));
    first=false;
   }
   const shot=shots[index],focus=aircraft(shot.aircraft),tow=!!shot.tow;
   const inside=shot.id==='front-seat';
   if(inside!==cockpitActive){
    hero.crew.setView(inside,0);hero.visual.setCockpit(inside);cockpitActive=inside;
   }
   const fov=inside?78:50,near=inside?.05:1;
   if(camera.fov!==fov||camera.near!==near){camera.fov=fov;camera.near=near;camera.updateProjectionMatrix();}
   const length=shot.duration,t=elapsed/length;
   fade=Math.max(first?0:1-THREE.MathUtils.smoothstep(elapsed,0,.75),THREE.MathUtils.smoothstep(elapsed,length-.75,length));
   hero.mesh.visible=focus===hero||tow;
   for(const v of visitors)v.mesh.visible=v===focus;
   rope.visible=tow;airflow=0;
   const portrait=camera.aspect<1,aspect=Math.min(1,camera.aspect);
   const heading=hero.state?.heading??0;
   forward.set(Math.sin(heading),0,-Math.cos(heading));right.set(Math.cos(heading),0,Math.sin(heading));
   target.copy(hero.mesh.position);
   if(shot.molde&&!tow){
    const coast=shot.id==='coast',harbour=shot.id==='harbour';
    const h=coast?1.86:harbour?4.55:1.36;
    forward.set(Math.sin(h),0,-Math.cos(h));right.set(Math.cos(h),0,Math.sin(h));
    target.copy(fjordOrigin).addScaledVector(forward,(t-.5)*length*(harbour?36:28));
    target.z+=harbour?650:coast?1250:2000;
    target.y=harbour?310+elapsed*1.2:coast?490-elapsed*.6:800+elapsed*.6;
    focus.mesh.position.copy(target);focus.mesh.rotation.set(harbour?-.035:0,Math.PI-h,.10*Math.sin(Math.PI*2*t),'YXZ');
    if(coast){
     name='Discus 2b';camera.position.copy(target).addScaledVector(right,-32/aspect).addScaledVector(forward,48-100*t);
     camera.position.y+=6+11*t;airflow=.28*Math.exp(-Math.pow((t-.48)/.16,2));
    }else if(harbour){
     name='Eurofox 2K';camera.position.copy(target).addScaledVector(right,(16+12*t)/aspect).addScaledVector(forward,-24+32*t);
     camera.position.y+=4+2*t;focus.visual.controls.setPropellerRPM(2100);focus.visual.controls.update(dt);
    }else{
     name='Arcus S';camera.position.copy(target).addScaledVector(right,(-18-35*t)/aspect).addScaledVector(forward,-22-45*t);
     camera.position.y+=2+31*t;
    }
   }else if(focus===hero){
    name='Arcus S';
    pilotEye??=hero.visual.getPilotEye(new THREE.Vector3());
    if(inside){
     camera.position.copy(pilotEye);
     hero.mesh.localToWorld(camera.position);
     // Look over the panel, with a small glance across the canopy mid-shot.
     target.set(.22*Math.sin(Math.PI*t),-.13,1).applyQuaternion(hero.mesh.quaternion).add(camera.position);
     camera.up.copy(up).applyQuaternion(hero.mesh.quaternion);
    }else if(shot.id==='cloud-base'){
     const h=ACTION_AIRFIELD.heading;
     forward.set(Math.sin(h),0,-Math.cos(h));right.set(Math.cos(h),0,Math.sin(h));
     target.copy(runway).addScaledVector(forward,(t-.5)*length*33);
     target.y=LANDING_CLOUD_BASE-100+20*t;
     hero.mesh.position.copy(target);hero.mesh.rotation.set(-.018,Math.PI-h,.06*Math.sin(t*Math.PI*2),'YXZ');
     camera.position.copy(target).addScaledVector(right,(-24-12*t)/aspect).addScaledVector(forward,-42+28*t);
     camera.position.y-=9+7*t;
    }else if(shot.id==='thermal'){
     // A rising, banked circle above the valley, filmed from outside the turn.
     const turn=elapsed*29/260;
     target.copy(runway).add(new THREE.Vector3(1150+260*Math.sin(turn),600+elapsed*1.4,320+260*Math.cos(turn)));
     hero.mesh.position.copy(target);hero.mesh.rotation.set(-.03,Math.PI-(Math.PI/2-turn),-.31,'YXZ');
     camera.position.copy(target).add(new THREE.Vector3(48*Math.sin(turn)/aspect,24+8*t,48*Math.cos(turn)/aspect));
    }else{
     // Track the tandem canopy from the nose quarter towards the wing root.
     target.copy(pilotEye);hero.mesh.localToWorld(target);
     camera.position.copy(target).addScaledVector(right,(6+4*t)/aspect).addScaledVector(forward,(8-10*t)/aspect);
     camera.position.y+=1.6+.7*t;
    }
   }else if(tow){
    name='Eurofox 2K towing Arcus S';
    // Fly parallel to the strip so the camera can look past the Arcus onto the apron.
    const speed=32,climb=2,runwayHeading=shot.molde?4.4:ACTION_AIRFIELD.heading;
    forward.set(Math.sin(runwayHeading),0,-Math.cos(runwayHeading));
    right.set(Math.cos(runwayHeading),0,Math.sin(runwayHeading));
    if(shot.molde){
     hero.mesh.position.copy(fjordOrigin).addScaledVector(forward,elapsed*speed);hero.mesh.position.z+=950;
     hero.mesh.position.y=240+climb*elapsed;
    }else{
     hero.mesh.position.copy(runway).addScaledVector(forward,-ACTION_AIRFIELD.length*.68+elapsed*speed).addScaledVector(right,900);
     hero.mesh.position.y+=620+climb*elapsed;
    }
    hero.mesh.rotation.set(-Math.atan2(climb,speed),Math.PI-runwayHeading,0,'YXZ');
    // Cinematic formation. The two visible hook positions define a taut 60 m rope.
    focus.mesh.quaternion.copy(hero.mesh.quaternion);
    a.set(0,-.15,3).applyQuaternion(hero.mesh.quaternion).add(hero.mesh.position);
    b.set(0,0,60).applyQuaternion(hero.mesh.quaternion).add(a);
    focus.mesh.position.set(0,.15,4).applyQuaternion(focus.mesh.quaternion).add(b);
    mid.copy(a).lerp(b,.5);mid.y-=.35;
    vertices.setXYZ(0,a.x,a.y,a.z);vertices.setXYZ(1,mid.x,mid.y,mid.z);vertices.setXYZ(2,b.x,b.y,b.z);vertices.needsUpdate=true;
    target.copy(mid);
    if(shot.molde){
     camera.position.copy(mid).addScaledVector(right,-95/aspect).addScaledVector(forward,90-140*t);
     camera.position.y+=22;
    }else{
     // Orbit the moving formation, then settle above and to one side of the Arcus tail.
     const sweep=THREE.MathUtils.smootherstep(t,0,1);
     const angle=THREE.MathUtils.degToRad(72+90*sweep);
     const radius=(105-39*sweep)/Math.min(1,camera.aspect/1.45);
     target.lerp(hero.mesh.position,.58*sweep);
     camera.position.copy(target).addScaledVector(right,radius*Math.sin(angle))
      .addScaledVector(forward,radius*Math.cos(angle));
     camera.position.y+=radius*(.55-.30*sweep);
    }
    focus.visual.controls.setPropellerRPM(2050);focus.visual.controls.update(dt);
   }else{
    name='Discus 2b';
    ridge??=chooseRidgeRoute(heightAt);
    const shot=ridgePose(ridge,elapsed,length);
    focus.mesh.position.copy(shot.position);focus.mesh.rotation.set(0,Math.PI-shot.heading,shot.bank,'YXZ');
    target.copy(shot.position);
    forward.set(Math.sin(shot.heading),0,-Math.cos(shot.heading));right.set(Math.cos(shot.heading),0,Math.sin(shot.heading));
    camera.position.copy(target).addScaledVector(right,(26+19*t)/aspect).addScaledVector(forward,65-145*t);
    camera.position.y+=5+9*t;
    airflow=.3*Math.exp(-Math.pow((t-.43)/.17,2));
    focus.visual.update({aileron:.12*Math.sin(2*Math.PI*t),gear:0},dt);
   }
   // Aim to the left of the aircraft so the wordmark has its own part of the frame.
   if(!inside){
    forward.subVectors(target,camera.position);right.crossVectors(forward,up).normalize();
    const halfHeight=forward.length()*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    const horizontalOffset=portrait?.06:shot.id==='runway'?.24:.42;
    target.addScaledVector(right,-halfHeight*camera.aspect*horizontalOffset);
    target.y+=halfHeight*(tow?0:portrait?.38:.06);
    camera.up.copy(up);
   }
   camera.lookAt(target);camera.updateMatrixWorld();
   if(hero.mesh.visible)hero.crew.update(dt,{bank:hero.state?.bank??0,cameraPosition:camera.position,lookWeight:.85});
   if(focus!==hero)focus.crew?.update(dt,{bank:focus.mesh.rotation.z,cameraPosition:camera.position,lookWeight:.85});
   return focus;
  },
  dispose(){geometry.dispose();rope.material.dispose();rope.removeFromParent();}
 };
}
