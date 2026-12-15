export const GUIDE_LINE='Hold a gentle left turn. Let’s stay in this lift.';
export function createLiftCue(){
 let sustained=0,used=false;
 return {reset(){sustained=0;used=false;},update({eligible,climb,thermal,bank,dt}){
  sustained=eligible&&climb>.5&&thermal>.7&&bank<-.12&&bank>-.65?sustained+Math.max(0,Math.min(.1,dt)):0;
  if(!used&&sustained>=4){used=true;return true;}return false;
 }};
}
export function createRadioGuide({onSubtitle=()=>{},onStatus=()=>{}}={}){
 let context,buffer,source,high,low,compressor,gain,disposed=false,volume=.7;const cue=createLiftCue();
 const stop=()=>{if(source){source.onended=null;source.stop();source.disconnect();source=null;onSubtitle('');}};
 return {get speaking(){return !!source;},attach(ctx){
  if(context||disposed)return;context=ctx;
  high=ctx.createBiquadFilter();high.type='highpass';high.frequency.value=320;
  low=ctx.createBiquadFilter();low.type='lowpass';low.frequency.value=3100;
  compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-24;compressor.ratio.value=3;compressor.attack.value=.004;compressor.release.value=.12;
  gain=ctx.createGain();gain.gain.value=volume;
  high.connect(low).connect(compressor).connect(gain).connect(ctx.destination);
  onStatus('loading');fetch('/audio/guide-hold-left.wav').then(r=>{if(!r.ok)throw Error('Missing guide recording');return r.arrayBuffer();}).then(b=>ctx.decodeAudioData(b)).then(b=>{if(!disposed){buffer=b;onStatus('ready');}}).catch(()=>{if(!disposed)onStatus('unavailable');});
 },setVolume(v){volume=Math.max(0,Math.min(1,v));if(gain)gain.gain.setTargetAtTime(volume,context.currentTime,.03);if(!volume)stop();},
 reset(){stop();cue.reset();},mute:stop,
 update(state){
  if(disposed)return;
  const eligible=state.active&&state.cockpit&&state.assisted&&!state.powered;
  if(!eligible)stop();
  if(cue.update({...state,eligible:eligible&&!!buffer&&volume>0&&context?.state==='running'})){
   source=context.createBufferSource();source.buffer=buffer;source.connect(high);
   source.onended=()=>{source?.disconnect();source=null;onSubtitle('');};
   source.start();onSubtitle(GUIDE_LINE);onStatus('played');
  }
 },dispose(){disposed=true;stop();high?.disconnect();low?.disconnect();compressor?.disconnect();gain?.disconnect();buffer=null;}};
}
