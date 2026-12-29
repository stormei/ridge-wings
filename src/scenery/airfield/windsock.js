import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {GroundPart,groundGeometry,groundStyle,linear} from './ground.js';
import {cylinder,hoop as ring} from './hardware.js';

const knot=.514444,segments=30,sides=20;
const {sin,cos,atan2,PI}=Math;

// East and north are wind TO components in m/s. Positive yaw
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
 const indices=[],colors=[];
 const orange=linear(0xff5715),white=linear(0xfff8ea);
 for(let i=0;i<segments;i++){
  const tint=Math.floor(i*5/segments)%2?white:orange;
  for(let j=0;j<sides;j++){
   const a=2*i*sides+j,b=2*i*sides+(j+1)%sides;
   indices.push(a,b,a+sides,b,b+sides,a+sides);
   colors.push(tint.r,tint.g,tint.b,tint.r,tint.g,tint.b);
  }
 }
 const geometry=groundGeometry(new Float32Array(segments*2*sides*3),{colors,indices,deferSurface:true});
 const positions=geometry.attributes.position;
 function write(i,x,y,z){
  const a=positions.array;
  a[3*i]=x;a[3*i+1]=y;a[3*i+2]=z;
 }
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
    if(i<segments)write(i*2*sides+j,u,h,z+w);
    if(i>0)write((i*2-1)*sides+j,u,h,z+w);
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
 const root=new GroundPart(),swivel=new GroundPart();
 root.name='Airfield windsock';
 swivel.position.y=height;
 root.add(swivel);
 const steel=groundStyle({color:0xaeb8bc,metalness:.46,roughness:.48});
 const pole=new GroundPart(cylinder(.045,.065,height,12),steel);
 pole.position.y=height/2;pole.castShadow=true;root.add(pole);
 const radius=diameter/2,reach=radius*1.6;
 const arm=new GroundPart(cylinder(.023,.023,reach,8),steel);
 arm.rotation.z=PI/2;arm.position.x=reach/2;swivel.add(arm);
 const hoop=new GroundPart(ring(radius,.014,6,sides),steel);
 hoop.rotation.y=PI/2;hoop.position.x=reach;swivel.add(hoop);
 const brace=new GroundPart(cylinder(.009,.009,diameter,6),steel);
 brace.position.x=reach;swivel.add(brace);
 const {geometry,shape}=sleeve(length,radius);
 const fabric=groundStyle({vertexColors:true,side:2,roughness:.96});
 const cloth=new GroundPart(geometry,fabric);
 cloth.name='Windsock fabric';cloth.position.x=reach;swivel.add(cloth);
 const point=new Vector3(),parent=Matrix.Identity();
 function resolve(part){
  if(part instanceof GroundPart){
   part.updateWorld(resolve(part.parent));
   return part.world;
  }
  if(!part)return Matrix.IdentityReadOnly;
  part.updateWorldMatrix(true,false);
  return Matrix.FromArrayToRef(part.matrixWorld.elements,0,parent);
 }
 let last,wind,next=0,motion=windsockMotion(fullKnots);
 function update(time,sampleWind){
  if(time===last)return;
  const reset=last===undefined||time<last||time-last>1;
  resolve(root);
  if(reset||time>=next){
   Vector3.TransformCoordinatesToRef(swivel.position,root.world,point);
   wind=sampleWind(point);
   next=time+.1;
  }
  if(reset)motion=windsockMotion(fullKnots);
  const state=motion(wind.east,wind.north,reset?0:time-last);
  last=time;
  swivel.rotation.y=state.yaw-atan2(-root.world.m[2],root.world.m[0]);
  shape(state.pressure,time);
 }
 function dispose(){root.dispose();}
 return {root,update,dispose};
}
