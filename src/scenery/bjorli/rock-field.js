import * as THREE from 'three';
import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';

// Each 80 m cell owns one possible erratic and up to three fans of
// nine stones. Even a fully covered window fits without evicting a rock.
const span=80,outer=16,inner=6,capacity=33**2+13**2*27;

export function rockFade(distance,range){
 const t=Math.max(0,Math.min(1,(range-distance)/(.38*range)));
 return t*t*(3-2*t);
}

export function rockCell(i,j,bytes,near){
 const index=4*((j+1400)*2800+i+1400);
 const wall=bytes[index]/255,blocks=bytes[index+1]/255,scree=bytes[index+2]/255;
 const density=Math.min(1,blocks*1.65+scree+.22*wall);
 if(!density)return [];
 let seed=Math.imul(i,73856093)^Math.imul(j,19349663)^0x315ae1;
 function random(){
  seed=(seed+0x9e3779b9)|0;
  let h=Math.imul(seed^(seed>>>16),0x21f0aaad);
  h=Math.imul(h^(h>>>15),0x735a2d97);
  return ((h^(h>>>15))>>>0)/4294967296;
 }
 const out=[];
 function stone(x,z,r,range){
  const angle=6.283185*random();
  out.push({x,z,r,range,s:Math.sin(angle),c:Math.cos(angle),
   height:r*(.44+.59*random()),width:r*(.55+.39*random()),born:null});
 }
 if(random()<density*.82){
  const r=1.45+random()**2*3.8;
  stone((i+random())*span,(j+random())*span,r,Math.min(1150,365+r*155));
 }
 if(near)for(let group=0;group<3;group++){
  const core=group===0&&out[0];
  if(!core&&random()>density)continue;
  const x=core?core.x:(i+random())*span,z=core?core.z:(j+random())*span;
  const axis=random()*Math.PI,dx=Math.cos(axis),dz=Math.sin(axis);
  // A coarse centre with smaller, irregular fragments along the apron.
  const scale=.72+random()*.92;
  for(let k=0;k<9;k++){
   const u=core?(core.r+random()**2*11)*(random()<.5?-1:1):k===0?0:(random()-.5)*32;
   const v=!core&&k===0?0:(random()-.5)*(5+Math.abs(u)*.6);
   const r=scale*(k===0?1:.26+.65*random()**2);
   stone(x+dx*u-dz*v,z+dz*u+dx*v,r,Math.min(395,112+r*250));
  }
 }
 return out;
}

// A chipped, asymmetric slab. Flat normals split the sunlit planes. Darken
// the buried corners for contact shading without another shadow caster.
function slab(){
 const g=new THREE.DodecahedronGeometry(1,0),p=g.attributes.position,colors=[];
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const a=Math.min(.68,y+.13*x-.18*z);
  p.setXYZ(i,x+.17*y*z,a,z-.18*x*y);
  const value=.28+.72*THREE.MathUtils.smoothstep(a,-.15,.62);
  colors.push(value,value,value);
 }
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 g.computeVertexNormals();
 return g;
}

export function createRockField({scene,textures,rings,focus,cover,excluded}){
 const {rocks:map,gravel}=textures;
 if(!map)return null;
 const material=new THREE.MeshStandardMaterial({color:0x939699,roughness:.94,vertexColors:true,map:gravel?.value??null});
 material.specularIntensity=.38;
 material.userData.sceneryReceiver=true;
 const mesh=new THREE.InstancedMesh(slab(),material,capacity);
 mesh.name='ENLB_BLOCK_FIELD';
 mesh.userData.activeInstancePrefix=true;
 mesh.count=0;
 mesh.frustumCulled=false;
 mesh.receiveShadow=true;
 mesh.visible=false;
 scene.add(mesh);
 const stats={count:0,peak:0};
 // Ring buffer: one fixed slot per cell in the moving square. A cell
 // is regenerated only on entry or when it crosses the apron boundary.
 const side=2*outer+1,cells=new Array(side*side),groups=[];
 let ix,iz;
 function shift(x,z,bytes){
  ix=x;iz=z;groups.length=0;
  for(let j=z-outer;j<=z+outer;j++){
   const row=((j+side*48)%side)*side;
   for(let i=x-outer;i<=x+outer;i++){
    const slot=row+(i+side*48)%side,key=i+j*4096;
    const near=Math.max(Math.abs(i-x),Math.abs(j-z))<=inner;
    let list=cells[slot];
    if(list?.key!==key||list.near!==near){
     const index=4*((j+1400)*2800+i+1400);
     const stones=(bytes[index]|bytes[index+1]|bytes[index+2])?rockCell(i,j,bytes,near):null;
     if(list?.key===key&&list.stones?.[0]?.range>395)stones[0].born=list.stones[0].born;
     if(!list)cells[slot]=list={};
     list.key=key;list.near=near;list.stones=stones;
    }
    if(list.stones?.length)groups.push(list.stones);
   }
  }
 }
 // The regular Babylon pipeline warmer excludes instanced vertex streams.
 // Submit the real PBR layout beyond the far plane for a short startup
 // window, after the shared scan is resident. Never count it as scenery.
 let warmFrames=gravel?45:0;
 const m=new THREE.Matrix4();
 function update(eye,now){
  const image=map.value.image;
  if(image.width!==2800)return;
  if(eye.x**2+eye.z**2>107500**2){
   mesh.visible=false;stats.count=0;return;
  }
  const x=Math.floor(eye.x/span),z=Math.floor(eye.z/span);
  if(ix!==x||iz!==z)shift(x,z,image.data);
  const surfaces=focus?.patches.length?[...focus.patches,...rings]:rings;
  let count=0;
  for(const group of groups)for(const b of group){
   const horizontal=(eye.x-b.x)**2+(eye.z-b.z)**2;
   if(horizontal>=b.range*b.range)continue;
   let y=null;
   for(const ring of surfaces){
    if(!ring.mesh?.visible)continue;
    y=sampleLodSurfaceHeight(ring,b.x,b.z);
    if(Number.isFinite(y))break;
   }
   if(!Number.isFinite(y))continue;
   const distance=Math.sqrt(horizontal+(eye.y-y)**2);
   if(distance>=b.range)continue;
   const land=cover(b.x,b.z);
   if((land!==60&&land!==100)||excluded(b.x,b.z,y)){b.born=null;continue;}
   b.born??=now;
   const fade=rockFade(distance,b.range)*THREE.MathUtils.smoothstep(now-b.born,0,420);
   if(fade<.001)continue;
   const w=b.width*fade,h=b.height*fade,r=b.r*fade;
   m.set(b.c*r,0,-b.s*w,b.x, 0,h,0,y-.09*h, b.s*r,0,b.c*w,b.z, 0,0,0,1);
   mesh.setMatrixAt(count++,m);
  }
  if(count)warmFrames=0;
  if(warmFrames&&gravel.value.image?.width){
   if(warmFrames===45){
    mesh.setMatrixAt(0,m.makeTranslation(0,-200000,0));
    mesh.instanceMatrix.needsUpdate=true;
   }
   warmFrames--;
   mesh.visible=true;
   mesh.count=1;
   return;
  }
  mesh.visible=count>0;
  stats.count=mesh.count=count;
  stats.peak=Math.max(stats.peak,count);
  if(count)mesh.instanceMatrix.needsUpdate=true;
 }
 return {stats,update,dispose(){
  scene.remove(mesh);mesh.geometry.dispose();material.dispose();mesh.dispose();cells.length=groups.length=0;
 }};
}
