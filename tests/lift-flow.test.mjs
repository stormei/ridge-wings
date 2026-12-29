import test from 'node:test';
import assert from 'node:assert/strict';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {createLiftFlow} from '../src/atmosphere/lift-flow.js';

test('lift-flow streaks follow the signed vertical component and true north',()=>{
 const scene={},flow=createLiftFlow(scene,{clientWidth:1000,clientHeight:700});
 const input={active:true,focus:{x:0,y:600,z:0},height:()=>0,getSources:()=>[],
  sample:()=>({east:3,north:5,up:-2})};
 for(let frame=0;frame<10;frame++)flow.update({...input,time:frame/30});
 assert.ok(flow.visibleCount>0);
 const {start,end,tint}=flow.streakGeometry.attributes;
 assert.ok(end.getX(0)>start.getX(0)&&end.getY(0)<start.getY(0)&&end.getZ(0)<start.getZ(0));
 assert.ok(tint.getZ(0)>tint.getX(0));

 flow.update({...input,active:false,time:1});
 assert.equal(flow.visibleCount,0);
 assert.equal(scene.airfieldParts[0].visible,false);
 flow.dispose();
 assert.equal(scene.airfieldParts.length,0);
});

test('distant ribbons show both sides of a ridge and follow local terrain height',()=>{
 const scene={},flow=createLiftFlow(scene,{clientWidth:1000,clientHeight:700});
 const inputs={active:true,focus:{x:0,y:800,z:0},height:(x,z)=>500+z*.02,getSources:()=>[],
  sample:({x})=>{
   const ridge=x>1800?2:x<-1800?-2:0;
   return {east:8,north:0,up:ridge,ridge};
  }};
 for(let frame=0;frame<600;frame++)flow.update({...inputs,time:frame/60});
 assert.ok(flow.bandCount>20);
 const {start,end,tint,widthScale}=flow.streakGeometry.attributes;
 let lifting=0,sinking=0,infill=0;
 for(let i=0;i<flow.visibleCount;i++){
  if(widthScale.getX(i)<=1)continue;
  const dy=end.getY(i)-start.getY(i);
  if(widthScale.getX(i)===1.5)infill++;
  assert.ok((end.getY(i)+start.getY(i))*.5>inputs.height(end.getX(i),end.getZ(i)));
  assert.ok(Math.abs(end.getX(i))>1500);
  if(dy>0&&tint.getY(i)>tint.getZ(i))lifting++;
  if(dy<0&&tint.getZ(i)>tint.getY(i))sinking++;
 }
 assert.ok(lifting>0&&sinking>0);
 assert.ok(infill>20);
 flow.update({...inputs,ridgeBands:false,time:11});
 assert.equal(flow.bandCount,0);
 flow.dispose();
});

test('distant thermal streaks reach from low in the plume to its ceiling and depict surrounding sink',()=>{
 const scene={},flow=createLiftFlow(scene,{clientWidth:1000,clientHeight:700});
 const heights=new Set();
 const input={active:true,focus:{x:0,y:2100,z:0},height:()=>0,ridgeBands:false,getThermalCeiling:()=>2400,
  getSources:({y})=>{
   heights.add(y);
   return [{x:3500+(y-900)*.2,z:0,strength:3,radius:110,ground:0,top:2400}];
  },
  sample:({x,y,z})=>{
   const radius=Math.hypot(x-3500-(y-900)*.2,z);
   const thermal=radius<115?3:radius<360?-.25:0;
   return {east:2+y/500,north:1,up:thermal,thermal};
  }};
 for(let frame=0;frame<520;frame++)flow.update({...input,time:frame/60});
 assert.ok(Math.min(...heights)<300&&Math.max(...heights)>2100);
 assert.ok(flow.thermalCount>30);
 assert.ok(flow.thermalSinkCount>15);
 const {start,end,widthScale,tint}=flow.streakGeometry.attributes;
 const signs=new Set(),altitudes=new Set();
 const greenLiftRed=Color3.FromHexString('#76f0a5').toLinearSpace(true).r;
 let lowest=Infinity,highest=-Infinity;
 for(let i=0;i<flow.visibleCount;i++){
  if(widthScale.getX(i)>=1)continue;
  const vertical=end.getY(i)-start.getY(i);
  if(vertical>1&&tint.getX(i)>greenLiftRed)signs.add('rise');
  if(vertical<-1&&tint.getZ(i)>tint.getY(i))signs.add('sink');
  altitudes.add(Math.floor(end.getY(i)/240));
  lowest=Math.min(lowest,start.getY(i),end.getY(i));
  highest=Math.max(highest,start.getY(i),end.getY(i));
 }
 assert.deepEqual(signs,new Set(['rise','sink']));
 assert.ok(altitudes.size>=4);
 assert.ok(lowest<430&&highest>2000,`visible from ${lowest} to ${highest} m`);
 flow.dispose();
});
