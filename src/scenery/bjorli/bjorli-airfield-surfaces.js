import {m79} from './field-features.js';
import {fieldBanks} from './m79-banks.js';
import {applyAsphaltNormal} from './m79.js';
import {createApronWearTexture} from './bjorli-apron-wear.js';
import {refreshGroundVertices} from './bjorli-ground-changes.js';
import {calibrateBjorliPavement} from './bjorli-pavement.js';
import * as THREE from 'three';

import {BJORLI_RUNWAY} from './bjorli-airfield-layout.js';
import {AIRFIELD_FRAME,airfieldPoint,apronSides} from './bjorli-apron-height.js';
export {AIRFIELD_FRAME,airfieldPoint,bjorliApronTerrainHeight,isBjorliApronArea} from './bjorli-apron-height.js';

export function isBjorliRunwayRoute([x0,z0,x1,z1,width]){
 const dx=x1-x0,dz=z1-z0,length=Math.hypot(dx,dz),h=120*Math.PI/180;
 const across=(x0+x1)*.5*Math.cos(h)+(z0+z1)*.5*Math.sin(h),along=(x0+x1)*.5*Math.sin(h)-(z0+z1)*.5*Math.cos(h);
 return width>=10&&length>20&&Math.abs(across)<22&&Math.abs(along)<500&&Math.abs((dx*Math.sin(h)-dz*Math.cos(h))/length)>.98;
}
// The apron and runway are rotated about 1.3 degrees apart. Intersect
// each longitudinal apron row with the near edge of the asphalt.
export function apronRunwayEdge(x){
 const {headingDeg,centerX,centerZ,widthM}=BJORLI_RUNWAY;
 const heading=headingDeg*Math.PI/180,origin=airfieldPoint(x,0);
 const distance=(origin.x-centerX)*Math.cos(heading)+(origin.z-centerZ)*Math.sin(heading);
 return (distance-widthM/2)/-Math.sin(AIRFIELD_FRAME.angle+heading);
}

export function* paintApron(){
 // Two-line yellow lettering traced in size/orientation against the map photo.
 const lettering=document.createElement('canvas');lettering.width=2048;lettering.height=1024;const paintCtx=lettering.getContext('2d');paintCtx.fillStyle='#d5b84e';paintCtx.textAlign='center';paintCtx.textBaseline='middle';paintCtx.font='900 440px Arial, sans-serif';
 paintCtx.fillText('SKYDIVE',1024,275,1900);paintCtx.fillText('BJORLI',1024,750,1680);
 let paintSeed=941;const paintRandom=()=>{paintSeed=(Math.imul(paintSeed,1664525)+1013904223)>>>0;return paintSeed/4294967296;};paintCtx.globalCompositeOperation='destination-out';
 for(let i=0;i<44000;i++){if(i%1000===0)yield;paintCtx.globalAlpha=.1+paintRandom()*.5;paintCtx.fillRect(paintRandom()*2048,paintRandom()*1024,1+paintRandom()*6,1+paintRandom()*10);}
 return lettering;
}

function apronLettering(){
 const paint=paintApron();
 let step;
 do{step=paint.next();}while(!step.done);
 return step.value;
}

export function createBjorliApron(sampleHeight,loader=new THREE.TextureLoader(),bankHeight=sampleHeight,prepared){
 const group=new THREE.Group();group.name='Bjorli apron and taxi access';
 const asphalt=loader.load(m79?'/textures/m79/asphalt.jpg':'/textures/runway/clean_asphalt_diff_1k.jpg');asphalt.colorSpace=THREE.SRGBColorSpace;asphalt.wrapS=asphalt.wrapT=THREE.RepeatWrapping;asphalt.anisotropy=8;
 const normalPixels=new Uint8Array(128*128*4),roughPixels=new Uint8Array(128*128*4);let textureSeed=9741;
 for(let i=0;i<normalPixels.length;i+=4){textureSeed=(Math.imul(textureSeed,1664525)+1013904223)>>>0;const r=textureSeed>>>24;normalPixels.set([112+(r%32),112+((r*7)%32),253,255],i);roughPixels.set([220,195+(r%50),220,255],i);}
 const normal=new THREE.DataTexture(normalPixels,128,128),rough=new THREE.DataTexture(roughPixels,128,128);
 for(const t of [normal,rough]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;}
 const mat=new THREE.MeshStandardMaterial({map:asphalt,normalMap:normal,normalScale:new THREE.Vector2(.17,.17),roughnessMap:rough,color:0xb2b3ad,roughness:.96,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
 if(m79)applyAsphaltNormal(mat,loader);
 calibrateBjorliPavement(mat,{apron:true,wear:createApronWearTexture(prepared?.apron)});
 function patch(){
  const nx=36,nz=38,z0=10,p=[],lift=[],uv=[],indices=[],colors=[];
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
   const row=z0+(66-z0)*j/nz,[x0,x1]=apronSides(row);
   const x=x0+(x1-x0)*i/nx,z1=apronRunwayEdge(x);
   const z=row+(z1-66)*THREE.MathUtils.smoothstep(row,57,66),w=airfieldPoint(x,z);
   const height=.05+.15*THREE.MathUtils.smoothstep(z1-z,0,6);
   lift.push(height);
   p.push(w.x,sampleHeight(w.x,w.z)+height,w.z);uv.push(x/3,z/3);
   const edge=Math.min(x-x0,x1-x,z-z0,z1-z),variation=.95+.035*Math.sin(x*.24+z*.11)*Math.sin(z*.33);
   const c=new THREE.Color().setRGB(variation,variation,variation*.97);if(edge<1)c.multiplyScalar(.94);colors.push(c.r,c.g,c.b);
  }
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i;indices.push(a,a+nx+1,a+1,a+1,a+nx+1,a+nx+2);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  g.userData.apronLift=lift;
  const m=new THREE.Mesh(g,mat);m.receiveShadow=true;group.add(m);
 }
 mat.vertexColors=true;patch();
 if(m79){
  const bank=fieldBanks(bankHeight,prepared?.banks);
  if(prepared)prepared.banks=null;
  group.add(bank);
  group.userData.refreshBanks=()=>{
   const blades=bank.children[0].geometry;
   const changed=refreshGroundVertices(blades,bankHeight,blades.userData.apronLift,false);
   return refreshGroundVertices(bank.geometry,bankHeight,bank.geometry.userData.apronLift,true)||changed;
  };
 }
 const lettering=prepared?.lettering??apronLettering();
 const letteringMap=new THREE.CanvasTexture(lettering);letteringMap.colorSpace=THREE.SRGBColorSpace;letteringMap.anisotropy=8;
 const letteringMaterial=new THREE.MeshStandardMaterial({map:letteringMap,transparent:true,opacity:.68,alphaTest:.03,depthWrite:false,roughness:.97,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6});
 const label=new THREE.Mesh(new THREE.PlaneGeometry(24,15),letteringMaterial),labelAnchor=airfieldPoint(-3,51);label.name='SKYDIVE BJORLI · photographed tarmac lettering';label.rotation.set(-Math.PI/2,0,AIRFIELD_FRAME.angle);label.position.set(labelAnchor.x,sampleHeight(labelAnchor.x,labelAnchor.z)+.216,labelAnchor.z);label.userData.paintLabel=true;label.receiveShadow=true;group.add(label);
 group.userData.updateGround=()=>{
  let changed=false;
  for(const child of group.children){
   if(child.userData.bank){
    if(group.userData.refreshBanks())changed=true;
   }else if(child.userData.paintLabel){
    const {position}=child;
    const y=sampleHeight(position.x,position.z)+.216;
    if(position.y!==y){position.y=y;changed=true;}
   }else if(refreshGroundVertices(child.geometry,sampleHeight,child.geometry.userData.apronLift,true))changed=true;
  }
  return changed;
 };
 return group;
}
