import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// Predict steady travel, then absorb gusts slowly. Position and aim share
// one filtered centre; raw aircraft heave must never drive camera rotation.
export class ShowcaseCameraTrack{
 constructor(){this.position=new Vector3();this.velocity=new Vector3();this.time=null;}
 update(position,velocity,time){
  const dt=this.time===null?0:time-this.time;
  if(this.time===null||dt<0||dt>.5){this.position.copyFrom(position);this.velocity.copyFrom(velocity);}
  else if(dt>0){
   Vector3.LerpToRef(this.velocity,velocity,1-Math.exp(-dt/.8),this.velocity);
   this.velocity.scaleAndAddToRef(dt,this.position);
   Vector3.LerpToRef(this.position,position,1-Math.exp(-dt/.65),this.position);
  }
  this.time=time;return this.position;
 }
}
