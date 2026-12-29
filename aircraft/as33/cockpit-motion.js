import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp,Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {Ray} from '@babylonjs/core/Culling/ray.core.js';
import {createYawStringResponse} from '../../src/flight/yaw-string-dynamics.js';

import {createYawStringVisual} from '../../src/flight/yaw-string-visual.js';

// Mount the simulated wool in the original strand's frame. The height field is
// sampled once from the acrylic. Its slope varies along and across the crown.
export function bindAS33YawString(model,{rings,sides}={}){
 const yarn=model.getObjectByName('Canopy_yaw_string')??model.getObjectByName('Canopy_yaw_string002');
 const shell=model.getObjectByName('Canopy_•_faired_acrylic')??model.getObjectByName('Canopy_•_faired_acrylic002');
 const glass=shell.isMesh?shell:shell.children.find(o=>o.isMesh);
 yarn.updateWorldMatrix(true,false);glass.updateWorldMatrix(true,false);
 const toYarn=Matrix.FromArray(glass.matrixWorld.elements).multiply(Matrix.FromArray(yarn.matrixWorld.elements).invert());
 const {attributes:{position},index}=glass.geometry;
 const vertices=Array.from({length:position.count},(_,i)=>{
  const point=new Vector3(position.getX(i),position.getY(i),position.getZ(i));
  Vector3.TransformCoordinatesToRef(point,toYarn,point);
  return point;
 });
 const ray=new Ray(Vector3.Zero(),new Vector3(0,-1,0));
 const rootZ=-.86,extent=.19,steps=16,samples=new Float32Array((steps+1)**2);
 for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
  ray.origin.set(extent*(2*i/steps-1),1.5,rootZ-extent*j/steps);
  let nearest=Infinity;
  const n=index?.count??vertices.length;
  for(let k=0;k<n;k+=3){
   const a=vertices[index?index.getX(k):k],b=vertices[index?index.getX(k+1):k+1],c=vertices[index?index.getX(k+2):k+2];
   const hit=ray.intersectsTriangle(a,b,c);
   if(hit&&hit.distance<nearest)nearest=hit.distance;
  }
  if(!Number.isFinite(nearest))throw Error('AS 33 yarn sampling outside canopy');
  samples[j*(steps+1)+i]=ray.origin.y-nearest;
 }
 function height(x,z){
  const u=Clamp((x/extent+1)*steps/2,0,steps),v=Clamp((rootZ-z)*steps/extent,0,steps);
  const i=Math.min(steps-1,Math.floor(u)),j=Math.min(steps-1,Math.floor(v)),k=j*(steps+1)+i;
  return Lerp(Lerp(samples[k],samples[k+1],u-i),Lerp(samples[k+steps+1],samples[k+steps+2],u-i),v-j);
 }
 const length=.18,rise=(height(0,rootZ-length)-height(0,rootZ))/length;
 const response=()=>createYawStringResponse(2.15+rootZ,height(0,rootZ)-.52,rise);
 let flow=response();
 const wool=createYawStringVisual({includeTape:false,rings,sides,scene:model.node?.getScene(),sourceRoot:model,sourceStrand:yarn});
 const {position:p,quaternion:q,scale:s}=yarn;
 wool.group.position.set(p.x,p.y,p.z);
 wool.group.quaternion.set(q.x,q.y,q.z,q.w);
 wool.group.scale.set(s.x,s.y,s.z);
 if(model.node)yarn.parent.attach(wool.group);else yarn.parent.add(wool.group);
 const originallyVisible=yarn.visible;
 yarn.visible=false;
 function sample(t,point){
  const x=flow.leftAt(t),z=rootZ-flow.aftAt(t);
  return point.set(x,height(x,z)+.0016,z);
 }
 wool.update(sample);
 return {
  update(input){flow.update(input);wool.update(sample);},
  reset(){flow=response();wool.update(sample);},
  dispose(){wool.dispose();yarn.visible=originallyVisible;}
 };
}

