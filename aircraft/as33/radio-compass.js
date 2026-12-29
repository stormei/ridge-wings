import {InstrumentScreen} from './display-surface.js';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp,Repeat} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {bindCockpitInteraction} from '../../src/flight/instruments/cockpit-interaction.js';
import {lxControlResolver} from '../../src/flight/instruments/lx/hardware.js';

const channels=[];
for(let base=118000;base<137000;base+=25){
 for(const offset of [0,5,10,15])channels.push(base+offset);
}
const defaults={active:118650,standby:120130};
const geometryAxis=new Vector3(0,-.1265,.9919).normalize();
const center=(text)=>text.toString().padStart(3,'0');
export const formatAS33Channel=khz=>(khz/1000).toFixed(3);

function fitTexture(mesh,width,height,{emissive=false}={}){
 const uv=mesh.geometry.attributes.uv;
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 const texture=new InstrumentScreen(canvas);
 let minU=Infinity,maxU=-Infinity,minV=Infinity,maxV=-Infinity;
 for(let i=0;i<uv.count;i++){
  const u=uv.getX(i),v=uv.getY(i);
  minU=Math.min(minU,u);maxU=Math.max(maxU,u);
  minV=Math.min(minV,v);maxV=Math.max(maxV,v);
 }
 texture.repeat.set(1/(maxU-minU),1/(maxV-minV));
 texture.offset.set(-minU*texture.repeat.x,-minV*texture.repeat.y);
 mesh.material=mesh.material.clone();mesh.material.map=texture;
 if(emissive){
  mesh.material.emissiveMap=texture;
  if(mesh.node)mesh.material.emissive.set(1,1,1);else mesh.material.emissive.setHex(0xffffff);mesh.material.emissiveIntensity=.4;
 }
 return {canvas,texture,ctx:canvas.getContext('2d')};
}

function paintRadio({ctx,canvas,texture},{active,standby},altitude){
 ctx.fillStyle='#27292d';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.font='20px system-ui';ctx.fillStyle='#dedce0';ctx.textAlign='left';
 ctx.fillText('MAIN  CH1',18,37);
 ctx.textAlign='right';ctx.fillText('BARO',canvas.width-18,37);
 ctx.fillStyle='#dbd8e3';ctx.fillRect(10,48,canvas.width-20,133);
 ctx.fillStyle='#27252f';ctx.font='76px system-ui';ctx.textAlign='center';
 ctx.fillText(formatAS33Channel(active),canvas.width/2,120);
 ctx.fillStyle='#396392';ctx.font='36px system-ui';ctx.textAlign='right';
 ctx.fillText(formatAS33Channel(standby),canvas.width-28,166);
 if(Number.isFinite(altitude)){
  ctx.fillStyle='#e9e8e9';ctx.font='43px system-ui';
  ctx.fillText(altitude+' m',canvas.width-23,257);
 }
 texture.needsUpdate=true;
}

function paintCompass({ctx,canvas,texture},heading){
 const {width,height}=canvas;
 ctx.fillStyle='#131516';ctx.fillRect(0,0,width,height);
 ctx.fillStyle='#e9e4d8';ctx.textAlign='center';ctx.font='bold 39px system-ui';
 const nearest=Math.floor(heading/5)*5;
 for(let bearing=nearest-55;bearing<=nearest+55;bearing+=5){
  const x=width/2+(heading-bearing)*width/100;
  const major=bearing%30===0;
  ctx.fillRect(x-(major?3:2),height*.66,major?6:4,major?22:13);
  if(major){
   const angle=Repeat(bearing,360);
   const cardinal={0:'N',90:'E',180:'S',270:'W'}[angle];
   ctx.fillText(cardinal??String(angle/10),x,height*.62);
  }
 }
 texture.needsUpdate=true;
}

const radioControls=[
 {id:'as33Fine',label:'Standby channel / transfer',nodes:['Radio_tuning_encoder'],rotate:'fine',click:'swap'},
 {id:'as33Coarse',label:'Standby MHz',nodes:['ACD-57_concentric_encoder_skirt'],rotate:'coarse',click:'swap'},
];

export function createAS33RadioCompass(model){
 const radio=model.getObjectByName('VHF_radio_readout');
 const card=model.getObjectByName('Compass_graduated_card');
 if(!radio?.userData.as33FreshInstrument&&!card)return null;
 const display=radio?.userData.as33FreshInstrument?fitTexture(radio,360,310,{emissive:true}):null;
 const compass=card?fitTexture(card,420,245):null;
 const state={...defaults,heading:0};
 let altitude=null,powered=true;
 const knobs=new Map(radioControls.flatMap(({id,nodes})=>{
  const knob=model.getObjectByName(nodes[0]);
  return knob?.userData.as33InstrumentPivot?[[id,{knob,rest:knob.quaternion.clone(),angle:0}]]:[];
 }));
 function drawRadio(){
  if(!display)return;
  if(powered)paintRadio(display,state,altitude);
  else{
   display.ctx.fillStyle='#101416';display.ctx.fillRect(0,0,display.canvas.width,display.canvas.height);
   display.texture.needsUpdate=true;
  }
 }
 function setPowered(value){if(value!==powered){powered=value;drawRadio();}}
 function drawCompass(){if(compass)paintCompass(compass,state.heading);}
 function action(command,direction=1){
  if(!display||!powered)return false;
  if(command==='swap'){
   [state.active,state.standby]=[state.standby,state.active];
  }else if(command==='fine'||command==='coarse'){
   const index=channels.indexOf(state.standby);
   const count=command==='fine'?1:160;
   const next=channels[Clamp(index+Math.sign(direction)*count,0,channels.length-1)];
   if(next===state.standby)return false;
   state.standby=next;
  }else return false;
  drawRadio();return true;
 }
 function setStandby(channel){
  const khz=Math.round(Number(channel)*1000);
  if(!channels.includes(khz)||Math.abs(Number(channel)*1000-khz)>1e-6||!display||!powered)return false;
  state.standby=khz;drawRadio();return true;
 }
 function update({headingDeg,altitudeM}){
  if(Number.isFinite(headingDeg)){
   const heading=Repeat(headingDeg,360);
   if(heading!==state.heading){state.heading=heading;drawCompass();}
  }
  if(Number.isFinite(altitudeM)&&Math.round(altitudeM)!==altitude){altitude=Math.round(altitudeM);drawRadio();}
 }
 function actuate(control,gesture,direction){
  if(!action(control[gesture==='rotate'?'rotate':'click'],direction))return false;
  const entry=knobs.get(control.id);
  if(gesture==='rotate'&&entry){
   entry.angle=Repeat(entry.angle+direction*Math.PI/12,Math.PI*2);
   const q=Quaternion.FromArray([entry.rest.x,entry.rest.y,entry.rest.z,entry.rest.w]).multiply(Quaternion.RotationAxis(geometryAxis,entry.angle));
   entry.knob.quaternion.set(q.x,q.y,q.z,q.w);
  }
  return true;
 }
 function reset(){
  Object.assign(state,defaults,{heading:0});altitude=null;
  for(const {knob,rest} of knobs.values())knob.quaternion.set(rest.x,rest.y,rest.z,rest.w);
  for(const entry of knobs.values())entry.angle=0;
  drawRadio();drawCompass();
 }
 reset();
 return {state,action,actuate,setStandby,setPowered,update,reset,get powered(){return powered;},headingLabel:()=>center(Math.round(state.heading)%360)};
}

export function bindAS33RadioInteraction(canvas,{model,radioCompass},{camera,active,onChange=()=>{}}={}){
 if(!radioCompass)return ()=>{};
 return bindCockpitInteraction(canvas,{model,camera,active,resolve:lxControlResolver(radioControls),
  ignore:o=>Boolean(o.userData.as33Glass||o.userData.instrumentGlass||/cast acrylic/i.test(o.material?.name??'')),
  execute(control,gesture,direction){if(radioCompass.actuate(control,gesture,direction))onChange();}
 });
}
