import {GUIDE_CLIPS} from '../flight/first-thermal.js';
// Files already contain the approved radio treatment: do not filter twice.
export function createMissionRadio({onSubtitle=()=>{},onStatus=()=>{}}={}){
 let context,gain,source,volume=.7,disposed=false,current=null,gap=0,loaded=false;
 const buffers=new Map();
 function stop(){if(source){source.onended=null;source.stop();source.disconnect();source=null;}onSubtitle('');}
 return {
  get speaking(){return !!source;},
  attach(ctx){if(context||disposed)return;context=ctx;gain=ctx.createGain();gain.gain.value=volume;gain.connect(ctx.destination);
   Promise.all(Object.entries(GUIDE_CLIPS).map(async([id,[file]])=>{try{const r=await fetch(`/audio/${file}-radio-strong.wav`);if(!r.ok)throw Error(file);const b=await ctx.decodeAudioData(await r.arrayBuffer());if(!disposed)buffers.set(id,b);}catch(e){console.warn('Guide clip unavailable',id,e);}})).then(()=>{if(!disposed){loaded=true;onStatus(buffers.size===11?'ready':'partial');}});
  },
  setVolume(v){volume=Math.max(0,Math.min(1,v));if(gain)gain.gain.setTargetAtTime(volume,context.currentTime,.03);},
  reset(){stop();current=null;gap=0;},mute(){stop();},
  update({active,cockpit,dt,mission}){
   if(disposed)return;
   if(!mission.active){this.reset();return;}
   if(current&&!mission.valid(current)){stop();current=null;}
   if(!active||!cockpit){stop();return;}
   if(source)return;
   gap-=Math.max(0,Math.min(.1,dt));if(gap>0)return;onSubtitle('');
   if(!current)current=mission.takeCue();if(!current)return;
   if(volume&&(!loaded||context?.state!=='running')){onSubtitle(GUIDE_CLIPS[current][1]);return;}
   if(!volume||!buffers.has(current)){
    // Subtitles still work when muted, unavailable or autoplay-blocked.
    onSubtitle(GUIDE_CLIPS[current][1]);gap=5;current=null;return;
   }
   source=context.createBufferSource();source.buffer=buffers.get(current);source.connect(gain);
   onSubtitle(GUIDE_CLIPS[current][1]);source.onended=()=>{source?.disconnect();source=null;current=null;gap=2;onSubtitle('');};source.start();
  },
  dispose(){disposed=true;stop();gain?.disconnect();buffers.clear();}
 };
}
