import {readFileSync} from 'node:fs';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import manifest from './bjorli10-routes.json' with {type:'json'};

// Poses only. A 10 Hz reference elevation profile is shared by both builds.
// Blend neighboring samples and anticipate climbs before reaching a slope.
export function makeTrack(name){
 const route=manifest.routes[name];
 if(!route)throw Error('Unknown route '+name);
 const {out,width,height,channels}=decodeRgbPng(readFileSync('public/terrain/bjorli-dtm10.png'));
 if(width!==1601||height!==1601)throw Error('Unexpected DTM10 dimensions');
 const {seconds,start,end,centre,radius,turns,clearance,pitch}=route;
 const count=seconds*10;
 const path=Array.from({length:count+1},(_,i)=>{
  const f=i/count,a=2*Math.PI*f*(turns??0);
  const x=centre?centre[0]+radius*Math.cos(a):start[0]+f*(end[0]-start[0]);
  const z=centre?centre[1]+radius*Math.sin(a):start[1]+f*(end[1]-start[1]);
  const heading=centre?a+Math.PI/2:Math.atan2(end[0]-start[0],start[1]-end[1]);
  const index=800+Math.round(x/10)+(800+Math.round(z/10))*width;
  const ground=(out.readUInt16BE(index*channels)-1000)/10-583;
  return {x,z,heading,ground};
 });
 const poses=path.map(({x,z,heading,ground},i)=>{
  let altitude=0;
  for(let j=-20;j<=20;j++)altitude+=path[Math.max(0,Math.min(count,i+j))].ground/41;
  altitude=Math.max(altitude,ground-15)+clearance;
  if(name==='airfield'){
   const u=Math.min(1,Math.max(0,(i-120)/280));
   altitude=2+(altitude-2)*u*u*(3-2*u);
  }
  const bank=centre?-Math.PI/4:0;
  const eye=new Vector3(x,altitude,z);
  const rotation=Quaternion.RotationYawPitchRoll(-heading,pitch*Math.PI/180,bank);
  const aircraft=Quaternion.RotationYawPitchRoll(-heading,0,bank).multiply(Quaternion.RotationYawPitchRoll(Math.PI,0,0));
  const origin=eye.subtract(new Vector3(0,.27008,.47849).applyRotationQuaternion(aircraft));
  return [...origin.asArray(),...aircraft.asArray(),...eye.asArray(),...rotation.asArray()];
 });
 return {seconds,poses,version:manifest.version};
}
