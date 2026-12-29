import {AIRFIELD_FRAME} from './bjorli-apron-height.js';
import {refreshGroundVertices} from './bjorli-ground-changes.js';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// One vertex-colour batch. Positions in the apron frame, y relative to asphalt.
export function clubDay(){
 const pieces=[];
 const dark=0x26313a,boots=0x252322,skin=0xbd8062;
 function part(g,tint){
  const rgb=[],p=g.attributes.position,col=new THREE.Color(tint);
  for(let i=0;i<p.count;i++){
   const k=.56+.44*THREE.MathUtils.smoothstep(p.getY(i),0,1.7);
   rgb.push(col.r*k,col.g*k,col.b*k);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  pieces.push(g);
 }
 function person(x,z,yaw,size,jacket,trousers,hair,gesture){
  const frame=new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(size,size,size)).setPosition(x,0,z);
  function oval(c,a,b,d,w,h,l){
   part(new THREE.SphereGeometry(1,10,8).scale(w,h,l).translate(a,b,d).applyMatrix4(frame),c);
  }
  function limb(c,r,s,start,end){
   const a=new THREE.Vector3(...start),b=new THREE.Vector3(...end);
   const mid=a.clone().lerp(b,.5),axis=b.sub(a);
   const g=new THREE.CylinderGeometry(s,r,axis.length()+.025,9);
   g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()));
   part(g.translate(mid.x,mid.y,mid.z).applyMatrix4(frame),c);
  }
  for(const side of [-1,1]){
   const knee=[.106*side,.51,.04+.043*side],heel=[.143*side,.113,.113*side];
   oval(boots,heel[0],.075,heel[2]+.04,.067,.075,.146);
   limb(trousers,.057,.073,heel,knee);
   limb(trousers,.077,.101,knee,[side*.091,.939,0]);
   const raised=side===1&&gesture;
   const elbow=[side*.284,raised?1.34:1.115,raised?.195:.035];
   const hand=raised?[.17,1.615,.166]:[side*.225,.906,.15];
   limb(jacket,.082,.064,[side*.17,1.37,0],elbow);
   limb(jacket,.066,.045,elbow,hand);
   oval(skin,...hand,.045,.068,.048);
  }
  oval(trousers,0,.934,0,.191,.138,.133);
  oval(jacket,0,1.202,0,.227,.329,.147);
  oval(jacket,0,1.027,0,.193,.121,.14);
  oval(skin,0,1.493,0,.073,.127,.076);
  oval(skin,0,1.635,.02,.104,.139,.113);
  oval(hair,0,1.69,-.011,.114,.109,.123);
  oval(hair,0,1.636,-.067,.1,.111,.073);
  oval(dark,0,1.65,.112,.103,.027,.032);
  oval(skin,0,1.62,.133,.017,.027,.022);
  if(gesture){
   oval(dark,0,1.245,-.143,.171,.246,.097);
   for(const s of [-1,1])limb(dark,.021,.027,[s*.126,1.026,.105],[s*.13,1.435,.094]);
  }
 }
 person(-25,24.93,0,1,0xbd3526,dark,0x443225,false);
 person(-24.65,26.77,3.48,1.04,0x316481,0x585749,0x604438,true);
 person(-23.61,26.48,-2.17,.95,0xe89a34,0x293544,0x825137,false);
 // Club information board on timber legs beside the packing area.
 function box(c,x,y,z,w,h,d){part(new THREE.BoxGeometry(w,h,d).translate(x,y,z),c);}
 for(const x of [-16.9,-14.9])box(0x76553a,x,1.1,12,.11,2.2,.12);
 box(0x503b2d,-15.9,1.499,12,2.17,1.29,.12);
 box(0x323a3b,-15.9,2.2,12,2.47,.09,.54);
 box(0xdeceab,-15.9,1.5,12.074,2.04,1.17,.03);
 for(let i=0;i<4;i++){
  box(i===0?0xa92f21:0xeae9df,-16.59+.45*i,1.52,12.096,.38,.58,.021);
  for(let j=0;j<5;j++)box(0x616262,-16.59+.45*i,1.71-.07*j,12.11,.28,.021,.01);
 }
 const geometry=mergeGeometries(pieces);
 for(const g of pieces)g.dispose();
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8}));
 mesh.name='Lesja club briefing';mesh.castShadow=mesh.receiveShadow=true;
 return mesh;
}

// The dark angular boundary behind the hangar is interpreted as timber
// rails. Use world coordinates so the existing terrain refresh can drape it.
export function fieldBoundary(){
 const parts=[];
 function timber(x,y,z,w,h,d){
  parts.push(new THREE.BoxGeometry(w,h,d).translate(x,y,z));
 }
 for(let i=0;i<=14;i++){
  const x=42+i*2.5;
  timber(x,.56,-57,.15,1.27,.15);
  if(i<14)for(const y of [.47,.97])timber(x+1.25,y,-57,2.5,.14,.067);
 }
 for(let i=1;i<=6;i++){
  const z=-57-i*2.5;
  timber(42,.56,z,.15,1.27,.15);
  for(const y of [.47,.97])timber(42,y,z+1.25,.067,.14,2.5);
 }
 const g=mergeGeometries(parts);
 for(const p of parts)p.dispose();
 g.rotateY(AIRFIELD_FRAME.angle).translate(AIRFIELD_FRAME.x,0,AIRFIELD_FRAME.z);
 const pos=g.attributes.position;
 const heights=Array.from({length:pos.count},(_,i)=>pos.getY(i));
 const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x796453,roughness:.93}));
 mesh.name='Bjorli field boundary';
 mesh.receiveShadow=mesh.castShadow=true;
 mesh.userData.ground=sample=>refreshGroundVertices(g,sample,heights,true);
 return mesh;
}
