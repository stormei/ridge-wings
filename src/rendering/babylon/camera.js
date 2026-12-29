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
  syncCloudView(view) {
    this.minZ=view.near;
    this.maxZ=view.far;
    this.fov=view.fov*Math.PI/180;
    this.position.copyFrom(view.position);
    this.view.copyFrom(view.view);
    Matrix.FromArrayToRef(reverseProjection(view.projection.m,this.elements),0,this.projection);
    this.getViewMatrix(true);
  }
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

// Snapshot the source camera after FlightCamera.sync has updated its world
// transform. Clouds need absolute airport coordinates and the original
// off-axis projection, before cockpit rebasing or reverse-depth conversion.
export class CloudView {
  world=Matrix.Identity();
  view=Matrix.Identity();
  projection=Matrix.Identity();
  inverseProjection=Matrix.Identity();
  position=new Vector3();
  forward=new Vector3();

  sync(source){
    this.near=source.near;
    this.far=source.far;
    this.fov=source.fov; // Degrees, used for history rejection.
    this.orthographic=source.isOrthographicCamera===true;
    Matrix.FromArrayToRef(source.matrixWorld.elements,0,this.world);
    Matrix.FromArrayToRef(source.matrixWorldInverse.elements,0,this.view);
    Matrix.FromArrayToRef(source.projectionMatrix.elements,0,this.projection);
    Matrix.FromArrayToRef(source.projectionMatrixInverse.elements,0,this.inverseProjection);
    const m=this.world.m;
    this.position.set(m[12],m[13],m[14]);
    this.forward.set(-m[8],-m[9],-m[10]).normalize();
    return this;
  }
}
