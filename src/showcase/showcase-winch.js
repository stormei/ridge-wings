import {ShowcaseFlightDynamics} from './showcase-flight-dynamics.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=v=>{const x=clamp(v,0,1);return x*x*(3-2*x);};
// A presentation-only winch controller. Cable tension is an external force at
// the installed LS8 hook: never prescribe aircraft position or pitch in flight.
export class ShowcaseWinchDynamics extends ShowcaseFlightDynamics{
 reset({heading=120*Math.PI/180,altitude=583}={}){
  super.reset({heading,altitude:altitude+.55,maxTime:20});
  this.groundAltitude=altitude;this.released=false;this.tension=0;
  for(const [k,v] of Object.entries({'ic/terrain-elevation-ft':altitude/.3048,'ic/h-sl-ft':(altitude+.55)/.3048,'ic/vc-kts':.1,'ic/alpha-deg':0,'ic/gamma-deg':0,'ic/theta-deg':4,'gear/gear-cmd-norm':1,'fcs/elevator-cmd-norm':-.42}))this.set(k,v);
  this.fdm.runIc();this.initialAltitude=this.get('position/h-sl-ft')*.3048;
  this.previous=this.sample();return this.previous;
 }
 step(){
  const g=k=>this.get(k),set=(k,v)=>this.set(k,v),t=this.time;
  const pitch=g('attitude/theta-rad'),bank=g('attitude/phi-rad'),h=g('attitude/psi-rad');
  const speed=g('velocities/vt-fps')*.3048,alt=g('position/h-sl-ft')*.3048-this.groundAltitude;
  const north=800*Math.cos(this.heading)+this.z,east=800*Math.sin(this.heading)-this.x,down=-alt;
  const distance=Math.hypot(north,east,down);
  this.released ||= t>=16.8 || distance<180;
  // Speed-governed drum with a smooth engagement and unloading before release.
  const targetTension=(1700+clamp((29-speed)*230,-1200,1800))*smooth((t-.8)/1.5)*(1-smooth((t-15.3)/1.5));
  this.tension+=( (this.released?0:targetTension)-this.tension)*(1-Math.exp(-this.dt/.15));
  if(this.released)this.tension=0;
  const cp=Math.cos(pitch),sp=Math.sin(pitch),cb=Math.cos(bank),sb=Math.sin(bank),ch=Math.cos(h),sh=Math.sin(h);
  const u=north/distance,v=east/distance,w=down/distance;
  set('external_reactions/winch_hitch/x',cp*ch*u+cp*sh*v-sp*w);
  set('external_reactions/winch_hitch/y',(sb*sp*ch-cb*sh)*u+(sb*sp*sh+cb*ch)*v+sb*cp*w);
  set('external_reactions/winch_hitch/z',(cb*sp*ch+sb*sh)*u+(cb*sp*sh-sb*ch)*v+cb*cp*w);
  set('external_reactions/winch_hitch/magnitude',this.tension/4.44822);
  const targetPitch=.04+.60*smooth((speed-19)/8)*smooth((t-3)/4)*(1-smooth((t-11)/4));
  const elevator=clamp(-.42-(targetPitch-pitch)*2.2+g('velocities/q-rad_sec')*1.4,-.95,.65);
  set('fcs/elevator-cmd-norm',elevator);
  set('fcs/aileron-cmd-norm',clamp(-bank*.9-g('velocities/p-rad_sec')*.7,-.4,.4));
  set('fcs/rudder-cmd-norm',clamp(-g('aero/beta-rad')*.7,-.3,.3));
  if(!this.fdm.run())throw Error('Winch JSBSim stopped');
  this.x+=g('velocities/v-east-fps')*.3048*this.dt;this.z-=g('velocities/v-north-fps')*.3048*this.dt;this.time+=this.dt;
 }
}
