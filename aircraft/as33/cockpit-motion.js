import {DoubleSide,MathUtils,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three';
import {createYawStringResponse} from '../../src/flight/yaw-string-dynamics.js';

import {createYawStringVisual} from '../../src/flight/yaw-string-visual.js';

// Mount the simulated wool in the original strand's frame. The height field is
// sampled once from the acrylic. Its slope varies along and across the crown.
export function bindAS33YawString(model,{rings,sides}={}){
 const yarn=model.getObjectByName('Canopy_yaw_string')??model.getObjectByName('Canopy_yaw_string002');
 const shell=model.getObjectByName('Canopy_•_faired_acrylic')??model.getObjectByName('Canopy_•_faired_acrylic002');
 const glass=shell.isMesh?shell:shell.children.find(o=>o.isMesh);
 yarn.updateWorldMatrix(true,false);glass.updateWorldMatrix(true,false);
 const proxy=new Mesh(glass.geometry,new MeshBasicMaterial({side:DoubleSide}));
 proxy.matrixWorld.copy(yarn.matrixWorld).invert().multiply(glass.matrixWorld);
 const ray=new Raycaster(),down=new Vector3(0,-1,0),origin=new Vector3();
 const rootZ=-.86,extent=.19,steps=16,samples=new Float32Array((steps+1)**2);
 for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
  ray.set(origin.set(extent*(2*i/steps-1),1.5,rootZ-extent*j/steps),down);
  const hit=ray.intersectObject(proxy,false)[0];
  if(!hit)throw Error('AS 33 yarn sampling outside canopy');
  samples[j*(steps+1)+i]=hit.point.y;
 }
 proxy.material.dispose();
 function height(x,z){
  const u=MathUtils.clamp((x/extent+1)*steps/2,0,steps),v=MathUtils.clamp((rootZ-z)*steps/extent,0,steps);
  const i=Math.min(steps-1,Math.floor(u)),j=Math.min(steps-1,Math.floor(v)),k=j*(steps+1)+i;
  return MathUtils.lerp(MathUtils.lerp(samples[k],samples[k+1],u-i),MathUtils.lerp(samples[k+steps+1],samples[k+steps+2],u-i),v-j);
 }
 const length=.18,rise=(height(0,rootZ-length)-height(0,rootZ))/length;
 const response=()=>createYawStringResponse(2.15+rootZ,height(0,rootZ)-.52,rise);
 let flow=response();
 const wool=createYawStringVisual({includeTape:false,rings,sides});
 wool.group.position.copy(yarn.position);
 wool.group.quaternion.copy(yarn.quaternion);
 wool.group.scale.copy(yarn.scale);
 yarn.parent.add(wool.group);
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

