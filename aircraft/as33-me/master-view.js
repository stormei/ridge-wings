import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Clamp as clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {InspectionCamera,InspectionOrbit} from '../../src/rendering/babylon/inspection.js';
import {createFlightRoot} from '../../src/aircraft/flight-gltf.js';
import {loadAS33Player} from '../as33/player.js';
import {createInspectionRenderer,setInspectionLight} from '../inspection-renderer.js';
import {createWingFlex} from '../../src/aircraft/wing-flex.js';
import {ballastStep} from './master-systems.js';
import {createFlightPanel} from '../../src/flight/instruments/lx/9070/flight-panel.mjs';
import {loadBjorliDtm10} from '../../src/scenery/bjorli/bjorli-dtm10.js';
import {loadBjorliDtm1} from '../../src/scenery/bjorli/bjorli-dtm1.js';

import {views} from './master-views.js';
const byId=id=>document.getElementById(id);
const canvas=byId('scene'),menu=byId('view'),status=byId('status'),tray=byId('tray');
const embedded=new URLSearchParams(location.search).get('embedded')==='1';
if(embedded)document.body.classList.add('embedded');
let timer;
function feedback(text){
 clearTimeout(timer);status.hidden=false;status.textContent=text;
 timer=setTimeout(()=>status.hidden=true,3300);
}
async function run(){
 const renderer=await createInspectionRenderer(canvas);
 const camera=new InspectionCamera(50,1,.005,80);
 const scene=createFlightRoot(renderer.scene);
 const orbit=new InspectionOrbit(camera,canvas);
 orbit.minDistance=.044;orbit.maxDistance=36;
 const defaults={flex:0,ias:113,altitude:1348,climb:1.2,heading:297,mc:1.1,roll:0,pitch:0,yaw:0,brake:0,trim:0,flapIndex:4,gearUp:0,canopy:0};
 const test={...defaults},inputs=[];
 function refresh(){for(const fn of inputs)fn();}
 function commands(key,d){
  switch(key){
   case 'gear':test.gearUp=1-test.gearUp;break;
   case 'canopy':test.canopy=1-test.canopy;break;
   case 'tow':visual.pullRelease();break;
   case 'brake':test.brake=d===null?(test.brake>.5?0:1):clamp(test.brake+d,0,1);break;
   case 'trim':test.trim=clamp(test.trim+d,-1,1);break;
   case 'flap':test.flapIndex=clamp(test.flapIndex+d,0,7);break;
   case 'mc':test.mc=d;break;
   case 'stick':test.roll=d[0];test.pitch=-d[1];break;
   case 'pedal':test.yaw=d;break;
  }
  refresh();
 }
 const {visual}=await loadAS33Player({scene:renderer.scene,isMe:true,url:new URL('./AS33-Me-electric-v1.glb',import.meta.url).href,
  maxAnisotropy:renderer.capabilities.getMaxAnisotropy(),commands,onMacCready:v=>commands('mc',v)});
 visual.model.position.set(0,0,0);scene.attach(visual.model);
 const flex=createWingFlex(visual.model,{span:9,branch:null,shaderDeformation:true});
 const pose=byId('pose');
 pose.value=visual.finish.setup;
 pose.onchange=()=>{
  const url=new URL(location.href);
  url.searchParams.set('pose',pose.value);
  location.replace(url);
 };
 const finish=byId('finish');
 finish.value=visual.finish.exteriorFinish;
 finish.onchange=()=>{
  const url=new URL(location.href);
  url.searchParams.set('finish',finish.value);
  location.replace(url);
 };
 const flight=document.querySelector('nav a');
 const url=new URL(flight.href);
 url.searchParams.set('pose',pose.value);
 url.searchParams.set('finish',finish.value);
 flight.href=url;
 const light=byId('light');
 function setLighting(){
  const [direction,sunColor,direct,skyPower,ambient,back]={
   day:[[.64,1,-.78],0xfff0d9,2.34,1.68,.90,0xa4bfce],
   low:[[-.83,.44,-.87],0xffc287,2.48,1.18,.68,0xe7ba98],
   cloud:[[.42,1.2,-.35],0xe3efff,.12,1.24,1.04,0xafbbc3],
   shade:[[.24,1,.74],0xfff7ec,1.83,1.9,.94,0xa9c4d7]
  }[light.value];
  setInspectionLight(renderer,direction,direct,ambient*1.6,Color3.FromInts(sunColor>>16,sunColor>>8&255,sunColor&255).toLinearSpace(true));
  renderer.setClearColor(back);
  visual.screenLighting(new Vector3(...direction).normalize(),direct,skyPower*.55,1);
 }
 light.onchange=setLighting;setLighting();
 const {drive,panelControls,state:s,navigation}=visual;
 const panel=createFlightPanel(navigation,()=>!s.jettisoned);
 const disconnect=panelControls.connect(canvas,{camera,active:()=>true,onScreen:()=>{document.body.classList.remove('clean');panel.update(true);panel.open();},feedback});
 const labels=['1','2','3','4','N','5','6','L'];
 for(const [key,label,min,max,step] of [
  ['flex','Wingtip bend · cm',-18,70,1],
  ['ias','Airspeed · km/h',0,300,1],['altitude','Altitude · m',0,5500,1],['climb','Climb · m/s',-6,6,.1],['heading','Heading · °',0,359,1],
  ['roll','Roll',-1,1,.01],['pitch','Pitch',-1,1,.01],['yaw','Rudder',-1,1,.01],['trim','Trim',-1,1,.01],
  ['flapIndex','Flaps',0,7,1],['brake','Airbrakes',0,1,.01],['gearUp','Gear up',0,1,.01]
 ]){
  const row=document.createElement('label'),input=document.createElement('input'),readout=document.createElement('output');
  row.textContent=label;Object.assign(input,{type:'range',min,max,step});input.dataset.key=key;
  inputs.push(()=>{input.value=test[key];readout.textContent=key==='flapIndex'?labels[test[key]]:Number(input.value);});
  input.oninput=()=>{test[key]=+input.value;refresh();};
  row.append(readout,input);tray.append(row);
 }
 const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;tray.append(b);};
 button('Deploy / stow',()=>panelControls.actuate('start'));
 for(const d of [-1,1])button(d>0?'+5%':'−5%',()=>panelControls.actuate('motorEncoder','rotate',d));
 refresh();
 byId('test').onclick=()=>tray.hidden=!tray.hidden;
 byId('latch').onclick=()=>commands('canopy');
 byId('reset').onclick=()=>{drive.reset();visual.reset();Object.assign(test,defaults);refresh();};
 const pilotButton=byId('pilot');
 let occupied=true;
 function updatePilot(){
  const available=!['Harness','Seat','Canopy','Engine','Gear','Canopy detail','Exterior','Wings','Wingtip','Leading edge','Airbrakes'].includes(menu.value);
  pilotButton.hidden=!available;
  pilotButton.textContent=occupied?'Hide pilot':'Show pilot';
  visual.setInspectionView(menu.value);
  visual.setCockpitView(available);
  visual.setPilotVisible(occupied);
 }
 pilotButton.onclick=()=>{occupied=!occupied;updatePilot();};
 const aliases={wear:'Leading edge',crew:'Canopy detail',seated:'Hands',freehand:'Left hand',cockpit:'Pilot','canopy-paddles':'Left','port-console':'Left','starboard-console':'Right',panel:'Dashboard',snapshot:'Pilot',motor:'CU-34',avionics:'Radio',bezel:'LX9070','tow-release':'Left'};
 for(const name in views)menu.add(new Option(name,name));
 function project(){
  camera.aspect=innerWidth/innerHeight;
  const fov=views[menu.value][2];
  camera.fov=2*Math.atan(Math.tan(fov*Math.PI/360)*(['Pilot','Wide'].includes(menu.value)?1/Math.max(camera.aspect,1.45):Math.max(1,1.45/camera.aspect)))*180/Math.PI;
  camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);
 }
 function select(){
  const key=decodeURIComponent(location.hash.slice(1)).toLowerCase();
  menu.value=aliases[key]??Object.keys(views).find(k=>k.toLowerCase()===key)??(embedded?'Exterior':'Pilot');
  const [p,t]=views[menu.value];camera.position.set(...p);orbit.target.set(...t);
  if(menu.value==='Seat'||menu.value==='Canopy')test.canopy=1;
  if(['Pilot','Wide','Dashboard','Grip','Left','Right'].includes(menu.value))test.canopy=0;
  updatePilot();
  if(!pilotButton.hidden||menu.value==='Canopy detail')test.canopy=0;
  project();orbit.update();
 }
 menu.onchange=()=>location.hash=menu.value.toLowerCase();
 window.onhashchange=select;window.onresize=project;
 window.onkeydown=e=>{if(e.key.toLowerCase()==='h')document.body.classList.toggle('clean');};
 select();
 let before=performance.now(),time=0;
 const origin={icao:'ENLB',name:'Bjorli',lat:62.235,lon:8.245278,elevationM:583};
 if(!embedded)Promise.allSettled([loadBjorliDtm10(),loadBjorliDtm1()]);
 // A second visible studio window can compete with a flight for
 // the same GPU. The parked model has fixed flight inputs. Keep
 // simulation time, live screens and full rate for interaction and motion.
 let awakeUntil=performance.now()+5000,nextPaint=0;
 const wake=()=>{awakeUntil=performance.now()+4500;};
 const events=['pointerdown','pointermove','wheel','keydown','input','change','resize','hashchange','focus','pageshow'];
 for(const event of events)window.addEventListener(event,wake,{passive:true});
 renderer.setAnimationLoop(now=>{
  if(document.hidden){before=now;return;}
  const moving=drive.rpm>0||drive.travel!==(drive.extended?12:0)||(!s.jettisoned&&visual.canopy!==test.canopy)||
   s.acl||s.wipers.some(v=>v>0)||s.leftWiper||s.rightWiper;
  if(moving)awakeUntil=now+1000;
  const parked=now>awakeUntil&&!navigation.needsDisplay;
  const dt=clamp((now-before)/1000,0,.15);before=now;time+=dt;
  s.ground=true;ballastStep(s,dt,()=>{});
  drive.step(dt,test.ias/3.6,1.1);visual.pose(dt,test);
  const speed=test.ias/3.6,r=test.heading*Math.PI/180;
  visual.display(now,{origin,airportCode:'ENLB',fix:3,tick:Math.round(time*120),satellites:10,airborne:true,
   x:2160,z:1200,altitudeM:test.altitude,gpsM:test.altitude,pressureM:test.altitude,groundMsl:583,
   east:speed*Math.sin(r),north:speed*Math.cos(r),headingDeg:test.heading,iasKph:test.ias,
   tasKts:test.ias/1.75,macCready:test.mc,te:test.climb,varioMps:test.climb,oat:12,nettoMps:test.climb+.65});
  panel.update(!embedded&&!document.body.classList.contains('clean'));
  // Only the clock continues to change in a parked inspection. Never
  // gate simulation or inputs, and wake before any interactive draw.
  if(parked&&now<nextPaint)return;
  nextPaint=now+500;
  flex.state.left=flex.state.right=test.flex/100;
  flex.update(0);
  if(!s.jettisoned&&!embedded&&Vector3.DistanceSquared(camera.position,orbit.target)<1.5)visual.mirror.update(renderer,scene,now,camera);
  renderer.render(scene,camera);
 });
 feedback('Drag to look around · Click a control or turn it with the wheel · Shift reverses · H hides tools');
 document.body.dataset.ready='true';
 window.addEventListener('pagehide',()=>{for(const event of events)window.removeEventListener(event,wake);disconnect();panel.dispose();orbit.dispose();flex.dispose();visual.dispose();},{once:true});
}
run().catch(error=>{status.hidden=false;status.textContent='Unable to load cockpit · '+error.message;console.error(error);});
