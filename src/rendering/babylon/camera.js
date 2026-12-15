import {Camera} from '@babylonjs/core/Cameras/camera.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';

// Flight instruments, picking and the terrain streamer share the simulator's
// right-handed camera. Keep its off-axis projection, roll and vertical FOV.
// The source depth range is [-w,w]. WebGPU reverse depth maps near to w,
// far to 0. Compute the subtraction before rounding to GPU float precision.
export function reverseProjection(input, output) {
  for (let i=0;i<16;i+=4) {
    output[i]=input[i];
    output[i+1]=input[i+1];
    output[i+2]=(input[i+3]-input[i+2])*.5;
    output[i+3]=input[i+3];
  }
  return output;
}

export class FlightCamera extends Camera {
  constructor(scene) {
    super('Flight camera', Vector3.Zero(), scene);
    this.view=Matrix.Identity();
    this.projection=Matrix.Identity();
    this.elements=new Float64Array(16);
    this.freezeProjectionMatrix(this.projection);
  }
  _getViewMatrix() { return this.view; }
  sync(source,origin) {
    source.updateWorldMatrix(true,false);
    this.minZ=source.near;
    this.maxZ=source.far;
    if(source.isPerspectiveCamera)this.fov=source.getEffectiveFOV()*Math.PI/180;
    this.position.copyFromFloats(...source.matrixWorld.elements.slice(12,15));
    Matrix.FromArrayToRef(source.matrixWorldInverse.elements,0,this.view);
    if(origin){
      // Vlocal = Vworld * translate(origin). Keep the cancellation on CPU.
      this.position.subtractInPlace(origin);
      const m=this.view.m;
      this.view.setTranslationFromFloats(
        m[12]+m[0]*origin.x+m[4]*origin.y+m[8]*origin.z,
        m[13]+m[1]*origin.x+m[5]*origin.y+m[9]*origin.z,
        m[14]+m[2]*origin.x+m[6]*origin.y+m[10]*origin.z);
    }
    Matrix.FromArrayToRef(reverseProjection(source.projectionMatrix.elements,this.elements),0,this.projection);
    this.getViewMatrix(true);
  }
}
