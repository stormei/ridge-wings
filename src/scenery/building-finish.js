import * as THREE from 'three';

// Shared, low-poly gable: no per-building mesh or texture allocation.
export function createGableRoof(){
 const a=[-.5,0,-.5],b=[-.5,0,.5],c=[0,1,.5],d=[0,1,-.5],e=[.5,0,-.5],f=[.5,0,.5];
 const vertices=[...a,...b,...c,...a,...c,...d,...d,...c,...f,...d,...f,...e,...a,...d,...e,...b,...f,...c,...a,...e,...f,...a,...f,...b];
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();g.computeBoundingSphere();return g;
}
export function buildingProfile(width,depth,height){
 const rise=width*depth>550?.22:Math.min(3.8,Math.min(width,depth)*.23,height*.32);
 return {rise,eave:Math.max(.5,height-rise),turn:width>depth?Math.PI/2:0};
}
export function finishBuildingWalls(material){
 // Instanced colours are independent of vertexColors. BoxGeometry has no
 // colour attribute; enabling it multiplies the painted walls by black.
 material.vertexColors=false;
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vBuildingPosition;\nvarying vec3 vBuildingNormal;\nvarying vec3 vBuildingSize;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vBuildingPosition=position;vBuildingNormal=normal;
   vBuildingSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));`);
  shader.fragmentShader='varying vec3 vBuildingPosition;\nvarying vec3 vBuildingNormal;\nvarying vec3 vBuildingSize;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   float wallHeight=(vBuildingPosition.y+.5)*vBuildingSize.y;
   float wallShade=mix(.83,1.,smoothstep(0.,.6,wallHeight))*mix(.86,1.,smoothstep(0.,.45,vBuildingSize.y-wallHeight));
   float side=abs(vBuildingNormal.z)>.5?vBuildingPosition.x:vBuildingPosition.z;
   float span=abs(vBuildingNormal.z)>.5?vBuildingSize.x:vBuildingSize.z;
   vec2 cells=vec2((side+.5)*span/3.2,wallHeight/3.0);
   vec2 cell=fract(cells),aa=max(fwidth(cells),vec2(.001));
   vec2 windowMask=smoothstep(vec2(.28),vec2(.28)+aa,cell)*(1.-smoothstep(vec2(.65)-aa,vec2(.65),cell));
   float windows=windowMask.x*windowMask.y*(1.-smoothstep(.12,.3,max(aa.x,aa.y)));
   windows*=1.-smoothstep(500.,1100.,length(vViewPosition));
   windows*=step(abs(vBuildingNormal.y),.5);
   diffuseColor.rgb*=wallShade;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.075,.085),windows*.65);`);
 };
 material.customProgramCacheKey=()=> 'mapped-wall-finish-v1';return material;
}
