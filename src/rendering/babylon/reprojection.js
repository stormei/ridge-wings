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
