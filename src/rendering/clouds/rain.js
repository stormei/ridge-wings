import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {attachGround,GroundPart,groundGeometry,groundStyle,floats} from '../../scenery/airfield/ground.js';
const clamp=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));
export function rainVisibility(km,intensity){return Math.max(1,km)/(1+clamp(intensity)*8)}
// One local line batch, bounded CPU work; no emitters or allocations per drop.
export function createRain({scene,camera,count=1600}){
 const geometry=groundGeometry(count*6,{deferSurface:true}),drops=new Float32Array(count*3);
 const positions=geometry.attributes.position.array;
 // Local streaks wrap inside a 100 m cube around the eye. Unlit lines
 // require no normal or bounds rebuild as the drops fall.
 geometry.attributes.normal=floats(count*6,3);
 geometry.boundingSphere={center:new Vector3(),radius:100};
 let seed=83721;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<drops.length;i++)drops[i]=(random()-.5)*100;
 const material=groundStyle({unlit:true,color:0xb6c9d6,transparent:true,opacity:.22,depthWrite:false});
 const mesh=attachGround(scene,new GroundPart(geometry,material));
 mesh.fillMode=Material.LineListDrawMode;mesh.name='LOCAL_RAIN';mesh.visible=false;
 const previous=new Vector3(),movement=new Vector3(),still=new Vector3();let initialized=false;
 return {mesh,update({dt=0,intensity=0,windX=0,windZ=0,velocity=still,cockpit=false}){
  intensity=clamp(intensity);mesh.visible=intensity>0;
  if(!mesh.visible){initialized=false;return}
  dt=Math.max(0,Math.min(.05,dt));
  mesh.position.set(camera.position.x,camera.position.y,camera.position.z);
  if(!initialized){previous.copyFrom(mesh.position);initialized=true}
  mesh.position.subtractToRef(previous,movement);previous.copyFrom(mesh.position);
  if(movement.lengthSquared()>2500)movement.set(0,0,0);
  const n=Math.floor(count*intensity);geometry.activeIndices=n*2;mesh.visible=n>0;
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
 },dispose(){mesh.dispose();geometry.dispose()}};
}
