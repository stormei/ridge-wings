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
