import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {DISCUS2C,DISCUS2C_CG_OFFSET,syncDiscus2cFlight,commandDiscus2c,bindDiscus2cInteraction} from '../src/aircraft/discus/discus2c-aircraft.js';
import {CockpitState} from '../aircraft/discus2c-rebuild/cockpit-state.js';
test('flight telemetry drives instruments without synthetic bench motion',()=>{const m=new CockpitState();m.state.master=false;m.state.radioActive=125.1;m.state.qnh=1020;syncDiscus2cFlight(m,{speedKts:60,altitudeM:2000,varioMps:2.1,headingDeg:370,bankRad:Math.PI/6,pitchRad:.1,aileron:.4,elevator:.3,rudder:-.2,gear:0,airbrake:.5,canopy:1,trim:.2,macCready:2,x:123,z:-456});assert.ok(Math.abs(m.state.speed-111.12)<1e-9);assert.equal(m.state.altitude,2000);assert.equal(m.state.heading,10);assert.equal(m.state.running,false);assert.equal(m.state.elevator,-.3);assert.equal(m.state.master,false);assert.equal(m.state.radioActive,125.1);assert.equal(m.state.qnh,1020);assert.equal(m.state.north,456);assert.equal(m.animations().Gear_Front,0);assert.equal(m.animations().Canopy_Anim,1);const alt=m.state.altitude;m.tick(.1);assert.equal(m.state.altitude,alt);});
test('local import retains its measured scale and explicit preview dynamics label',()=>{assert.equal(DISCUS2C.wingspanM,17.8108);assert.equal(DISCUS2C_CG_OFFSET,.649224);assert.match(DISCUS2C.intro,/LS8 PREVIEW/);assert.equal(DISCUS2C.preserveAuthoredNormals,true);});
test('private Discus import has a flight preset and stays outside public launch routes',()=>{
 const boot=fs.readFileSync('src/app/bootstrap.js','utf8'),game=fs.readFileSync('src/app/game.js','utf8');
 assert.match(boot,/const aircraft=new Set\(\[/);
 assert.doesNotMatch(boot,/const aircraft=new Set\(\[[^\]]*'discus2c'/);
 assert.doesNotMatch(fs.readFileSync('index.html','utf8'),/data-aircraft="discus2c"/);
 assert.match(game,/discus2c:\{\.\.\.ls8Preview,\.\.\.DISCUS2C\}/);
 assert.match(game,/loadDiscus2c\(renderer.scene,/);
});
test('cockpit listener disposal removes capture handlers with matching options',()=>{
 const active=new Map();
 const canvas={
  addEventListener(type,handler,options){
   assert.equal(options.capture,true);
   assert.equal(options.passive,false);
   assert.ok(!active.has(type),`Duplicate handler for ${type}`);
   active.set(type,handler);
  },
  removeEventListener(type,handler,capture){
   assert.equal(capture,true);
   assert.equal(active.get(type),handler,type);
   assert.ok(active.delete(type),type);
  }
 };
 const cleanup=bindDiscus2cInteraction(canvas,{});
 assert.deepEqual(new Set(active.keys()),new Set([
  'pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','pointerleave','wheel'
 ]));
 cleanup();
 assert.equal(active.size,0);
});

test('gear and airbrake commands reverse immediately while mechanisms are still travelling',()=>{const m=new CockpitState(),commands=[];syncDiscus2cFlight(m,{gear:.8,gearCommand:1,airbrake:.3,airbrakeCommand:0});const notify=({id,state})=>commands.push([id,id==='gear'?state.gear:state.spoilers]);commandDiscus2c(m,'gear','click',1,notify);commandDiscus2c(m,'gear','click',1,notify);commandDiscus2c(m,'spoilers','click',1,notify);commandDiscus2c(m,'spoilers','click',1,notify);assert.deepEqual(commands,[['gear',0],['gear',1],['spoilers',1],['spoilers',0]]);});
