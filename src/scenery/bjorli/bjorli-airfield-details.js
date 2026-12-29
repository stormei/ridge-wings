import {attachGround} from '../airfield/ground.js';
import {m74,m75} from './field-features.js';
import {clubShelter,shelterCentre} from './club-shelter.js';
import {clubDay,fieldBoundary} from './m75-community.js';
import {trailerFittings} from './m74-equipment.js';
import {createApronEdge} from './bjorli-apron-edge.js';
import {createClubParking} from './bjorli-parking.js';
import {createWindsock} from '../airfield/windsock.js';
import * as THREE from 'three';
import {airfieldPoint,AIRFIELD_FRAME} from './bjorli-airfield-surfaces.js';

export function createBjorliGroundDetails(){
 const steps=groundEquipment();
 let next;
 do{next=steps.next();}while(!next.done);
 return next.value;
}

// Build off-scene, preserving the order of children and all ground anchors.
export function* groundEquipment(){
 const root=new THREE.Group();root.name='Bjorli club ground equipment';
 const steel=new THREE.MeshStandardMaterial({color:0x7b8586,roughness:.43,metalness:.65}),orange=new THREE.MeshStandardMaterial({color:0xdf5822,roughness:.72}),white=new THREE.MeshStandardMaterial({color:0xe9e6da,roughness:.84}),rubber=new THREE.MeshStandardMaterial({color:0x282d29,roughness:.95});
 const anchors=[];
 function place(group,x,z,lift=.21){group.userData.lift=lift;const p=airfieldPoint(x,z);group.position.set(p.x,0,p.z);group.rotation.y=AIRFIELD_FRAME.angle;root.add(group);anchors.push(group);return group;}
 function mesh(geo,mat,x,y,z,parent){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
 for(const [x,z] of [[-29,29],[-30,47],[16,47],[25,11]]){const g=place(new THREE.Group(),x,z);mesh(new THREE.BoxGeometry(.42,.05,.42),rubber,0,.025,0,g);mesh(new THREE.ConeGeometry(.15,.5,16),orange,0,.3,0,g);mesh(new THREE.CylinderGeometry(.061,.087,.09,16),white,0,.36,0,g);}
 // Ground the trailer bodies even under diffuse sky.
 const contact=new THREE.MeshBasicMaterial({map:createContactTexture(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-5});
 for(const x of [16,20,24]){
  const g=place(new THREE.Group(),x,19);
  const shade=mesh(new THREE.PlaneGeometry(4.3,15),contact,0,.003,0,g);
  shade.rotation.x=-Math.PI/2;shade.castShadow=false;
 }
 yield;
 place(createClubParking(),0,0);
 yield;
 if(m74)place(trailerFittings(),0,0,.02);
 yield;
 if(m74)place(clubShelter(),shelterCentre.x,shelterCentre.z,.20);
 yield;
 const briefing=m75?place(clubDay(),0,0,.20):null;
 yield;
 const fence=m75?fieldBoundary():null;
 if(fence)root.add(fence);
 yield;
 const edge=place(new THREE.Group(),0,0,0);
 attachGround(edge,createApronEdge());
 root.userData.updateDetail=viewer=>{
  if(briefing)briefing.visible=!viewer||Math.hypot(viewer.x-briefing.position.x,viewer.z-briefing.position.z)<310;
  edge.visible=!viewer||Math.hypot(viewer.x-edge.position.x,viewer.z-edge.position.z)<240;
 };
 // Flat landing-field marker inferred from the orthophoto.
 const marker=place(new THREE.Group(),64,40,.065);
 marker.name='Bjorli grass field marker';
 mesh(new THREE.BoxGeometry(.55,.025,3.2),orange,0,0,0,marker);
 mesh(new THREE.BoxGeometry(1.9,.025,.54),orange,1.225,0,0,marker);
 yield;
 const sock=createWindsock();
 place(sock.root,-44,52,.04);
 root.userData.updateWind=sock.update;
 const sign=place(new THREE.Group(),-39,27,.04);mesh(new THREE.BoxGeometry(.08,1.8,.08),steel,0,.9,0,sign);
 const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#e9e7da';ctx.fillRect(0,0,512,256);ctx.fillStyle='#243b3d';ctx.font='bold 46px sans-serif';ctx.textAlign='center';ctx.fillText('BJORLI',256,67);ctx.font='24px sans-serif';ctx.fillText('SEILFLY · GLIDING',256,115);ctx.fillText('Hold flystripen fri',256,163);ctx.font='20px sans-serif';ctx.fillText('Keep the runway clear',256,204);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 mesh(new THREE.BoxGeometry(1.4,.7,.045),steel,0,1.55,0,sign);mesh(new THREE.PlaneGeometry(1.35,.66),new THREE.MeshStandardMaterial({map:tex,roughness:.9,side:THREE.DoubleSide}),0,1.55,.025,sign);
 root.userData.updateGround=sample=>{
  let changed=fence?fence.userData.ground(sample):false;
  for(const {position,userData} of anchors){
   const y=sample(position.x,position.z)+userData.lift;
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
