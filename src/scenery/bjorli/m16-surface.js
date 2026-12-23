import {createRapids} from './rapids-stream.js';
import {scenery17} from '../water/scenery17.js';
import {BufferAttribute,BufferGeometry,Float32BufferAttribute,Material,Mesh,Vector3,DoubleSide} from 'three';
import {riverSurface} from '../../rendering/babylon/bjorli-river.js';
import {channelAt} from './m16-channel.js';
import {path} from './m16-spine.js';

// A common world lattice keeps neighbouring panels coincident. Interpolate
// signed distance across the last triangle, including dry island margins.
const span=256,step=4,n=span/step;
const panels=new Map();
for(let k=1;k<path.length;k++){
 const [x,z]=path[k-1],[u,v]=path[k];
 for(let j=Math.floor((Math.min(z,v)-96)/span);j<=Math.floor((Math.max(z,v)+96)/span);j++)
  for(let i=Math.floor((Math.min(x,u)-96)/span);i<=Math.floor((Math.max(x,u)+96)/span);i++)
   panels.set(i+j*256,{x:i*span,z:j*span});
}
export function riverPanel(x0,z0,origin){
 const values=[],position=[],uv=[],flow=[],grade=[],clearance=[],index=[];
 const stride=n+1;
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  const x=x0+i*step,z=z0+j*step;
  const p=channelAt(x,z);
  if(p)p.bank=Math.min(p.bank,96-p.distance);
  values.push(p);
 }
 function vertex(k){
  const p=values[k];
  if(p.id!=null)return p.id;
  const i=k%stride,j=Math.floor(k/stride);
  // Slow the current on shelves, steer it along the nearest shoreline
  // without reversing the downstream component at the ends of islands.
  let {dx,dz}=p;
  if(p.bank<10){
   const x=x0+i*step,z=z0+j*step;
   const d=(a,b)=>channelAt(a,b)?.bank??p.bank;
   const u=d(x+2,z)-d(x-2,z),v=d(x,z+2)-d(x,z-2);
   const t=(dx*u+dz*v)/Math.max(1,u*u+v*v)*Math.min(.94,(10-p.bank)*.115);
   dx-=t*u;dz-=t*v;
  }
  p.id=grade.length;
  position.push(x0+i*step,p.level-origin+.06,z0+j*step);
  uv.push(p.bank/3,p.station);
  flow.push(dx,dz);grade.push(p.grade);clearance.push(.3);
  return p.id;
 }
 function triangle(a,b,c){
  if(!values[a]||!values[b]||!values[c])return;
  if(Math.max(values[a].bank,values[b].bank,values[c].bank)<=0)return;
  index.push(vertex(a),vertex(b),vertex(c));
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const a=i+j*stride,b=a+stride;
  triangle(a,b,a+1);triangle(a+1,b,b+1);
 }
 if(!index.length)return null;
 const g=new BufferGeometry();
 for(const [name,data,size] of [['position',position,3],['uv',uv,2],['flowDirection',flow,2],['riverSlope',grade,1],['waterClearance',clearance,1]])
  g.setAttribute(name,new Float32BufferAttribute(data,size));
 g.setIndex(new BufferAttribute(new Uint16Array(index),1));
 g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

export function createRauma({root,camera,sunDirection,origin}){
 const state={current:true,reflected:true,eye:new Vector3(),sunDirection,time:0};
 const material=new Material();
 material.transparent=true;material.depthWrite=false;material.side=DoubleSide;
 material.userData.createBabylonMaterial=scene=>riverSurface(scene,state);
 const resident=new Map();
 const rapids=scenery17()&&typeof Worker!=='undefined'&&new URLSearchParams(location.search).get('rapids')!=='0'
  ?createRapids(root,state,origin):null;
 let next=0,queue=[],lastX=Infinity,lastZ=Infinity;
 function release(mesh){if(mesh){mesh.removeFromParent();mesh.geometry.dispose();}}
 return {
  update(viewer,time){
   state.time=time;camera.getWorldPosition(state.eye);
   const {x,z}=state.eye;
   if(time>=next||Math.hypot(x-lastX,z-lastZ)>180){
    next=time+1;lastX=x;lastZ=z;
    queue=[];
    for(const [id,p] of panels){
     const distance=Math.hypot(x-p.x-span/2,z-p.z-span/2);
     if(distance>6000){rapids?.release(id);release(resident.get(id));resident.delete(id);}
     else if(distance<5700&&!resident.has(id))queue.push({id,p,distance});
    }
    queue.sort((a,b)=>a.distance-b.distance);
   }
   rapids?.update(panels,resident);
   if(!queue.length)return;
   const {id,p}=queue.shift(),g=riverPanel(p.x,p.z,origin);
   let mesh=null;
   if(g){
    mesh=new Mesh(g,material);mesh.name='Rauma '+id;mesh.renderOrder=2;
    if(rapids&&g.attributes.riverSlope.array.some(s=>s>.012)){
     g.computeBoundingBox();
     mesh.userData.rapidReach=g.boundingBox;
    }
    root.add(mesh);
   }
   resident.set(id,mesh);
  },
  dispose(){rapids?.dispose();for(const mesh of resident.values())release(mesh);resident.clear();material.dispose();}
 };
}
