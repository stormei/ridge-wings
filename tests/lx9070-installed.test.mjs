import test from 'node:test';
import assert from 'node:assert/strict';
import {LX9070} from '../src/flight/instruments/lx/9070/device.js';
import {mePolar} from '../src/flight/instruments/lx/9070/me-polar.mjs';
import {nearby} from '../src/flight/instruments/lx/9070/region.mjs';

const device=onMacCready=>new LX9070({polar:mePolar,mass:495,onMacCready});
const origin={icao:'ENLB',lat:62.235,lon:8.245278,elevationM:583};
const frame={origin,tick:100,fix:3,airborne:true,x:2160,z:-1200,altitudeM:1396,
 east:-18,north:-10,windEast:0,windNorth:0,height:()=>583,macCready:1};
function press(d,...keys){for(const key of keys)d.action(typeof key==='number'?'key'+key:key)}

test('Me cold scene can draw its first sample before coordinates arrive',()=>{
 const d=device();
 d.update({airportCode:'ENLB',tick:0});
 assert.equal(d.nav.fix,0);
 assert.equal(d.course.legs.length,0);
 d.update(frame);
 assert.equal(d.target.id,'ENLB');
 assert.equal(d.course.legs.length,3);
 assert.equal(d.config.sectors.length,101);
 assert.equal(nearby(d.nav,20000,d.config.sectors).length,0);
 d.config.solve(d);
 assert.equal(d.config.solution.cas,156);
 assert.ok(Math.abs(d.config.solution.arrival-1345.1)<.1);
});

test('Scored task follows the host index until explicitly edited without changing the host',()=>{
 const d=device(),hostTask={name:'Test',points:[
  {name:'A',x:2500,z:1000,radius:300},{name:'B',x:0,z:0,radius:400}
 ]};
 const original=structuredClone(hostTask);
 d.update({...frame,hostTask,hostIndex:0});
 press(d,'mode','mode');
 assert.equal(d.target.name,'A');
 d.update({...frame,hostTask,hostIndex:1,tick:101});
 assert.equal(d.target.name,'B');
 assert.equal(d.course.events.length,1);
 press(d,8,8,4,5,4,4,7);
 d.update({...frame,hostTask,hostIndex:1,tick:102});
 assert.equal(d.course.index,0);
 assert.equal(d.target.name,'B');
 assert.equal(d.config.followHost,false);
 assert.deepEqual(hostTask,original);
 d.reset();d.update({...frame,hostTask,hostIndex:0});
 assert.equal(d.config.followHost,true);
 assert.equal(d.course.legs[0].name,'A');
});

test('MC commits once, power-off blocks input and controls are per aircraft',()=>{
 const values=[],a=device(v=>values.push(v)),b=device();
 a.update(frame);b.update(frame);
 press(a,7,7,'page',5);
 assert.deepEqual(values,[1.1]);assert.equal(b.mc,1);
 press(a,'zoom');assert.equal(a.config.auto,false);assert.equal(b.config.auto,true);
 a.powered=false;press(a,'mode');assert.equal(a.stage,'off');assert.equal(a.mode,0);
 a.powered=true;press(a,4);a.update({...frame,tick:1301});
 assert.equal(a.stage,'run');
});

test('A second origin uses local terrain and reprojects the Norwegian snapshot',()=>{
 const d=device();
 d.update({...frame,origin:{icao:'ENML',lat:62.745,lon:7.26,elevationM:3},x:0,z:0});
 assert.equal(d.config.bjorli,false);
 assert.equal(d.course.legs.length,0);
 assert.equal(d.target.id,'ENML');
 assert.equal(nearby(d.nav,20000,d.config.sectors)[0].a.name,'Molde TIZ');
});

import {terrainNotice} from '../src/flight/instruments/lx/9070/chart.mjs';
test('Wide Bjorli chart edges do not trigger aircraft or route warnings',()=>{
 const height=(x,z)=>Math.max(Math.abs(x),Math.abs(z))<=8000?583:null;
 const d=device();
 d.update({...frame,height});
 d.config.solve(d);
 assert.equal(height(10000,0),null); // 20 km map extends beyond the atlas
 assert.equal(terrainNotice(height,d.frame,d.config.solution),'');
 assert.equal(terrainNotice(height,{x:8001,z:0},null),'NO TERRAIN AT AIRCRAFT');
 const missing=(x,z)=>x>500&&x<600?null:height(x,z);
 d.update({...frame,tick:150,height:missing});
 d.config.solve(d);
 assert.equal(d.config.solution.status,'Coverage gap');
 assert.equal(terrainNotice(missing,d.frame,d.config.solution),'ROUTE TERRAIN INCOMPLETE');
});
