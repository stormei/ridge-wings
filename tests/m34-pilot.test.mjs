import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightRecorder,replaySample} from '../src/flight/flight-recording.js';
import {trials,trialLink,trialPlan,protocol,reviewPacket} from '../src/flight/pilot-trials.js';
import {field,regionalTerrain} from '../scripts/m28-field.mjs';
import {solarDirection} from '../src/atmosphere/solar-direction.js';
import {conditionInstant} from '../src/atmosphere/soaring-condition-data.js';

test('each pilot link gives an independent fixed ENLB setup with its intended terrain forcing',()=>{
 assert.equal(new Set(trials.map(t=>trialLink(t.id))).size,3);
 for(const t of trials){
  const plan=trialPlan(t),c=plan.weather;
  assert.equal(plan.location,'bjorli');
  assert.equal(plan.aircraft,'as33me');
  assert.equal(plan.realism,'0');
  assert.equal(plan.liveWeather,undefined);
  assert.equal(c['lift-guide-setting'],'off');
  assert.equal(c['atmosphere-model'],t.model);
  const {x,z}=c.dropoff;
  const p={x,z,y:regionalTerrain.atmosphereMsl(x,z)-583+Number(c['dropoff-height-ft'])*.3048};
  const w=field({atmosphere:t.model,windFrom:t.from,windMps:t.knots*.514444,
   cover:Number(c['cloud-cover'])/100,turbulence:t.roughness/100,
   sun:solarDirection(new Date(conditionInstant(c['condition-date'],+c['time-of-day'],'bjorli')),62.235,8.245278)});
  function start(){
   w.setTime(0);w.cloudSources({...p,y:+c['cloud-base']});
   return w.sample(p);
  }
  const a=start();
  assert.ok(a[t.id]>.4,t.id+' '+a[t.id]);
  w.setTime(200);w.sample(p);
  assert.deepEqual(start(),a);
  c.dropoff.x=999;
  assert.equal(trialPlan(t).weather.dropoff.x,t.x);
 }
});

test('trial markers use simulation seconds and stay with the correct report',()=>{
 const rec=createFlightRecorder();
 const sample=()=>({x:0,y:700,z:0,speed:55,ground:20,vs:1,wave:2,teVario:1,bank:22});
 assert.equal(rec.mark(),0);
 rec.start({trial:{protocol,id:'thermal'},markers:[]});
 rec.step(.5,sample);assert.equal(rec.mark(),1);rec.step(.5,sample);
 const flight=rec.finish();
 assert.deepEqual(flight.meta.markers,[.5]);
 assert.equal(rec.mark(),0);
 assert.equal(replaySample(flight.samples,.75).bank,22);
 assert.equal(reviewPacket(flight),null);
 flight.feedback={ratings:{air:4},experience:'',notes:'Løft',at:.5};
 assert.equal(reviewPacket(flight).notes,'Løft');
 assert.equal(reviewPacket(flight).at,.5);
 for(const bad of [null,{}, {...flight,meta:{}},{...flight,feedback:{...flight.feedback,ratings:{air:6}}}]){
  assert.equal(reviewPacket(bad),null);
 }
});
