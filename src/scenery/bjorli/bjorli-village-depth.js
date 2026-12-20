import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';
import * as THREE from 'three';
import {BJORLI_BUILDINGS} from './bjorli-airfield.js';
import {createBuildingContact} from './bjorli-building-contact.js';
import {buildingProfile} from '../building-finish.js';
import {isBjorliApronArea} from './bjorli-airfield-surfaces.js';
import {BJORLI_RUNWAY} from './bjorli-airfield-layout.js';

export function localBuildings(structures){
 return structures.filter(([x,z])=>Math.hypot(x,z)<1550&&
  !BJORLI_BUILDINGS.some(b=>Math.hypot(b.mapX-x,b.mapZ-z)<1));
}

// Mark only straight portions of the broadest road class. Keep inferred
// guide posts off junctions, neighbouring roads and the protected strip.
export function vergePosts(roads,structures){
 const posts=[],a=BJORLI_RUNWAY.headingDeg*Math.PI/180;
 const within=(x,z,[x0,z0,x1,z1,width])=>{
  const dx=x1-x0,dz=z1-z0;
  const k=THREE.MathUtils.clamp(((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz||1),0,1);
  return Math.hypot(x-x0-k*dx,z-z0-k*dz)<width*.5+1;
 };
 const nearby=roads.filter(([x,z,u,v])=>Math.min(x,u)<1600&&Math.max(x,u)>-1600&&Math.min(z,v)<1600&&Math.max(z,v)>-1600);
 for(const road of nearby){
  const [x,z,u,v,width,track]=road;
  if(width!==11||track)continue;
  const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length;
  if(length<25)continue;
  const n=Math.round(length/41);
  for(let i=0;i<n;i++)for(const side of [-1,1]){
   const d=(i+.5)*length/n,e=x+dx*d-side*dz*6.2,s=z+dz*d+side*dx*6.2;
   const X=e-BJORLI_RUNWAY.centerX,Z=s-BJORLI_RUNWAY.centerZ;
   if(Math.hypot(e,s)>1500||isBjorliApronArea(e,s))continue;
   if(Math.abs(X*Math.cos(a)+Z*Math.sin(a))<55&&Math.abs(X*Math.sin(a)-Z*Math.cos(a))<500)continue;
   if(nearby.some(r=>r!==road&&within(e,s,r)))continue;
   if(structures.some(([x,z,w,d])=>Math.hypot(x-e,z-s)<Math.hypot(w,d)*.5+1))continue;
   posts.push([e,s,Math.atan2(dz,dx)]);
  }
 }
 return posts;
}

// Batch solid details in airport metres. Local X follows the longest
// footprint axis, local Z crosses the gable. No per-house materials.
export function villageDepth(data,sampleHeight){
 const buildings=localBuildings(data.structures),specs=[];
 const xyz=[],rgb=[],index=[],unit=new THREE.BoxGeometry(),p=new THREE.Vector3(),color=new THREE.Color();
 function box(x,y,z,angle,w,h,d,paint,roll=0){
  const offset=xyz.length/3,c=Math.cos(angle),s=Math.sin(angle),r=Math.cos(roll),t=Math.sin(roll);
  color.setHex(paint);
  for(let i=0;i<unit.attributes.position.count;i++){
   p.fromBufferAttribute(unit.attributes.position,i);
   const along=p.x*w,across=p.z*d*r+p.y*h*t;
   xyz.push(x+c*along-s*across,y+p.y*h*r-p.z*d*t,z+s*along+c*across);
   rgb.push(color.r,color.g,color.b);
  }
  for(const i of unit.index.array)index.push(offset+i);
 }
 for(const [x,z,w,d,angle,h] of buildings){
  const {eave,rise,turn}=buildingProfile(w,d,h);
  const a=angle-turn,c=Math.cos(a),s=Math.sin(a),y=sampleHeight(x,z)+eave;
  const length=Math.max(w,d)+.4,span=Math.min(w,d)+.4;
  const half=span*.5;
  specs.push({x,z,angle:-angle,width:w+3.6,depth:d+3.6});
  for(const side of [-1,1]){
   box(x-side*s*half,y-.065,z+side*c*half,a,length,.19,.14,0x473e35);
   for(const end of [-1,1]){
    const u=end*length*.5,v=side*half*.5;
    box(x+c*u-s*v,y+rise*.5,z+s*u+c*v,a,.15,.18,Math.hypot(half,rise),0xe6dec7,side*Math.atan2(rise,half));
   }
  }
  if(rise<1.05||w*d<38)continue;
  const u=length*.23,v=half*.32,bx=x+c*u-s*v,bz=z+s*u+c*v;
  box(bx,y+rise*.75+.25,bz,a,.59,rise*.65+1,.55,0x625046);
  box(bx,y+rise*1.075+.78,bz,a,.74,.13,.7,0x363638);
 }
 const posts=vergePosts(data.roads,buildings);
 for(const [x,z,a] of posts){
  const y=sampleHeight(x,z);
  box(x,y+.38,z,a,.12,1.1,.14,0xe3dfd1);
  box(x,y+.75,z,a,.13,.24,.15,0x222629);
  box(x,y+.75,z,a,.14,.10,.06,0xf4d792);
 }
 unit.dispose();
 const result=[];
 if(specs.length)result.push(createBuildingContact(specs,sampleHeight));
 if(index.length){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.83}));
  mesh.name='BJORLI_EAVES_AND_POSTS';
  mesh.receiveShadow=true;
  result.push(mesh);
 }
 return result;
}

// Local crossfalls can move when the photo grids replace coarse terrain.
// Reuse the contact-based road height as a lower bound on each revision.
// Only sample the near rings. Coarse regional triangles would pull roads
// up the side of the valley and detach them from their buildings.
export function roadConformance(geometry,rings){
 const p=geometry.attributes.position,indices=[],initial=[];
 for(let i=0;i<p.count;i++){
  if(Math.max(Math.abs(p.getX(i)),Math.abs(p.getZ(i)))>1600)continue;
  indices.push(i);
  initial.push(p.getY(i));
 }
 p.setUsage(THREE.DynamicDrawUsage);
 let last;
 return revision=>{
  if(revision===last)return false;
  last=revision;
  const active=rings.filter(r=>r.zoom>=16&&r.mesh?.visible);
  let changed=false;
  for(let k=0;k<indices.length;k++){
   const i=indices[k],x=p.getX(i),z=p.getZ(i);
   let y=initial[k];
   for(const ring of active){
    const h=sampleLodSurfaceHeight(ring,x,z);
    if(!Number.isFinite(h))continue;
    y=Math.max(y,Math.min(y+.7,h+.18));
    break;
   }
   y=Math.fround(y);
   if(p.getY(i)!==y){p.setY(i,y);changed=true;}
  }
  if(changed){
   p.needsUpdate=true;
   geometry.computeBoundingSphere();
  }
  return changed;
 };
}
