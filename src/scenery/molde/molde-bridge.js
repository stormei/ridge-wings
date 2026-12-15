import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import data from '../../../public/scenery/molde/bolsoy-bridge.json' with {type:'json'};

// Original visual approximation: OSM alignment, 11 concrete spans. Heights,
// pier spacing and rail details are estimates, not engineering survey data.
export function buildBolsoyBridge(site,sampleHeight=()=>3){
 const root=new THREE.Group();root.name='Bolsøybrua';
 const points=data.geometry.map(p=>new THREE.Vector3((p.lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),0,(site.lat-p.lat)*111320));
 const curve=new THREE.CatmullRomCurve3(points,false,'centripetal');
 const length=curve.getLength(),sea=-(site.elevationM??0);
 const a=points[0],b=points.at(-1),start=Math.max(sea+3,sampleHeight(a.x,a.z)+.15),end=Math.max(sea+3,sampleHeight(b.x,b.z)+.15);
 const peak=Math.max(sea+18.2,start,end);
 const at=t=>{const p=curve.getPointAt(t);p.y=THREE.MathUtils.lerp(start,end,t)+(peak-(start+end)/2)*Math.sin(Math.PI*t);return p;};
 const batches=[[],[],[],[]];
 const materials=[new THREE.MeshStandardMaterial({color:0x9a9990,roughness:.94}),new THREE.MeshStandardMaterial({color:0x444748,roughness:.98}),new THREE.MeshStandardMaterial({color:0x858e90,roughness:.57,metalness:.55}),new THREE.MeshStandardMaterial({color:0xb7ab71,roughness:.9})];
 const box=(w,h,d,p,heading,kind)=>{const g=new THREE.BoxGeometry(w,h,d);g.rotateY(heading);g.translate(p.x,p.y,p.z);batches[kind].push(g);};
 const segment=(p,q,width,depth,kind)=>{const direction=q.clone().sub(p),g=new THREE.BoxGeometry(width,depth,direction.length()+.025);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),direction.normalize()));const mid=p.clone().add(q).multiplyScalar(.5);g.translate(mid.x,mid.y,mid.z);batches[kind].push(g);};
 const steps=Math.ceil(length/4);
 for(let i=0;i<steps;i++){
  const t=i/steps,u=(i+1)/steps,p=at(t),q=at(u),tangent=q.clone().sub(p).normalize(),side=new THREE.Vector3(tangent.z,0,-tangent.x).normalize();
  segment(p.clone().add(new THREE.Vector3(0,-.85,0)),q.clone().add(new THREE.Vector3(0,-.85,0)),8.9,1.7,0);
  segment(p.clone().add(new THREE.Vector3(0,.025,0)),q.clone().add(new THREE.Vector3(0,.025,0)),7.5,.05,1);
  for(const sign of [-1,1]){
   const edge=side.clone().multiplyScalar(sign*4.15);
   segment(p.clone().add(edge).add(new THREE.Vector3(0,.14,0)),q.clone().add(edge).add(new THREE.Vector3(0,.14,0)),.42,.28,0);
   for(const y of [.65,1.12])segment(p.clone().add(edge).add(new THREE.Vector3(0,y,0)),q.clone().add(edge).add(new THREE.Vector3(0,y,0)),.085,.085,2);
   box(.085,1.08,.085,p.clone().add(edge).add(new THREE.Vector3(0,.58,0)),0,2);
  }
  if(i%3===0)segment(p.clone().add(new THREE.Vector3(0,.065,0)),q.clone().add(new THREE.Vector3(0,.065,0)),.12,.012,3);
 }
 // Ten piers create eleven spans; feet extend below sea level.
 for(let i=1;i<11;i++){
  const t=i/11,p=at(t),v=curve.getTangentAt(t),heading=Math.atan2(v.x,v.z),bottom=sea-3,top=p.y-1.7;
  box(3.2,top-bottom,1.7,new THREE.Vector3(p.x,(top+bottom)/2,p.z),heading,0);
  box(7.4,.9,2.4,new THREE.Vector3(p.x,top-.3,p.z),heading,0);
 }
 for(const [t,p] of [[0,a],[1,b]]){const top=at(t),v=curve.getTangentAt(t);box(9.4,3,3,top.clone().add(new THREE.Vector3(0,-1.5,0)),Math.atan2(v.x,v.z),0);}
 batches.forEach((parts,i)=>{const geometry=mergeGeometries(parts);parts.forEach(g=>g.dispose());const mesh=new THREE.Mesh(geometry,materials[i]);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);});
 root.userData={length,spans:11,start:at(0),end:at(1)};
 return root;
}

export function createMoldeBridge(scene,site,sampleHeight){
 let root=null,signature='',next=0,disposed=false;
 const release=()=>{if(!root)return;root.removeFromParent();root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});root=null;};
 return {update(time){
  if(disposed||time<next)return;next=time+2;
  const heights=[data.geometry[0],data.geometry.at(-1)].map(p=>sampleHeight((p.lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),(site.lat-p.lat)*111320));
  if(heights.some(h=>h===null||!Number.isFinite(h)))return;
  const key=heights.map(h=>h.toFixed(1)).join(':');if(key===signature)return;signature=key;
  release();let i=0;root=buildBolsoyBridge(site,()=>heights[i++]);scene.add(root);
 },dispose(){disposed=true;release();}};
}
