// Two blade passages per shaft revolution. Relative levels and cabin
// attenuation are perceptual estimates, not measured AS 33 Me spectra.
export function createElectricMotorAudio(context){
 const filter=context.createBiquadFilter(),gain=context.createGain();
 filter.type='lowpass';filter.Q.value=.45;gain.gain.value=0;
 filter.connect(gain).connect(context.destination);
 const layers=[[2,.39],[4,.17],[6,.065],[12,.075],[24,.028]].map(([order,level])=>{
  const oscillator=context.createOscillator(),mix=context.createGain();
  oscillator.type='sine';mix.gain.value=level;
  oscillator.connect(mix).connect(filter);oscillator.start();
  return {order,level,oscillator,mix};
 });
 // A broadband prop wash pulsed by blade passage softens the pure
 // harmonics. The oscillator and filter follow actual shaft speed.
 const wash=context.createBufferSource(),band=context.createBiquadFilter();
 const flutter=context.createGain(),washGain=context.createGain();
 const buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
 const samples=buffer.getChannelData(0);
 let seed=315;
 for(let i=0;i<samples.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  samples[i]=seed/2147483648-1;
 }
 wash.buffer=buffer;wash.loop=true;band.type='bandpass';band.Q.value=.62;
 washGain.gain.value=1.35;flutter.gain.value=.65;
 layers[0].oscillator.connect(flutter).connect(washGain.gain);
 wash.connect(band).connect(washGain).connect(filter);wash.start();
 const targets=new WeakMap();
 function set(param,value,tau){
  if(targets.get(param)===value)return;
  targets.set(param,value);param.setTargetAtTime(value,context.currentTime,tau);
 }
 function mute(){set(gain.gain,0,.02);}
 return {
  mute,
  update(rpm,load,cockpit,volume,active){
   if(!active||!Number.isFinite(rpm)||rpm<1){mute();return;}
   const speed=Math.min(1,rpm/3000),power=Number.isFinite(load)?Math.max(0,Math.min(1,load)):0;
   for(const {order,level,oscillator,mix} of layers){
    set(oscillator.frequency,order*rpm/60,.025);
    // Electrical whine recedes faster than the blades during coast-down.
    if(order>=12)set(mix.gain,level*power,.045);
   }
   set(band.frequency,150+620*speed,.04);
   set(filter.frequency,cockpit?980:4000,.07);
   set(gain.gain,Number.isFinite(volume)?Math.max(0,Math.min(1,volume))*(cockpit?.115:.24)*speed**.85*(.55+.45*power):0,.035);
  },
  dispose(){
   for(const {oscillator,mix} of layers){oscillator.stop();oscillator.disconnect();mix.disconnect();}
   wash.stop();wash.disconnect();band.disconnect();flutter.disconnect();washGain.disconnect();filter.disconnect();gain.disconnect();
  }
 };
}
