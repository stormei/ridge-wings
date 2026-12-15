import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {SHOWCASE_SITE} from '../../showcase/showcase-terrain.js';

// Main station track, OSM way 631345819 (Geofabrik Vestlandet 2026-09-20).
const stationTrack=[
 [7.6878622,62.5672237],[7.6884299,62.5672168],[7.6924473,62.5671705],
 [7.6953495,62.5671373],[7.6958948,62.5671299]
].map(([lon,lat])=>new THREE.Vector2(
 (lon-SHOWCASE_SITE.lon)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180),
 (SHOWCASE_SITE.lat-lat)*111320
));
const distance=[0];
for(let i=1;i<stationTrack.length;i++)distance.push(distance[i-1]+stationTrack[i].distanceTo(stationTrack[i-1]));

function trackPoint(metres,heightAt){
 const end=distance.findIndex(d=>d>=metres);
 const i=end===-1?distance.length-1:Math.max(1,end);
 const u=THREE.MathUtils.clamp((metres-distance[i-1])/(distance[i]-distance[i-1]),0,1);
 const p=stationTrack[i-1].clone().lerp(stationTrack[i],u);
 return new THREE.Vector3(p.x,heightAt(p.x,p.y),p.y);
}

function passengerCar(){
 const parts=[];
 function add(geometry,hex){
  const colour=new THREE.Color(hex),count=geometry.attributes.position.count;
  const rgb=new Float32Array(count*3);
  for(let i=0;i<count;i++)colour.toArray(rgb,i*3);
  geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));
  parts.push(geometry);
 }
 function box(x,y,z,w,h,l,c){
  add(new THREE.BoxGeometry(w,h,l).translate(x,y,z),c);
 }
 // Cabin points towards +Z. A sloping windscreen joins the nose to the roof.
 const profile=new THREE.Shape();
 profile.moveTo(-11.3,.85);profile.lineTo(11.4,.85);profile.lineTo(11.4,1.8);
 profile.lineTo(10.0,3.55);profile.lineTo(9.4,3.72);profile.lineTo(-11.3,3.72);profile.closePath();
 const shell=new THREE.ExtrudeGeometry(profile,{depth:2.85,bevelEnabled:false});
 shell.translate(0,0,-1.425).rotateY(-Math.PI/2);
 // Keep every component non-indexed for one coloured mesh per car.
 add(shell,0xc53937);
 box(0,.78,0,2.5,.65,20,0x383c40);
 for(const z of [-7.6,7.6])box(0,.43,z,2.64,.66,3.2,0x292e33);
 box(0,3.76,-.8,2.53,.15,20.3,0xb6babc);
 for(const z of [-5.8,4])box(0,3.94,z,1.65,.23,2.8,0x7e8588);
 for(const side of [-1,1]){
  for(let i=0;i<10;i++)box(side*1.435,2.67,-9.8+i*1.93,.035,.86,1.55,0x253942);
  box(side*1.437,1.73,-.65,.04,.21,21.2,0xe1deda);
 }
 const windscreen=new THREE.BoxGeometry(2.38,.055,1.45);
 windscreen.rotateX(Math.atan2(1.75,1.4)).translate(0,2.72,10.7);
 add(windscreen,0x233741);
 for(const side of [-1,1])box(side*.97,1.54,11.42,.32,.16,.06,0xffedc3);
 const triangles=parts.map(p=>p.index?p.toNonIndexed():p);
 const merged=mergeGeometries(triangles);
 for(const p of new Set([...parts,...triangles]))p.dispose();
 return merged;
}

export function createHarbourTrain(parent,heightAt){
 const geometry=passengerCar(),material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.58});
 const cars=[1,-1].map(direction=>{
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=direction===1?'Passenger train · leading car':'Passenger train · trailing car';
  mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
 });
 return {
  update(seconds){
   // Each car follows the rail at its own bogies. The shot clock also governs replays.
   const leadingCentre=151+seconds*9;
   cars.forEach((car,index)=>{
    const centre=leadingCentre-index*23.5;
    const front=trackPoint(centre+7.6,heightAt),back=trackPoint(centre-7.6,heightAt);
    car.position.addVectors(front,back).multiplyScalar(.5);
    car.lookAt(index===0?front:back);
   });
  },
  dispose(){for(const car of cars)car.removeFromParent();geometry.dispose();material.dispose();}
 };
}
