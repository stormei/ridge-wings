import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {plane,paintMap} from '../airfield/ground.js';
import {EquipmentBatch,pose,equipmentPart} from '../airfield/hardware.js';

// Portable check-in shelter in the gap between the parked cars and benches.
// Coordinates are metres relative to the hardstand. One atlas and one batch.
export {shelterCentre} from './bjorli-apron-height.js';
export function shelterGeometry(){
 const batch=new EquipmentBatch(.68,2.3,true);
 const box=batch.box.bind(batch);
 const yaw=a=>Quaternion.RotationAxis(Vector3.Up(),a);
 const red=0xb22629,steel=0xadb3b1,black=0x222930,wood=0xad835a;
 for(const x of [-2.15,2.15])for(const z of [-1.65,1.65]){
  box(steel,x,1.1,z,.052,2.2,.052);
  box(black,x,.07,z,.32,.14,.32);
  box(steel,x*.88,1.87,z,.8,.034,.034,Math.sign(x)*.77);
 }
 for(const side of [-1,1]){
  box(red,side*2.25,2.18,0,.035,.34,3.5);
  box(red,0,2.18,side*1.75,4.5,.34,.035);
  batch.append(plane(4.42*.76,.32),pose(side*2.27,2.18,0,yaw(side*Math.PI/2)),0xffffff,true);
  batch.append(plane(4.42,.32),pose(0,2.18,side*1.77,yaw(side<0?Math.PI:0)),0xffffff,true);
 }
 // Alternating fabric panels with a gentle sag between the roof spars.
 for(let face=0;face<4;face++){
  const a=face%2?1.77:2.27,b=face%2?2.27:1.77;
  const panel=plane(1,1,24,null,6),p=panel.attributes.position;
  for(let i=0;i<p.count;i++){
   const t=p.getY(i)+.5,u=2*p.getX(i);
   p.array.set([u*a*(1-.998*t),2.34+.95*t-.095*Math.sin(t*Math.PI)*(1-u*u),b*(1-t)],3*i);
  }
  panel.computeVertexNormals();
  batch.append(panel,pose(0,0,0,yaw(face*Math.PI/2)),face%2?0xb92427:0xd03935);
 }
 // Folding trestle, registration book, gear cases and packing mats.
 box(wood,0,.81,.73,3,.065,.76);
 for(const x of [-1.21,1.21])for(const z of [.47,.99])box(steel,x,.405,z,.048,.81,.048,x*.15);
 box(0xf6f2dd,.6,.86,.75,.32,.03,.42);
 for(const [x,z,c] of [[-1.53,-.86,0xbb6024],[-.56,-.86,0x344c59],[1.53,-.97,0x355065]]){
  box(c,x,.24,z,.87,.48,.62);
  box(black,x,.43,z,.9,.05,.65);
  for(const dx of [-.3,.3])box(steel,x+dx,.41,z+.32,.06,.1,.035);
 }
 for(let i=0;i<3;i++)box(i===1?0x8c3530:0x28435c,-.9,.89+i*.099,.7,.83,.098,.52);
 return batch.finish();
}
export function clubShelter(){
 const canvas=document.createElement('canvas');
 canvas.width=1024;canvas.height=160;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,1024,160);
 ctx.fillStyle='#b22629';ctx.fillRect(0,0,1024,86);
 ctx.fillStyle='#fff9ec';ctx.textAlign='center';ctx.font='bold 52px sans-serif';
 ctx.fillText('LESJA FALLSKJERMKLUBB',512,58);
 for(const x of [91,933]){
  ctx.beginPath();ctx.arc(x,34,22,Math.PI,2*Math.PI);ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle='#fff9ec';
  for(const dx of [-19,0,19]){ctx.beginPath();ctx.moveTo(x+dx,37);ctx.lineTo(x,62);ctx.stroke();}
 }
 const map=paintMap(canvas,1);
 const mesh=equipmentPart(shelterGeometry(),{map,vertexColors:true,side:2,roughness:.86});
 mesh.name='Bjorli club check-in';mesh.castShadow=mesh.receiveShadow=true;
 return mesh;
}
