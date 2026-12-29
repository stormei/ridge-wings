import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {GroundPart,groundStyle} from '../airfield/ground.js';
import {TransportBatch,transportRoot,attachTransport} from '../transport.js';
import data from '../../../public/scenery/molde/bolsoy-bridge.json' with {type:'json'};

// Centripetal Catmull-Rom through the mapped centreline. Retain the
// 200-interval arc-length table so the joints and piers stay at M94 stations.
function alignment(points){
 const last=points.length-1;
 const control=[points[0].scale(2).subtract(points[1]),...points,points[last].scale(2).subtract(points[last-1])];
 const pieces=points.slice(1).map((end,i)=>{
  const [prev,start,,next]=control.slice(i,i+4);
  const dt=(a,b)=>Math.sqrt(Vector3.Distance(a,b));
  const a=dt(prev,start),b=dt(start,end),c=dt(end,next);
  const chord=end.subtract(start);
  const t0=start.subtract(prev).scale(b/a).subtract(end.subtract(prev).scale(b/(a+b))).add(chord);
  const t1=next.subtract(end).scale(b/c).subtract(next.subtract(start).scale(b/(b+c))).add(chord);
  return t=>Vector3.Hermite(start,t0,end,t1,t);
 });
 function sample(t){
  const u=t*last,i=Math.min(last-1,Math.floor(u));
  return pieces[i](u-i);
 }
 const distances=[0];
 let previous=sample(0);
 for(let i=1;i<=200;i++){
  const p=sample(i/200);
  distances.push(distances[i-1]+Vector3.Distance(previous,p));
  previous=p;
 }
 const length=distances[200];
 function parameter(fraction){
  const distance=fraction*length;
  let lo=0,hi=200;
  while(hi-lo>1){
   const mid=(hi+lo)>>1;
   if(distances[mid]<distance)lo=mid;else hi=mid;
  }
  return (lo+(distance-distances[lo])/(distances[hi]-distances[lo]))/200;
 }
 return {length,at:t=>sample(parameter(t)),tangent(t){
  const u=parameter(t);
  return sample(Math.min(1,u+.0001)).subtract(sample(Math.max(0,u-.0001))).normalize();
 }};
}

// Original visual approximation: OSM alignment, 11 concrete spans. Heights,
// pier spacing and rail details are estimates, not engineering survey data.
export function buildBolsoyBridge(site,sampleHeight=()=>3){
 const root=transportRoot('Bolsøybrua');
 const points=data.geometry.map(p=>new Vector3((p.lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),0,(site.lat-p.lat)*111320));
 const curve=alignment(points);
 const length=curve.length,sea=-(site.elevationM??0);
 const a=points[0],b=points.at(-1),start=Math.max(sea+3,sampleHeight(a.x,a.z)+.15),end=Math.max(sea+3,sampleHeight(b.x,b.z)+.15);
 const peak=Math.max(sea+18.2,start,end);
 const at=t=>{const p=curve.at(t);p.y=Lerp(start,end,t)+(peak-(start+end)/2)*Math.sin(Math.PI*t);return p;};
 const batches=Array.from({length:4},()=>new TransportBatch());
 const materials=[groundStyle({color:0x9a9990,roughness:.94}),groundStyle({color:0x444748,roughness:.98}),groundStyle({color:0x858e90,roughness:.57,metalness:.55}),groundStyle({color:0xb7ab71,roughness:.9})];
 const rotation=Quaternion.Identity(),forward=new Vector3(0,0,1);
 function box(w,h,d,p,heading,kind){
  Quaternion.RotationYawPitchRollToRef(heading,0,0,rotation);
  batches[kind].box(w,h,d,p.x,p.y,p.z,rotation);
 }
 function segment(p,q,width,depth,kind){
  const direction=q.subtract(p),length=direction.length(),mid=Vector3.Center(p,q);
  Quaternion.FromUnitVectorsToRef(forward,direction.normalize(),rotation,1e-12);
  batches[kind].box(width,depth,length+.025,mid.x,mid.y,mid.z,rotation);
 }
 const steps=Math.ceil(length/4);
 for(let i=0;i<steps;i++){
  const t=i/steps,u=(i+1)/steps,p=at(t),q=at(u),tangent=q.subtract(p).normalize(),side=new Vector3(tangent.z,0,-tangent.x).normalize();
  segment(p.add(new Vector3(0,-.85,0)),q.add(new Vector3(0,-.85,0)),8.9,1.7,0);
  segment(p.add(new Vector3(0,.025,0)),q.add(new Vector3(0,.025,0)),7.5,.05,1);
  for(const sign of [-1,1]){
   const edge=side.scale(sign*4.15);
   segment(p.add(edge).add(new Vector3(0,.14,0)),q.add(edge).add(new Vector3(0,.14,0)),.42,.28,0);
   for(const y of [.65,1.12])segment(p.add(edge).add(new Vector3(0,y,0)),q.add(edge).add(new Vector3(0,y,0)),.085,.085,2);
   box(.085,1.08,.085,p.add(edge).add(new Vector3(0,.58,0)),0,2);
  }
  if(i%3===0)segment(p.add(new Vector3(0,.065,0)),q.add(new Vector3(0,.065,0)),.12,.012,3);
 }
 // Ten piers create eleven spans; feet extend below sea level.
 for(let i=1;i<11;i++){
  const t=i/11,p=at(t),v=curve.tangent(t),heading=Math.atan2(v.x,v.z),bottom=sea-3,top=p.y-1.7;
  box(3.2,top-bottom,1.7,new Vector3(p.x,(top+bottom)/2,p.z),heading,0);
  box(7.4,.9,2.4,new Vector3(p.x,top-.3,p.z),heading,0);
 }
 for(const [t,p] of [[0,a],[1,b]]){const top=at(t),v=curve.tangent(t);box(9.4,3,3,top.add(new Vector3(0,-1.5,0)),Math.atan2(v.x,v.z),0);}
 batches.forEach((batch,i)=>{
  const mesh=new GroundPart(batch.finish(),materials[i]);
  mesh.name='Bolsøybrua '+i;
  mesh.castShadow=mesh.receiveShadow=true;
  root.add(mesh);
 });
 root.userData={length,spans:11,start:at(0),end:at(1)};
 return root;
}

export function createMoldeBridge(scene,site,sampleHeight){
 let root=null,signature='',next=0,disposed=false;
 const release=()=>{if(!root)return;root.dispose();root=null;};
 return {update(time){
  if(disposed||time<next)return;next=time+2;
  const heights=[data.geometry[0],data.geometry.at(-1)].map(p=>sampleHeight((p.lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),(site.lat-p.lat)*111320));
  if(heights.some(h=>h===null||!Number.isFinite(h)))return;
  const key=heights.map(h=>h.toFixed(1)).join(':');if(key===signature)return;signature=key;
  release();let i=0;root=buildBolsoyBridge(site,()=>heights[i++]);attachTransport(scene,root);
 },dispose(){disposed=true;release();}};
}
