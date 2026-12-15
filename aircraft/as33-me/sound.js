// Game sound synthesized from shaft speed. The propeller passes twice per revolution.
export function createElectricMotorAudio(context){
 const filter=context.createBiquadFilter(),gain=context.createGain();
 filter.type='lowpass';gain.gain.value=0;
 filter.connect(gain);gain.connect(context.destination);
 const layers=[[2,'triangle',.65],[4,'sine',.17],[12,'sine',.14],[24,'sine',.04]].map(([order,type,level])=>{
  const oscillator=context.createOscillator(),mix=context.createGain();
  oscillator.type=type;mix.gain.value=level;
  oscillator.connect(mix);mix.connect(filter);oscillator.start();
  return {order,oscillator,mix};
 });
 function mute(){gain.gain.setTargetAtTime(0,context.currentTime,.02);}
 return {
  mute,
  update(rpm,load,cockpit,volume,active){
   if(!active||rpm<1){mute();return;}
   const now=context.currentTime;
   for(const {order,oscillator} of layers)oscillator.frequency.setTargetAtTime(order*rpm/60,now,.025);
   filter.frequency.setTargetAtTime(cockpit?850:4000,now,.07);
   gain.gain.setTargetAtTime(volume*(cockpit?.16:.32)*(rpm/3000)**.8*(.55+.45*load),now,.035);
  },
  dispose(){for(const {oscillator,mix} of layers){oscillator.stop();oscillator.disconnect();mix.disconnect();}filter.disconnect();gain.disconnect();}
 };
}
