// A decoded buffer repeats on the audio clock, including when rendering stalls.
export function createBufferedMusicLoop(src, Context) {
 const context=new Context(), gain=context.createGain(), abort=new AbortController();
 gain.connect(context.destination);
 let buffer=null, loading=null, source=null, offset=0, started=0, generation=0;
 let volume=0, muted=false;
 function position(){return source?(offset+context.currentTime-started)%buffer.duration:offset;}
 function pause(){
  ++generation;
  if(!source)return;
  offset=position();source.stop();source.disconnect();source=null;
 }
 function start(){
  source=context.createBufferSource();source.buffer=buffer;source.loop=true;
  source.connect(gain);offset%=buffer.duration;started=context.currentTime;source.start(started,offset);
 }
 async function unlock(){
  if(context.state==='running')return;
  // Some browsers leave resume() pending until the next user gesture.
  let timer;
  try{await Promise.race([context.resume(),new Promise((_,reject)=>{
   timer=setTimeout(()=>reject(new DOMException('Playback requires a gesture','NotAllowedError')),350);
  })]);}finally{clearTimeout(timer);}
 }
 return {
  get paused(){return !source;},get ended(){return false;},
  get duration(){return buffer?.duration??0;},get currentTime(){return position();},
  set currentTime(value){const playing=!!source;pause();offset=value;if(playing)start();},
  get volume(){return volume;},set volume(value){volume=value;gain.gain.value=muted?0:value;},
  get muted(){return muted;},set muted(value){muted=value;gain.gain.value=value?0:volume;},
  async play(){
   if(source)return;
   const ticket=generation;
   await unlock();
   if(ticket!==generation)return;
   loading??=fetch(src,{signal:abort.signal}).then(response=>{
    if(!response.ok)throw Error('Loop audio unavailable');
    return response.arrayBuffer();
   }).then(bytes=>context.decodeAudioData(bytes));
   buffer=await loading;
   if(ticket===generation&&!source)start();
  },
  pause,
  dispose(){pause();abort.abort();gain.disconnect();context.close().catch(()=>{});}
 };
}
