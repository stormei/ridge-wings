import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {attachGround,GroundPart,groundStyle,groundGeometry,smoothstep} from '../../scenery/airfield/ground.js';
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
 const geometry=groundGeometry(new Float32Array(9)),vertices=geometry.attributes.position;
 const rope=attachGround(root,new GroundPart(geometry,groundStyle({unlit:true,color:0xf6d18f})));
 rope.fillMode=Material.LineStripDrawMode;rope.visible=false;
 const forward=new Vector3(),right=new Vector3(),target=new Vector3();
 const a=new Vector3(),b=new Vector3(),mid=new Vector3(),up=new Vector3(0,1,0);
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
   fade=Math.max(first?0:1-smoothstep(elapsed,0,.75),smoothstep(elapsed,length-.75,length));
   hero.mesh.visible=focus===hero||tow;
   for(const v of visitors)v.mesh.visible=v===focus;
   rope.visible=tow;airflow=0;
   const portrait=camera.aspect<1,aspect=Math.min(1,camera.aspect);
   const heading=hero.state?.heading??0;
   forward.set(Math.sin(heading),0,-Math.cos(heading));right.set(Math.cos(heading),0,Math.sin(heading));
   target.copyFrom(hero.mesh.position);
   if(shot.molde&&!tow){
    const coast=shot.id==='coast',harbour=shot.id==='harbour';
    const h=coast?1.86:harbour?4.55:1.36;
    forward.set(Math.sin(h),0,-Math.cos(h));right.set(Math.cos(h),0,Math.sin(h));
    target.copyFrom(fjordOrigin).addInPlace(forward.scale((t-.5)*length*(harbour?36:28)));
    target.z+=harbour?650:coast?1250:2000;
    target.y=harbour?310+elapsed*1.2:coast?490-elapsed*.6:800+elapsed*.6;
    focus.mesh.position.copyFrom(target);Quaternion.RotationYawPitchRollToRef(Math.PI-h,harbour?-.035:0,.10*Math.sin(Math.PI*2*t),focus.mesh.quaternion);
    if(coast){
     name='Discus 2b';camera.position.copyFrom(target).addInPlace(right.scale(-32/aspect)).addInPlace(forward.scale(48-100*t));
     camera.position.y+=6+11*t;airflow=.28*Math.exp(-Math.pow((t-.48)/.16,2));
    }else if(harbour){
     name='Eurofox 2K';camera.position.copyFrom(target).addInPlace(right.scale((16+12*t)/aspect)).addInPlace(forward.scale(-24+32*t));
     camera.position.y+=4+2*t;focus.visual.controls.setPropellerRPM(2100);focus.visual.controls.update(dt);
    }else{
     name='Arcus S';camera.position.copyFrom(target).addInPlace(right.scale((-18-35*t)/aspect)).addInPlace(forward.scale(-22-45*t));
     camera.position.y+=2+31*t;
    }
   }else if(focus===hero){
    name='Arcus S';
    pilotEye??=hero.visual.getPilotEye(new Vector3());
    if(inside){
     camera.position.copyFrom(pilotEye);
     camera.position.applyRotationQuaternionInPlace(hero.mesh.quaternion).addInPlace(hero.mesh.position);
     // Look over the panel, with a small glance across the canopy mid-shot.
     target.set(.22*Math.sin(Math.PI*t),-.13,1).applyRotationQuaternionInPlace(hero.mesh.quaternion).addInPlace(camera.position);
     camera.up.copyFrom(up).applyRotationQuaternionInPlace(hero.mesh.quaternion);
    }else if(shot.id==='cloud-base'){
     const h=ACTION_AIRFIELD.heading;
     forward.set(Math.sin(h),0,-Math.cos(h));right.set(Math.cos(h),0,Math.sin(h));
     target.copyFrom(runway).addInPlace(forward.scale((t-.5)*length*33));
     target.y=LANDING_CLOUD_BASE-100+20*t;
     hero.mesh.position.copyFrom(target);Quaternion.RotationYawPitchRollToRef(Math.PI-h,-.018,.06*Math.sin(t*Math.PI*2),hero.mesh.quaternion);
     camera.position.copyFrom(target).addInPlace(right.scale((-24-12*t)/aspect)).addInPlace(forward.scale(-42+28*t));
     camera.position.y-=9+7*t;
    }else if(shot.id==='thermal'){
     // A rising, banked circle above the valley, filmed from outside the turn.
     const turn=elapsed*29/260;
     target.copyFrom(runway).addInPlace(new Vector3(1150+260*Math.sin(turn),600+elapsed*1.4,320+260*Math.cos(turn)));
     hero.mesh.position.copyFrom(target);Quaternion.RotationYawPitchRollToRef(Math.PI-(Math.PI/2-turn),-.03,-.31,hero.mesh.quaternion);
     camera.position.copyFrom(target).addInPlace(new Vector3(48*Math.sin(turn)/aspect,24+8*t,48*Math.cos(turn)/aspect));
    }else{
     // Track the tandem canopy from the nose quarter towards the wing root.
     target.copyFrom(pilotEye);target.applyRotationQuaternionInPlace(hero.mesh.quaternion).addInPlace(hero.mesh.position);
     camera.position.copyFrom(target).addInPlace(right.scale((6+4*t)/aspect)).addInPlace(forward.scale((8-10*t)/aspect));
     camera.position.y+=1.6+.7*t;
    }
   }else if(tow){
    name='Eurofox 2K towing Arcus S';
    // Fly parallel to the strip so the camera can look past the Arcus onto the apron.
    const speed=32,climb=2,runwayHeading=shot.molde?4.4:ACTION_AIRFIELD.heading;
    forward.set(Math.sin(runwayHeading),0,-Math.cos(runwayHeading));
    right.set(Math.cos(runwayHeading),0,Math.sin(runwayHeading));
    if(shot.molde){
     hero.mesh.position.copyFrom(fjordOrigin).addInPlace(forward.scale(elapsed*speed));hero.mesh.position.z+=950;
     hero.mesh.position.y=240+climb*elapsed;
    }else{
     hero.mesh.position.copyFrom(runway).addInPlace(forward.scale(-ACTION_AIRFIELD.length*.68+elapsed*speed)).addInPlace(right.scale(900));
     hero.mesh.position.y+=620+climb*elapsed;
    }
    Quaternion.RotationYawPitchRollToRef(Math.PI-runwayHeading,-Math.atan2(climb,speed),0,hero.mesh.quaternion);
    // Cinematic formation. The two visible hook positions define a taut 60 m rope.
    focus.mesh.quaternion.copyFrom(hero.mesh.quaternion);
    a.set(0,-.15,3).applyRotationQuaternionInPlace(hero.mesh.quaternion).addInPlace(hero.mesh.position);
    b.set(0,0,60).applyRotationQuaternionInPlace(hero.mesh.quaternion).addInPlace(a);
    focus.mesh.position.set(0,.15,4).applyRotationQuaternionInPlace(focus.mesh.quaternion).addInPlace(b);
    Vector3.CenterToRef(a,b,mid);mid.y-=.35;
    a.toArray(vertices.array,0);mid.toArray(vertices.array,3);b.toArray(vertices.array,6);vertices.needsUpdate=true;geometry.computeBoundingSphere();
    target.copyFrom(mid);
    if(shot.molde){
     camera.position.copyFrom(mid).addInPlace(right.scale(-95/aspect)).addInPlace(forward.scale(90-140*t));
     camera.position.y+=22;
    }else{
     // Orbit the moving formation, then settle above and to one side of the Arcus tail.
     const sweep=t*t*t*(t*(6*t-15)+10);
     const angle=(72+90*sweep)*Math.PI/180;
     const radius=(105-39*sweep)/Math.min(1,camera.aspect/1.45);
     Vector3.LerpToRef(target,hero.mesh.position,.58*sweep,target);
     camera.position.copyFrom(target).addInPlace(right.scale(radius*Math.sin(angle)))
      .addInPlace(forward.scale(radius*Math.cos(angle)));
     camera.position.y+=radius*(.55-.30*sweep);
    }
    focus.visual.controls.setPropellerRPM(2050);focus.visual.controls.update(dt);
   }else{
    name='Discus 2b';
    ridge??=chooseRidgeRoute(heightAt);
    const shot=ridgePose(ridge,elapsed,length);
    focus.mesh.position.copyFrom(shot.position);Quaternion.RotationYawPitchRollToRef(Math.PI-shot.heading,0,shot.bank,focus.mesh.quaternion);
    target.copyFrom(shot.position);
    forward.set(Math.sin(shot.heading),0,-Math.cos(shot.heading));right.set(Math.cos(shot.heading),0,Math.sin(shot.heading));
    camera.position.copyFrom(target).addInPlace(right.scale((26+19*t)/aspect)).addInPlace(forward.scale(65-145*t));
    camera.position.y+=5+9*t;
    airflow=.3*Math.exp(-Math.pow((t-.43)/.17,2));
    focus.visual.update({aileron:.12*Math.sin(2*Math.PI*t),gear:0},dt);
   }
   // Aim to the left of the aircraft so the wordmark has its own part of the frame.
   if(!inside){
    target.subtractToRef(camera.position,forward);Vector3.CrossToRef(forward,up,right).normalize();
    const halfHeight=forward.length()*Math.tan(camera.fov*Math.PI/360);
    const horizontalOffset=portrait?.06:shot.id==='runway'?.24:.42;
    target.addInPlace(right.scale(-halfHeight*camera.aspect*horizontalOffset));
    target.y+=halfHeight*(tow?0:portrait?.38:.06);
    camera.up.copyFrom(up);
   }
   camera.lookAt(target);camera.updateMatrixWorld();
   if(hero.mesh.visible)hero.crew.update(dt,{bank:hero.state?.bank??0,cameraPosition:camera.position,lookWeight:.85});
   if(focus!==hero)focus.crew?.update(dt,{bank:focus.mesh.quaternion.toEulerAngles().z,cameraPosition:camera.position,lookWeight:.85});
   return focus;
  },
  dispose(){geometry.dispose();rope.dispose();}
 };
}
