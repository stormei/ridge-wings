import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleBase,visualPilot,clearsDiversion} from '../scripts/m51-cockpit-pilot.mjs';

const scan={altitude:1400,base:1750,fov:58,pitch:.45,heading:0,windFrom:0,windMps:0};
function sky(brightness=225,shade=90,halfWidth=90){
 const out=new Uint8Array(800*500*3);
 for(let y=0;y<500;y++)for(let x=0;x<800;x++){
  const r=y<230?brightness:shade;
  out.set(y<280&&Math.abs(x-400)<halfWidth?[r,r,r]:[75,145,220],(y*800+x)*3);
 }
 return {out,width:800,height:500,channels:3};
}

test('cockpit pilot requires a bright crown, shadow and broad underside',()=>{
 assert.equal(visibleBase(sky(120),scan),undefined);
 assert.equal(visibleBase(sky(225,165),scan),undefined);
 assert.equal(visibleBase(sky(225,90,12),scan),undefined);
 assert.equal(visibleBase(sky(),{...scan,altitude:1700}),undefined);
 const north=visibleBase(sky(),scan);
 const east=visibleBase(sky(),{...scan,heading:Math.PI/2});
 assert.ok(Math.abs(north.east)<10&&north.south< -600);
 assert.ok(Math.abs(north.south+east.east)<1e-6);
});

test('only an accepted RGB target initiates circling and height loss cancels it',()=>{
 const goal={route:[[0,-1000]],leg:0,turns:[],cas:68,base:1750};
 const get=k=>({'velocities/v-north-fps':100,'velocities/vc-kts':68,'velocities/vt-fps':115}[k]??0);
 const steer=(time,y)=>{
  const stick={};
  visualPilot(goal,{x:0,y,z:0},get,stick,{alphaDeg:4,gammaDeg:-1},time);
  return stick;
 };
 assert.equal(steer(1,1400).aileron,0);
 goal.aim={x:140,z:0,time:1};
 assert.ok(steer(2,1400).aileron>0);
 steer(20,1377);
 assert.equal(goal.aim,null);
 assert.equal(goal.turns[0].gain,-23);
 assert.equal(goal.until,110);
});

test('a ridge near the orbit or unknown terrain blocks a visual diversion',()=>{
 const allow=ground=>clearsDiversion({x:0,z:0,altitude:900},{east:1000,south:0},[2000,0],ground,583);
 assert.ok(allow(()=>500));
 assert.ok(!allow(()=>null));
 assert.ok(!allow((x,z)=>x===1000&&z===300?1100:500));
 assert.ok(!allow((x,z)=>x===1800?1300:500));
});

test('rejects a shaded edge against a bright overlapping cloud without clear sky',()=>{
 const pixels=sky();
 for(let y=280;y<500;y++)for(let x=0;x<800;x++)pixels.out.set([215,220,230],(y*800+x)*3);
 assert.equal(visibleBase(pixels,scan),undefined);
});

test('diffuse bases still need visible contrast against a bright crown',()=>{
 assert.ok(visibleBase(sky(225,138),scan));
 assert.equal(visibleBase(sky(198,142),scan),undefined);
});

test('M62 rejects bases too close after drift and uses only the briefing wind for the projection',()=>{
 const pixels=sky(),pose={...scan,windFrom:Math.PI,windMps:4,closeEntry:true};
 const noWind=visibleBase(pixels,{...pose,windMps:0});
 assert.ok(noWind.south< -600);
 assert.equal(visibleBase(pixels,pose),undefined);
 const corrected=visibleBase(pixels,{...pose,windMps:2});
 assert.ok(corrected.lean>350*2/3);
 assert.ok(Math.hypot(corrected.east,corrected.south)>350);
 assert.ok(Math.abs(corrected.south+corrected.lean*Math.cos(corrected.direction)-noWind.south)<1e-5);
});

test('M62 enters nearer its visual fix and still breaks off at the height loss limit',()=>{
 const goal={route:[[0,-1000]],leg:0,turns:[],cas:68,base:1750,closeEntry:true,aim:{x:0,z:-175,time:0}};
 const get=k=>({'velocities/v-north-fps':110,'velocities/vc-kts':68,'velocities/vt-fps':110}[k]??0);
 const steer=(time,z,y)=>visualPilot(goal,{x:0,y,z},get,{},{alphaDeg:4,gammaDeg:-1},time);
 steer(1,0,1400);
 assert.equal(goal.aim.turn,undefined);
 steer(3,-65,1400);
 assert.equal(goal.aim.turn.time,3);
 steer(12,-315,1377);
 assert.equal(goal.aim,null);
 assert.equal(goal.turns[0].gain,-23);
 assert.equal(goal.turns[0].energyGain,-23);
});

test('an energy increase can advance roll-in only on a previously accepted approach',()=>{
 for(const gain of [-3,3]){
  const goal={route:[[0,-1000]],leg:0,turns:[],cas:68,base:1750,closeEntry:true,aim:{x:0,z:-400,time:0}};
  const get=k=>({'velocities/v-north-fps':110,'velocities/vc-kts':68,'velocities/vt-fps':110}[k]??0);
  const steer=(time,z,y)=>visualPilot(goal,{x:0,y,z},get,{},{alphaDeg:4,gammaDeg:-1},time);
  steer(0,0,1400);
  steer(3,-100,1400+gain);
  assert.equal(Boolean(goal.aim.turn),gain>0);
 }
});

test('M65 can still evaluate a visible shelf on a low glide without bypassing the image check',()=>{
 const pose={...scan,altitude:300,pitch:.82,windMps:9*.514444,closeEntry:true};
 assert.equal(visibleBase(sky(),pose),undefined);
 assert.ok(visibleBase(sky(),{...pose,independentErrors:true}));
 assert.equal(visibleBase(sky(120),{...pose,independentErrors:true}),undefined);
});
