import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {propellerState,createPropellerVisual} from '../src/aircraft/powered/propeller-visual.js';
import {engineSoundState,makeEngineLoop,createPistonAudio} from '../src/audio/piston-audio.js';

test('propeller blur transitions continuously with measured RPM',()=>{
 assert.equal(propellerState(0).blend,0);
 assert.equal(propellerState(2400).disk,1);
 assert.ok(Math.abs(propellerState(699).blend-propellerState(701).blend)<.01);
 assert.ok(propellerState(400).sweep<propellerState(800).sweep);
 const part=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
 const pivot=new THREE.Group();pivot.add(part);
 const visual=createPropellerVisual([part],pivot,new THREE.Vector3(0,0,1));
 visual.update(550);assert.ok(part.material.opacity>0&&part.material.opacity<1);
 visual.update(2400);assert.equal(part.visible,false);assert.equal(visual.mesh.visible,true);
 visual.update(0);assert.equal(part.visible,true);assert.equal(part.material.opacity,1);assert.equal(part.material.depthWrite,true);assert.equal(visual.mesh.visible,false);
});
test('spinner remains solid at flight RPM',()=>{
 const spinner=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());spinner.userData.sourceName='propeller_0_p18';
 const blade=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());blade.userData.sourceName='propeller_1_p18';
 const pivot=new THREE.Group();pivot.add(spinner,blade);
 createPropellerVisual([spinner,blade],pivot,new THREE.Vector3(0,0,1)).update(2400);
 assert.equal(spinner.visible,true);assert.equal(spinner.material.opacity,1);assert.equal(blade.visible,false);
});
test('engine pitch, load, cabin filter and pause respond independently',()=>{
 const low=engineSoundState({rpm:1100,power:.2,active:true});
 const high=engineSoundState({rpm:2200,power:1,active:true});
 assert.equal(high.rate/low.rate,2);assert.ok(high.run>low.run);
 assert.ok(Math.abs(high.idle**2+high.run**2-1)<1e-8);
 assert.equal(engineSoundState({rpm:0,active:true}).gain,0);
 assert.equal(engineSoundState({rpm:2200,active:false}).gain,0);
 assert.equal(engineSoundState({rpm:2200,active:true,volume:0}).gain,0);
 assert.ok(engineSoundState({rpm:2200,cockpit:true}).cutoff<high.cutoff);
});
test('recording loop crossfade joins the actual tail rather than fading to silence',()=>{
 const data=Float32Array.from({length:5000},(_,i)=>.1*Math.sin(i*.013));
 const context={createBuffer:(_,n)=>{const out=new Float32Array(n);return {getChannelData:()=>out};}};
 const recording={sampleRate:1000,length:data.length,numberOfChannels:1,getChannelData:()=>data};
 const loop=makeEngineLoop(context,recording,1,2).getChannelData(0);
 assert.ok(Math.abs(loop[0]-loop.at(-1))<.01);
 assert.throws(()=>makeEngineLoop(context,recording,4,2));
});
test('sampled engine loads, updates, mutes and disposes sources',async t=>{
 const sources=[],gains=[];
 const param=()=>({value:0,setTargetAtTime(v){this.value=v;}});
 const node=()=>({connect(){return this;},disconnect(){}});
 const data=new Float32Array(9000).fill(.1);
 const context={currentTime:0,destination:{},
  createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),
  createGain:()=>{const g={...node(),gain:param()};gains.push(g);return g;},
  createBufferSource:()=>{const s={...node(),playbackRate:param(),start(){this.started=true;},stop(){this.stopped=true;}};sources.push(s);return s;},
  createBuffer:(_,n)=>{const out=new Float32Array(n);return {getChannelData:()=>out};},
  decodeAudioData:async()=>({sampleRate:100,length:9000,numberOfChannels:1,getChannelData:()=>data})};
 t.mock.method(globalThis,'fetch',async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}));
 const audio=createPistonAudio(context);await audio.ready;
 assert.equal(audio.status.state,'ready');assert.equal(sources.length,2);
 audio.update({rpm:2200,power:1,active:true,volume:.5});
 assert.equal(sources[0].playbackRate.value,1);assert.ok(gains[0].gain.value>0);
 audio.mute();assert.equal(gains[0].gain.value,0);
 audio.dispose();assert.ok(sources.every(s=>s.stopped));
});
