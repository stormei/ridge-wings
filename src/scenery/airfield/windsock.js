import * as THREE from 'three';

const knot=.514444,segments=30,sides=20;
const {sin,cos,atan2,PI}=Math;

// East and north are wind TO components in m/s. Three's positive yaw
// rotates +X (east) toward -Z (north). Keep the last bearing in a lull.
export function windsockMotion(fullKnots=15){
 let yaw=0,pressure=0,initial=true;
 return (east,north,dt)=>{
  const speed=Math.hypot(east,north)/knot;
  const turn=atan2(north,east)-yaw;
  const rate=Math.min(6,1.8*(speed/3)**2);
  if(speed>.2)yaw+=atan2(sin(turn),cos(turn))*(initial?1:-Math.expm1(-rate*dt));
  // Only flow entering the mouth can inflate the sleeve during a reversal.
  const axial=Math.max(0,east*cos(yaw)+north*sin(yaw))/knot;
  const target=Math.min(1,(axial/fullKnots)**2);
  pressure+=(target-pressure)*(initial?1:-Math.expm1(-dt/(target>pressure ? .38 : .23)));
  initial=false;
  return {yaw,pressure,speed};
 };
}

// The basket holds the throat open. Balance effective fabric weight and
// axial load along the sleeve, integrating equal lengths to avoid stretching.
function sleeve(length,radius){
 const geometry=new THREE.BufferGeometry(),indices=[],colors=[];
 const orange=new THREE.Color(0xff5715),white=new THREE.Color(0xfff8ea);
 const positions=new THREE.BufferAttribute(new Float32Array(segments*2*sides*3),3);
 positions.setUsage(THREE.DynamicDrawUsage);
 for(let i=0;i<segments;i++){
  const tint=Math.floor(i*5/segments)%2?white:orange;
  for(let j=0;j<sides;j++){
   const a=2*i*sides+j,b=2*i*sides+(j+1)%sides;
   indices.push(a,b,a+sides,b,b+sides,a+sides);
   colors.push(tint.r,tint.g,tint.b,tint.r,tint.g,tint.b);
  }
 }
 geometry.setAttribute('position',positions);
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.setIndex(indices);
 geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),length+radius);
 function shape(pressure,time){
  let x=0,y=0,z=0,lastPitch=0;
  const load=atan2(.24*(1-pressure),pressure);
  const slack=1-Math.sqrt(pressure);
  // A slack sleeve can sway even when there is little ram pressure.
  // The loose-fold wave subsides both in calm and at full inflation.
  const sway=.21*Math.sqrt(pressure)*slack;
  const step=length/segments;
  for(let i=0;i<=segments;i++){
   const t=i/segments,phase=13*time-10*t;
   const pitch=load*(1-Math.exp(-6*t))+t*(.045*pressure*sin(phase)+sway*sin(5*time-2*t));
   if(i){
    const angle=(lastPitch+pitch)*.5;
    const flutter=.065*t*pressure*cos(phase);
    x+=step*cos(angle)*cos(flutter);y-=step*sin(angle);z+=step*cos(angle)*sin(flutter);
   }
   lastPitch=pitch;
   const r=radius*(1-.62*t),fold=slack*(1-Math.exp(-5*t));
   for(let j=0;j<sides;j++){
    const a=j*2*PI/sides;
    const crease=1+.11*fold*sin(5*a+6*t)+.035*t*pressure*sin(3*a+phase);
    const v=r*cos(a)*crease*(1-.12*fold),w=r*sin(a)*crease*(1-.72*fold);
    // Duplicate each boundary for sharp colour changes, with identical positions.
    const u=x+v*sin(pitch),h=y+v*cos(pitch);
    if(i<segments)positions.setXYZ(i*2*sides+j,u,h,z+w);
    if(i>0)positions.setXYZ((i*2-1)*sides+j,u,h,z+w);
   }
  }
  positions.needsUpdate=true;
  geometry.computeVertexNormals();
 }
 shape(0,0);
 return {geometry,shape};
}

// Mount under an upright, metre-scale airfield parent. Time is simulation
// seconds. sampleWind receives the swivel's world position in metres.
export function createWindsock({height=4.8,length=2.4,diameter=.6,fullKnots=15}={}){
 if(![height,length,diameter,fullKnots].every(v=>Number.isFinite(v)&&v>0))throw new RangeError('Invalid windsock dimensions or calibration');
 const root=new THREE.Group(),swivel=new THREE.Group();
 root.name='Airfield windsock';
 swivel.position.y=height;
 root.add(swivel);
 const steel=new THREE.MeshStandardMaterial({color:0xaeb8bc,metalness:.46,roughness:.48});
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.045,.065,height,12),steel);
 pole.position.y=height/2;pole.castShadow=true;root.add(pole);
 const radius=diameter/2,reach=radius*1.6;
 const arm=new THREE.Mesh(new THREE.CylinderGeometry(.023,.023,reach,8),steel);
 arm.rotation.z=PI/2;arm.position.x=reach/2;swivel.add(arm);
 const hoop=new THREE.Mesh(new THREE.TorusGeometry(radius,.014,6,sides),steel);
 hoop.rotation.y=PI/2;hoop.position.x=reach;swivel.add(hoop);
 const brace=new THREE.Mesh(new THREE.CylinderGeometry(.009,.009,diameter,6),steel);
 brace.position.x=reach;swivel.add(brace);
 const {geometry,shape}=sleeve(length,radius);
 const fabric=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.96});
 const cloth=new THREE.Mesh(geometry,fabric);
 cloth.name='Windsock fabric';cloth.position.x=reach;swivel.add(cloth);
 const point=new THREE.Vector3(),rotation=new THREE.Quaternion(),axis=new THREE.Vector3();
 let last,wind,next=0,motion=windsockMotion(fullKnots);
 function update(time,sampleWind){
  if(time===last)return;
  const reset=last===undefined||time<last||time-last>1;
  if(reset||time>=next){
   wind=sampleWind(swivel.getWorldPosition(point));
   next=time+.1;
  }
  if(reset)motion=windsockMotion(fullKnots);
  const state=motion(wind.east,wind.north,reset?0:time-last);
  last=time;
  root.getWorldQuaternion(rotation);
  axis.set(1,0,0).applyQuaternion(rotation);
  swivel.rotation.y=state.yaw-atan2(-axis.z,axis.x);
  shape(state.pressure,time);
 }
 function dispose(){
  root.removeFromParent();
  root.traverse(o=>o.geometry?.dispose());
  steel.dispose();fabric.dispose();
 }
 return {root,update,dispose};
}
