import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3,Matrix4} from 'three';
import {attachGround} from '../src/scenery/airfield/ground.js';
import {windsockMotion,createWindsock} from '../src/scenery/airfield/windsock.js';

const kt=.514444;
const near=(actual,expected,tolerance=.001)=>assert.ok(Math.abs(actual-expected)<tolerance,
 `${actual} differs from ${expected}`);

test('wind TO bearing takes the short path across 180 degrees and holds in calm',()=>{
 const step=windsockMotion();
 const first=step(-3,.05,0);
 const next=step(-3,-.05,.2);
 assert.ok(next.yaw>first.yaw&&next.yaw-first.yaw<.04);
 near(step(0,0,3).yaw,next.yaw);
});

test('swivel settles at 3 kt and fabric loses pressure before reversing',()=>{
 for(const hz of [20,60,120]){
  const step=windsockMotion();
  step(0,0,0);
  let state;
  for(let i=0;i<hz*2;i++)state=step(0,-3*kt,1/hz);
  near(state.yaw,-Math.PI/2,5*Math.PI/180);
  for(let i=0;i<hz*3;i++)state=step(15*kt,0,1/hz);
  near(state.pressure,1);
  const turn=step(-15*kt,0,.1);
  assert.ok(turn.pressure<.8&&turn.pressure>.3);
  for(let i=0;i<hz*3;i++)state=step(-15*kt,0,1/hz);
  near(Math.cos(state.yaw),-1);
  near(state.pressure,1);
 }
});

function points(root){
 const swivel=root.children[0],mesh=swivel.children.find(o=>o.name==='Windsock fabric');
 swivel.updateWorld(root.world);
 mesh.updateWorld(swivel.world);
 const world=new Matrix4().fromArray(mesh.world.m);
 const p=mesh.geometry.attributes.position;
 const centres=[];
 for(let i=0;i<p.count;i+=20){
  const centre=new Vector3();
  for(let j=0;j<20;j++)centre.add(new Vector3().fromBufferAttribute(p,i+j));
  centres.push(centre.multiplyScalar(.05).applyMatrix4(world));
 }
 return centres;
}

test('rotated airfield, all cardinal directions, grounded mast and independent clocks',()=>{
 const parent=new Group();
 parent.rotation.y=2.602;parent.position.set(14,7,21);
 for(const [east,north] of [[1,0],[0,1],[-1,0],[0,-1]]){
  const sock=createWindsock({height:5,length:3});
  attachGround(parent,sock.root);
  let calls=0;
  const sample=p=>{
   calls++;assert.deepEqual(p.asArray(),[14,12,21]);
   return {east:east*15*kt,north:north*15*kt};
  };
  sock.update(0,sample);
  sock.update(0,sample);
  sock.update(.05,sample);
  assert.equal(calls,1);
  const path=points(sock.root);
  const delta=path.at(-1).clone().sub(path[0]);
  near(delta.x,east*3,.02);near(delta.z,-north*3,.02);near(delta.y,0,.06);
  sock.update(0,sample);
  assert.equal(calls,2);
  sock.dispose();
  assert.equal(parent.airfieldParts.length,0);
 }
});

test('sleeve droops without stretching or opening seams from calm to full extension',()=>{
 let previous=-1;
 for(const speed of [0,3,7,10,15]){
  const sock=createWindsock();
  sock.update(1,()=>({east:speed*kt,north:0}));
  const path=points(sock.root);
  let length=0;
  for(let i=1;i<path.length;i++){
   const d=path[i].distanceTo(path[i-1]);
   if(i%2===0)near(d,0);
   length+=d;
  }
  near(length,2.4);
  const dx=path.at(-1).x-path[0].x;
  assert.ok(dx>previous);
  if(!speed)assert.ok(path[0].y-path.at(-1).y>2);
  if(speed===15)near(dx,2.4,.01);
  previous=dx;
  sock.dispose();
 }
});

test('loose cloth sways in light wind, stops in calm and freezes at pause',()=>{
 for(const speed of [0,1.3]){
  const sock=createWindsock();
  const sample=()=>({east:speed*kt,north:0});
  sock.update(0,sample);
  const start=points(sock.root).at(-1);
  sock.update(.6,sample);
  const end=points(sock.root).at(-1);
  if(speed)assert.ok(start.distanceTo(end)>.01);
  else near(start.distanceTo(end),0);
  sock.update(.6,()=>{throw new Error('paused');});
  assert.deepEqual(points(sock.root).at(-1),end);
  sock.dispose();
 }
});
