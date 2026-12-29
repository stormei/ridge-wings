import {Matrix,Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {ViewFrustum} from './view-frustum.js';
import {linearSwatch} from '../clouds/sky-colour.js';

// The renderer owns the Babylon lights. Keep their CPU culling planes in
// airport coordinates while the cockpit GPU pass uses its shifted origin.
export function aircraftLight(rgb,intensity){
 return {color:linearSwatch(rgb),intensity,position:new Vector3(),target:{position:new Vector3()}};
}
export function shadowLight(rgb,intensity){
 const light=aircraftLight(rgb,intensity);
 const frustum=new ViewFrustum(),view=Matrix.Identity(),projection=Matrix.Identity(),up=Vector3.Up();
 const camera={
  left:-5,right:5,bottom:-5,top:5,near:.5,far:500,
  updateProjectionMatrix(){
   Matrix.OrthoOffCenterRHToRef(this.left,this.right,this.bottom,this.top,this.near,this.far,projection);
  }
 };
 camera.updateProjectionMatrix();
 light.shadow={camera,mapSize:new Vector2(2048,2048),bias:0,normalBias:0,intensity:1,radius:1,
  updateMatrices(){
   Matrix.LookAtRHToRef(light.position,light.target.position,up,view);
   frustum.update({view,projection});
  },
  getFrustum(){return frustum;}
 };
 return light;
}
export function lightOffset(out,base,direction,length){
 return out.set(base.x+direction.x*length,base.y+direction.y*length,base.z+direction.z*length);
}
