import * as THREE from 'three';

// Predict steady travel, then absorb gusts slowly. Position and aim share
// one filtered centre; raw aircraft heave must never drive camera rotation.
export class ShowcaseCameraTrack{
 constructor(){this.position=new THREE.Vector3();this.velocity=new THREE.Vector3();this.time=null;}
 update(position,velocity,time){
  const dt=this.time===null?0:time-this.time;
  if(this.time===null||dt<0||dt>.5){this.position.copy(position);this.velocity.copy(velocity);}
  else if(dt>0){
   this.velocity.lerp(velocity,1-Math.exp(-dt/.8));
   this.position.addScaledVector(this.velocity,dt);
   this.position.lerp(position,1-Math.exp(-dt/.65));
  }
  this.time=time;return this.position;
 }
}
