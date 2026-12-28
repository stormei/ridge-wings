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
export function airflowProfile({airspeedKts=0,alphaDeg=0,betaDeg=0,airbrake=0,loadRumble=0,airBump=0,separation,cockpit=true,active=true,volume=.55,rumbleMix=1,canopyOpen=0,ventilation=0,windowOpen=0,varioSignal=0,dynamicBrakes=false,feedback,immersion,gear=0,mastTravel=0}={},out={},legacyLoad=loadRumble){
  const speed=clamp(airspeedKts,0,180),flow=smooth(5,24,speed)*Math.pow(speed/80,1.65);
  const slip=smooth(1,16,Math.abs(betaDeg));
  const buffet=clamp(feedback?.buffet??separation??smooth(10.5,16,Math.abs(alphaDeg)),0,1)*smooth(15,35,speed);
  // Gusts briefly open the airflow spectrum. A steady bank should
  // not sound like sustained stall buffet.
  const gust=clamp(feedback?.roughAir??airBump,0,1),load=clamp(feedback?.load??legacyLoad,0,1);
  const texture=gust*(2-gust);
  const opening=clamp(canopyOpen,0,1),vent=clamp(ventilation,0,1);
  const intelligibility=1-.22*clamp(varioSignal,0,1);
  // AS 33 follow view gets a quieter, less enclosed airframe wash. Other
  // aircraft retain their cockpit-only wind. The camera has no distance model.
  const aero=clamp(immersion?.aerodynamic??1,0,1);
  const brakes=clamp(airbrake,0,1);
  const perspective=cockpit ? 1 : (feedback ? .32 : 0);
  out.master=active?clamp(volume,0,1)*perspective:0;
  out.airflow=aero*clamp(.095*flow*(1+slip*.3+opening*.35+vent*.1+.38*texture),0,.3)*intelligibility;
  out.brake=aero*clamp(.14*flow*brakes,0,.26);
  out.buffet=aero*clamp(.12*buffet+.026*load*smooth(15,60,speed),0,.17);
  out.pressure=aero*clamp((cockpit?.082:.025)*flow*(1+.35*slip+.65*brakes+1.5*load+1.55*texture),0,.22)*clamp(rumbleMix,0,1);
  out.cutoff=clamp((cockpit?850+opening*1700+vent*350:3800)+speed*(cockpit?9:24)+texture*420,500,10000);
  out.brakeFrequency=dynamicBrakes?clamp(340+speed*5+brakes*240,340,1500):800;
  out.bodyFrequency=clamp(140+speed*1.7+slip*80+texture*55,140,650);
  out.cabin=cockpit?1-opening*.8:0;
  out.enclosure=cockpit?.72+opening*.26:1;
  out.vent=aero*(cockpit?1:0)*clamp(.11*flow*vent,0,.22)*intelligibility;
  // Keep the sealed canopy quiet at thermalling speeds. The upper wind
  // band moves towards the windward side (positive JSBSim beta is right).
  // The Me sliding window and the panel nozzle have separate flow paths.
  const inside=cockpit&&feedback?aero*intelligibility:0;
  out.glass=inside*clamp(flow*(.028+.047*smooth(40,105,speed)+.1*slip+.035*texture),0,.2);
  // Flow across the canopy seal grows brighter with speed. Keep the
  // band broad so it cannot be confused with the variometer.
  out.seal=inside*.155*smooth(32,90,speed)*(1+.35*slip);
  out.sealHz=290+speed*10;
  // Let the upper airflow band tell the pilot about acceleration without
  // equally increasing bass from the pressure bed.
  // Soft cabin pressure under the air hiss. Restrict the deepest band
  // to leave headroom for gusts and avoid copying microphone wind overload.
  out.canopyWash=inside*clamp(.37*flow*(1+.24*slip+.38*texture),0,.51)*(1-.6*opening)*clamp(rumbleMix,0,1);
  if(feedback&&cockpit){
    out.pressure*=.68+.32*texture;
    out.airflow*=.78;
    out.vent*=.78;
    out.cabin*=.64;
    out.glass*=1.25+1.65*smooth(38,86,speed);
  }
  // The shared stall envelope already carries irregular separation.
  // Drive a distinct low-frequency cabin response at low airspeed.
  out.shudder=inside*.22*buffet;
  out.spoilers=inside*.135*brakes*smooth(10,75,speed);
  out.glassHz=clamp(480+speed*13+texture*250,480,2700);
  out.glassPan=slip*Math.sign(Number.isFinite(betaDeg)?betaDeg:0)*.76;
  out.windowJet=inside*clamp(flow*.23*clamp(Number(windowOpen),0,1),0,.32);
  out.jetHz=clamp(540+speed*7,540,1700);
  out.wake=aero*clamp(flow*(.09*slip+.055*clamp(gear,0,1)+.08*clamp(mastTravel/12,0,1)+.055*clamp(feedback?.tow,0,1)),0,.25);
  out.wakeFrequency=clamp(290+speed*4+slip*380,290,1500);
  return out;
}

// Sample only animated positions. An inactive or discontinuous audio clock
// invalidates the previous pose, so resuming cannot sound like a gear change.
export function createHardwareProfile(){
  let primed=false,gear,trim,flap,mast,brake,canopy,vent,windowOpen,power,release,previousHit;
  const out={};
  function reset(){primed=false}
  function update(input,dt){
    const s=input.feedback;
    const volume=clamp(input.immersion?.mechanical??1,0,1);
    const cabin=input.cockpit===false?0:volume;
    const ground=volume*clamp(input.immersion?.ground??1,0,1);
    const g=clamp(input.gear,0,1),t=clamp(input.trim??0,-1,1),f=clamp(input.flap,0,7);
    const m=clamp(input.mastTravel,0,12),b=clamp(input.airbrake,0,1);
    const c=clamp(input.canopyOpen,0,1),v=clamp(input.ventilation,0,1);
    const w=clamp(Number(input.windowOpen),0,1);
    const moving=primed&&dt>0&&dt<.5;
    const switched=moving&&power!==input.instrumentPower;
    // The physics pulse decays for several frames. Strike only on the rising
    // edge, then let the audio clock finish the release independently.
    const pulse=clamp(s.towRelease,0,1);
    const hook=primed&&pulse>release ? .85*pulse : 0;
    release=pulse;
    // Distinct contact at the ends of travel and on settling into a flap detent.
    const gearStop=moving&&g!==gear&&(g===0||g===1);
    const mastStop=moving&&m!==mast&&(m===0||m===12);
    const latch=moving&&((b!==brake&&b===0)||(c!==canopy&&(c===0||c===1))||
      (f!==flap&&Number.isInteger(f))||(v!==vent&&(v===0||v===1))||(w!==windowOpen&&(w===0||w===1)));
    out.actuator=moving&&m!==mast?volume*.19:0;
    out.actuatorHz=m>mast?675:565;
    out.linkage=moving?cabin*clamp((.5*Math.abs(g-gear)+.22*Math.abs(t-trim)+
      .035*Math.abs(b-brake)+.05*Math.abs(c-canopy)+.025*Math.abs(v-vent)+.05*Math.abs(w-windowOpen))/dt,0,.13):0;
    out.strike=cabin*Math.max(gearStop ? .65 : 0,mastStop ? .35 : 0,latch ? .38 : 0,switched ? .21 : 0,hook);
    // Short contact noise and slower structural response. The wheel lock
    // excites the lower shell, a power switch is predominantly a click.
    out.strikeHz=hook?1480:gearStop?720:mastStop?900:latch?1220:2080;
    out.shell=cabin*Math.max(gearStop ? .42 : 0,mastStop ? .22 : 0,latch ? .09 : 0,hook*.32);
    out.shellHz=gearStop?155:mastStop?205:hook?260:345;
    out.creak=cabin*.24*smooth(.10,.85,s.load);
    out.rolling=ground*(.13*clamp(s.surface,0,1)+.34*clamp(s.impact,0,1));
    const hit=s.touchdown??0;
    if(moving&&hit>previousHit){
      out.strike=Math.max(out.strike,ground*.55*hit);out.strikeHz=490;
      out.shell=Math.max(out.shell,ground*.92*hit);out.shellHz=105;
    }
    previousHit=hit;
    out.scrape=ground*Math.abs(s.scrape??0);
    out.friction=ground*(.18*clamp(s.braking,0,1)+.14*(s.wetRoll??0));
    gear=g;trim=t;flap=f;mast=m;brake=b;canopy=c;vent=v;windowOpen=w;power=input.instrumentPower;
    primed=input.active!==false;
    return out;
  }
  return {reset,update};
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
  function noise(seed,seconds){
    const buffer=context.createBuffer(1,Math.round(context.sampleRate*seconds),context.sampleRate),data=buffer.getChannelData(0);
    // Low-pass noise across octaves for a softer, coloured airflow bed.
    const bands=[90,260,750,2200,6500].map(hz=>({a:1-Math.exp(-2*Math.PI*hz/context.sampleRate),v:0}));
    for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=(seed/4294967296)*2-1;let value=white*.06;
      for(const band of bands){band.v+=band.a*(white-band.v);value+=band.v*.17}data[i]=value;
    }
    // Match endpoints without a simultaneous dip in all the wind layers.
    const fade=1024;
    for(let i=0;i<fade;i++){
      const t=i*Math.PI/(2*fade);
      data[i]=data[data.length-fade+i]*Math.cos(t)+data[i]*Math.sin(t);
    }
    const source=track(context.createBufferSource());source.buffer=buffer;source.loop=true;source.loopEnd=(data.length-fade)/context.sampleRate;source.start();sources.push(source);return source;
  }
  const wind=noise(8159,8.3),rumble=noise(32191,9.7);
  function layer(source,type,hz,q,destination=filter){
    const f=track(context.createBiquadFilter()),gain=track(context.createGain());f.type=type;f.frequency.value=hz;f.Q.value=q;gain.gain.value=0;source.connect(f).connect(gain).connect(destination);return {filter:f,gain};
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
  const loadResponse=createLoadRumble(),profile={},hardware=createHardwareProfile();
  let extra;
  function createExtraLayers(){
    // Sources inside the cockpit bypass the external wind lowpass, so a
    // switch doesn't change pitch with airspeed. Retain cabin reflections.
    function position(pan){
      const node=track(context.createStereoPanner());
      node.pan.value=pan;
      node.connect(cavity);
      return node;
    }
    const glassPosition=position(0);
    const floor=track(context.createBiquadFilter());
    floor.type='highpass';floor.frequency.value=28;floor.Q.value=.4;
    pressureSource.connect(floor);
    const wash=layer(floor,'lowpass',49,.4,cavity);
    // Two spoiler wakes reach the cockpit from opposite sides. Reuse
    // independent sources so their low midrange doesn't collapse to mono.
    const port=layer(rumble,'bandpass',320,1.4,position(-.72));
    const starboard=layer(wind,'bandpass',320,1.4,position(.72));
    const shudder=layer(pressureSource,'bandpass',93,.95,cavity);
    // Reuse the long pressure and flow buffers. Narrow mechanical resonances
    // are excited only during motion, contact or changing aerodynamic loads.
    return {
      port,starboard,shudder,wash,
      seal:layer(rumble,'bandpass',940,3.6,glassPosition),
      glass:layer(wind,'bandpass',1200,1.55,glassPosition),
      glassPan:glassPosition.pan,
      windowJet:layer(rumble,'bandpass',870,.8,position(-.65)),
      vent:layer(wind,'bandpass',1670,1.4,position(.43)),
      wake:layer(rumble,'bandpass',530,1),
      rolling:layer(pressureSource,'lowpass',145,.6),
      scrapeLeft:layer(rumble,'bandpass',1340,.85,position(-.85)),
      scrapeRight:layer(wind,'bandpass',1340,.85,position(.85)),
      friction:layer(wind,'bandpass',880,1.8),
      creak:layer(pressureSource,'bandpass',375,7),
      actuator:layer(wind,'bandpass',675,9),
      linkage:layer(rumble,'bandpass',480,1.3),
      strike:layer(wind,'bandpass',960,1.5,cavity),
      shell:layer(pressureSource,'bandpass',180,3,cavity)
    };
  }
  // Avoid enqueuing identical AudioParam events every frame in steady flight.
  const targets=new WeakMap();
  function target(param,value,tau=.18){
    if(targets.get(param)===value)return;
    targets.set(param,value);
    param.setTargetAtTime(value,context.currentTime,tau);
  }
  function contact(layer,frequency,level,decay){
    if(!level)return;
    layer.filter.frequency.setValueAtTime(frequency,lastTime);
    const param=layer.gain.gain;
    param.cancelScheduledValues(lastTime);
    param.setTargetAtTime(level,lastTime,.002);
    param.setTargetAtTime(0,lastTime+.006,decay);
  }
  return {
    update(input={}){if(disposed)return;
      const elapsed=context.currentTime-lastTime;lastTime=context.currentTime;
      if(input.active===false||elapsed>.5){loadResponse.reset();hardware.reset()}
      const loadRumble=input.feedback?0:loadResponse.update(input.loadFactor??1,elapsed);
      const p=airflowProfile(input,profile,loadRumble);
      if(input.feedback){
        extra??=createExtraLayers();
        const h=hardware.update(input,elapsed);
        target(extra.wash.gain.gain,p.canopyWash,.14);
        target(extra.shudder.gain.gain,p.shudder,.026);
        target(extra.port.gain.gain,p.spoilers,.045);
        target(extra.starboard.gain.gain,p.spoilers,.045);
        target(extra.port.filter.frequency,p.brakeFrequency*.39,.1);
        target(extra.starboard.filter.frequency,p.brakeFrequency*.42,.1);
        target(extra.seal.gain.gain,p.seal,.12);
        target(extra.seal.filter.frequency,p.sealHz,.16);
        target(extra.glass.gain.gain,p.glass,.075);
        target(extra.glass.filter.frequency,p.glassHz,.12);
        target(extra.glassPan,p.glassPan,.09);
        target(extra.windowJet.gain.gain,p.windowJet,.065);
        target(extra.windowJet.filter.frequency,p.jetHz,.12);
        target(extra.vent.gain.gain,p.vent,.08);
        target(extra.wake.gain.gain,p.wake,.075);
        target(extra.wake.filter.frequency,p.wakeFrequency,.1);
        target(extra.rolling.gain.gain,h.rolling,.018);
        target(extra.scrapeLeft.gain.gain,input.feedback.scrape<0?h.scrape:0,.022);
        target(extra.scrapeRight.gain.gain,input.feedback.scrape>0?h.scrape:0,.022);
        target(extra.friction.gain.gain,h.friction,.045);
        target(extra.creak.gain.gain,h.creak,.043);
        target(extra.creak.filter.frequency,375+120*clamp(input.feedback.load,0,1),.065);
        target(extra.actuator.gain.gain,h.actuator,.04);
        if(h.actuator)target(extra.actuator.filter.frequency,h.actuatorHz,.03);
        target(extra.linkage.gain.gain,h.linkage,.03);
        if(h.strike>0){
          // Schedule the decay on the audio clock even if rendering stalls.
          contact(extra.strike,h.strikeHz,h.strike,h.shell ? .017 : .008);
          contact(extra.shell,h.shellHz,h.shell,.041);
        }
      }
      target(master.gain,p.master,.08);target(enclosure.gain,p.enclosure,.3);target(filter.frequency,p.cutoff,.3);target(body.filter.frequency,p.bodyFrequency);
      target(brake.filter.frequency,p.brakeFrequency,.12);
      target(pressure.gain.gain,p.pressure,.085);
      target(cavity.gain,p.cabin*4,.3);target(presence.gain,p.cabin*-3,.3);for(const tap of cabinTaps)target(tap.gain.gain,p.cabin*tap.level,.3);
      target(air.gain.gain,p.airflow*.8);target(body.gain.gain,p.airflow*1.6);target(brake.gain.gain,p.brake);target(buffet.gain.gain,p.buffet*1.4,input.feedback ? .045 : .18);target(modGain.gain,p.buffet*3,input.feedback ? .045 : .18);
    },
    mute(){if(!disposed){target(master.gain,0,.025);loadResponse.reset();hardware.reset()}},
    dispose(){if(disposed)return;disposed=true;for(const s of sources)s.stop();for(const n of nodes)n.disconnect()}
  };
}
