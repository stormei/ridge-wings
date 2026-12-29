// Adapted from @takram/three-clouds 0.7.6, MIT. See public/assets/takram-notices.txt.
import {Matrix,Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FrustumCorners} from './FrustumCorners.js';
import {splitFrustum} from './splitFrustum.js';

// Build the light-to-world rotation explicitly. The light-space bounds face
// the sun, while the shadow rays travel along the opposite local Z axis.
function orientation(z,x,y,out){
  if(z.lengthSquared()===0)z.z=1;
  z.normalize();
  if(z.x===0&&z.z===0){
    // Preserve the previous pole convention for a sun directly overhead.
    z.z=.0001;
    z.normalize();
  }
  x.set(z.z,0,-z.x).normalize();
  Vector3.CrossToRef(z,x,y);
  Matrix.FromXYZAxesToRef(x,y,z,out);
}

export class CascadedShadowMaps {
  cameraFrustum=new FrustumCorners();
  frusta=[];
  splits=[];
  far=0;
  lightWorld=Matrix.Identity();
  lightView=Matrix.Identity();
  cameraToLight=Matrix.Identity();
  x=new Vector3();
  y=new Vector3();
  z=new Vector3();
  center=new Vector3();
  position=new Vector3();
  corner=new Vector3();
  min=new Vector3();
  max=new Vector3();

  constructor({cascadeCount,mapSize,maxFar=null,farScale=1,splitMode='practical',splitLambda=.5,margin=0,fade=true}){
    this.mapSize=mapSize.clone();
    Object.assign(this,{maxFar,farScale,splitMode,splitLambda,margin,fade});
    this.cascades=Array.from({length:cascadeCount},()=>({
      interval:new Vector2(),matrix:Matrix.Identity(),inverseMatrix:Matrix.Identity(),
      projectionMatrix:Matrix.Identity(),inverseProjectionMatrix:Matrix.Identity(),
      viewMatrix:Matrix.Identity(),inverseViewMatrix:Matrix.Identity()
    }));
  }
  get cascadeCount(){return this.cascades.length;}

  fit(frustum,radius){
    const {min,max,corner,center,mapSize}=this;
    min.setAll(Infinity);
    max.setAll(-Infinity);
    for(let i=0;i<8;i++){
      const source=i<4?frustum.near[i]:frustum.far[i-4];
      Vector3.TransformCoordinatesToRef(source,this.cameraToLight,corner);
      min.minimizeInPlace(corner);
      max.maximizeInPlace(corner);
    }
    min.addToRef(max,center);
    center.scaleInPlace(.5);
    center.z=max.z+this.margin;
    const dx=2*radius/mapSize.x,dy=2*radius/mapSize.y;
    center.x=Math.round(center.x/dx)*dx;
    center.y=Math.round(center.y/dy)*dy;
    Vector3.TransformCoordinatesToRef(center,this.lightWorld,center);
  }

  update(camera,sun,distance=1){
    const {cascadeCount,splits,margin,z,x,y,center,position}=this;
    const far=this.far=Math.min(this.maxFar??Infinity,camera.far*this.farScale);
    splitFrustum(this.splitMode,cascadeCount,camera.near,far,this.splitLambda,splits);
    this.cameraFrustum.setFromCamera(camera,far);
    this.cameraFrustum.split(splits,this.frusta);
    orientation(z.set(sun.x,sun.y,sun.z),x,y,this.lightWorld);
    this.lightWorld.invertToRef(this.lightView);
    // Babylon A.multiply(B) applies A first, then B.
    camera.world.multiplyToRef(this.lightView,this.cameraToLight);
    for(let i=0;i<cascadeCount;i++){
      const c=this.cascades[i],slice=this.frusta[i],first=slice.far[0];
      c.interval.set(splits[i-1]??0,splits[i]);
      let diameter=Math.max(Vector3.Distance(first,slice.far[2]),Vector3.Distance(first,slice.near[2]));
      if(this.fade)diameter+=.25*(first.z/(far-camera.near))**2*(far-camera.near);
      const radius=diameter*.5;
      this.fit(slice,radius);
      position.set(sun.x,sun.y,sun.z).scaleInPlace(distance).addInPlace(center);
      center.subtractToRef(position,z);
      orientation(z,x,y,c.inverseViewMatrix);
      c.inverseViewMatrix.setTranslation(position);
      c.inverseViewMatrix.invertToRef(c.viewMatrix);
      // The atlas shader expects symmetric depth even on a reverse-Z device.
      Matrix.OrthoOffCenterRHToRef(-radius,radius,-radius,radius,-margin,diameter+margin,c.projectionMatrix,false);
      c.projectionMatrix.invertToRef(c.inverseProjectionMatrix);
      c.viewMatrix.multiplyToRef(c.projectionMatrix,c.matrix);
      c.inverseProjectionMatrix.multiplyToRef(c.inverseViewMatrix,c.inverseMatrix);
    }
  }
}
