import {m74} from './field-features.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {buildingBox} from '../building-finish.js';
import {GroundMap,GroundPart,groundGeometry,groundStyle,linear,smoothstep} from '../airfield/ground.js';
import {cylinder} from '../airfield/hardware.js';

// Five spans per face. Offset each bevel from its nearest inner corner,
// keeping the centre of each panel planar and the silhouette rounded.
function bodyTemplate(){
 const p=[],cube=buildingBox().attributes.position;
 const at=i=>Vector3.FromArray(cube.array,3*i);
 for(let i=0;i<24;i+=4){
  const origin=at(i),u=at(i+1).subtract(origin),v=at(i+2).subtract(origin);
  for(let j=0;j<5;j++)for(let k=0;k<5;k++){
   for(const [x,y] of [[0,0],[0,1],[1,0],[0,1],[1,1],[1,0]]){
    const a=origin.add(u.scale((k+x)/5)).add(v.scale((j+y)/5));
    const corner=new Vector3(Math.sign(a.x),Math.sign(a.y),Math.sign(a.z));
    const n=a.subtract(corner.scale(.1)).normalize();
    p.push(...corner.scale(.37).add(n.scale(.13)).asArray());
   }
  }
 }
 return groundGeometry(p);
}

// Approximate positions from the aerial image. The vehicles are generic
// hatchbacks and estates. X runs from the clubhouse wall towards the apron.
const parking=[
 [-24.8,12.2,.03,0xe1ded4,1],
 [-24.6,15.5,3.12,0x40505b,1.04],
 [-25.0,19.1,-.06,0x91392e,.9]
];

// Bake all components into a single indexed mesh and one shadow caster.
export function createClubParking(){
 const positions=[],colors=[],indices=[],uv=[],contact=[],contactIndices=[];
 const black=0x1d2023,steel=0x949593,glass=0x344551;
 const rounded=bodyTemplate();
 const cube=buildingBox(),wheel=cylinder(1,1,1,16);
 const rim=wheel.attributes.position.array;
 for(let i=0;i<rim.length;i+=3){
  const y=rim[i+1];rim[i+1]=-rim[i+2];rim[i+2]=y;
 }
 const point=new Vector3();
 for(const [px,pz,angle,paint,length] of parking){
  const c=Math.cos(angle),s=Math.sin(angle);
  function vertex(list,x,y,z){
   list.push(px+length*x*c+z*s,y,pz-length*x*s+z*c);
  }
  function part(geometry,tint,x,y,z,w,h,d,topWidth=1,topShift=0,topDepth=1){
   const base=positions.length/3,attr=geometry.attributes.position;
   for(let i=0;i<attr.count;i++){
    point.set(attr.getX(i),attr.getY(i),attr.getZ(i));
    const t=geometry===wheel?point.z+.5:point.y+.5;
    vertex(positions,x+point.x*w*(1+t*(topWidth-1))+t*topShift,
     y+point.y*h,z+point.z*d*(1+t*(topDepth-1)));
    const shade=linear(tint).scale(.62+.38*t);
    if(m74&&tint===glass){
     // A low dark tree line below a cooler reflected sky.
     const sky=smoothstep(t,.25,.92);
     shade.set(.014+.072*sky,.022+.11*sky,.028+.145*sky);
    }
    colors.push(shade.r,shade.g,shade.b);
   }
   if(geometry.index)for(const index of geometry.index.array)indices.push(base+index);
   else for(let i=0;i<attr.count;i++)indices.push(base+i);
  }
  const box=(...args)=>part(cube,...args);
  const round=(...args)=>part(rounded,...args);
  const tall=length>=1;
  const height=tall?.56:.48,mid=.95+height*.5,roof=.95+height;
  round(black,0,.325,0,4.45,.24,1.78);
  round(paint,0,.62,0,4.58,.64,1.84,.97,-.025,.97);
  round(paint,-.07,.86,0,4.50,.25,1.83,.88,-.11,.94);
  round(glass,-.32,mid,0,3.49,height,1.72,tall?.72:.66,-.21,.83);
  round(paint,-.53,roof,0,tall?2.56:2.36,.095,1.46,.87,0,.94);
  box(black,-.5,mid,0,.12,height,1.73,1,0,.83);
  box(paint,-1.94,mid,0,.15,height,1.73,1,tall?.23:.34,.83);
  box(paint,1.34,mid,0,.08,height,1.72,1,tall?-.68:-.78,.83);
  box(black,2.24,.525,0,.062,.23,1.19);
  box(black,2.215,.739,0,.054,.13,.89,.84);
  box(steel,2.25,.801,0,.02,.023,.88);
  box(black,-2.268,.50,0,.04,.15,.76);
  box(black,-1.79,roof-.015,0,.22,.042,1.33);
  box(0xb51916,-1.90,roof-.02,0,.025,.036,.52);
  for(const side of [-1,1]){
   box(0xeeeeeb,side*2.29,.53,0,.025,.12,.5);
   box(0x252c32,side*2.305,.53,0,.01,.05,.29);
   if(tall)box(steel,-.49,roof+.055,side*.57,2.12,.035,.039);
   box(black,.88,1.006,side*.908,.13,.065,.19);
   round(paint,.85,1.061,side*.99,.21,.13,.183);
   box(0xe5e6df,2.19,.774,side*.627,.078,.112,.345,.92,-.032);
   box(0xb51212,-2.25,.76,side*.658,.076,.156,.34,.9,.07);
   box(0xf9f0d2,-2.28,.738,side*.628,.025,.035,.2);
   box(black,.0,.365,side*.907,2.52,.067,.046);
   box(black,-.53,.665,side*.915,.012,.52,.017,1,0,.976);
   for(const axle of [-1,1]){
    const x=axle*1.43;
    part(wheel,black,x,.346,side*.84,.34,.34,.23);
    part(wheel,steel,x,.346,side*.963,.218,.218,.028);
    part(wheel,black,x,.346,side*.985,.152,.152,.022);
    part(wheel,steel,x,.346,side*.998,.063,.063,.019);
    box(steel,axle*.58-.82,.85,side*.904,.18,.04,.043);
   }
  }
  if(m74){
   for(const side of [-1,1]){
    box(black,-.3,.98,side*.867,3.23,.032,.036);
    box(steel,-.3,.997,side*.871,3.18,.012,.026);
    if(side===1)box(black,-1.42,mid,0,.073,height,1.738,1,0,.83);
    box(0x9c1b12,-2.24,.39,side*.68,.038,.052,.21);
    for(const axle of [-1,1]){
     for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      part(wheel,steel,axle*1.43+.116*Math.cos(a),.346+.116*Math.sin(a),side*.999,.018,.027,.027);
     }
    }
   }
   for(const y of [.405,.444,.685,.729,.766])box(steel,2.266,y,0,.018,.009,.87);
  }
  const b=contact.length/3;
  for(const x of [-1,1])for(const z of [-1,1]){
   vertex(contact,x*3.65,.004,z*1.8);
   uv.push((x+1)/2,(z+1)/2);
  }
  contactIndices.push(b,b+1,b+2,b+1,b+3,b+2);
 }
 cube.dispose();wheel.dispose();rounded.dispose();
 const geometry=groundGeometry(positions,{colors,indices});
 const mesh=new GroundPart(geometry,groundStyle({vertexColors:true,roughness:.58,metalness:.18}));
 mesh.name='Bjorli clubhouse parking';mesh.receiveShadow=mesh.castShadow=true;
 const ground=groundGeometry(contact,{uv,indices:contactIndices});
 const data=new Uint8Array(64*64*4);
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const edge=Math.max(Math.abs(x-31.5),Math.abs(y-31.5))/32;
  data[4*(64*y+x)+3]=166*(1-smoothstep(edge,.23,1));
 }
 const map=new GroundMap(data,64,64);
 mesh.add(new GroundPart(ground,groundStyle({unlit:true,map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-5})));
 return mesh;
}
