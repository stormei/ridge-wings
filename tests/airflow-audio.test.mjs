import test from 'node:test';
import assert from 'node:assert/strict';
import {airflowProfile,createAirflowAudio,createPressureNoise,createLoadRumble} from '../src/audio/airflow-audio.js';
test('external follow view suppresses pilot wind audio without changing cockpit volume',()=>{
 for(const airspeedKts of [0,50,100,180]){
  assert.equal(airflowProfile({airspeedKts,cockpit:false,airbrake:1,alphaDeg:16,loadRumble:1}).master,0);
  assert.equal(airflowProfile({airspeedKts,cockpit:true,volume:.55}).master,.55);
 }
});
test('pressure bed is bounded, audible, irregular and smoothly looping',()=>{
 const rate=8000,data=createPressureNoise(rate),rms=a=>Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length);
 assert.ok(rms(data)>.12&&rms(data)<.23);
 assert.ok(data.every(v=>Number.isFinite(v)&&Math.abs(v)<=.951));
 assert.ok(Math.abs(data[0]-data.at(-1))<.12);
 const windows=[];for(let i=0;i<20;i++)windows.push(rms(data.subarray(i*rate/2,(i+1)*rate/2)));
 assert.ok(Math.max(...windows)/Math.min(...windows)>1.15);
 let difference=0;for(let i=1;i<data.length;i++)difference+=(data[i]-data[i-1])**2;
 assert.ok(Math.sqrt(difference/data.length)<rms(data)*.6,'energy is concentrated below hiss frequencies');
});
test('load-change rumble swells then settles even during a steady turn',()=>{
 const response=createLoadRumble();for(let i=0;i<120;i++)assert.equal(response.update(1,1/60),0);
 let peak=0;for(let i=0;i<30;i++)peak=Math.max(peak,response.update(1.8,1/60));assert.ok(peak>.5);
 for(let i=0;i<600;i++)response.update(1.8,1/60);
 assert.ok(response.update(1.8,1/60)<.001);response.reset();assert.equal(response.update(1,1/60),0);
});
test('pressure rumble follows airflow and is stronger inside the enclosure',()=>{
 const normal=airflowProfile({airspeedKts:50});
 assert.equal(airflowProfile({airspeedKts:0,loadRumble:1}).pressure,0);
 assert.ok(normal.pressure>airflowProfile({airspeedKts:50,cockpit:false}).pressure);
 assert.ok(airflowProfile({airspeedKts:50,loadRumble:1}).pressure>normal.pressure);
 assert.equal(airflowProfile({airspeedKts:50,rumbleMix:0}).pressure,0);
});
test('airflow follows airspeed, not steady weather wind or groundspeed',()=>{
 const slow=airflowProfile({airspeedKts:40}),fast=airflowProfile({airspeedKts:90});
 assert.ok(fast.airflow>slow.airflow);assert.ok(fast.cutoff>slow.cutoff);
 assert.deepEqual(slow,airflowProfile({airspeedKts:40,windKts:50,groundspeedKts:90}));
 assert.equal(airflowProfile({airspeedKts:0,airbrake:1}).airflow,0);
 assert.equal(airflowProfile({airspeedKts:0,airbrake:1}).brake,0);
});
test('brakes, stall buffet, sideslip and cockpit filtering respond independently',()=>{
 const normal=airflowProfile({airspeedKts:50});
 assert.equal(normal.brake,0);assert.equal(normal.buffet,0);
 assert.ok(airflowProfile({airspeedKts:50,airbrake:1}).brake>0);
 assert.ok(airflowProfile({airspeedKts:40,alphaDeg:15}).buffet>0);
 assert.ok(airflowProfile({airspeedKts:50,betaDeg:10}).airflow>normal.airflow);
 assert.ok(airflowProfile({airspeedKts:50,cockpit:false}).cutoff>normal.cutoff);
 assert.equal(airflowProfile({active:false}).master,0);assert.equal(airflowProfile({volume:0}).master,0);
});
test('invalid telemetry is bounded and graph can mute and dispose safely',()=>{
 for(const value of Object.values(airflowProfile({airspeedKts:Infinity,alphaDeg:NaN,airbrake:Infinity,volume:NaN})))assert.ok(Number.isFinite(value));
 const nodes=[],parameter=()=>({value:0,setTargetAtTime(v){assert.ok(Number.isFinite(v));this.value=v}});
 const node=()=>{const n={gain:parameter(),delayTime:parameter(),frequency:parameter(),Q:parameter(),connect(){return arguments[0]},disconnect(){this.disconnected=true},start(){},stop(){this.stopped=true}};nodes.push(n);return n};
 const ctx={currentTime:0,sampleRate:8000,destination:{},createDelay:node,createGain:node,createBiquadFilter:node,createBufferSource:node,createBuffer:(_,len)=>({getChannelData:()=>new Float32Array(len)})};
 const sound=createAirflowAudio(ctx);sound.update({airspeedKts:60});sound.mute();assert.equal(nodes[0].gain.value,0);sound.dispose();sound.dispose();assert.ok(nodes.every(n=>n.disconnected));
});
test('canopy/vent openings change enclosure, brake spectrum follows speed, and vario ducks only the wind bed',()=>{
 const normal=airflowProfile({airspeedKts:60}),open=airflowProfile({airspeedKts:60,canopyOpen:1}),vent=airflowProfile({airspeedKts:60,ventilation:1});
 assert(open.cutoff>vent.cutoff&&vent.cutoff>normal.cutoff);assert(open.enclosure>normal.enclosure);assert(open.cabin<normal.cabin);
 assert.equal(airflowProfile({airspeedKts:0,canopyOpen:1,ventilation:1}).airflow,0);
 assert(airflowProfile({airspeedKts:90,airbrake:1,dynamicBrakes:true}).brakeFrequency>airflowProfile({airspeedKts:40,airbrake:1,dynamicBrakes:true}).brakeFrequency);
 const tone=airflowProfile({airspeedKts:60,varioSignal:1});assert(tone.airflow<normal.airflow);assert.equal(tone.pressure,normal.pressure);assert.equal(tone.master,normal.master);
});
