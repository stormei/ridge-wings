import {Matrix} from '@babylonjs/core/Maths/math.vector.js';

// Each resolve owns its own history. Babylon composes in application order.
// Keep both clip transforms on the CPU until the camera translations cancel.
export class Reprojection {
  previous=Matrix.Identity();
  current=Matrix.Identity();
  local=Matrix.Identity();
  inverse=Matrix.Identity();
  transform=Matrix.Identity();

  advance(view,projection,anchor){
    if(anchor)anchor.multiplyToRef(view,this.local);
    (anchor?this.local:view).multiplyToRef(projection,this.current);
    this.current.invertToRef(this.inverse);
    this.inverse.multiplyToRef(this.previous,this.transform);
    this.previous.copyFrom(this.current);
    return this.transform;
  }
}

// Intersect the segment from the current colour to history with the local
// RGB box. A single weight avoids inventing colours at moving silhouettes.
export const clipReprojectedWGSL=`
fn clipReprojected(current:vec3f,history:vec3f,lo:vec3f,hi:vec3f)->vec3f{
 let delta=history-current;
 let room=select(current-lo,hi-current,delta>=vec3f(0.));
 let fraction=select(room/max(abs(delta),vec3f(1.e-7)),vec3f(1.),abs(delta)<=room);
 let weight=saturate(min(fraction.x,min(fraction.y,fraction.z)));
 return clamp(current+weight*delta,lo,hi);
}`;
