import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readIgc,reconstructedAir,calibrate} from '../src/flight/igc-replica.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
const airport={lat:61.545441,lon:10.061588,elevationM:174};
const frame=createLocalFrame(airport);
function fixture(){
 const pad=(x,n)=>String(Math.round(x)).padStart(n,'0');
 const coord=(x,n)=>pad(Math.floor(x),n)+pad(x%1*60000,5);
 const lines=['HFDTEDATE:240526,1','HFGTYGLIDERTYPE:ASG 29E 18m'];
 for(let i=0;i<=600;i++){
  const a=i*Math.PI/15;
  const {lat,lon}=frame.toGeographic(150*Math.sin(a)+4*i,150*Math.cos(a)-2*i);
  const t=86300+i;
  lines.push('B'+pad(Math.floor(t/3600)%24,2)+pad(Math.floor(t/60)%60,2)+pad(t%60,2)+
   coord(lat,2)+'N'+coord(lon,3)+'EA'+pad(150+2*i,5)+pad(190+2*i,5));
 }
 return lines.join('\r\n');
}
test('valid fixes cross midnight, stay within local frame and interpolate',()=>{
 const r=readIgc(fixture(),airport);
 assert.equal(r.duration,600);assert.equal(r.type,'ASG 29E 18m');assert.equal(r.day,'2026-05-24');
 assert.ok(Math.abs(r.at(120).x-480)<1);assert.equal(r.at(120.5).vs,2);
 assert.equal(r.at(-2).t,0);assert.equal(r.at(999).t,600);
 assert.throws(()=>readIgc('',airport));
 assert.throws(()=>readIgc(fixture().replaceAll('EA','EV'),airport));
 assert.throws(()=>readIgc(fixture(),{...airport,lon:4}));
});
test('orbit estimates recover drift, height gain and radius while replay lift stays local',()=>{
 const r=readIgc(fixture(),airport),c=r.cores[3];
 assert.ok(Math.abs(c.east-4)<.25&&Math.abs(c.south+2)<.25);
 assert.ok(Math.abs(c.radius-150)<6);
 assert.equal(c.climb,2);
 assert.ok(reconstructedAir([c],c.t,r.fix(c.t))>2);
 assert.equal(reconstructedAir([c],c.t+300,c),0);
 assert.equal(reconstructedAir([c],c.t,{...c,y:c.y+1000}),0);
});
test('validation circles cannot train the multiplier',()=>{
 const r=readIgc(fixture(),airport);
 const fit=calibrate(r,()=>({up:2.4,thermal:2}));
 assert.ok(fit.rows.length>=5);assert.ok(Math.abs(fit.gain-1.2)<.001);
 assert.ok(fit.after<.001&&fit.before>.39);
 const changed=calibrate(r,(p,t)=>({up:t>fit.rows[fit.split].t-42?4:2.4,thermal:2}));
 assert.equal(changed.gain,fit.gain);assert.ok(changed.after>fit.after);
 assert.equal(calibrate({cores:[]},()=>{}).before,null);
});

import {contestWind} from '../src/flight/frya-contest.js';
import {fryaWind} from '../src/atmosphere/frya-day.js';
test('Frya station correction preserves wind residuals and leaves the upper layer alone',()=>{
 const at=frame.toLocal(61.65,10.1167),speed=8*.514444;
 const local=fryaWind(at.x,at.z,10,speed,293);
 const air={agl:10,east:local.x+1,north:-local.z-1,up:3};
 const corrected=contestWind(airport)(at,air,speed,293);
 assert.ok(Math.abs(corrected.east-1-3.1*Math.sin(38*Math.PI/180))<.01);
 assert.ok(Math.abs(corrected.north+1+3.1*Math.cos(38*Math.PI/180))<.01);
 assert.equal(corrected.up,3);
 air.agl=710;
 assert.equal(contestWind(airport)(at,air,speed,293),air);
});
