import {createBufferedMusicLoop} from './buffered-music-loop.js';
import {createPressureNoise} from './airflow-audio.js';
// One media element per showcase; never survives teardown into live flight.
export const SHOWCASE_MUSIC_DURATION=195.0302;
export const SHOWCASE_MUSIC_SRC='/audio/clear-skies-scott-buckley.mp3';
export const SHOWCASE_MUSIC_TITLE='Clear Skies — Scott Buckley';
export const LANDING_MUSIC={src:'/audio/orchestronika-the-flight.mp3',title:'The Flight — Orchestronika',duration:164.24};
export const LANDING_LOOP_MUSIC={...LANDING_MUSIC,src:'/audio/orchestronika-the-flight-loop.mp3?v=2',duration:79.999875};
export function createShowcaseMusic(button, AudioClass=Audio, options={}){
 function media(src){const element=new AudioClass(src);element.loop=options.loop??false;element.preload='auto';return element;}
 let audio;
 if(options.loop&&options.src===LANDING_LOOP_MUSIC.src&&typeof AudioContext!=='undefined'){
  try{audio=createBufferedMusicLoop(options.src,AudioContext);}catch{}
 }
 audio??=media(options.src??SHOWCASE_MUSIC_SRC);
 audio.volume=0;
 function release(){if(audio.dispose)audio.dispose();else{audio.pause();audio.removeAttribute('src');audio.load();}}
 let windContext=null,windGain=null;
 let disposed=false,muted=false,blocked=false,suspended=false,pending=false;
 const label=()=>{
  const action=blocked?'Play music':muted?'Unmute music':'Mute music';
  button.setAttribute('aria-label',action);
  button.setAttribute('aria-pressed',String(muted));
  if(options.icon){
   const detail=blocked?'<path d="m16 8 5 4-5 4Z" fill="currentColor" stroke="none"/>':muted?'<path d="m16 9 5 6m0-6-5 6"/>':'<path d="M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>';
   button.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z"/>'+detail+'</svg>';
   button.title=action;
  }else button.textContent=action;
 };
 async function play(){
  if(disposed||suspended||audio.ended||pending)return;
  pending=true;
  try{await audio.play();if(disposed||suspended)audio.pause();else blocked=false;}
  catch(error){
   if(!disposed&&audio.dispose&&error.name!=='NotAllowedError'&&error.name!=='AbortError'){
    const offset=audio.currentTime;
    release();audio=media(options.src);audio.currentTime=offset;audio.volume=0;audio.muted=muted;
   }else if(!disposed&&error.name!=='AbortError')blocked=true;
  }
  finally{pending=false;if(!disposed){label();if(!blocked&&!suspended&&!audio.ended&&audio.paused)queueMicrotask(play);}}
 }
 button.title=options.title??SHOWCASE_MUSIC_TITLE;
 button.onclick=()=>{if(blocked){blocked=false;muted=false;}else muted=!muted;audio.muted=muted;play();label();};
 label();play();
 return {
  setTrack(src,title){if(audio.dispose){release();audio=media(src);audio.muted=muted;}else{audio.pause();audio.src=src;audio.load();}audio.volume=0;button.title=title;blocked=false;label();if(!suspended)play();},
  setFlybyAirflow(level){
   const gain=muted||blocked||suspended||audio.paused?0:level;
   if(gain>.01&&!windContext&&typeof AudioContext!=='undefined'){
    windContext=new AudioContext();
    const samples=createPressureNoise(windContext.sampleRate,2);
    const buffer=windContext.createBuffer(1,samples.length,windContext.sampleRate);
    buffer.copyToChannel(samples,0);
    const wind=windContext.createBufferSource();wind.buffer=buffer;wind.loop=true;
    windGain=windContext.createGain();windGain.gain.value=0;
    wind.connect(windGain).connect(windContext.destination);wind.start();
   }
   if(windGain)windGain.gain.setTargetAtTime(gain,windContext.currentTime,.06);
  },
  get audible(){return !muted&&!blocked&&!suspended&&!audio.paused;},
  get time(){return audio.currentTime||0;},
  get duration(){return Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:0;},
  get ended(){return !!audio.ended;},
  seek(time){audio.currentTime=Math.max(0,time);audio.volume=0;if(!suspended)play();},
  update(dt,pause){
   if(disposed)return;
   if(pause!==suspended){suspended=pause;if(pause){audio.pause();audio.volume=0;if(windGain)windGain.gain.value=0;}else if(!blocked)play();}
   if(!suspended&&!muted&&!audio.paused)audio.volume=Math.min(.38,audio.volume+Math.max(0,dt)*.095);
  },
  dispose(){disposed=true;windContext?.close().catch(()=>{});release();button.onclick=null;}
 };
}
