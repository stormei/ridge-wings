import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {landmarkMaterial,metricTextureUV} from '../landmark-materials.js';
export const MOLDE_AIRPORT_IDS=new Set([75059232,393295964,393295969,695652396,183316787,183316786]);

// Reference-based original assets, not surveyed airport/BIM geometry.
export function buildMoldeAirportBuilding(b,frame){
 const p=frame.points,terminal=b.id===75059232,tower=b.id===695652396,service=b.id===183316787,cargo=b.id===183316786,hangar=b.kind==='hangar';
 const root=new THREE.Group();root.name=b.name;
 const mats=[landmarkMaterial(tower||cargo?0xe0e0d8:hangar?(b.id===393295964?0x38527b:0x72564d):0x555b5f,'metal'),
  new THREE.MeshStandardMaterial({color:0x3c535f,roughness:.25,metalness:.25}),
  landmarkMaterial(cargo||hangar&&b.id===393295964?0xd1d5d3:terminal?0x8b9396:0x4b5054,'metal'),
  landmarkMaterial(0xb8bbb6),new THREE.MeshStandardMaterial({color:0xd1d4d0,roughness:.65}),
  new THREE.MeshStandardMaterial({color:0xb67251,roughness:.85}),
  new THREE.MeshStandardMaterial({color:0x24292c,roughness:.9}),
  new THREE.MeshStandardMaterial({color:0xccad51,roughness:.8})];
 const batches=mats.map(()=>[]);
 function add(g,m,x=0,y=0,z=0,yaw=0){g.rotateY(yaw);g.translate(x,y,z);batches[m].push(g);}
 const box=(w,h,d,x,y,z,m=0,yaw=0)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z,yaw);
 function slab(poly,y,h,m){const s=new THREE.Shape(poly.map(v=>new THREE.Vector2(v.x,-v.y))),g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false});g.rotateX(-Math.PI/2);add(g,m,0,y);}
 function edges(poly,fn){poly.forEach((a,i)=>{const bb=poly[(i+1)%poly.length],d=bb.clone().sub(a),len=d.length();if(len<3)return;d.divideScalar(len);const q=a.clone().add(bb).multiplyScalar(.5),n=new THREE.Vector2(-d.y,d.x);if(n.dot(q)<0)n.negate();fn(a,bb,d,n,len,Math.atan2(-d.y,d.x));});}
 function beam(a,bb,r,m){const d=bb.clone().sub(a),g=new THREE.CylinderGeometry(r,r,d.length(),6);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));g.translate(...a.clone().add(bb).multiplyScalar(.5).toArray());batches[m].push(g);}
 function glazing(a,d,n,len,y,hh,yaw){const q=a.clone().addScaledVector(d,len/2).addScaledVector(n,.10);box(len-.8,hh,.14,q.x,y,q.y,1,yaw);
  for(let t=1;t<len-1;t+=2.4){const q=a.clone().addScaledVector(d,t).addScaledVector(n,.21);box(.065,hh+.08,.12,q.x,y,q.y,4,yaw);}
 }
 if(tower){
  slab(p,0,3.6,0);slab(p,3.6,.18,2);
  // Shaft occupies the eastern portion only; the low west service wing remains.
  const c=p[0].clone().add(p[1]).add(p[2]).add(p[3]).multiplyScalar(.25);
  const d=p[1].clone().sub(p[0]).normalize(),yaw=Math.atan2(-d.y,d.x);
  box(7.8,9.4,8.5,c.x,8.3,c.y,0,yaw);
  box(11,.4,11,c.x,13.2,c.y,3,yaw);
  box(9.8,3,9.8,c.x,14.9,c.y,1,yaw);
  for(const x of [-4.9,0,4.9])for(const z of [-4.9,4.9]){const q=new THREE.Vector3(x,14.9,z).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);box(.10,3.1,.10,c.x+q.x,q.y,c.y+q.z,4);}
  for(const x of [-4.9,4.9]){const q=new THREE.Vector3(x,14.9,0).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);box(.10,3.1,.10,c.x+q.x,q.y,c.y+q.z,4);}
  const roof=new THREE.ConeGeometry(8,1.7,4);roof.rotateY(Math.PI/4);add(roof,2,c.x,17.25,c.y,yaw);
  beam(new THREE.Vector3(c.x,18.1,c.y),new THREE.Vector3(c.x,21,c.y),.055,4);
  for(const side of [-1,1]){const q=new THREE.Vector3(side*5.4,12.3,0).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);box(.06,1.3,10.8,c.x+q.x,q.y,c.y+q.z,4,yaw);}
  edges(p,(a,bb,d,n,len,yaw)=>{if(len<8)return;for(let t=3;t<len-2;t+=5){const q=a.clone().addScaledVector(d,t).addScaledVector(n,.1);box(1.1,.9,.12,q.x,2.2,q.y,1,yaw);}});
 }else{
  const outline=terminal?p.slice(0,18):p,h=terminal?6.2:b.height;
  slab(outline,0,h,0);slab(outline,h,.2,2);
  let apronEdge=null;
  edges(outline,(a,bb,d,n,len,yaw)=>{
   if(n.y>.35&&(!apronEdge||len>apronEdge.len))apronEdge={a,bb,d,n,len,yaw};
   if(terminal&&len>16){glazing(a,d,n,len,4.25,2.5,yaw);const q=a.clone().add(bb).multiplyScalar(.5).addScaledVector(n,.35);box(len+.4,.18,1.2,q.x,5.75,q.y,2,yaw);}
   else if(service){glazing(a,d,n,len,4.65,.75,yaw);const q=a.clone().add(bb).multiplyScalar(.5).addScaledVector(n,.09);box(len,.5,.12,q.x,3.4,q.y,5,yaw);}
   else if(cargo&&len>12){for(let t=4;t<len-3;t+=8){const q=a.clone().addScaledVector(d,t).addScaledVector(n,.10);box(2.3,2.6,.12,q.x,1.3,q.y,3,yaw);}}
   // Fine panel divisions, kept shallow to avoid aliasing at flight altitude.
   for(let t=2;t<len-1;t+=4){const q=a.clone().addScaledVector(d,t).addScaledVector(n,.06);box(.045,h-.4,.08,q.x,h/2,q.y,3,yaw);}
  });
  if(hangar){
   const a=p[0],bb=p[1],c=p[2],dd=p[3];
   const r1=a.clone().lerp(dd,.5),r2=bb.clone().lerp(c,.5),rise=b.id===393295964?2.3:1.8;
   const v=[a,bb,c,dd,r1,r2].map((v,i)=>new THREE.Vector3(v.x,h+(i>3?rise:0),v.y));
   const coords=[];for(const inds of [[0,1,5],[0,5,4],[3,4,5],[3,5,2],[0,4,3],[1,2,5]]){let vs=inds.map(i=>v[i]);const n=new THREE.Vector3().crossVectors(vs[1].clone().sub(vs[0]),vs[2].clone().sub(vs[0]));if(n.y<0)vs.reverse();vs.forEach(v=>coords.push(...v.toArray()));}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(coords.length/3*2),2));g.computeVertexNormals();add(g,2);
   // Choose the edge facing the apron to the east, not an arbitrary longest side.
   let door;edges(p,(a,bb,d,n,len,yaw)=>{if(!door||n.x>door.n.x)door={a,bb,d,n,len,yaw};});
   const q=door.a.clone().lerp(door.bb,.5).addScaledVector(door.n,.12),width=door.len*.86;
   box(width,h*.78,.16,q.x,h*.39,q.y,4,door.yaw);
   for(let t=-width/2;t<=width/2;t+=2){const v=q.clone().addScaledVector(door.d,t).addScaledVector(door.n,.1);box(.05,h*.78,.1,v.x,h*.39,v.y,6,door.yaw);}
  }
  if(terminal){
   // Mapped narrow northward entrance link to the upper parking level.
   const link=[p[17],...p.slice(18),p[0]];slab(link,3.8,2.5,3);slab(link,6.3,.18,2);
   edges(link,(a,bb,d,n,len,yaw)=>{if(len>7)glazing(a,d,n,len,5.1,1.4,yaw);});
  }
  if(apronEdge&&(terminal||service)){
   const {a,d,n,len,yaw}=apronEdge;
   // Equipment is confined to the building-side service strip, not aircraft stands.
   const at=(t,out)=>a.clone().addScaledVector(d,t).addScaledVector(n,out);
   if(terminal){
    for(const t of [len*.24,len*.74]){const q=at(t,7);
     // Parked mobile boarding steps: pale chassis, treads, handrails and tyres.
     for(let i=0;i<8;i++){const v=q.clone().addScaledVector(n,i*.36);box(1.5,.18,.37,v.x,.45+i*.23,v.y,4,yaw);}
     for(const side of [-1,1]){const start=q.clone().addScaledVector(d,side*.72),end=start.clone().addScaledVector(n,2.6);beam(new THREE.Vector3(start.x,1.35,start.y),new THREE.Vector3(end.x,3,end.y),.035,4);}
     for(const side of [-1,1])for(const step of [0,2.2]){const v=q.clone().addScaledVector(d,side*.8).addScaledVector(n,step);add(new THREE.SphereGeometry(.22,6,4),6,v.x,.25,v.y);}
    }
   }
   for(let i=0;i<3;i++){const q=at(len*.12+i*2.8,4);box(2.2,.25,1.2,q.x,.5,q.y,4,yaw);box(2,.7,1,q.x,.97,q.y,terminal?4:7,yaw);}
   for(const t of [len*.08,len*.92]){const q=at(t,2.5);beam(new THREE.Vector3(q.x,0,q.y),new THREE.Vector3(q.x,12,q.y),.09,3);box(2,.18,.55,q.x,12,q.y,4,yaw);}
  }
 }
 batches.forEach((parts,i)=>{if(!parts.length){mats[i].userData.ownedTexture?.dispose();mats[i].dispose();return;}const flat=parts.map(g=>g.index?g.toNonIndexed():g),g=mergeGeometries(flat);if(mats[i].map)metricTextureUV(g);const mesh=new THREE.Mesh(g,mats[i]);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);new Set([...parts,...flat]).forEach(g=>g.dispose());});
 return root;
}
