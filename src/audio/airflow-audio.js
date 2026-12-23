const clamp=(x,a,b)=>Math.max(a,Math.min(b,Number.isFinite(x)?x:a));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};

// Band-limited, independently normalised pressure noise. Simply low-passing
// white noise left the old bass layer almost inaudible. No tonal oscillators.
export function createPressureNoise(sampleRate,seconds=29.3){
  const length=Math.floor(sampleRate*seconds),overlap=Math.min(Math.floor(sampleRate*.25),Math.floor(length/4));
  const data=new Float32Array(length+overlap);
  let seed=719831,low=0,high=0,slow=0,flutter=0;
  const coefficient=hz=>1-Math.exp(-2*Math.PI*hz/sampleRate);
  const a=coefficient(180),b=coefficient(32),c=coefficient(1.3),d=coefficient(11);
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1};
  for(let i=-sampleRate;i<data.length;i++){
    const white=random();high+=a*(white-high);low+=b*(white-low);
    const modulation=random();slow+=c*(modulation-slow);flutter+=d*(modulation-flutter);
    const envelope=clamp(.8+slow*Math.sqrt(sampleRate)*.13+flutter*Math.sqrt(sampleRate)*.022,.25,1.5);
    if(i>=0)data[i]=(high-low)*envelope;
  }
  // Crossfade an extra tail into the beginning, preserving continuity at wrap.
  for(let i=0;i<overlap;i++){const t=i/overlap;data[i]=data[length+i]*(1-t)+data[i]*t}
  const output=data.subarray(0,length);
  let energy=0,peak=0;for(const v of output){energy+=v*v;peak=Math.max(peak,Math.abs(v))}
  const gain=Math.min(.22/Math.sqrt(energy/length),.95/peak);
  for(let i=0;i<length;i++)output[i]*=gain;
  return output;
}

export function createLoadRumble(){
  let mean=1,response=0;
  return {reset(){mean=1;response=0},update(load,dt){
    if(!Number.isFinite(dt)||dt<=0)return response;
    dt=Math.min(dt,.1);load=clamp(load,-2,5);
    mean+=(load-mean)*(1-Math.exp(-dt/.7));
    const target=clamp(Math.abs(load-mean)*1.8,0,1);
    response+=(target-response)*(1-Math.exp(-dt/(target>response?.08:.45)));
    return response;
  }};
}

// Calibrated airspeed is a convenient dynamic-pressure proxy. Weather wind and
// groundspeed deliberately do not enter this model: a steady tailwind is quiet.
export function airflowProfile({airspeedKts=0,alphaDeg=0,betaDeg=0,airbrake=0,loadRumble=0,airBump=0,separation,cockpit=true,active=true,volume=.55,rumbleMix=1,canopyOpen=0,ventilation=0,varioSignal=0,dynamicBrakes=false}={}){
  const speed=clamp(airspeedKts,0,180),flow=smooth(5,24,speed)*Math.pow(speed/80,1.65);
  const slip=smooth(1,16,Math.abs(betaDeg)),buffet=(separation??smooth(10.5,16,Math.abs(alphaDeg)))*smooth(15,35,speed);
  // Gusts briefly open the airflow spectrum. A steady bank should
  // not sound like sustained stall buffet.
  const gust=clamp(airBump,0,1),load=clamp(loadRumble,0,1);
  const texture=gust*(2-gust);
  const opening=clamp(canopyOpen,0,1),vent=clamp(ventilation,0,1);
  const intelligibility=1-.22*clamp(varioSignal,0,1);
  // This is pilot/canopy airflow, not sound emitted by the glider at a remote
  // chase camera. Fade it out outside; a future fly-by needs spatial audio.
  return {master:active&&cockpit?clamp(volume,0,1):0,
    airflow:clamp(.095*flow*(1+slip*.3+opening*.35+vent*.1+.38*texture),0,.3)*intelligibility,
    brake:clamp(.14*flow*clamp(airbrake,0,1),0,.26),
    buffet:clamp(.12*buffet+.026*load*smooth(15,60,speed),0,.17),
    pressure:clamp((cockpit?.082:.025)*flow*(1+.35*slip+.65*clamp(airbrake,0,1)+1.5*load+1.55*texture),0,.22)*clamp(rumbleMix,0,1),
    cutoff:clamp((cockpit?850+opening*1700+vent*350:3800)+speed*(cockpit?9:24)+texture*420,500,10000),
    brakeFrequency:dynamicBrakes?clamp(340+speed*5+clamp(airbrake,0,1)*240,340,1500):800,
    bodyFrequency:clamp(140+speed*1.7+slip*80+texture*55,140,650),
    cabin:cockpit?1-opening*.8:0,
    enclosure:cockpit?.72+opening*.26:1};
}

export function createAirflowAudio(context){
  const nodes=[],sources=[],track=n=>(nodes.push(n),n);
  const master=track(context.createGain()),enclosure=track(context.createGain()),filter=track(context.createBiquadFilter());
  master.gain.value=0;enclosure.gain.value=.72;filter.type='lowpass';filter.frequency.value=3000;filter.Q.value=.5;
  const cavity=track(context.createBiquadFilter()),presence=track(context.createBiquadFilter());
  cavity.type='peaking';cavity.frequency.value=310;cavity.Q.value=1.1;cavity.gain.value=4;
  presence.type='peaking';presence.frequency.value=1250;presence.Q.value=.7;presence.gain.value=-3;
  filter.connect(cavity).connect(presence).connect(enclosure).connect(master).connect(context.destination);
  // Quiet 11/19 ms early reflections, no feedback: a small cabin, not a hall.
  const cabinTaps=[.011,.019].map((delay,index)=>{const tap=track(context.createDelay(.05)),gain=track(context.createGain());tap.delayTime.value=delay;gain.gain.value=0;presence.connect(tap).connect(gain).connect(enclosure);return {gain,level:index?.055:.09}});
  // Two independent, long noise beds: no downloaded loops and no per-frame DSP
  // allocations. Wrap endpoints to avoid a periodic click at the loop boundary.
  function noise(seed){
    const buffer=context.createBuffer(1,context.sampleRate*8,context.sampleRate),data=buffer.getChannelData(0);
    // Low-pass noise across octaves for a softer, coloured airflow bed.
    const bands=[90,260,750,2200,6500].map(hz=>({a:1-Math.exp(-2*Math.PI*hz/context.sampleRate),v:0}));
    for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=(seed/4294967296)*2-1;let value=white*.06;
      for(const band of bands){band.v+=band.a*(white-band.v);value+=band.v*.17}data[i]=value;
    }
    const fade=256;for(let i=0;i<fade;i++){data[i]*=i/fade;data[data.length-1-i]*=i/fade}
    const source=track(context.createBufferSource());source.buffer=buffer;source.loop=true;source.start();sources.push(source);return source;
  }
  const wind=noise(8159),rumble=noise(32191);
  function layer(source,type,hz,q){
    const f=track(context.createBiquadFilter()),gain=track(context.createGain());f.type=type;f.frequency.value=hz;f.Q.value=q;gain.gain.value=0;source.connect(f).connect(gain).connect(filter);return {filter:f,gain};
  }
  const air=layer(wind,'highpass',160,.5),body=layer(rumble,'bandpass',260,.8),brake=layer(wind,'bandpass',800,.6),buffet=layer(rumble,'lowpass',95,.65);
  const pressureData=createPressureNoise(context.sampleRate);
  const pressureBuffer=context.createBuffer(1,pressureData.length,context.sampleRate);
  pressureBuffer.getChannelData(0).set(pressureData);
  const pressureSource=track(context.createBufferSource());pressureSource.buffer=pressureBuffer;pressureSource.loop=true;pressureSource.start();sources.push(pressureSource);
  const pressure=layer(pressureSource,'lowpass',230,.55);
  // Irregular low-frequency modulation, rather than a repetitive alarm tone.
  const modulation=track(context.createBiquadFilter()),modGain=track(context.createGain());modulation.type='lowpass';modulation.frequency.value=7;modGain.gain.value=0;
  rumble.connect(modulation).connect(modGain).connect(buffet.gain.gain);
  let disposed=false,lastTime=context.currentTime;
  const loadResponse=createLoadRumble();
  const target=(param,value,tau=.18)=>param.setTargetAtTime(value,context.currentTime,tau);
  return {
    update(input={}){if(disposed)return;
      const elapsed=context.currentTime-lastTime;lastTime=context.currentTime;
      if(input.active===false||elapsed>.5)loadResponse.reset();
      const loadRumble=loadResponse.update(input.loadFactor??1,elapsed);
      const p=airflowProfile({...input,loadRumble});target(master.gain,p.master,.08);target(enclosure.gain,p.enclosure,.3);target(filter.frequency,p.cutoff,.3);target(body.filter.frequency,p.bodyFrequency);
      target(brake.filter.frequency,p.brakeFrequency,.12);
      target(pressure.gain.gain,p.pressure,.085);
      target(cavity.gain,p.cabin*4,.3);target(presence.gain,p.cabin*-3,.3);for(const tap of cabinTaps)target(tap.gain.gain,p.cabin*tap.level,.3);
      target(air.gain.gain,p.airflow*.8);target(body.gain.gain,p.airflow*1.6);target(brake.gain.gain,p.brake);target(buffet.gain.gain,p.buffet*1.4);target(modGain.gain,p.buffet*3);
    },
    mute(){if(!disposed){target(master.gain,0,.025);loadResponse.reset()}},
    dispose(){if(disposed)return;disposed=true;for(const s of sources)s.stop();for(const n of nodes)n.disconnect()}
  };
}
