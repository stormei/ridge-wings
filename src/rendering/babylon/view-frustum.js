import {Frustum} from '@babylonjs/core/Maths/math.frustum.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';

export class WorldSphere {
  center=new Vector3();
  radius=0;

  update(object,owner=object.geometry){
    if(!owner.boundingSphere)owner.computeBoundingSphere();
    const {center:{x,y,z},radius}=owner.boundingSphere;
    const m=object.matrixWorld.elements;
    this.center.set(m[0]*x+m[4]*y+m[8]*z+m[12],
                    m[1]*x+m[5]*y+m[9]*z+m[13],
                    m[2]*x+m[6]*y+m[10]*z+m[14]);
    this.radius=radius*Math.sqrt(Math.max(
      m[0]**2+m[1]**2+m[2]**2,m[4]**2+m[5]**2+m[6]**2,m[8]**2+m[9]**2+m[10]**2));
    return this;
  }
}

export class ViewFrustum {
  clip=Matrix.Identity();
  planes=Frustum.GetPlanes(this.clip);
  sphere=new WorldSphere();

  update(view){
    // Visibility uses the original symmetric depth interval before GPU conversion.
    view.view.multiplyToRef(view.projection,this.clip);
    Frustum.GetPlanesToRef(this.clip,this.planes,false);
  }
  intersectsSphere({center,radius}){
    for(const plane of this.planes)if(plane.dotCoordinate(center)<-radius)return false;
    return true;
  }
  intersectsObject(object){
    const owner=object.boundingSphere===undefined?object.geometry:object;
    return this.intersectsSphere(this.sphere.update(object,owner));
  }
}
