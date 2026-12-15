export const RADIO_RECORDING='/audio/airband-chatter-243069.mp3';
// Recorded ambience, not live ATC or simulated companion telemetry.
export function createRadioChatter({random=Math.random,fetchAudio=globalThis.fetch,onStatus=()=>{}}={}){
 let context=null,buffer=null,loading=null,source=null,gain=null,filter=null;
 let unlocked=false,disposed=false,active=false,due=null,volume=.45;
 const cancel=()=>{if(source){source.onended=null;source.stop();source.disconnect();source=null}};
 const status=value=>{if(!disposed)onStatus(value)};
 return {
   attach(audioContext){
     if(disposed||context)return loading;context=audioContext;
     gain=context.createGain();gain.gain.value=0;
     // Already contains real airband filtering/static: do not add more noise.
     filter=context.createBiquadFilter();filter.type='highpass';filter.frequency.value=180;filter.Q.value=.5;
     filter.channelCount=1;filter.channelCountMode='explicit';
     filter.connect(gain).connect(context.destination);status('loading');
     loading=(async()=>{try{
       const response=await fetchAudio(RADIO_RECORDING);if(!response.ok)throw new Error('Radio recording unavailable');
       const decoded=await context.decodeAudioData(await response.arrayBuffer());
       if(disposed)return;buffer=decoded;status('ready');
     }catch{status('unavailable')}})();return loading;
   },
   unlock(){unlocked=true},
   setVolume(value){volume=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;if(!volume){cancel();active=false;due=null}if(gain){gain.gain.cancelScheduledValues(context.currentTime);gain.gain.setTargetAtTime(volume*.55,context.currentTime,.08)}},
   mute(){active=false;due=null;cancel();if(gain)gain.gain.setValueAtTime(0,context.currentTime)},
   update({active:enabled,cockpit,hidden=false,time}){
     const allowed=unlocked&&!disposed&&enabled&&cockpit&&!hidden&&volume>0&&buffer&&context?.state==='running';
     if(!allowed){active=false;due=null;cancel();return}
     if(!active){active=true;due=time+8}
     if(source||time<due)return;
     source=context.createBufferSource();source.buffer=buffer;source.connect(filter);
     const now=context.currentTime,duration=buffer.duration;
     gain.gain.cancelScheduledValues(now);gain.gain.setValueAtTime(0,now);
     gain.gain.linearRampToValueAtTime(volume*.55,now+.15);
     gain.gain.setValueAtTime(volume*.55,now+Math.max(.15,duration-.2));
     gain.gain.linearRampToValueAtTime(0,now+duration);
     const playing=source;playing.onended=()=>{playing.disconnect();if(source===playing)source=null};
     due=time+duration+35+random()*30;source.start();status('playing');
   },
   dispose(){if(disposed)return;disposed=true;cancel();gain?.disconnect();filter?.disconnect();buffer=null}
 };
}
