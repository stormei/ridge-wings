import {navigationAction} from './navigation-actions.js';
import {drawNavigationLCD} from './navigation-renderer.js';

// Hardware profiles describe presentation, never duplicate navigation behavior.
export const LX_PROFILES=Object.freeze({
 lx9000:Object.freeze({name:'LX9000',width:600,height:900}),
 lx9070:Object.freeze({name:'LX9070',width:528,height:816})
});
export const NAVIGATION_DEFAULTS=Object.freeze({navPage:0,zoom:8,mc:1.5,navNorthUp:true,thermalOverlay:false,mapStyle:0,waypoint:0,brightness:1,navGrid:true,navCard:true});
export const NAVIGATION_CONTROLS=Object.freeze([
 ['mapStyle','Map style'],['zoom','Zoom'],['navPage','Page'],['waypoint','Waypoint'],
 ...['North / track up','Thermal overlay','MC −','MC +','Map / task','Dim','Brighten','Data boxes'].map((label,i)=>['navButton:'+(i+1),label])
].map(([action,label])=>Object.freeze({action,label})));

// Shared simulator contract: kts, metres, m/s, degrees; world x=east, z=south.
// Pilot selections survive telemetry updates. No flight-physics ownership here.
export function syncNavigationFlight(s,frame){
 const finite=(key,fallback=0)=>Number.isFinite(frame[key])?frame[key]:fallback;
 s.speed=finite('speedKts')*1.852;s.altitude=finite('altitudeM');s.verticalSpeed=finite('varioMps');
 s.heading=((finite('headingDeg')%360)+360)%360;s.bank=finite('bankRad')*180/Math.PI;s.pitch=finite('pitchRad')*180/Math.PI;
 s.east=finite('x');s.north=-finite('z');s.inGame=true;
 if(Number.isFinite(frame.macCready))s.mc=frame.macCready;
 s.taskPoints=frame.taskPoints??[];
 if(Number.isInteger(frame.taskWaypointIndex)&&frame.taskWaypointIndex!==s.taskWaypointIndex){s.waypoint=Math.max(0,frame.taskWaypointIndex);s.taskWaypointIndex=frame.taskWaypointIndex;}
 s.navTrail??=[];
 const last=s.navTrail.at(-1);
 if(last&&Math.hypot(last.x-s.east,last.z+s.north)>1000)s.navTrail=[];
 if(!last||Math.hypot(last.x-s.east,last.z+s.north)>30){s.navTrail.push({x:s.east,z:-s.north});if(s.navTrail.length>600)s.navTrail.shift();}
 if(s.taskPoints.length)s.waypoint=((s.waypoint%s.taskPoints.length)+s.taskPoints.length)%s.taskPoints.length;
 s.mapWater=frame.mapWater??[];s.mapGeography=frame.mapGeography;s.mapThermals=frame.mapThermals??[];s.mapTerrain=frame.mapTerrain;s.airportCode=frame.airportCode??'HOME';
}
export class LXNavigation{
 constructor({profile='lx9000',onMacCready=()=>{}}={}){
  if(!LX_PROFILES[profile])throw new Error('Unknown LX profile: '+profile);
  this.profile=LX_PROFILES[profile];this.onMacCready=onMacCready;this.reset();
 }
 reset(){this.state={...NAVIGATION_DEFAULTS,mapPalette:this.profile.name==='LX9070'?'aviation':'blue',speed:0,altitude:0,verticalSpeed:0,heading:0,bank:0,pitch:0,qnh:1013.25,east:0,north:0,elapsed:0,inGame:true,taskPoints:[]};this.powered=true;this.lastTime=null;}
 update(frame,now){syncNavigationFlight(this.state,frame);if(Number.isFinite(now)){if(this.lastTime!==null)this.state.elapsed+=Math.max(0,Math.min(1,(now-this.lastTime)/1000));this.lastTime=now;}}
 action(name,direction=1){if(!this.powered)return false;const mc=this.state.mc,result=navigationAction(this.state,name,direction);if(this.state.mc!==mc)this.onMacCready(this.state.mc);return result===true;}
 draw(ctx,width=this.profile.width,height=this.profile.height){
  if(!this.powered){ctx.fillStyle='#080b0d';ctx.fillRect(0,0,width,height);return;}
  drawNavigationLCD(ctx,width,height,this.state);
  if(this.state.brightness<1){ctx.fillStyle=`rgba(0,0,0,${1-this.state.brightness})`;ctx.fillRect(0,0,width,height);}
 }
}

// Adapter for cockpits that already own electrical state and animated controls.
export function createLXNavigationAdapter({profile='lx9000',getState,isPowered,dispatch}){
 const device={profile:LX_PROFILES[profile],get state(){return getState();},get powered(){return isPowered();},action:dispatch,
  draw(ctx,width=device.profile.width,height=device.profile.height){LXNavigation.prototype.draw.call(device,ctx,width,height);}
 };
 return device;
}
