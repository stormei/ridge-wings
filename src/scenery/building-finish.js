import {groundGeometry} from './airfield/ground.js';

// Preserve the boarding texture orientation on each of the six faces.
export function buildingBox(){
 const positions=[],uv=[],indices=[];
 for(const [u,v,w,du,dv,side] of [[2,1,0,-1,-1,1],[2,1,0,1,-1,-1],[0,2,1,1,1,1],[0,2,1,1,-1,-1],[0,1,2,1,-1,1],[0,1,2,-1,-1,-1]]){
  const i=positions.length/3;
  for(const y of [0,1])for(const x of [0,1]){
   const p=[];
   p[u]=(x-.5)*du;p[v]=(y-.5)*dv;p[w]=side*.5;
   positions.push(...p);uv.push(x,1-y);
  }
  indices.push(i,i+2,i+1,i+2,i+3,i+1);
 }
 return groundGeometry(positions,{uv,indices});
}

// Shared, low-poly gable: no per-building mesh or texture allocation.
export function createGableRoof(){
 const a=[-.5,0,-.5],b=[-.5,0,.5],c=[0,1,.5],d=[0,1,-.5],e=[.5,0,-.5],f=[.5,0,.5];
 const vertices=[...a,...b,...c,...a,...c,...d,...d,...c,...f,...d,...f,...e,...a,...d,...e,...b,...f,...c,...a,...e,...f,...a,...f,...b];
 return groundGeometry(vertices);
}
export function buildingProfile(width,depth,height){
 const rise=width*depth>550?.22:Math.min(3.8,Math.min(width,depth)*.23,height*.32);
 return {rise,eave:Math.max(.5,height-rise),turn:width>depth?Math.PI/2:0};
}
export function finishBuildingWalls(material){
 material.vertexColors=false;
 material.userData.mappedWalls=true;
 return material;
}
