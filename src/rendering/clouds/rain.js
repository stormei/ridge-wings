import * as THREE from 'three';
const clamp=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));
export function rainVisibility(km,intensity){return Math.max(1,km)/(1+clamp(intensity)*8)}
// One local line batch, bounded CPU work; no emitters or allocations per drop.
export function createRain({scene,camera,count=1600}){
 const geometry=new THREE.BufferGeometry(),positions=new Float32Array(count*6),drops=new Float32Array(count*3);
 let seed=83721;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<drops.length;i++)drops[i]=(random()-.5)*100;
 geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
 const material=new THREE.LineBasicMaterial({color:0xb6c9d6,transparent:true,opacity:.22,depthWrite:false});
 const mesh=new THREE.LineSegments(geometry,material);mesh.name='LOCAL_RAIN';mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
 const previous=new THREE.Vector3(),movement=new THREE.Vector3();let initialized=false;
 return {mesh,update({dt=0,intensity=0,windX=0,windZ=0,velocity=new THREE.Vector3(),cockpit=false}){
  intensity=clamp(intensity);mesh.visible=intensity>0;
  if(!mesh.visible){initialized=false;return}
  dt=Math.max(0,Math.min(.05,dt));
  if(!initialized){previous.copy(camera.position);initialized=true}
  movement.copy(camera.position).sub(previous);previous.copy(camera.position);
  if(movement.lengthSq()>2500)movement.set(0,0,0);
  mesh.position.copy(camera.position);const n=Math.floor(count*intensity);geometry.setDrawRange(0,n*2);
  const vx=windX-velocity.x,vy=-8-velocity.y,vz=windZ-velocity.z;
  const exposure=.013,minRadius=cockpit?3:1;
  for(let i=0;i<n;i++){
   const j=i*3,k=i*6;
   drops[j]+=windX*dt-movement.x;drops[j+1]+=-8*dt-movement.y;drops[j+2]+=windZ*dt-movement.z;
   for(let a=0;a<3;a++)drops[j+a]=((drops[j+a]+50)%100+100)%100-50;
   const x=drops[j],y=drops[j+1],z=drops[j+2];
   const hide=x*x+y*y+z*z<minRadius*minRadius;
   positions[k]=x;positions[k+1]=y;positions[k+2]=z;
   positions[k+3]=x-(hide?0:vx*exposure);positions[k+4]=y-(hide?0:vy*exposure);positions[k+5]=z-(hide?0:vz*exposure);
  }
  geometry.attributes.position.needsUpdate=true;
 },dispose(){scene.remove(mesh);geometry.dispose();material.dispose()}};
}
