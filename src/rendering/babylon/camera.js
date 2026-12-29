import {Camera} from '@babylonjs/core/Cameras/camera.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';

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
    this.syncView((this.input??=new FlightView()).sync(source),origin);
  }
  syncView(view,origin) {
    this.minZ=view.near;
    this.maxZ=view.far;
    if(!view.orthographic)this.fov=(view.effectiveFov??view.fov)*Math.PI/180;
    this.position.copyFrom(view.position);
    this.view.copyFrom(view.view);
    if(origin){
      // Vlocal = Vworld * translate(origin). Keep the cancellation on CPU.
      this.position.subtractInPlace(origin);
      const m=this.view.m;
      this.view.setTranslationFromFloats(
        m[12]+m[0]*origin.x+m[4]*origin.y+m[8]*origin.z,
        m[13]+m[1]*origin.x+m[5]*origin.y+m[9]*origin.z,
        m[14]+m[2]*origin.x+m[6]*origin.y+m[10]*origin.z);
    }
    Matrix.FromArrayToRef(reverseProjection(view.projection.m,this.elements),0,this.projection);
    this.getViewMatrix(true);
  }
}

// Share absolute airport coordinates and the original
// off-axis projection, before cockpit rebasing or reverse-depth conversion.
export class FlightView {
  world=Matrix.Identity();
  view=Matrix.Identity();
  projection=Matrix.Identity();
  inverseProjection=Matrix.Identity();
  position=new Vector3();
  forward=new Vector3();
  rotation=new Quaternion();

  sync(source){
    source.updateWorldMatrix?.(true,false);
    this.source=source;
    this.userData=source.userData;
    this.layers=source.layers;
    this.aspect=source.aspect;
    this.effectiveFov=source.getEffectiveFOV?.()??source.fov;
    this.near=source.near;
    this.far=source.far;
    this.fov=source.fov; // Degrees, used for history rejection.
    this.orthographic=source.isOrthographicCamera===true;
    Matrix.FromArrayToRef(source.matrixWorld.elements,0,this.world);
    Matrix.FromArrayToRef(source.matrixWorldInverse.elements,0,this.view);
    Matrix.FromArrayToRef(source.projectionMatrix.elements,0,this.projection);
    Matrix.FromArrayToRef(source.projectionMatrixInverse.elements,0,this.inverseProjection);
    this.world.decompose(undefined,this.rotation);
    const m=this.world.m;
    this.position.set(m[12],m[13],m[14]);
    this.forward.set(-m[8],-m[9],-m[10]).normalize();
    return this;
  }
}

// Water updates run before renderer.render and need the current world eye.
export function readWorldEye(source,eye){
  source.updateWorldMatrix(true,false);
  return Vector3.FromArrayToRef(source.matrixWorld.elements,12,eye);
}
