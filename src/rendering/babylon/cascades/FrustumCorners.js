// Adapted from @takram/three-clouds 0.7.6, MIT. See public/assets/takram-notices.txt.
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

export class FrustumCorners {
  near=Array.from({length:4},()=>new Vector3());
  far=Array.from({length:4},()=>new Vector3());

  setFromCamera(camera,far){
    // The absolute cloud view retains symmetric clip depth before WebGPU
    // depth reversal. Unproject all corners to preserve asymmetric lenses.
    for(let i=0;i<4;i++){
      const x=i<2?1:-1,y=i===0||i===3?1:-1;
      Vector3.TransformCoordinatesFromFloatsToRef(x,y,-1,camera.inverseProjection,this.near[i]);
      const corner=this.far[i];
      Vector3.TransformCoordinatesFromFloatsToRef(x,y,1,camera.inverseProjection,corner);
      const scale=Math.min(far/Math.abs(corner.z),1);
      if(camera.orthographic)corner.z*=scale;
      else corner.scaleInPlace(scale);
    }
  }

  split(depths,result){
    for(let n=0;n<depths.length;n++){
      const slice=result[n]??=new FrustumCorners();
      for(let i=0;i<4;i++){
        const a=this.near[i],b=this.far[i];
        if(n===0)slice.near[i].copyFrom(a);
        else Vector3.LerpToRef(a,b,depths[n-1],slice.near[i]);
        if(n===depths.length-1)slice.far[i].copyFrom(b);
        else Vector3.LerpToRef(a,b,depths[n],slice.far[i]);
      }
    }
    result.length=depths.length;
  }
}
