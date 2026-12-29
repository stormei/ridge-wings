import {Vector2,Vector3,Quaternion,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {attachGround,GroundPart,groundStyle,floats,linear} from '../../scenery/airfield/ground.js';
import {TransportBatch} from '../../scenery/transport.js';
import {SHOWCASE_SITE} from '../../showcase/showcase-terrain.js';

// Main station track, OSM way 631345819 (Geofabrik Vestlandet 2026-09-20).
const stationTrack=[
 [7.6878622,62.5672237],[7.6884299,62.5672168],[7.6924473,62.5671705],
 [7.6953495,62.5671373],[7.6958948,62.5671299]
].map(([lon,lat])=>new Vector2(
 (lon-SHOWCASE_SITE.lon)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180),
 (SHOWCASE_SITE.lat-lat)*111320
));
const distance=[0];
for(let i=1;i<stationTrack.length;i++)distance.push(distance[i-1]+Vector2.Distance(stationTrack[i],stationTrack[i-1]));

function trackPoint(metres,heightAt){
 const end=distance.findIndex(d=>d>=metres);
 const i=end===-1?distance.length-1:Math.max(1,end);
 const u=Clamp((metres-distance[i-1])/(distance[i]-distance[i-1]),0,1);
 const p=Vector2.Lerp(stationTrack[i-1],stationTrack[i],u);
 return new Vector3(p.x,heightAt(p.x,p.y),p.y);
}

function passengerCar(){
 const batch=new TransportBatch(),colors=[];
 function paint(c){
  const color=linear(c);
  while(colors.length<batch.positions.length)colors.push(color.r,color.g,color.b);
 }
 function box(x,y,z,w,h,l,c,rotation){
  batch.box(w,h,l,x,y,z,rotation);paint(c);
 }
 // Cabin profile in the longitudinal section, positive Z towards the nose.
 const profile=[[-11.3,.85],[11.4,.85],[11.4,1.8],[10,3.55],[9.4,3.72],[-11.3,3.72]];
 function triangle(a,b,c){
  const n=Vector3.Cross(b.subtract(a),c.subtract(a)).normalize();
  for(const point of [a,b,c]){
   batch.indices.push(batch.positions.length/3);
   batch.positions.push(point.x,point.y,point.z);batch.normals.push(n.x,n.y,n.z);
  }
 }
 const side=x=>profile.map(([z,y])=>new Vector3(x,y,z));
 const left=side(-1.425),right=side(1.425);
 for(let i=0;i<profile.length;i++){
  const j=(i+1)%profile.length;
  triangle(left[i],right[i],left[j]);triangle(left[j],right[i],right[j]);
  if(i>0&&j!==0){triangle(left[0],left[i],left[j]);triangle(right[0],right[j],right[i]);}
 }
 paint(0xc53937);
 box(0,.78,0,2.5,.65,20,0x383c40);
 for(const z of [-7.6,7.6])box(0,.43,z,2.64,.66,3.2,0x292e33);
 box(0,3.76,-.8,2.53,.15,20.3,0xb6babc);
 for(const z of [-5.8,4])box(0,3.94,z,1.65,.23,2.8,0x7e8588);
 for(const side of [-1,1]){
  for(let i=0;i<10;i++)box(side*1.435,2.67,-9.8+i*1.93,.035,.86,1.55,0x253942);
  box(side*1.437,1.73,-.65,.04,.21,21.2,0xe1deda);
 }
 box(0,2.72,10.7,2.38,.055,1.45,0x233741,Quaternion.RotationAxis(Vector3.Right(),Math.atan2(1.75,1.4)));
 for(const side of [-1,1])box(side*.97,1.54,11.42,.32,.16,.06,0xffedc3);
 const geometry=batch.finish();
 geometry.attributes.color=floats(colors,3);
 return geometry;
}

export function createHarbourTrain(parent,heightAt){
 const geometry=passengerCar(),material=groundStyle({vertexColors:true,roughness:.58});
 const cars=[1,-1].map(direction=>{
  const mesh=attachGround(parent,new GroundPart(geometry,material));
  mesh.name=direction===1?'Passenger train · leading car':'Passenger train · trailing car';
  mesh.updateWorld=parentWorld=>{
   Quaternion.RotationYawPitchRollToRef(mesh.rotation.y,mesh.rotation.x,0,mesh.orientation);
   Matrix.ComposeToRef(mesh.scale,mesh.orientation,mesh.position,mesh.local);
   mesh.local.multiplyToRef(parentWorld,mesh.world);
  };
  mesh.castShadow=mesh.receiveShadow=true;return mesh;
 });
 return {
  update(seconds){
   // Each car follows the rail at its own bogies. The shot clock also governs replays.
   const leadingCentre=151+seconds*9;
   cars.forEach((car,index)=>{
    const centre=leadingCentre-index*23.5;
    const front=trackPoint(centre+7.6,heightAt),back=trackPoint(centre-7.6,heightAt);
    Vector3.CenterToRef(front,back,car.position);
    const direction=(index===0?front:back).subtract(car.position).normalize();
    const yaw=Math.atan2(direction.x,direction.z);
    car.rotation.set(Math.atan2(-direction.y,Math.hypot(direction.x,direction.z)),yaw,0);
   });
  },
  dispose(){for(const car of cars)car.dispose();geometry.dispose();}
 };
}
