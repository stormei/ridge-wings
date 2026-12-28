// Optional simulator exercise. All control demands go through the existing
// Me controls and the 120 Hz JSBSim boundary. No position or force overrides.
const clip=(x,limit)=>Math.max(-limit,Math.min(limit,x));
export function launchRunway(runway,windFrom){
 const reverse=Math.cos((windFrom-runway.headingDeg)*Math.PI/180)<0;
 return {...runway,headingDeg:(runway.headingDeg+(reverse?180:0))%360};
}
export function createMeLaunch(visual,drive,runway,get,position,mode='cold'){
 const {state:s,panelControls:panel,navigation:lx}=visual;
 const course=runway.headingDeg*Math.PI/180,sin=Math.sin(course),cos=Math.cos(course);
 const demand={elevator:0,aileron:0,rudder:0};
 const log=[];
 let powered=false,deployed=false,gearDown=true;
 let airborneTime=0,groundTime=0,climb=false;
 const launch={
  held:true,locked:false,assist:true,checked:false,airborne:false,landed:false,
  open:false,elapsed:0,along:0,cross:0,ias:0,speed:0,agl:0,log,runway,
  record(event){log.push({event,seconds:+this.elapsed.toFixed(1),iasKt:+this.ias.toFixed(1),aglM:+this.agl.toFixed(1),alongM:Math.round(this.along),crossM:+this.cross.toFixed(1)});},
  get parked(){return !this.airborne&&this.speed<(this.groundRun ? .25 : 1)&&this.held;},
  get secure(){return this.locked&&!this.open&&visual.canopyClosed&&!s.jettisoned&&!s.released.some(Boolean);},
  get gearBlocked(){return !this.airborne||get('gear/wow')>.5;},
  canopy(){
   if(!this.parked||s.jettisoned)return 'Park with brake held first';
   if(this.locked){this.locked=false;this.open=true;return 'Opening';}
   if(!this.open&&visual.canopyClosed){this.locked=true;return 'Locked';}
   this.open=false;return 'Closing';
  },
  get blocker(){
   if(!this.secure)return 'Close and lock canopy';
   if(!s.strap)return 'Fasten harness';
   if(!this.checked)return 'Confirm control check';
   if(get('gear/gear-pos-norm')<.99)return 'Lower gear';
   if(get('fcs/speedbrake-pos-norm')>.025)return 'Close airbrakes';
   if(drive.isolated)return 'Check motor supply';
   if(!drive.extended||drive.travel<12)return 'Wait for mast';
   if(!drive.chargeAh)return 'Drive battery empty';
   return '';
  },
  release(){
   if(!this.landed&&this.blocker)return false;
   this.held=false;this.record('Brake released');return true;
  },
  step(dt){
   this.elapsed+=dt;
   const dx=position.x-runway.centerX,dz=position.z-runway.centerZ;
   this.along=dx*sin-dz*cos+runway.lengthM/2;
   this.cross=dx*cos+dz*sin;
   this.ias=get('velocities/vc-kts');this.speed=Math.abs(get('velocities/vg-fps'))*.3048;
   this.agl=get('position/h-agl-ft')*.3048;
   if(powered!==(drive.command>0)){powered=!powered;this.record(powered?'Power applied':'Power cut');}
   if(deployed!==drive.extended){deployed=drive.extended;this.record(deployed?'Deploy':'Stow');}
   const down=get('gear/gear-pos-norm')>.5;
   if(gearDown!==down){gearDown=down;this.record(down?'Gear down':'Gear up');}
   const wow=get('gear/wow')>.5;
   airborneTime=!wow&&this.agl>2&&this.speed>8?airborneTime+dt:0;
   groundTime=wow?groundTime+dt:0;
   if(!this.airborne&&airborneTime>.35){
    this.airborne=true;this.landed=false;this.record('Liftoff');
   }
   if(this.airborne&&groundTime>.7){
    this.airborne=false;this.landed=true;this.assist=false;this.record('Touchdown');
   }
   if(this.landed&&this.speed<(this.groundRun ? .25 : 1)&&!this.held){this.held=true;this.record('Stopped');}
   if(this.airborne&&drive.travel===0&&!climb){
    climb=true;this.assist=false;this.record('Soaring');
   }
  },
  wheelBrake(input){
   // Full digital wheel braking at speed can pitch the glider onto its nose.
   const requested=this.held?1:input;
   return this.speed>1?Math.min(.3,requested):requested;
  },
  takeOver(){
   if(!this.held&&this.assist){this.assist=false;this.record('Manual takeover');}
  },
  controls(){
   if(!this.assist||this.held||this.landed||(!this.airborne&&this.speed<1))return null;
   const phi=get('attitude/phi-rad'),theta=get('attitude/theta-rad');
   const delta=course-get('attitude/psi-rad');
   const error=Math.atan2(Math.sin(delta),Math.cos(delta));
   const roll=this.airborne?clip(.65*error,.2):0;
   demand.aileron=clip(2.5*(roll-phi)-.42*get('velocities/p-rad_sec'),.9);
   demand.rudder=clip((this.airborne?-.28:-7)*error+.42*get('velocities/r-rad_sec')+
    (this.airborne?0:clip(this.cross*.13,.55)+.044*get('aero/beta-deg')),.85);
   const pitch=(drive.command>.05?.159:.043)+clip((this.ias-56)*.009,.08);
   demand.elevator=clip((this.airborne?-.18:.04)+2.6*(theta-pitch)+.65*get('velocities/q-rad_sec')
    -get('fcs/pitch-trim-cmd-norm'),.72);
   if(!this.airborne&&this.ias>36)demand.elevator=Math.min(demand.elevator,-.57);
   return demand;
  },
  shutdown(){
   if(!this.parked||drive.extended||drive.travel||drive.rpm)return false;
   if(lx.stage!=='off')panel.actuate('key4','hold');
   for(const key of ['motorBus','motorFuse','breaker','mainBus','reserveBus'])if(s[key])panel.actuate(key);
   for(const key of ['flightBattery','comBattery'])if(s[key])panel.actuate(key,'rotate',-s[key]);
   if(this.groundRun){this.groundRun.runner=false;this.groundRun.shutdown=true;}
   this.record('Shutdown');return true;
  }
 };
 if(mode==='cold'){
  launch.shutdown();log.length=0;launch.record('Cold start');
 }else{
  launch.locked=launch.checked=true;launch.held=false;
  launch.airborne=mode==='final';launch.landed=!launch.airborne;
  launch.assist=false;launch.record(launch.airborne?'Final approach':mode+' roll');
 }
 return launch;
}
