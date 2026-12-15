import {createAirflowAudio} from './airflow-audio.js';
import {createVarioTone} from '../flight/variometer.js';

// The existing music control mutes all film cues together.
export function createFilmAudio(){
 const tone=createVarioTone();
 let context,airflow,oscillator,toneGain,dropBuffer,nextDrop=0;
 function start(){
  context=new AudioContext();
  airflow=createAirflowAudio(context);
  oscillator=context.createOscillator();oscillator.type='triangle';toneGain=context.createGain();toneGain.gain.value=0;
  oscillator.connect(toneGain).connect(context.destination);oscillator.start();
  dropBuffer=context.createBuffer(1,Math.ceil(context.sampleRate*.032),context.sampleRate);
  const samples=dropBuffer.getChannelData(0);
  for(let i=0;i<samples.length;i++){
   const t=i/context.sampleRate;
   samples[i]=Math.sin(t*6200+2*Math.sin(t*11300))*Math.exp(-160*t);
  }
 }
 return {
  update(shot,aircraft,time,audible){
   const cockpit=shot.name==='arcus-cloud-cockpit'||shot.fjordView==='city'||shot.filmCockpit||shot.weather?.cockpit;
   const rain=shot.rainIntensity??0;
   if(!context&&audible&&cockpit&&typeof AudioContext!=='undefined')start();
   if(!context)return;
   const instruments=aircraft?.instruments;
   const cue=tone.update(instruments?.varioMps??0,context.currentTime,audible&&shot.filmCockpit===true);
   oscillator.frequency.setTargetAtTime(cue.frequency,context.currentTime,.035);
   toneGain.gain.setTargetAtTime(cue.mode==='climb'?cue.gain*.32:0,context.currentTime,.024);
   airflow.update({active:!!(audible&&cockpit),airspeedKts:(instruments?.iasKph??0)/1.852,
    loadFactor:aircraft?.loadFactor??1,volume:.32,rumbleMix:.18,varioSignal:cue.gain/.045});
   if(!audible||rain<=0){nextDrop=0;return;}
   if(time<nextDrop)return;
   const tap=context.createBufferSource(),gain=context.createGain();
   tap.buffer=dropBuffer;tap.playbackRate.value=.75+.4*Math.sin(time*19)**2;
   gain.gain.value=.035+.035*rain;tap.connect(gain).connect(context.destination);
   tap.onended=()=>{tap.disconnect();gain.disconnect();};tap.start();
   nextDrop=time+(.08+.16*Math.sin(time*37)**2)/Math.max(.25,rain);
  },
  silence(){airflow?.mute();if(context)toneGain.gain.setTargetAtTime(0,context.currentTime,.015);},
  dispose(){airflow?.dispose();context?.close().catch(()=>{});}
 };
}
