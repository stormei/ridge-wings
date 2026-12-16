import * as THREE from 'three';
import {airfieldPoint,AIRFIELD_FRAME} from './bjorli-airfield-surfaces.js';

export function createBjorliGroundDetails(){
 const root=new THREE.Group();root.name='Bjorli club ground equipment';
 const steel=new THREE.MeshStandardMaterial({color:0x7b8586,roughness:.43,metalness:.65}),orange=new THREE.MeshStandardMaterial({color:0xdf5822,roughness:.72}),white=new THREE.MeshStandardMaterial({color:0xe9e6da,roughness:.84}),rubber=new THREE.MeshStandardMaterial({color:0x282d29,roughness:.95});
 const anchors=[];
 function place(group,x,z){const p=airfieldPoint(x,z);group.position.set(p.x,0,p.z);group.rotation.y=AIRFIELD_FRAME.angle;root.add(group);anchors.push(group);return group;}
 function mesh(geo,mat,x,y,z,parent){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
 for(const [x,z] of [[-40,9],[-40,47],[36,47],[36,10]]){const g=place(new THREE.Group(),x,z);mesh(new THREE.BoxGeometry(.42,.05,.42),rubber,0,.025,0,g);mesh(new THREE.ConeGeometry(.15,.5,16),orange,0,.3,0,g);mesh(new THREE.CylinderGeometry(.061,.087,.09,16),white,0,.36,0,g);}
 for(const [x,z] of [[16.8,60],[19.2,60],[-18,38],[4,38]]){const g=place(new THREE.Group(),x,z);mesh(new THREE.BoxGeometry(.28,.11,.18),orange,0,.06,0,g);}
 const sock=place(new THREE.Group(),-44,52);mesh(new THREE.CylinderGeometry(.045,.065,5,12),steel,0,2.5,0,sock);
 const cloth=new THREE.Group();cloth.position.y=4.8;cloth.rotation.z=-Math.PI/2+.18;sock.add(cloth);
 for(let i=0;i<5;i++){const radius=.28-i*.036;mesh(new THREE.CylinderGeometry(radius-.036,radius,.4,20,1,true),i%2?white:orange,0,i*.4,0,cloth);}
 const sign=place(new THREE.Group(),-39,27);mesh(new THREE.BoxGeometry(.08,1.8,.08),steel,0,.9,0,sign);
 const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#e9e7da';ctx.fillRect(0,0,512,256);ctx.fillStyle='#243b3d';ctx.font='bold 46px sans-serif';ctx.textAlign='center';ctx.fillText('BJORLI',256,67);ctx.font='24px sans-serif';ctx.fillText('SEILFLY · GLIDING',256,115);ctx.fillText('Hold flystripen fri',256,163);ctx.font='20px sans-serif';ctx.fillText('Keep the runway clear',256,204);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 mesh(new THREE.BoxGeometry(1.4,.7,.045),steel,0,1.55,0,sign);mesh(new THREE.PlaneGeometry(1.35,.66),new THREE.MeshStandardMaterial({map:tex,roughness:.9,side:THREE.DoubleSide}),0,1.55,.025,sign);
 // Original oil spotting and rolling tire scuffs, kept faint on the club apron.
 const wearCanvas=document.createElement('canvas');wearCanvas.width=wearCanvas.height=256;const wearCtx=wearCanvas.getContext('2d');
 let wearSeed=739;const random=()=>{wearSeed=(Math.imul(wearSeed,1664525)+1013904223)>>>0;return wearSeed/4294967296;};
 for(let i=0;i<65;i++){wearCtx.fillStyle=`rgba(37,32,24,${.02+random()*.11})`;wearCtx.beginPath();wearCtx.ellipse(128+(random()-.5)*150,128+(random()-.5)*100,2+random()*26,1+random()*18,random()*3,0,Math.PI*2);wearCtx.fill();}
 const wearTexture=new THREE.CanvasTexture(wearCanvas),wearMaterial=new THREE.MeshBasicMaterial({map:wearTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6});
 for(const [x,z] of [[18,60],[-18,38],[4,38]]){const g=place(new THREE.Group(),x,z),m=mesh(new THREE.PlaneGeometry(3,4),wearMaterial,0,.025,0,g);m.rotation.x=-Math.PI/2;m.castShadow=false;}
 root.userData.updateGround=sample=>{
  let changed=false;
  for(const {position} of anchors){
   const y=sample(position.x,position.z)+.21;
   if(position.y!==y){position.y=y;changed=true;}
  }
  return changed;
 };
 return root;
}
export function createContactTexture(){
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=Math.hypot((x+.5-size/2)/(size/2),(y+.5-size/2)/(size/2)),i=(y*size+x)*4;data.set([0,0,0,Math.round(Math.max(0,1-r)**2*95)],i);}
 const texture=new THREE.DataTexture(data,size,size);texture.needsUpdate=true;return texture;
}
