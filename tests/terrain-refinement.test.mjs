import {Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionFrame} from '../src/rendering/babylon/inspection.js';
import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {createTerrainTransitions} from '../src/scenery/terrain/terrain-transition.js';
import {departureRings,refinementRings,valleyCrop,valleyStart,parentImagery} from '../src/scenery/terrain/terrain-departure.js';
import {createViewTrack} from '../src/rendering/flight-view-track.js';

const mesh=()=>({visible:true,material:{userData:{},map:{userData:{}}}});
const box={minX:2,minZ:4,maxX:100,maxZ:102};
const rings=()=>[18,17,16,15,14,13,12].map(zoom=>({zoom,fade:.04,checkMs:1000,lastCheck:0}));

test('airborne Bjorli swaps 64 native photo requests while preserving the fine departure grid',()=>{
 assert.equal(valleyStart(914),true);
 assert.equal(valleyStart(500),false);
 assert.equal(valleyStart(914,false),false);
 const layers=rings();
 const start=departureRings(layers,true);
 assert.deepEqual(start.map(q=>q.zoom),[18,16,15,12]);
 for(const r of start)Object.assign(r,{mesh:mesh(),preview:r.zoom===18,lastCheck:500,bounds:box});
 const due=refinementRings(layers,2000,true);
 assert.equal(due[0].zoom,18);
 assert.ok(due.some(q=>q.zoom===14));
 assert.ok(!due.some(q=>q.zoom===17));
 layers[0].loading=true;
 assert.ok(!refinementRings(layers,2100).some(q=>q.zoom===18));
 layers[0].loading=false;layers[0].preview=false;
 assert.ok(refinementRings(layers,2100).some(q=>q.zoom===17));
 for(let x=0;x<4;x++)for(let y=0;y<4;y++){
  assert.deepEqual(valleyCrop(912+x,120+y),{col:228,row:30,left:x*64,top:y*64});
 }
});

test('photographic and tree transitions share a clock, leave overlap intact and release parents',()=>{
 const list=rings(),[near,mid,outer]=list;
 for(const r of list)Object.assign(r,{mesh:mesh(),bounds:box});
 const t=createTerrainTransitions(true,()=>100,400);
 t.start(near,near.mesh,box,list,true);
 assert.equal(t.stats.active,0);
 t.start(near,near.mesh,box,list,false);
 const state=near.mesh.material.userData.terrainBlend;
 assert.equal(state.parent,mid);
 assert.equal(near.mesh.material.map.userData.terrainBlend,state);
 assert.equal(state.prior,box);
 t.update(300);assert.equal(state.mix,.5);
 t.update(500);assert.equal(state.mix,1);assert.equal(state.parent,null);
 near.preview=true;
 t.start(near,near.mesh,box,list,false);
 assert.equal(state.parent,outer);assert.equal(state.prior,null);
 outer.mesh.visible=false;t.update(250);
 assert.equal(t.stats.active,0);assert.equal(state.parent,null);
});

test('a missing preview uses its z15 crop and a stationary repair preserves the rest of the ring',async()=>{
 const parent={width:256,height:256},calls=[];
 await parentImagery({drawImage(...args){calls.push(args);}},async(...args)=>{
  assert.deepEqual(args,[15,13,8]);return parent;
 },18,107,65,192,64,64,3);
 assert.deepEqual(calls,[[parent,96,32,32,32,192,64,64,64]]);
 const list=rings(),near=list[0],t=createTerrainTransitions();
 for(const r of list)Object.assign(r,{mesh:mesh(),bounds:box});
 near.fallbackTiles=1;
 t.start(near,near.mesh,{...box},list,false);
 assert.equal(t.stats.active,0);
 t.start(near,near.mesh,{...box,minX:22,maxX:120},list,false);
 assert.equal(t.stats.active,1);
 assert.equal(near.mesh.material.userData.terrainBlend.prior,box);
});

test('camera replay is inspector-only and repeats world coordinates without a flight model',()=>{
 const canvas={},camera=new InspectionFrame(),plane=new InspectionFrame(),position=plane.position.clone();
 assert.equal(createViewTrack(canvas,'replay',false),null);
 const record=createViewTrack(canvas,'record',false);
 canvas.flightViewTrack.start();
 for(let i=0;i<3;i++){
  plane.position.set(i,100,3);camera.position.set(i+2,101,3);Quaternion.RotationYawPitchRollToRef(i,0,0,plane.quaternion);
  record.apply(plane,camera,position);
 }
 const poses=canvas.flightViewTrack.stop();
 record.dispose();
 const replay=createViewTrack(canvas,'replay',true);
 assert.throws(()=>canvas.flightViewTrack.load([[1,2]]));
 canvas.flightViewTrack.load(poses);canvas.flightViewTrack.play();
 for(let i=0;i<3;i++){
  replay.apply(plane,camera,position);
  assert.equal(plane.position.x,i);assert.equal(position.x,i);assert.equal(camera.position.x,i+2);
 }
 assert.equal(canvas.flightViewTrack.playing,false);
 replay.dispose();assert.equal(canvas.flightViewTrack,undefined);
});
