// Real Piper run-up recording; see public/audio/ATTRIBUTION.md.
// Reference RPM is playback calibration, not measured source-engine telemetry.
export const ENGINE_RECORDING='/audio/piper-engine-614788.mp3';
export function engineSoundState({rpm=0,power=0,cockpit=false,active=false,volume=1}){
 rpm=Math.max(0,Number.isFinite(rpm)?rpm:0);
 const load=Math.max(0,Math.min(1,(rpm-1100)/1300*.7+Math.max(0,Math.min(1,power))*.3));
 return {rate:Math.max(.35,Math.min(1.7,rpm/2200)),idle:Math.cos(load*Math.PI/2),run:Math.sin(load*Math.PI/2),
  gain:active&&rpm>150?Math.min(1,(rpm-150)/450)*Math.max(0,Math.min(1,volume))*(cockpit?.29:.42):0,
  cutoff:cockpit?1500:6500};
}
export function makeEngineLoop(context,recording,start,duration){
 const sr=recording.sampleRate,n=Math.floor(duration*sr),fade=Math.floor(.16*sr),offset=Math.floor(start*sr);
 if(offset+n+fade>recording.length)throw new Error('Engine recording is shorter than expected');
 const result=context.createBuffer(1,n,sr),out=result.getChannelData(0);
 const channels=Array.from({length:recording.numberOfChannels},(_,i)=>recording.getChannelData(i));
 for(let i=0;i<n;i++){
  let value=0;
  for(const ch of channels){
   // Blend the preceding tail into the head for a continuous loop boundary.
   const t=Math.min(1,i/fade),w=t*t*(3-2*t);
   value+=(i<fade?ch[offset+n+i]*(1-w)+ch[offset+i]*w:ch[offset+i])/channels.length;
  }
  out[i]=value;
 }
 let energy=0,peak=0;for(const value of out){energy+=value*value;peak=Math.max(peak,Math.abs(value));}
 const scale=Math.min(5,.95/Math.max(.001,peak),.18/Math.max(.001,Math.sqrt(energy/n)));
 for(let i=0;i<n;i++)out[i]*=scale;
 return result;
}
export function createPistonAudio(context,{sourceUrl=ENGINE_RECORDING,sections=[[38,8],[16,5]],referenceRpm=2200}={}){
 const filter=context.createBiquadFilter(),highpass=context.createBiquadFilter(),gain=context.createGain();
 highpass.type='highpass';highpass.frequency.value=35;
 filter.type='lowpass';filter.Q.value=.65;gain.gain.value=0;
 highpass.connect(filter).connect(gain).connect(context.destination);
 const voices=[],abort=new AbortController();let disposed=false;
 const status={state:'loading',source:sourceUrl};
 const ready=fetch(sourceUrl,{signal:abort.signal}).then(r=>{if(!r.ok)throw new Error(`Engine audio HTTP ${r.status}`);return r.arrayBuffer();})
 .then(b=>context.decodeAudioData(b)).then(recording=>{
  if(disposed)return;
  // Two steady sections; do not loop the whole recorded run-up sequence.
  for(const [start,duration] of sections){
   const source=context.createBufferSource(),level=context.createGain();
   source.buffer=makeEngineLoop(context,recording,start,duration);source.loop=true;level.gain.value=0;
   source.connect(level).connect(highpass);source.start();voices.push({source,level});
  }
  status.state='ready';
 }).catch(error=>{if(!disposed){status.state='error';console.warn('Engine recording could not load',error);}});
 return {ready,status,update(options){
  if(disposed)return;const s=engineSoundState(options),now=context.currentTime;
  s.rate=Math.max(.35,Math.min(1.7,options.rpm/referenceRpm));
  voices.forEach(({source,level},i)=>{source.playbackRate.setTargetAtTime(s.rate,now,.12);level.gain.setTargetAtTime(voices.length===1?1:i?s.run:s.idle,now,.1);});
  filter.frequency.setTargetAtTime(s.cutoff,now,.16);gain.gain.setTargetAtTime(s.gain,now,.08);
  status.rpm=options.rpm;status.playbackRate=s.rate;status.gain=s.gain;
 },mute(){gain.gain.setTargetAtTime(0,context.currentTime,.025);},dispose(){
  if(disposed)return;disposed=true;abort.abort();for(const {source,level} of voices){source.stop();source.disconnect();level.disconnect();}
  highpass.disconnect();filter.disconnect();gain.disconnect();
 }};
}
