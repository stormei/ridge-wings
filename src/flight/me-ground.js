// Optional Bjorli exercises. All supplementary terms go through JSBSim.
// No state correction, terrain displacement or changes to the stored model.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const unit=x=>clamp(x,0,1);
const rad=Math.PI/180;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const terms={YAW:'scrub-lbft',ROLL:'runner-lbft',LIFT:'bump-lbs',DRAG:'cushion-lbs'};
export function groundAirframe(xml,landing=false){
 const tail=/<contact type="BOGEY" name="TAIL_WHEEL">[\s\S]*?<\/contact>/;
 if(!tail.test(xml))throw Error('Missing Me tail wheel');
 xml=xml.replace(tail,part=>part.replace('<max_steer unit="DEG">0','<max_steer unit="DEG">9'));
 // Slightly more compliant main gear for the landing exercise. Keep
 // JSBSim's tyre forces, contact solver and original tail/structure springs.
 if(landing)xml=xml.replace(/<contact type="BOGEY" name="MAIN_WHEEL">[\s\S]*?<\/contact>/,
  part=>part.replace('>9000<','>8300<').replace('>1100<','>950<'));
 for(const [axis,term] of Object.entries(terms)){
  const anchor='<axis name="'+axis+'">';
  if(!xml.includes(anchor))throw Error('Missing '+axis);
  xml=xml.replace('</flight_control>','<property value="0">m71/'+term+'</property></flight_control>')
   .replace(anchor,anchor+'<function name="m71/result-'+term+'"><product><value>1</value><property>m71/'+term+'</property></product></function>');
 }
 return xml;
}
export function clearGround(set){
 for(const term of Object.values(terms))set('m71/'+term,0);
 set('fcs/steer-cmd-norm',0);
}
export function onStrip(runway,along,cross=0){
 const h=runway.headingDeg*rad,s=Math.sin(h),c=Math.cos(h),d=along-runway.lengthM/2;
 return {x:runway.centerX+d*s+cross*c,z:runway.centerZ-d*c+cross*s};
}
export function groundEffect(get,landing=false){
 // Estimate the induced portion of the polar, fade the reduction over half a span.
 const h=Math.max(0,get('position/h-agl-ft')*.3048);
 const cl=clamp(get('aero/as33-cl'),0,1.6);
 const induced=.011*cl*cl*get('aero/qbar-psf')*get('metrics/Sw-sqft');
 // Span-scaled induced drag relief, tapered to zero by half a span.
 if(landing)return -.62*induced*unit(1-(h/9)**2)**2/(1+(8*(h+.1)/18)**2);
 return -.48*induced*unit(1-h/9)**2;
}
export function createGroundRun(launch,get,set,mode,plan=null){
 const runway=launch.runway;
 const lane=mode==='final'?(plan?.lane??0):0;
 let heldTime=0,tipTime=0,side=0,impactSpeed=0,offTime=0,lastWheel=false,stopped=false;
 let turn=0,previousHeading=null,wasSliding=false;
 const g={
  plan,lane,excursion:false,peakOffset:0,strike:0,touchdown:null,compression:0,scrapes:0,stopped:false,scrub:0,authority:1,
  mode,runner:mode==='cold',support:0,brake:0,grass:false,pulse:0,bump:0,contact:false,tip:0,
  sink:null,bounces:0,loop:false,peakTurn:0,roll:0,firstContact:null,shutdown:false,
  before(dt,input,rudder){
   const {speed,cross,along,held,airborne}=launch;
   const wheel=get('gear/unit[0]/WOW')>.5,tail=get('gear/unit[1]/WOW')>.5;
   this.grass=Math.abs(cross)>runway.widthM/2||along<0||along>runway.lengthM;
   const wet=plan?.surface==='wet'&&!this.grass;
   // Relative tyre grip. No pilot-control reversal as the tail lifts.
   const grip=wet ? .61 : this.grass ? .82 : 1;
   // Extra low-speed roll loss only while the main wheel is loaded.
   this.authority=plan&&wheel ? .35+.65*unit(launch.ias/37) : 1;
   const scrape=plan&&wheel&&this.tip?unit(speed/10):0;
   // A trailing right tip adds a positive (nose-right) yaw moment.
   this.scrub=scrape*this.tip*(this.grass ? 1 : wet ? .45 : .7);
   if(plan)set('m71/scrub-lbft',this.scrub*185);
   const phi=get('attitude/phi-rad'),rate=get('velocities/p-rad_sec');
   if(speed>8||airborne)this.runner=false;
   this.support=this.runner&&launch.secure?unit((8-speed)/3):0;
   // Damped runner force at the low wing, limited to about 120 N at 8.9 m.
   set('m71/runner-lbft',this.support*clamp(-5400*phi-3900*rate,-780,780));
   set('fcs/steer-cmd-norm',tail?rudder*(plan?grip:1)*unit(((plan?27:18)-speed)/10):0);
   // Travel-based excitation. Retain the native spring and damper at impact.
   const road=.55*Math.sin(along*1.57)+.28*Math.sin(along*3.7)+.17*Math.sin(along*.62);
   this.bump=wheel?road*unit(speed/12)*(this.grass?1:.24):0;
   set('m71/bump-lbs',this.bump*get('inertia/weight-lbs')*.12);
   set('m71/cushion-lbs',groundEffect(get,!!plan));
   heldTime=input>0||held?heldTime+dt:0;
   const target=held&&speed<1?1:unit(held?1:input)*(.12+.18*unit(heldTime/.9));
   this.brake+=clamp(target-this.brake,-dt*2.4,dt*.95);
   if(held&&speed<1)this.brake=1;
   // The main wheel is in brake group LEFT. Extra tread resistance for grass
   // is sent through the tyre model to oppose the actual direction of motion.
   const resistance=this.grass ? (plan ? .068 : .052) : 0;
   const drag=wheel ? (resistance+Math.abs(this.scrub)*.024)*unit(speed/2) : 0;
   const rollingBrake=this.brake*grip;
   return speed>1?Math.min(.3,rollingBrake+drag):this.brake+drag*(1-this.brake);
  },
  after(dt){
   const wheel=get('gear/unit[0]/WOW')>.5;
   const raw=get('contact/unit[3]/WOW')>.5?-1:get('contact/unit[4]/WOW')>.5?1:0;
   const heading=get('attitude/psi-rad');
   if(plan&&wheel&&(launch.airborne||this.touchdown)&&!stopped){
    const mm=get('gear/unit[0]/compression-ft')*304.8;
    this.compression=Math.max(this.compression,mm);
   }
   this.strike*=Math.exp(-dt/.12);
   if(!wheel){
    offTime+=dt;
    impactSpeed=Math.max(0,-get('velocities/h-dot-fps')*.3048);
   }
   if(wheel&&!lastWheel&&offTime>.08&&(launch.airborne||this.firstContact!==null)){
    if(this.firstContact===null){
     this.firstContact=launch.along;this.sink=impactSpeed;
     if(plan)this.touchdown={iasKt:launch.ias,speedMps:launch.speed,sinkMps:impactSpeed,
      headingErrorDeg:wrap(heading-runway.headingDeg*rad)/rad,offsetM:launch.cross-lane,
      alongM:launch.along,surface:Math.abs(launch.cross)>runway.widthM/2||launch.along<0||launch.along>runway.lengthM?'grass':plan.surface==='grass'?'dry':plan.surface};
     launch.record('Main wheel contact');
    }else if(launch.speed>4){this.bounces++;launch.record('Bounce contact');}
    this.strike=unit(.16+impactSpeed/2.6);
    this.pulse=Math.max(this.pulse,unit(impactSpeed/2.6));
   }
   if(wheel)offTime=0;
   lastWheel=wheel;this.contact=wheel;
   if(raw){side=raw;tipTime=.12;}else tipTime=Math.max(0,tipTime-dt);
   this.tip=tipTime>0?side:0;
   const sliding=this.tip!==0&&launch.speed>2;
   if(sliding&&!wasSliding){
    this.scrapes++;
    launch.record(this.tip<0?'Left tip scrape':'Right tip scrape');
   }
   wasSliding=sliding;
   this.pulse=Math.max(this.pulse*Math.exp(-dt/.11),sliding?.19*unit(launch.speed/9):0);
   if(wheel&&previousHeading!==null&&launch.speed>2){
    turn+=wrap(heading-previousHeading);
    this.peakTurn=Math.max(this.peakTurn,Math.abs(turn)/rad);
    if(!this.loop&&this.peakTurn>55&&(!plan||this.scrapes>0||Math.abs(get('velocities/r-rad_sec'))>.65)){this.loop=true;launch.record('Ground loop');}
   }else if(launch.airborne&&offTime>1){turn=0;this.peakTurn=0;}
   previousHeading=heading;
   if(this.firstContact!==null&&!stopped){
    this.roll+=launch.speed*dt;
    this.peakOffset=Math.max(this.peakOffset,Math.abs(launch.cross-lane));
    if(plan&&!this.excursion&&(this.peakOffset>runway.widthM/2||launch.along<0||launch.along>runway.lengthM)){
     this.excursion=true;launch.record(lane?'Outside grass lane':'Outside runway');
    }
   }
   if(launch.landed&&launch.parked&&!stopped){
    stopped=this.stopped=true;if(launch.log.at(-1)?.event!=='Stopped')launch.record('Stopped');
   }
  }
 };
 return g;
}

// Short-final exercise only. The pilot can override this controller. It
// commands normal control surfaces and airbrakes, never aircraft state.
export function finalDemand(l,get,runwayHeight){
 const h=get('position/h-sl-ft')*.3048-runwayHeight;
 const plan=l.groundRun?.plan;
 const speed=l.ias,vertical=get('velocities/h-dot-fps')*.3048;
 const phi=get('attitude/phi-rad'),theta=get('attitude/theta-rad');
 const heading=l.runway.headingDeg*rad;
 const track=Math.atan2(get('velocities/v-east-fps'),get('velocities/v-north-fps'));
 const angle=wrap(heading-get('attitude/psi-rad'));
 const flare=unit(((plan?.flare??7)-h)/(plan?Math.max(1,plan.flare-2):5));
 const error=l.cross-(plan?.lane??0);
 const target=plan?.target??56;
 // Fly wind correction on final, then align the nose and bank into wind.
 const crab=plan?Math.asin(clamp(plan.cross/Math.max(35,speed),-.45,.45)):0;
 const yawError=wrap(angle+crab*(1-flare));
 const desiredHeight=Math.max(0,(115-l.along)*.068);
 const airbrake=clamp(.36+.055*(h-desiredHeight)+.022*(speed-target),.06,.78);
 // Limit upwind bank well before a wingtip would hit the ground.
 const roll=clamp(.78*wrap(heading-track)-error*.025,-.18,.18)*(1-.8*flare)+clamp(crab*.62,-.09,.09)*flare;
 const pitch=.046+.012*(speed-target)+.014*(-1.9-vertical)+flare*(plan?.pull??.066);
 const elevator=clamp(.04+2.7*(theta-pitch)+.72*get('velocities/q-rad_sec'),-.7,.7);
 const rudder=plan?clamp(-5*yawError+1.4*get('velocities/r-rad_sec')+.09*error+
  5.8*crab*flare*unit((l.speed-9)/15),-1,1):clamp((l.landed?-5:-.65)*yawError+.4*get('velocities/r-rad_sec')+.05*error,-.8,.8);
 // Deliberately retract spoilers and pull late in the abrupt-flare drill.
 // The wheel must unload and recontact before the counter increments.
 const abrupt=plan?.profile==='bounce'&&!l.groundRun.bounces;
 return {aileron:clamp(3.6*(roll-phi)-.48*get('velocities/p-rad_sec'),-.9,.9),rudder,
  elevator:l.landed ? -.55 : abrupt&&h<1.4 ? -.7 : elevator,
  airbrake:l.landed ? 1 : abrupt&&h<2 ? 0 : airbrake};
}

export function startGroundExercise(sim,position,airport,runway,ground,mode,plan=null){
 const final=mode==='final',cold=mode==='cold';
 const point=onStrip(runway,final?-620:45,mode==='grass'?12:final&&plan?plan.lane:0);
 const terrain=ground(point.x,point.z);
 Object.assign(position,point,{y:final?50:terrain+.55});
 const set=(key,value)=>sim.setPropertyValue(key,value);
 clearGround(set);
 for(const axis of ['north','east','down'])set('atmosphere/wind-'+axis+'-fps',0);
 set('ic/lat-gc-deg',airport.lat-point.z/111320);
 set('ic/long-gc-deg',airport.lon+point.x/(111320*Math.cos(airport.lat*rad)));
 set('ic/terrain-elevation-ft',(airport.elevationM+terrain)/.3048);
 set('ic/h-sl-ft',(airport.elevationM+position.y)/.3048);
 // Re-establish the body velocity vector explicitly after a prior zero-speed
 // exercise. Setting only TAS can retain an arbitrary sideslip at rest.
 const alpha=(final?5:4.85)*rad,speed=(final?(plan?.tas??59):cold?0:19)*1.68781;
 for(const axis of ['north','east','down'])set('ic/wind-'+axis+'-fps',0);
 set('ic/phi-deg',cold?5.55:0);
 set('ic/theta-deg',final?1.3:4.85);
 set('ic/psi-true-deg',runway.headingDeg+(final&&plan?plan.crab/rad:0));
 set('ic/u-fps',speed*Math.cos(alpha));
 set('ic/v-fps',0);
 set('ic/w-fps',speed*Math.sin(alpha));
 for(const k of ['p','q','r'])set('ic/'+k+'-rad_sec',0);
 set('gear/gear-cmd-norm',1);set('gear/gear-pos-norm',1);
 set('fcs/left-brake-cmd-norm',cold?1:0);
 set('fcs/right-brake-cmd-norm',cold?1:0);
 if(final&&plan){
  // JSBSim body ICs are ground relative. Subtract the wind correction
  // already included in the crabbed nose to start on the runway track.
  const forward=Math.sqrt((speed*Math.cos(alpha-1.3*rad))**2-(plan.cross*1.68781)**2)-plan.head*1.68781;
  const horizontal=forward*Math.cos(plan.crab),down=speed*Math.sin(alpha-1.3*rad);
  set('ic/u-fps',horizontal*Math.cos(1.3*rad)-down*Math.sin(1.3*rad));
  set('ic/v-fps',-forward*Math.sin(plan.crab));
  set('ic/w-fps',horizontal*Math.sin(1.3*rad)+down*Math.cos(1.3*rad));
 }
 sim.runIc();
}
